"use server";

import { revalidatePath } from "next/cache";
import {
  COINS_PER_HABIT,
  todayInTimezone,
} from "@/lib/game";
import { settleStreak } from "@/lib/streak_server";
import { getUserId, type ActionResult } from "./_shared";

const MAX_DAILY_REWARDED_SESSIONS = 2;
const MIN_REWARD_DURATION_SECONDS = 60;

export interface CompleteMeditationResult extends ActionResult {
  coinsAwarded?: number;
  newStreak?: number;
  sessionId?: string;
}

/**
 * Record a completed meditation session.
 * Acts as a first-class daily habit replacement: sessions >= 60s advance the
 * user's main streak (on first completion of the day), award coins (capped to
 * 2 rewarded sessions/day to prevent farming), and boost companion affection.
 */
export async function completeMeditationSessionAction(input: {
  durationSeconds: number;
  mode: "timed" | "open";
  bellSound: string;
  moodAfter?: string | null;
  note?: string | null;
}): Promise<CompleteMeditationResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const durationSeconds = Math.max(10, Math.min(4 * 3600, Math.round(input.durationSeconds)));
  const mode = input.mode === "open" ? "open" : "timed";
  const bellSound = (input.bellSound || "singing_bowl").slice(0, 32);
  const moodAfter = input.moodAfter ? input.moodAfter.trim().slice(0, 32) : null;
  const note = input.note ? input.note.trim().slice(0, 280) : null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "timezone, coins, current_streak, affection_level"
    )
    .eq("id", userId)
    .single();

  const timezone = profile?.timezone || "Asia/Ho_Chi_Minh";
  const today = todayInTimezone(timezone);

  // Count how many sessions already received coin rewards today.
  const { count: rewardedToday } = await supabase
    .from("meditation_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("date", today)
    .gt("coins_awarded", 0);

  const eligibleForReward =
    durationSeconds >= MIN_REWARD_DURATION_SECONDS &&
    (rewardedToday ?? 0) < MAX_DAILY_REWARDED_SESSIONS;

  // Slightly higher reward for longer sits (>= 15 min) while staying balanced with habits.
  const coinsAwarded = eligibleForReward
    ? durationSeconds >= 15 * 60
      ? COINS_PER_HABIT + 5
      : COINS_PER_HABIT
    : 0;

  const { data: inserted, error: insertError } = await supabase
    .from("meditation_sessions")
    .insert({
      user_id: userId,
      date: today,
      duration_seconds: durationSeconds,
      mode,
      bell_sound: bellSound,
      mood_after: moodAfter,
      note,
      coins_awarded: coinsAwarded,
    })
    .select("id")
    .single();

  if (insertError) return { error: insertError.message };

  let newStreak = profile?.current_streak ?? 0;

  if (eligibleForReward) {
    await supabase
      .from("profiles")
      .update({
        coins: (profile?.coins ?? 0) + coinsAwarded,
        affection_level: Math.min(100, (profile?.affection_level ?? 50) + 5),
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
    newStreak = (await settleStreak(supabase, userId)).streak ?? newStreak;
  }

  revalidatePath("/", "layout");
  return {
    coinsAwarded,
    newStreak,
    sessionId: inserted?.id as string | undefined,
  };
}

export async function deleteMeditationSessionAction(
  sessionId: string
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("meditation_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("user_id", userId);

  if (error) return { error: error.message };
  await settleStreak(supabase, userId);

  revalidatePath("/", "layout");
  return {};
}
