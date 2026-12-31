"use server";

import { revalidatePath } from "next/cache";
import { todayInTimezone } from "@/lib/game";
import { MAX_STEPS_AT_ONCE, dueTimestamp, periodRange, spreadDue, toGoalArea, type GoalKind, type GoalPeriod } from "@/lib/goals";
import { getUserId, type ActionResult, type Supabase } from "./_shared";

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isPeriod = (v: unknown): v is GoalPeriod => v === "week" || v === "month";

async function todayOf(supabase: Supabase, userId: string): Promise<string> {
  const { data } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  return todayInTimezone(data?.timezone || "UTC");
}

export interface GoalInput {
  id?: string;
  title: string;
  why?: string;
  area: string;
  kind: GoalKind;
  target?: number | null;
  unit?: string;
  startsOn: string;
  dueOn: string;
  /** Habits that serve this goal; replaces the earlier choice. */
  habitIds?: string[];
}

/** Create a goal, or change it when `id` is given. Its year is the year it is due. */
export async function saveGoalAction(input: GoalInput): Promise<ActionResult & { id?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const title = input.title.trim();
  if (!title) return { error: "empty_title" };
  if (!isDay(input.startsOn) || !isDay(input.dueOn) || input.dueOn < input.startsOn) return { error: "invalid_dates" };
  const isNumber = input.kind === "number";
  const target = Number(input.target);
  if (isNumber && !(Number.isFinite(target) && target > 0)) return { error: "invalid_target" };

  const row = {
    title,
    why: input.why?.trim() || null,
    area: toGoalArea(input.area),
    kind: isNumber ? "number" : "steps",
    target_value: isNumber ? target : null,
    unit: isNumber ? input.unit?.trim() || null : null,
    starts_on: input.startsOn,
    due_on: input.dueOn,
    year: Number(input.dueOn.slice(0, 4)),
  };
  const query = input.id
    ? supabase.from("goals").update(row).eq("id", input.id).eq("user_id", userId)
    : supabase.from("goals").insert({ ...row, user_id: userId });
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "goal_not_found" };

  if (input.habitIds) {
    const { error: clearError } = await supabase.from("habits").update({ goal_id: null }).eq("user_id", userId).eq("goal_id", data.id);
    const { error: linkError } = input.habitIds.length
      ? await supabase.from("habits").update({ goal_id: data.id }).eq("user_id", userId).in("id", input.habitIds)
      : { error: null };
    const failure = clearError ?? linkError;
    if (failure) return { error: failure.message, id: data.id };
  }
  revalidatePath("/", "layout");
  return { id: data.id };
}

/** Its steps stay behind as ordinary tasks, its habits as ordinary habits. */
export async function deleteGoalAction(id: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { data: steps } = await supabase.from("tasks").select("id").eq("goal_id", id).eq("user_id", userId);
  const { error } = await supabase.from("goals").delete().eq("id", id).eq("user_id", userId);
  if (error) return { error: error.message };
  if (steps?.length) {
    const { error: stepsError } = await supabase
      .from("tasks")
      .update({ parent_id: null, period: null })
      .eq("user_id", userId)
      .in("id", steps.map((s) => s.id));
    if (stepsError) return { error: stepsError.message };
  }
  revalidatePath("/", "layout");
  return {};
}

/**
 * Add steps to a goal, or smaller steps to one of its steps (`parentId`).
 * `period` spreads them evenly over the weeks or months left; without it they are
 * undated, or all due on `due`.
 */
export async function addGoalStepsAction(input: {
  goalId: string;
  titles: string[];
  period?: GoalPeriod | null;
  parentId?: string | null;
  due?: string | null;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const titles = input.titles.map((t) => t.trim()).filter(Boolean).slice(0, MAX_STEPS_AT_ONCE);
  if (titles.length === 0) return { error: "empty_title" };
  if (input.period && !isPeriod(input.period)) return { error: "invalid_period" };
  if (input.due && !isDay(input.due)) return { error: "invalid_dates" };

  const { data: goal } = await supabase
    .from("goals")
    .select("starts_on, due_on")
    .eq("id", input.goalId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!goal) return { error: "goal_not_found" };

  let from = goal.starts_on as string;
  let to = goal.due_on as string;
  if (input.parentId) {
    const { data: parent } = await supabase
      .from("tasks")
      .select("deadline, period, parent_id, status")
      .eq("id", input.parentId)
      .eq("goal_id", input.goalId)
      .eq("user_id", userId)
      .maybeSingle();
    // Two levels are enough: month, then week or day.
    if (!parent || parent.parent_id) return { error: "invalid_parent" };
    if (parent.status === "done") return { error: "parent_done" };
    if (parent.deadline) {
      const due = String(parent.deadline).slice(0, 10);
      const range = isPeriod(parent.period) ? periodRange(parent.period, due) : { start: due, end: due };
      from = range.start > from ? range.start : from;
      to = due;
    }
  }
  const today = await todayOf(supabase, userId);
  if (today > from && today <= to) from = today;

  const days = input.period ? spreadDue(titles.length, from, to, input.period) : titles.map(() => input.due ?? null);
  const { error } = await supabase.from("tasks").insert(
    titles.map((title, i) => ({
      user_id: userId,
      title,
      goal_id: input.goalId,
      parent_id: input.parentId ?? null,
      period: input.period ?? null,
      deadline: days[i] ? dueTimestamp(days[i]) : null,
    }))
  );
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Move a step to the week, month or day of `date`; null leaves it undated. */
export async function rescheduleStepAction(input: {
  stepId: string;
  period: GoalPeriod | null;
  date: string | null;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (input.date !== null && !isDay(input.date)) return { error: "invalid_dates" };
  const period = input.date && isPeriod(input.period) ? input.period : null;
  let due = input.date;
  if (input.date && period) {
    const range = periodRange(period, input.date);
    due = range.end;
    // The goal may end inside this week or month: the step must not be due after it.
    const { data: step } = await supabase.from("tasks").select("goal_id").eq("id", input.stepId).eq("user_id", userId).maybeSingle();
    const { data: goal } = step?.goal_id
      ? await supabase.from("goals").select("due_on").eq("id", step.goal_id).eq("user_id", userId).maybeSingle()
      : { data: null };
    if (goal && goal.due_on >= range.start && goal.due_on < due) due = goal.due_on as string;
  }
  const { error } = await supabase
    .from("tasks")
    .update({ period, deadline: due ? dueTimestamp(due) : null, updated_at: new Date().toISOString() })
    .eq("id", input.stepId)
    .eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Progress of a number goal. A negative amount corrects an earlier one. */
export async function logGoalAction(input: { goalId: string; amount: number; date?: string }): Promise<ActionResult & { id?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!Number.isFinite(input.amount) || input.amount === 0) return { error: "invalid_amount" };
  const today = await todayOf(supabase, userId);
  const date = input.date ?? today;
  if (!isDay(date) || date > today) return { error: "invalid_dates" };
  const { data: goal } = await supabase
    .from("goals")
    .select("id")
    .eq("id", input.goalId)
    .eq("user_id", userId)
    .eq("kind", "number")
    .maybeSingle();
  if (!goal) return { error: "goal_not_found" };
  const { data, error } = await supabase
    .from("goal_logs")
    .insert({ goal_id: goal.id, user_id: userId, local_date: date, amount: input.amount })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { id: data.id };
}

export async function deleteGoalLogAction(id: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { error } = await supabase.from("goal_logs").delete().eq("id", id).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Turn an existing (year-long) task into a goal; its subtasks become the steps. */
export async function convertTaskToGoalAction(taskId: string): Promise<ActionResult & { year?: number }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { data: task } = await supabase.from("tasks").select("*").eq("id", taskId).eq("user_id", userId).maybeSingle();
  if (!task) return { error: "task_not_found" };
  if (task.goal_id || task.status === "done") return { error: "not_convertible" };

  const today = await todayOf(supabase, userId);
  const due = task.deadline ? String(task.deadline).slice(0, 10) : null;
  const dueOn = due && due >= today ? due : `${today.slice(5, 7) === "12" ? Number(today.slice(0, 4)) + 1 : today.slice(0, 4)}-12-31`;

  let subtasks: { text: string; completed: boolean }[] = [];
  let why: string | null = null;
  try {
    const parsed = JSON.parse(task.notes || "[]");
    if (Array.isArray(parsed)) subtasks = parsed.filter((s) => typeof s?.text === "string" && s.text.trim());
    else why = task.notes;
  } catch {
    why = task.notes; // plain text from before subtasks existed
  }

  const { data: goal, error } = await supabase
    .from("goals")
    .insert({ user_id: userId, title: task.title, why, area: "growth", kind: "steps", starts_on: today, due_on: dueOn, year: Number(dueOn.slice(0, 4)) })
    .select("id")
    .single();
  if (error) return { error: error.message };

  if (subtasks.length > 0) {
    const { error: stepsError } = await supabase.from("tasks").insert(
      subtasks.map((s) => ({
        user_id: userId,
        title: s.text.trim(),
        goal_id: goal.id,
        status: s.completed ? "done" : "todo",
        // A finished subtask never paid focus tokens, so un-ticking it must not take any.
        focus_duration: s.completed ? 0 : 25,
        is_private: task.is_private ?? false,
      }))
    );
    if (stepsError) {
      await supabase.from("goals").delete().eq("id", goal.id).eq("user_id", userId);
      return { error: stepsError.message };
    }
  }
  // Last, so that nothing is lost when an earlier part fails.
  const { error: deleteError } = await supabase.from("tasks").delete().eq("id", taskId).eq("user_id", userId);
  if (deleteError) return { error: deleteError.message };
  revalidatePath("/", "layout");
  return { year: Number(dueOn.slice(0, 4)) };
}
