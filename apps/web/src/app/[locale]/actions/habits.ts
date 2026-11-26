"use server";

import { revalidatePath } from "next/cache";
import {
  COINS_PER_HABIT,
  nextStreak,
  ratchetStage,
  todayInTimezone,
  evaluateFreezeMilestones,
} from "@/lib/game";
import { ENERGY_PER_HABIT } from "@/lib/cleaning";
import { sanitizeFrequency } from "@/lib/habit_schedule";
import type { HabitType } from "@/lib/types";
import { getUserId, reconcileMemories, type ActionResult } from "./_shared";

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
 * Toggle today's completion for a habit and reconcile all derived gamification
 * state: coins, EXP, pet stage and the daily streak.
 */
export async function toggleHabitAction(input: {
  habitId: string;
  value?: number;
  date?: string;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  // Profile and habit type are independent reads — was previously two separate
  // sequential round-trips (plus a third for the log below) on the app's most
  // frequently invoked action.
  const [{ data: profile, error: profileError }, { data: habitData }] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone, coins, total_exp, current_streak, last_active_date, streak_freezes, last_checkin_date, pet_stage, adventure_energy, adventure_status, cleaning_energy, preferences")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("habits").select("type").eq("id", input.habitId).single(),
  ]);
  if (profileError) return { error: profileError.message };
  const isNegative = habitData?.type === "negative";

  const timezone = profile?.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const targetDate = input.date || today;

  // Current state of targetDate's log for this habit.
  const { data: existing } = await supabase
    .from("habit_logs")
    .select("id, is_completed")
    .eq("habit_id", input.habitId)
    .eq("date", targetDate)
    .maybeSingle();

  const willComplete = !existing?.is_completed;

  // Upsert today's log (UNIQUE(habit_id, date) makes this idempotent).
  const { error: logError } = await supabase.from("habit_logs").upsert(
    {
      habit_id: input.habitId,
      user_id: userId,
      date: targetDate,
      is_completed: willComplete,
      value: willComplete ? input.value ?? null : null,
    },
    { onConflict: "habit_id,date" }
  );
  if (logError) return { error: logError.message };

  // Reconcile profile economy + streak. Habits award COINS ONLY now — pet growth
  // EXP comes from feeding, not tasks. Coins are also only granted/removed for
  // *today's* completions, never backfilled past days (prevents coin farming by
  // toggling historical dates — those still log/display, just don't pay out).
  const sign = isNegative ? -1 : 1;
  const delta = (willComplete ? 1 : -1) * sign;
  const coins =
    targetDate === today
      ? Math.max(0, (profile?.coins ?? 0) + delta * COINS_PER_HABIT)
      : (profile?.coins ?? 0);

  // Streak only advances on the first completion of a new day; the pet stage is
  // derived from the streak so the stored value always matches what's shown.
  let newStreak = profile?.current_streak ?? 0;
  let remainingFreezes = profile?.streak_freezes ?? 0;
  let newPrefs: Record<string, unknown> | null = null;

  if (targetDate === today) {
    if (willComplete && !isNegative) {
      const streakResult = nextStreak(
        profile?.current_streak ?? 0,
        profile?.last_active_date ?? null,
        today,
        profile?.streak_freezes ?? 0
      );
      newStreak = streakResult.newStreak;
      remainingFreezes -= streakResult.freezesUsed;

      // Reward +1 streak freeze when hitting milestones (e.g. 3, 7, 14, 30, 60, 100...)
      const prefs = (profile?.preferences as Record<string, unknown>) || {};
      const claimedMilestones = (prefs.claimed_freeze_milestones as number[]) || [];
      const freezeReward = evaluateFreezeMilestones(newStreak, claimedMilestones);
      if (freezeReward.freezesGranted > 0) {
        remainingFreezes += freezeReward.freezesGranted;
        newPrefs = {
          ...prefs,
          claimed_freeze_milestones: [...claimedMilestones, ...freezeReward.newlyClaimed],
        };
      }
    } else if (willComplete && isNegative) {
      // Violated negative habit -> Reset streak
      newStreak = 0;
    }
  }

  // Tích lũy năng lượng thám hiểm: Mỗi habit thường hoàn thành +10 (tối đa 30) khi pet đang ở nhà
  let adventureEnergy = profile?.adventure_energy ?? 0;
  if (targetDate === today && !isNegative) {
    if (willComplete && profile?.adventure_status === "idle") {
      adventureEnergy = Math.min(30, adventureEnergy + 10);
    } else if (!willComplete && profile?.adventure_status === "idle") {
      adventureEnergy = Math.max(0, adventureEnergy - 10);
    }
  }

  // Năng lượng dọn dẹp (Habit-Rabbit style): chỉ hôm nay, habit thường; bỏ tick
  // thì rút lại để không farm bằng cách tick/bỏ tick liên tục.
  let cleaningEnergy = profile?.cleaning_energy ?? 0;
  if (targetDate === today && !isNegative) {
    cleaningEnergy = Math.max(0, cleaningEnergy + (willComplete ? ENERGY_PER_HABIT : -ENERGY_PER_HABIT));
  }

  const patch: Record<string, unknown> = {
    coins,
    adventure_energy: adventureEnergy,
    cleaning_energy: cleaningEnergy,
    // Evolution never reverses: a broken streak keeps the stage already reached.
    pet_stage: targetDate === today ? ratchetStage(profile?.pet_stage, newStreak) : profile?.pet_stage,
    updated_at: new Date().toISOString(),
  };

  if (newPrefs) {
    patch.preferences = newPrefs;
  }

  if (willComplete && targetDate === today) {
    patch.current_streak = newStreak;
    if (!isNegative) {
      patch.last_active_date = today;
      patch.streak_freezes = remainingFreezes;
    }
  } else if (targetDate < today && willComplete && !isNegative) {
    // Recalculate streak if backfill bridges previous missed days
    const { data: logsData } = await supabase
      .from("habit_logs")
      .select("date")
      .eq("user_id", userId)
      .eq("is_completed", true)
      .order("date", { ascending: false });

    if (logsData && logsData.length > 0) {
      const dates = Array.from(new Set(logsData.map((l) => l.date))).sort().reverse();
      let streakCount = 0;
      let checkDate = dates.includes(today) ? today : new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
      for (const d of dates) {
        if (d === checkDate) {
          streakCount++;
          checkDate = new Date(Date.parse(`${checkDate}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
        } else if (d < checkDate) {
          break;
        }
      }
      if (streakCount > newStreak) {
        newStreak = streakCount;
        patch.current_streak = newStreak;
        patch.pet_stage = ratchetStage(profile?.pet_stage, newStreak);
        patch.last_active_date = today;
      }
    }
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", userId);
  if (updateError) return { error: updateError.message };

  if (willComplete) await reconcileMemories(supabase, userId, newStreak);

  revalidatePath("/", "layout");
  return {};
}

/**
 * Toggle the "failed" mark on a habit for a day. Purely a record: no coins,
 * energy or streak change (not completing already earns nothing). A completed
 * day can't be failed — undo the completion first. Counter progress (`value`)
 * is left untouched so un-failing restores it.
 */
export async function failHabitAction(input: {
  habitId: string;
  date?: string;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  const targetDate = input.date || todayInTimezone(profile?.timezone || "UTC");

  const { data: existing, error: readError } = await supabase
    .from("habit_logs")
    .select("id, is_completed, is_failed")
    .eq("habit_id", input.habitId)
    .eq("date", targetDate)
    .maybeSingle();
  if (readError) return { error: readError.message };
  if (existing?.is_completed) return { error: "already_completed" };

  const { error: logError } = await supabase.from("habit_logs").upsert(
    {
      habit_id: input.habitId,
      user_id: userId,
      date: targetDate,
      is_completed: false,
      is_failed: !existing?.is_failed,
    },
    { onConflict: "habit_id,date" }
  );
  if (logError) return { error: logError.message };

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
    .select("timezone, coins, total_exp, current_streak, last_active_date, streak_freezes, pet_stage, adventure_energy, adventure_status, cleaning_energy, preferences")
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

    const streakResult = nextStreak(
      profile?.current_streak ?? 0,
      profile?.last_active_date ?? null,
      today,
      profile?.streak_freezes ?? 0
    );

    let updatedFreezes = profile?.streak_freezes ? profile.streak_freezes - streakResult.freezesUsed : 0;
    const prefs = (profile?.preferences as Record<string, unknown>) || {};
    const claimedMilestones = (prefs.claimed_freeze_milestones as number[]) || [];
    const freezeReward = evaluateFreezeMilestones(streakResult.newStreak, claimedMilestones);
    if (freezeReward.freezesGranted > 0) {
      updatedFreezes += freezeReward.freezesGranted;
    }

    let adventureEnergy = profile?.adventure_energy ?? 0;
    if (profile?.adventure_status === "idle") {
      adventureEnergy = Math.min(30, adventureEnergy + 10);
    }

    const updatePayload: Record<string, unknown> = {
      coins,
      current_streak: streakResult.newStreak,
      streak_freezes: updatedFreezes,
      pet_stage: ratchetStage(profile?.pet_stage, streakResult.newStreak),
      last_active_date: today,
      adventure_energy: adventureEnergy,
      cleaning_energy: (profile?.cleaning_energy ?? 0) + ENERGY_PER_HABIT,
      updated_at: new Date().toISOString(),
    };

    if (freezeReward.freezesGranted > 0) {
      updatePayload.preferences = {
        ...prefs,
        claimed_freeze_milestones: [...claimedMilestones, ...freezeReward.newlyClaimed],
      };
    }

    await supabase.from("profiles").update(updatePayload).eq("id", userId);

    await reconcileMemories(supabase, userId, streakResult.newStreak);
  }

  revalidatePath("/", "layout");
  return {};
}

/**
 * Completed / failed dates of one habit in one calendar month ("YYYY-MM"), for
 * the per-habit month view. Read-only, so no revalidation.
 */
export async function getHabitMonthAction(
  habitId: string,
  month: string
): Promise<{ completed: string[]; failed: string[]; error?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { completed: [], failed: [], error: "unauthorized" };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { completed: [], failed: [], error: "invalid_month" };

  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();

  const { data, error } = await supabase
    .from("habit_logs")
    // "*" so this keeps working on a DB without migration 14 (is_failed).
    .select("*")
    .eq("user_id", userId)
    .eq("habit_id", habitId)
    .gte("date", `${month}-01`)
    .lte("date", `${month}-${String(lastDay).padStart(2, "0")}`);
  if (error) return { completed: [], failed: [], error: error.message };

  const rows = (data ?? []) as { date: string; is_completed: boolean | null; is_failed?: boolean | null }[];
  return {
    completed: rows.filter((r) => r.is_completed).map((r) => r.date),
    failed: rows.filter((r) => r.is_failed && !r.is_completed).map((r) => r.date),
  };
}
