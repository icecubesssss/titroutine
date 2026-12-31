"use server";

import { revalidatePath } from "next/cache";
import { getUserId, type ActionResult, type Supabase } from "./_shared";

function clampFocusDuration(minutes: number): number {
  if (!Number.isFinite(minutes)) return 25;
  return Math.min(1440, Math.max(1, Math.round(minutes)));
}

export async function createTaskAction(input: {
  title: string;
  notes?: string;
  priority: "low" | "medium" | "high";
  assigneeType: "self" | "pet";
  focusDuration: number;
  deadline?: string | null;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!input.title) return { error: "title_required" };

  const { error } = await supabase.from("tasks").insert({
    user_id: userId,
    title: input.title,
    notes: input.notes || null,
    priority: input.priority,
    assignee_type: input.assigneeType,
    focus_duration: clampFocusDuration(input.focusDuration),
    deadline: input.deadline || null,
    status: "todo",
  });

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export async function deleteTaskAction(taskId: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: removed, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("*") // parent_id does not exist before migration 24
    .maybeSingle();

  if (error) return { error: error.message };

  // Without its last open part, a split step may now be done. With no parts left it is a plain step again.
  if (removed?.goal_id && removed.parent_id) {
    const { count } = await supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("parent_id", removed.parent_id)
      .eq("user_id", userId);
    const syncError = count ? await syncParentStep(supabase, userId, removed.parent_id) : undefined;
    if (syncError) return { error: syncError };
  }

  revalidatePath("/", "layout");
  return {};
}

export async function updateTaskDetailsAction(
  taskId: string,
  input: {
    title?: string;
    notes?: string;
    priority?: "low" | "medium" | "high";
    assigneeType?: "self" | "pet";
    focusDuration?: number;
    deadline?: string | null;
  }
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const updateData: Record<string, unknown> = {};
  if (input.title !== undefined) updateData.title = input.title;
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.priority !== undefined) updateData.priority = input.priority;
  if (input.assigneeType !== undefined) updateData.assignee_type = input.assigneeType;
  if (input.focusDuration !== undefined) updateData.focus_duration = clampFocusDuration(input.focusDuration);
  if (input.deadline !== undefined) updateData.deadline = input.deadline;
  updateData.updated_at = new Date().toISOString();

  const { error } = await supabase
    .from("tasks")
    .update(updateData)
    .eq("id", taskId)
    .eq("user_id", userId);

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

/** A step split into smaller ones is done exactly when all of those are. */
async function syncParentStep(supabase: Supabase, userId: string, parentId: string): Promise<string | undefined> {
  const { count, error } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("parent_id", parentId)
    .eq("user_id", userId)
    .neq("status", "done");
  if (error) return error.message;
  const parent = supabase
    .from("tasks")
    .update({ status: count === 0 ? "done" : "todo", updated_at: new Date().toISOString() })
    .eq("id", parentId)
    .eq("user_id", userId);
  // Only when it changes: an "in progress" parent with open parts stays that way.
  const { error: parentError } = await (count === 0 ? parent.neq("status", "done") : parent.eq("status", "done"));
  return parentError?.message;
}

export async function updateTaskStatusAction(
  taskId: string,
  status: "todo" | "in_progress" | "done"
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  // Fetch the existing task to verify status change
  const { data: task, error: fetchTaskErr } = await supabase
    .from("tasks")
    .select("*") // goal_id and parent_id do not exist before migration 24
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchTaskErr) return { error: fetchTaskErr.message };
  if (!task) return { error: "task_not_found" };

  const oldStatus = task.status;
  if (oldStatus === status) return {};

  // The parts of a split step are rewarded one by one, so the step itself is not.
  let hasParts = false;
  if (task.goal_id) {
    const { count, error } = await supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("parent_id", taskId)
      .eq("user_id", userId);
    if (error) return { error: error.message };
    hasParts = (count ?? 0) > 0;
  }

  // Update task status (multiple tasks may be in_progress concurrently)
  const { error: updateTaskErr } = await supabase
    .from("tasks")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", taskId)
    .eq("user_id", userId);

  if (updateTaskErr) return { error: updateTaskErr.message };

  // If transitioning to "done" for the first time in this change
  if (!hasParts && status === "done" && oldStatus !== "done") {
    // Reward Focus Tokens and check overdue penalty in profiles
    const { data: profile } = await supabase
      .from("profiles")
      .select("focus_tokens, affection_level")
      .eq("id", userId)
      .maybeSingle();

    if (profile) {
      const currentTokens = profile.focus_tokens ?? 0;
      const currentAffection = profile.affection_level ?? 0;
      const rewardTokens = task.focus_duration ?? 25;
      
      let newAffection = currentAffection;
      
      // Check overdue: deadline present and in the past
      if (task.deadline) {
        const deadlineDate = new Date(task.deadline);
        if (deadlineDate < new Date()) {
          // Overdue penalty: reduce affection by 5 (clamped to 0)
          newAffection = Math.max(0, currentAffection - 5);
        }
      }

      await supabase
        .from("profiles")
        .update({
          focus_tokens: currentTokens + rewardTokens,
          affection_level: newAffection
        })
        .eq("id", userId);
    }
  } else if (!hasParts && oldStatus === "done" && status !== "done") {
    // Un-ticking takes back exactly what ticking gave, so a mis-tap costs nothing
    // and ticking twice earns nothing.
    const { data: profile } = await supabase
      .from("profiles")
      .select("focus_tokens, affection_level")
      .eq("id", userId)
      .maybeSingle();
    if (profile) {
      const wasLate = task.deadline && new Date(task.deadline) < new Date(task.updated_at);
      await supabase
        .from("profiles")
        .update({
          focus_tokens: Math.max(0, (profile.focus_tokens ?? 0) - (task.focus_duration ?? 25)),
          affection_level: Math.min(100, (profile.affection_level ?? 0) + (wasLate ? 5 : 0)),
        })
        .eq("id", userId);
    }
  }

  const syncError =
    task.goal_id && task.parent_id ? await syncParentStep(supabase, userId, task.parent_id) : undefined;

  revalidatePath("/", "layout");
  return syncError ? { error: syncError } : {};
}
