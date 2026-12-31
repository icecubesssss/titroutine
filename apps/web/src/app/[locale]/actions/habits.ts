"use server";

import { revalidatePath } from "next/cache";
import {
  COINS_PER_HABIT,
  todayInTimezone,
} from "@/lib/game";
import { checkpointStreak, settleStreak } from "@/lib/streak_server";
import { sanitizeFrequency } from "@/lib/habit_schedule";
import { isHabitMark, logForMark, markCoins, readMark, type HabitMark } from "@/lib/habit_mark";
import type { HabitType } from "@/lib/types";
import { getUserId, type ActionResult } from "./_shared";

export async function addHabitAction(input: {
  title: string;
  type: HabitType;
  durationMinutes?: number;
  targetCount?: number;
  focusMode?: "strict" | "normal";
  frequency?: Record<string, unknown>;
  timeOfDay?: string;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const title = input.title.trim();
  if (!title) return { error: "empty_title" };

  const config: Record<string, unknown> = {};
  if (input.type === "timer" && input.durationMinutes) {
    config.target_time = Math.max(1, Math.round(input.durationMinutes)) * 60;
    if (input.focusMode) {
      config.focus_mode = input.focusMode;
    }
  } else if (input.type === "counter" && input.targetCount) {
    config.target_count = Math.max(1, Math.round(input.targetCount));
  }

  const { error } = await supabase.from("habits").insert({
    user_id: userId,
    title,
    type: input.type,
    config,
    frequency: sanitizeFrequency(input.frequency),
    time_of_day: input.timeOfDay || "anytime",
  });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export async function updateHabitAction(input: {
  id: string;
  title: string;
  type?: HabitType;
  durationMinutes?: number;
  targetCount?: number;
  focusMode?: "strict" | "normal";
  frequency?: Record<string, unknown>;
  timeOfDay?: string;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const title = input.title.trim();
  if (!title) return { error: "empty_title" };

  const patch: Record<string, unknown> = { title };
  if (input.type != null) {
    // Switching type must rebuild config from scratch so a converted habit
    // (e.g. boolean → timer) never carries stale keys from its old type.
    patch.type = input.type;
    const config: Record<string, unknown> = {};
    if (input.type === "timer" && input.durationMinutes) {
      config.target_time = Math.max(1, Math.round(input.durationMinutes)) * 60;
      if (input.focusMode) {
        config.focus_mode = input.focusMode;
      }
    } else if (input.type === "counter" && input.targetCount) {
      config.target_count = Math.max(1, Math.round(input.targetCount));
    }
    patch.config = config;
  } else {
    if (input.durationMinutes != null) {
      patch.config = { ...((patch.config as Record<string, unknown>) || {}), target_time: Math.max(1, Math.round(input.durationMinutes)) * 60 };
    }
    if (input.focusMode != null) {
      patch.config = { ...((patch.config as Record<string, unknown>) || {}), focus_mode: input.focusMode };
    }
    if (input.targetCount != null) {
      patch.config = { ...((patch.config as Record<string, unknown>) || {}), target_count: Math.max(1, Math.round(input.targetCount)) };
    }
  }
  if (input.frequency != null) {
    patch.frequency = sanitizeFrequency(input.frequency);
  }
  if (input.timeOfDay != null) {
    patch.time_of_day = input.timeOfDay;
  }

  if (input.type != null || input.frequency != null) await checkpointStreak(supabase, userId);

  const { error } = await supabase
    .from("habits")
    .update(patch)
    .eq("id", input.id)
    .eq("user_id", userId);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export async function archiveHabitAction(id: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("habits")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

/**
 * Set a habit's box for one day to empty, ✓ or ✗ (see lib/habit_mark.ts) and bring
 * coins and the streak in line. Takes the wanted state, not "toggle", so repeating
 * or merging taps can't end up in the wrong place.
 */
export async function setHabitMarkAction(input: {
  habitId: string;
  mark: HabitMark;
  date?: string;
  /** Seconds, when a timer finished. */
  value?: number;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isHabitMark(input.mark)) return { error: "invalid_mark" };

  const [{ data: profile, error: profileError }, { data: habit }] = await Promise.all([
    supabase.from("profiles").select("timezone, coins").eq("id", userId).maybeSingle(),
    supabase.from("habits").select("type, config").eq("id", input.habitId).eq("user_id", userId).maybeSingle(),
  ]);
  if (profileError) return { error: profileError.message };
  if (!habit) return { error: "habit_not_found" };
  const type = (habit.type ?? "boolean") as HabitType;

  const today = todayInTimezone(profile?.timezone || "UTC");
  const targetDate = input.date || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate > today) return { error: "invalid_date" };

  const { data: existing, error: readError } = await supabase
    .from("habit_logs")
    .select("is_completed, is_failed, value")
    .eq("habit_id", input.habitId)
    .eq("date", targetDate)
    .maybeSingle();
  if (readError) return { error: readError.message };

  const before = readMark(type, existing);
  if (before === input.mark && input.value === undefined) return {};

  const targetCount = (habit.config as { target_count?: number } | null)?.target_count;
  const { error: logError } = await supabase.from("habit_logs").upsert(
    {
      habit_id: input.habitId,
      user_id: userId,
      date: targetDate,
      ...logForMark(type, input.mark, input.value ?? existing?.value ?? null, targetCount),
    },
    { onConflict: "habit_id,date" }
  );
  if (logError) return { error: logError.message };

  // Only today pays: filling in past days must not be a way to farm coins.
  const delta = targetDate === today ? markCoins(type, input.mark) - markCoins(type, before) : 0;
  if (delta !== 0) {
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ coins: Math.max(0, (profile?.coins ?? 0) + delta), updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (updateError) return { error: updateError.message };
  }

  // Slipping today ends the streak, un-marking it brings the streak back. A slip
  // recorded for a past day is only a record. Other "don't" habits may have slipped
  // today too, so ✓ on this one must not clear their slip.
  const slipChanged = type === "negative" && targetDate === today && (before === "failed") !== (input.mark === "failed");
  await settleStreak(supabase, userId, { slippedToday: slipChanged ? input.mark === "failed" : undefined });

  revalidatePath("/", "layout");
  return {};
}

export async function incrementCounterHabitAction(input: {
  habitId: string;
  incrementAmount: number;
  targetCount: number;
  date?: string;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, coins")
    .eq("id", userId)
    .maybeSingle();

  const timezone = profile?.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const targetDate = input.date || today;

  const { data: existing } = await supabase
    .from("habit_logs")
    .select("id, is_completed, value")
    .eq("habit_id", input.habitId)
    .eq("date", targetDate)
    .maybeSingle();

  if (existing?.is_completed) return {}; // already done

  const currentValue = existing?.value ?? 0;
  const newValue = Math.max(0, currentValue + input.incrementAmount);
  const willComplete = newValue >= input.targetCount;

  const { error: logError } = await supabase.from("habit_logs").upsert(
    {
      habit_id: input.habitId,
      user_id: userId,
      date: targetDate,
      is_completed: willComplete,
      value: newValue,
    },
    { onConflict: "habit_id,date" }
  );
  if (logError) return { error: logError.message };

  if (willComplete && targetDate === today) {
    // Coins only — pet EXP now comes from feeding, not habits.
    const coins = Math.max(0, (profile?.coins ?? 0) + COINS_PER_HABIT);

    await supabase
      .from("profiles")
      .update({ coins, updated_at: new Date().toISOString() })
      .eq("id", userId);
  }
  if (willComplete) {
    await settleStreak(supabase, userId);
  }

  revalidatePath("/", "layout");
  return {};
}

/**
 * Marks of one habit in one calendar month ("YYYY-MM"), for the per-habit month
 * view. Read-only, so no revalidation.
 */
export async function getHabitMonthAction(
  habitId: string,
  month: string
): Promise<{ marks: Record<string, HabitMark>; error?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { marks: {}, error: "unauthorized" };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { marks: {}, error: "invalid_month" };

  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();

  const [{ data: habit, error: habitError }, { data, error }] = await Promise.all([
    supabase.from("habits").select("type").eq("id", habitId).eq("user_id", userId).maybeSingle(),
    supabase
      .from("habit_logs")
      .select("date, is_completed, is_failed, value")
      .eq("user_id", userId)
      .eq("habit_id", habitId)
      .gte("date", `${month}-01`)
      .lte("date", `${month}-${String(lastDay).padStart(2, "0")}`),
  ]);
  const failure = habitError ?? error;
  if (failure) return { marks: {}, error: failure.message };

  const type = (habit?.type ?? "boolean") as HabitType;
  return { marks: Object.fromEntries((data ?? []).map((row) => [row.date as string, readMark(type, row)])) };
}
