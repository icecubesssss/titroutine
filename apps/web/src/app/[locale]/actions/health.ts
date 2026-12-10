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
import type { CalorieEntryType, MealType } from "@/lib/health";
import { getUserId, reconcileMemories, type ActionResult } from "./_shared";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_MEAL_TYPES: MealType[] = [
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "exercise",
  "other",
];

function sanitizeDate(raw: string | undefined, fallbackToday: string): string {
  if (raw && ISO_DATE_RE.test(raw)) return raw;
  return fallbackToday;
}

function clampNullableNumber(
  val: number | null | undefined,
  min: number,
  max: number,
  decimals = 1
): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const num = Number(val);
  if (num < min || num > max) return null;
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

async function grantDailyHealthRewardIfEligible(
  supabase: Awaited<ReturnType<typeof getUserId>>["supabase"],
  userId: string,
  today: string,
  logDate: string
): Promise<{ coinsAwarded: number; newStreak?: number }> {
  // Only reward logs for today (not retroactive historical edits)
  if (logDate !== today) return { coinsAwarded: 0 };

  const [{ count: weightRewarded }, { count: calorieRewarded }] =
    await Promise.all([
      supabase
        .from("weight_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("date", today)
        .gt("coins_awarded", 0),
      supabase
        .from("calorie_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("date", today)
        .gt("coins_awarded", 0),
    ]);

  if ((weightRewarded ?? 0) + (calorieRewarded ?? 0) > 0) {
    return { coinsAwarded: 0 };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "coins, current_streak, last_active_date, pet_stage, streak_freezes, affection_level, adventure_energy, adventure_status, cleaning_energy, preferences"
    )
    .eq("id", userId)
    .single();

  const coinsAwarded = COINS_PER_HABIT;
  const streakResult = nextStreak(
    profile?.current_streak ?? 0,
    profile?.last_active_date ?? null,
    today,
    profile?.streak_freezes ?? 0
  );
  const newStreak = streakResult.newStreak;
  let remainingFreezes = Math.max(
    0,
    (profile?.streak_freezes ?? 0) - streakResult.freezesUsed
  );

  const prefs = (profile?.preferences as Record<string, unknown>) || {};
  const claimedMilestones =
    (prefs.claimed_freeze_milestones as number[]) || [];
  const freezeReward = evaluateFreezeMilestones(newStreak, claimedMilestones);
  let newPrefs: Record<string, unknown> | null = null;
  if (freezeReward.freezesGranted > 0) {
    remainingFreezes += freezeReward.freezesGranted;
    newPrefs = {
      ...prefs,
      claimed_freeze_milestones: [
        ...claimedMilestones,
        ...freezeReward.newlyClaimed,
      ],
    };
  }

  const patch: Record<string, unknown> = {
    coins: (profile?.coins ?? 0) + coinsAwarded,
    current_streak: newStreak,
    last_active_date: today,
    streak_freezes: remainingFreezes,
    pet_stage: ratchetStage(profile?.pet_stage, newStreak),
    affection_level: Math.min(100, (profile?.affection_level ?? 50) + 3),
    cleaning_energy: (profile?.cleaning_energy ?? 0) + ENERGY_PER_HABIT,
    updated_at: new Date().toISOString(),
  };

  if (profile?.adventure_status === "idle") {
    patch.adventure_energy = Math.min(30, (profile?.adventure_energy ?? 0) + 10);
  }
  if (newPrefs) {
    patch.preferences = newPrefs;
  }

  await supabase.from("profiles").update(patch).eq("id", userId);
  await reconcileMemories(supabase, userId, newStreak);

  return { coinsAwarded, newStreak };
}

export async function saveHealthGoalAction(input: {
  dailyCalorieTarget: number;
  targetWeightKg?: number | null;
  startWeightKg?: number | null;
  heightCm?: number | null;
  proteinTargetG?: number | null;
  carbsTargetG?: number | null;
  fatTargetG?: number | null;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const dailyCalorieTarget = Math.max(
    800,
    Math.min(8000, Math.round(Number(input.dailyCalorieTarget) || 2000))
  );

  const payload = {
    user_id: userId,
    daily_calorie_target: dailyCalorieTarget,
    target_weight_kg: clampNullableNumber(input.targetWeightKg, 20, 350, 2),
    start_weight_kg: clampNullableNumber(input.startWeightKg, 20, 350, 2),
    height_cm: clampNullableNumber(input.heightCm, 80, 250, 1),
    protein_target_g: clampNullableNumber(input.proteinTargetG, 0, 500, 0),
    carbs_target_g: clampNullableNumber(input.carbsTargetG, 0, 1000, 0),
    fat_target_g: clampNullableNumber(input.fatTargetG, 0, 300, 0),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("health_goals")
    .upsert(payload, { onConflict: "user_id" });

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export interface LogWeightResult extends ActionResult {
  coinsAwarded?: number;
  logId?: string;
}

export async function logWeightAction(input: {
  weightKg: number;
  date?: string;
  note?: string | null;
}): Promise<LogWeightResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const weightKg = Math.round(Number(input.weightKg) * 100) / 100;
  if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 350) {
    return { error: "Cân nặng phải nằm trong khoảng 20–350 kg." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  const today = todayInTimezone(profile?.timezone || "Asia/Ho_Chi_Minh");
  const date = sanitizeDate(input.date, today);
  const note = input.note ? input.note.trim().slice(0, 200) : null;

  // Check if a weight log already exists for this date so we preserve its coins_awarded
  const { data: existing } = await supabase
    .from("weight_logs")
    .select("id, coins_awarded")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();

  let coinsAwarded = 0;
  let storedCoins = existing?.coins_awarded ?? 0;

  if (!existing) {
    const reward = await grantDailyHealthRewardIfEligible(
      supabase,
      userId,
      today,
      date
    );
    coinsAwarded = reward.coinsAwarded;
    storedCoins = coinsAwarded;
  }

  const { data: upserted, error } = await supabase
    .from("weight_logs")
    .upsert(
      {
        user_id: userId,
        date,
        weight_kg: weightKg,
        note,
        coins_awarded: storedCoins,
      },
      { onConflict: "user_id,date" }
    )
    .select("id")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {
    coinsAwarded,
    logId: upserted?.id as string | undefined,
  };
}

export async function deleteWeightLogAction(
  logId: string
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("weight_logs")
    .delete()
    .eq("id", logId)
    .eq("user_id", userId);

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export interface AddCalorieLogResult extends ActionResult {
  coinsAwarded?: number;
  logId?: string;
}

export async function addCalorieLogAction(input: {
  name: string;
  calories: number;
  entryType: CalorieEntryType;
  mealType: MealType;
  date?: string;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
}): Promise<AddCalorieLogResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const name = (input.name || "").trim().slice(0, 120);
  if (!name) return { error: "Vui lòng nhập tên món ăn hoặc hoạt động." };

  const calories = Math.round(Number(input.calories));
  if (!Number.isFinite(calories) || calories <= 0 || calories > 10000) {
    return { error: "Số calories phải từ 1 đến 10.000 kcal." };
  }

  const entryType: CalorieEntryType =
    input.entryType === "burn" ? "burn" : "intake";
  const mealType: MealType =
    entryType === "burn"
      ? "exercise"
      : VALID_MEAL_TYPES.includes(input.mealType)
      ? input.mealType
      : "other";

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  const today = todayInTimezone(profile?.timezone || "Asia/Ho_Chi_Minh");
  const date = sanitizeDate(input.date, today);

  const reward = await grantDailyHealthRewardIfEligible(
    supabase,
    userId,
    today,
    date
  );

  const { data: inserted, error } = await supabase
    .from("calorie_logs")
    .insert({
      user_id: userId,
      date,
      entry_type: entryType,
      meal_type: mealType,
      name,
      calories,
      protein_g:
        entryType === "intake"
          ? clampNullableNumber(input.proteinG, 0, 500, 1)
          : null,
      carbs_g:
        entryType === "intake"
          ? clampNullableNumber(input.carbsG, 0, 1000, 1)
          : null,
      fat_g:
        entryType === "intake"
          ? clampNullableNumber(input.fatG, 0, 300, 1)
          : null,
      coins_awarded: reward.coinsAwarded,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {
    coinsAwarded: reward.coinsAwarded,
    logId: inserted?.id as string | undefined,
  };
}

export async function deleteCalorieLogAction(
  logId: string
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("calorie_logs")
    .delete()
    .eq("id", logId)
    .eq("user_id", userId);

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}
