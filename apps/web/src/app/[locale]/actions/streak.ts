"use server";

import { revalidatePath } from "next/cache";
import { todayInTimezone } from "@/lib/game";
import { shiftDay } from "@/lib/streak";
import { currentRepair, repairStreak, settleStreak, type StreakSummary } from "@/lib/streak_server";
import { getUserId, type ActionResult } from "./_shared";

/**
 * "Did you do these yesterday?" — ticks the ones that were done but not recorded.
 * Like any past day it earns no coins. Returns what is still left to repair.
 */
export async function recordYesterdayAction(
  habitIds: string[]
): Promise<ActionResult & { repair?: StreakSummary["repair"] }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  if (habitIds.length > 0) {
    const [{ data: profile, error: profileError }, { data: habits, error: habitsError }] = await Promise.all([
      supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
      supabase.from("habits").select("id, type").eq("user_id", userId).in("id", habitIds),
    ]);
    if (profileError || habitsError) return { error: (profileError ?? habitsError)!.message };

    const date = shiftDay(todayInTimezone(profile?.timezone || "UTC"), -1);
    const { error } = await supabase.from("habit_logs").upsert(
      (habits ?? [])
        .filter((h) => h.type !== "negative")
        .map((h) => ({ habit_id: h.id, user_id: userId, date, is_completed: true })),
      { onConflict: "habit_id,date" }
    );
    if (error) return { error: error.message };
    const settled = await settleStreak(supabase, userId);
    if (settled.error) return { error: settled.error };
  }

  const repair = await currentRepair(supabase, userId);
  revalidatePath("/", "layout");
  return { repair };
}

/** Buys back a streak that broke in the last few days. */
export async function repairStreakAction(): Promise<ActionResult & { streak?: number }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const result = await repairStreak(supabase, userId);
  if (!result.error) revalidatePath("/", "layout");
  return result;
}
