"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import {
  COINS_PER_HABIT,
  todayInTimezone,
} from "@/lib/game";
import type {
  ActivityLevel,
  CalorieEntryType,
  Gender,
  GoalMode,
  MealType,
  WeighInFrequency,
} from "@/lib/health";
import { settleStreak } from "@/lib/streak_server";
import { getUserId, type ActionResult } from "./_shared";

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
): Promise<number> {
  // Only reward logs for today (not retroactive historical edits)
  if (logDate !== today) return 0;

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
    return 0;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "coins, affection_level"
    )
    .eq("id", userId)
    .single();

  const coinsAwarded = COINS_PER_HABIT;
  await supabase
    .from("profiles")
    .update({
      coins: (profile?.coins ?? 0) + coinsAwarded,
      affection_level: Math.min(100, (profile?.affection_level ?? 50) + 3),
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  return coinsAwarded;
}

const VALID_ACTIVITY_LEVELS: ActivityLevel[] = [
  "sedentary",
  "light",
  "moderate",
  "active",
];
const VALID_GOAL_MODES: GoalMode[] = ["lose", "maintain", "gain"];
const VALID_WEIGH_IN_FREQUENCIES: WeighInFrequency[] = [
  "weekly",
  "biweekly",
  "monthly",
];

export async function saveHealthGoalAction(input: {
  dailyCalorieTarget: number;
  targetWeightKg?: number | null;
  startWeightKg?: number | null;
  heightCm?: number | null;
  proteinTargetG?: number | null;
  carbsTargetG?: number | null;
  fatTargetG?: number | null;
  age?: number | null;
  gender?: Gender | null;
  activityLevel?: ActivityLevel;
  goalMode?: GoalMode;
  weighInFrequency?: WeighInFrequency;
}): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const dailyCalorieTarget = Math.max(
    800,
    Math.min(8000, Math.round(Number(input.dailyCalorieTarget) || 2000))
  );

  const activityLevel: ActivityLevel =
    input.activityLevel && VALID_ACTIVITY_LEVELS.includes(input.activityLevel)
      ? input.activityLevel
      : "light";
  const goalMode: GoalMode =
    input.goalMode && VALID_GOAL_MODES.includes(input.goalMode)
      ? input.goalMode
      : "maintain";
  const weighInFrequency: WeighInFrequency =
    input.weighInFrequency &&
    VALID_WEIGH_IN_FREQUENCIES.includes(input.weighInFrequency)
      ? input.weighInFrequency
      : "weekly";
  const gender: Gender | null =
    input.gender === "male" || input.gender === "female" ? input.gender : null;

  const payload = {
    user_id: userId,
    daily_calorie_target: dailyCalorieTarget,
    target_weight_kg: clampNullableNumber(input.targetWeightKg, 20, 350, 2),
    start_weight_kg: clampNullableNumber(input.startWeightKg, 20, 350, 2),
    height_cm: clampNullableNumber(input.heightCm, 80, 250, 1),
    protein_target_g: clampNullableNumber(input.proteinTargetG, 0, 500, 0),
    carbs_target_g: clampNullableNumber(input.carbsTargetG, 0, 1000, 0),
    fat_target_g: clampNullableNumber(input.fatTargetG, 0, 300, 0),
    age: clampNullableNumber(input.age, 10, 120, 0),
    gender,
    activity_level: activityLevel,
    goal_mode: goalMode,
    weigh_in_frequency: weighInFrequency,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("health_goals")
    .upsert(payload, { onConflict: "user_id" });

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export async function saveHeightAction(
  heightCm: number
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const clamped = clampNullableNumber(heightCm, 80, 250, 1);
  if (clamped === null) {
    const t = await getTranslations("Health");
    return { error: t("errorHeightRange") };
  }

  const { data: existing } = await supabase
    .from("health_goals")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("health_goals")
      .update({
        height_cm: clamped,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("health_goals").insert({
      user_id: userId,
      height_cm: clamped,
      updated_at: new Date().toISOString(),
    });
    if (error) return { error: error.message };
  }

  revalidatePath("/", "layout");
  return {};
}

export interface LogWeightResult extends ActionResult {
  coinsAwarded?: number;
  logId?: string;
}

export async function logWeightAction(input: {
  weightKg: number;
  waistCm?: number | null;
  date?: string;
  note?: string | null;
}): Promise<LogWeightResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const weightKg = Math.round(Number(input.weightKg) * 100) / 100;
  if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 350) {
    const t = await getTranslations("Health");
    return { error: t("errorWeightRange") };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  const today = todayInTimezone(profile?.timezone || "Asia/Ho_Chi_Minh");
  const date = sanitizeDate(input.date, today);
  const note = input.note ? input.note.trim().slice(0, 200) : null;
  const waistCm = clampNullableNumber(input.waistCm, 30, 250, 1);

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
    coinsAwarded = await grantDailyHealthRewardIfEligible(
      supabase,
      userId,
      today,
      date
    );
    storedCoins = coinsAwarded;
  }

  const { data: upserted, error } = await supabase
    .from("weight_logs")
    .upsert(
      {
        user_id: userId,
        date,
        weight_kg: weightKg,
        waist_cm: waistCm,
        note,
        coins_awarded: storedCoins,
      },
      { onConflict: "user_id,date" }
    )
    .select("id")
    .single();

  if (error) return { error: error.message };
  if (coinsAwarded > 0) await settleStreak(supabase, userId);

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
  await settleStreak(supabase, userId);

  revalidatePath("/", "layout");
  return {};
}

