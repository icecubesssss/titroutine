import { createClient } from "@/utils/supabase/server";
import { todayInTimezone } from "@/lib/game";
import {
  characterDisplayName,
  getCharacter,
  type CharacterId,
} from "@/lib/characters";

export type CalorieEntryType = "intake" | "burn";
export type MealType =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "exercise"
  | "other";

export interface HealthGoal {
  dailyCalorieTarget: number;
  targetWeightKg: number | null;
  startWeightKg: number | null;
  heightCm: number | null;
  proteinTargetG: number | null;
  carbsTargetG: number | null;
  fatTargetG: number | null;
}

export interface WeightLog {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  note: string | null;
  coinsAwarded: number;
  createdAt: string;
}

export interface CalorieLog {
  id: string;
  date: string; // YYYY-MM-DD
  entryType: CalorieEntryType;
  mealType: MealType;
  name: string;
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  coinsAwarded: number;
  createdAt: string;
}

export interface DailyCalorieSummary {
  date: string;
  intake: number;
  burn: number;
  net: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  entryCount: number;
}

export interface QuickCaloriePreset {
  id: string;
  emoji: string;
  name: string;
  calories: number;
  entryType: CalorieEntryType;
  mealType: MealType;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
}

export const DEFAULT_HEALTH_GOAL: HealthGoal = {
  dailyCalorieTarget: 2000,
  targetWeightKg: null,
  startWeightKg: null,
  heightCm: null,
  proteinTargetG: null,
  carbsTargetG: null,
  fatTargetG: null,
};

export const QUICK_FOOD_PRESETS: QuickCaloriePreset[] = [
  { id: "pho_bo", emoji: "🍜", name: "Phở bò", calories: 450, entryType: "intake", mealType: "breakfast", proteinG: 26, carbsG: 58, fatG: 12 },
  { id: "banh_mi", emoji: "🥖", name: "Bánh mì thịt", calories: 400, entryType: "intake", mealType: "breakfast", proteinG: 18, carbsG: 48, fatG: 15 },
  { id: "com_tam", emoji: "🍛", name: "Cơm tấm sườn", calories: 650, entryType: "intake", mealType: "lunch", proteinG: 32, carbsG: 78, fatG: 22 },
  { id: "com_van_phong", emoji: "🍱", name: "Cơm trưa văn phòng", calories: 580, entryType: "intake", mealType: "lunch", proteinG: 28, carbsG: 72, fatG: 18 },
  { id: "uc_ga", emoji: "🍗", name: "Ức gà áp chảo (150g)", calories: 250, entryType: "intake", mealType: "dinner", proteinG: 46, carbsG: 0, fatG: 5 },
  { id: "salad", emoji: "🥗", name: "Salad rau trộn", calories: 160, entryType: "intake", mealType: "dinner", proteinG: 6, carbsG: 14, fatG: 9 },
  { id: "trung_luoc", emoji: "🥚", name: "2 trứng luộc", calories: 155, entryType: "intake", mealType: "snack", proteinG: 13, carbsG: 1, fatG: 11 },
  { id: "cafe_sua", emoji: "🧋", name: "Cà phê sữa đá", calories: 180, entryType: "intake", mealType: "snack", proteinG: 4, carbsG: 26, fatG: 6 },
  { id: "sua_chua", emoji: "🥛", name: "Sữa chua ít đường", calories: 100, entryType: "intake", mealType: "snack", proteinG: 5, carbsG: 14, fatG: 3 },
  { id: "chuoi", emoji: "🍌", name: "Chuối (1 quả)", calories: 105, entryType: "intake", mealType: "snack", proteinG: 1, carbsG: 27, fatG: 0 },
];

export const QUICK_EXERCISE_PRESETS: QuickCaloriePreset[] = [
  { id: "walk_30", emoji: "🚶", name: "Đi bộ 30 phút", calories: 140, entryType: "burn", mealType: "exercise" },
  { id: "run_30", emoji: "🏃", name: "Chạy bộ 30 phút", calories: 300, entryType: "burn", mealType: "exercise" },
  { id: "gym_45", emoji: "🏋️", name: "Tập gym 45 phút", calories: 260, entryType: "burn", mealType: "exercise" },
  { id: "cycle_30", emoji: "🚴", name: "Đạp xe 30 phút", calories: 240, entryType: "burn", mealType: "exercise" },
  { id: "yoga_30", emoji: "🧘", name: "Yoga / giãn cơ 30 phút", calories: 110, entryType: "burn", mealType: "exercise" },
  { id: "swim_30", emoji: "🏊", name: "Bơi lội 30 phút", calories: 280, entryType: "burn", mealType: "exercise" },
];

export interface HealthPageData {
  today: string;
  profile: {
    coins: number;
    currentStreak: number;
    characterId: CharacterId;
    characterName: string;
  };
  goal: HealthGoal;
  weightLogs: WeightLog[];
  calorieLogs: CalorieLog[];
  healthStreak: number;
}

export function shiftDateString(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function computeBmi(
  weightKg: number | null,
  heightCm: number | null
): { value: number; category: "underweight" | "normal" | "overweight" | "obese" } | null {
  if (!weightKg || !heightCm || heightCm < 80) return null;
  const hM = heightCm / 100;
  const value = Math.round((weightKg / (hM * hM)) * 10) / 10;
  const category =
    value < 18.5
      ? "underweight"
      : value < 25
      ? "normal"
      : value < 30
      ? "overweight"
      : "obese";
  return { value, category };
}

/**
 * Pure helper to compute health streak, daily summaries, and weight analytics.
 */
export function computeHealthStats(
  weightLogs: WeightLog[],
  calorieLogs: CalorieLog[],
  goal: HealthGoal,
  selectedDate: string,
  today: string
) {
  const activeDates = new Set<string>();
  for (const w of weightLogs) activeDates.add(w.date);
  for (const c of calorieLogs) activeDates.add(c.date);

  let healthStreak = 0;
  let cursor = activeDates.has(today) ? today : shiftDateString(today, -1);
  while (activeDates.has(cursor)) {
    healthStreak += 1;
    cursor = shiftDateString(cursor, -1);
  }

  // Group calorie logs by date
  const caloriesByDate = new Map<string, DailyCalorieSummary>();
  for (const log of calorieLogs) {
    const cur = caloriesByDate.get(log.date) ?? {
      date: log.date,
      intake: 0,
      burn: 0,
      net: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      entryCount: 0,
    };
    if (log.entryType === "burn") {
      cur.burn += log.calories;
    } else {
      cur.intake += log.calories;
      cur.proteinG += log.proteinG ?? 0;
      cur.carbsG += log.carbsG ?? 0;
      cur.fatG += log.fatG ?? 0;
    }
    cur.net = cur.intake - cur.burn;
    cur.entryCount += 1;
    caloriesByDate.set(log.date, cur);
  }

  const selectedDayCalories: DailyCalorieSummary =
    caloriesByDate.get(selectedDate) ?? {
      date: selectedDate,
      intake: 0,
      burn: 0,
      net: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      entryCount: 0,
    };

  // Last 14 days calorie series (oldest -> newest)
  const last14DaysCalories: DailyCalorieSummary[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = shiftDateString(today, -i);
    last14DaysCalories.push(
      caloriesByDate.get(d) ?? {
        date: d,
        intake: 0,
        burn: 0,
        net: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        entryCount: 0,
      }
    );
  }

  // Weight metrics (weightLogs sorted newest first)
  const sortedWeightsDesc = [...weightLogs].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const latestWeight = sortedWeightsDesc[0] ?? null;
  const previousWeight = sortedWeightsDesc[1] ?? null;
  const weightDeltaPrev =
    latestWeight && previousWeight
      ? Math.round((latestWeight.weightKg - previousWeight.weightKg) * 100) / 100
      : null;

  // 7-day rolling average (based on entries within last 7 days from today)
  const sevenDaysAgo = shiftDateString(today, -6);
  const recent7Weights = sortedWeightsDesc.filter((w) => w.date >= sevenDaysAgo);
  const avg7DayWeight =
    recent7Weights.length > 0
      ? Math.round(
          (recent7Weights.reduce((acc, w) => acc + w.weightKg, 0) /
            recent7Weights.length) *
            100
        ) / 100
      : null;

  // Progress toward target weight
  const effectiveStartWeight =
    goal.startWeightKg ??
    (sortedWeightsDesc.length > 0
      ? sortedWeightsDesc[sortedWeightsDesc.length - 1].weightKg
      : null);

  let weightGoalProgressPct: number | null = null;
  if (
    latestWeight &&
    goal.targetWeightKg !== null &&
    effectiveStartWeight !== null &&
    Math.abs(effectiveStartWeight - goal.targetWeightKg) >= 0.1
  ) {
    const totalToChange = effectiveStartWeight - goal.targetWeightKg;
    const changedSoFar = effectiveStartWeight - latestWeight.weightKg;
    weightGoalProgressPct = Math.max(
      0,
      Math.min(100, Math.round((changedSoFar / totalToChange) * 100))
    );
  }

  const bmi = computeBmi(latestWeight?.weightKg ?? null, goal.heightCm);

  return {
    healthStreak,
    selectedDayCalories,
    last14DaysCalories,
    latestWeight,
    previousWeight,
    weightDeltaPrev,
    avg7DayWeight,
    weightGoalProgressPct,
    bmi,
  };
}

export async function getHealthData(): Promise<HealthPageData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, coins, current_streak, character_id, character_name")
    .eq("id", user.id)
    .single();

  const timezone = profile?.timezone || "Asia/Ho_Chi_Minh";
  const today = todayInTimezone(timezone);
  const sixtyDaysAgo = shiftDateString(today, -60);

  const [{ data: goalRow }, { data: weightRows }, { data: calorieRows }] =
    await Promise.all([
      supabase
        .from("health_goals")
        .select(
          "daily_calorie_target, target_weight_kg, start_weight_kg, height_cm, protein_target_g, carbs_target_g, fat_target_g"
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("weight_logs")
        .select("id, date, weight_kg, note, coins_awarded, created_at")
        .eq("user_id", user.id)
        .order("date", { ascending: false })
        .limit(90),
      supabase
        .from("calorie_logs")
        .select(
          "id, date, entry_type, meal_type, name, calories, protein_g, carbs_g, fat_g, coins_awarded, created_at"
        )
        .eq("user_id", user.id)
        .gte("date", sixtyDaysAgo)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

  const goal: HealthGoal = goalRow
    ? {
        dailyCalorieTarget: Number(goalRow.daily_calorie_target) || 2000,
        targetWeightKg:
          goalRow.target_weight_kg !== null ? Number(goalRow.target_weight_kg) : null,
        startWeightKg:
          goalRow.start_weight_kg !== null ? Number(goalRow.start_weight_kg) : null,
        heightCm:
          goalRow.height_cm !== null ? Number(goalRow.height_cm) : null,
        proteinTargetG:
          goalRow.protein_target_g !== null ? Number(goalRow.protein_target_g) : null,
        carbsTargetG:
          goalRow.carbs_target_g !== null ? Number(goalRow.carbs_target_g) : null,
        fatTargetG:
          goalRow.fat_target_g !== null ? Number(goalRow.fat_target_g) : null,
      }
    : DEFAULT_HEALTH_GOAL;

  const weightLogs: WeightLog[] = (weightRows ?? []).map((row) => ({
    id: row.id as string,
    date: row.date as string,
    weightKg: Number(row.weight_kg),
    note: (row.note as string | null) ?? null,
    coinsAwarded: Number(row.coins_awarded) || 0,
    createdAt: row.created_at as string,
  }));

  const calorieLogs: CalorieLog[] = (calorieRows ?? []).map((row) => ({
    id: row.id as string,
    date: row.date as string,
    entryType: row.entry_type === "burn" ? "burn" : "intake",
    mealType: (row.meal_type as MealType) || "other",
    name: (row.name as string) || "",
    calories: Number(row.calories) || 0,
    proteinG: row.protein_g !== null ? Number(row.protein_g) : null,
    carbsG: row.carbs_g !== null ? Number(row.carbs_g) : null,
    fatG: row.fat_g !== null ? Number(row.fat_g) : null,
    coinsAwarded: Number(row.coins_awarded) || 0,
    createdAt: row.created_at as string,
  }));

  const stats = computeHealthStats(weightLogs, calorieLogs, goal, today, today);
  const character = getCharacter(profile?.character_id);

  return {
    today,
    profile: {
      coins: profile?.coins ?? 0,
      currentStreak: profile?.current_streak ?? 0,
      characterId: character.id,
      characterName: characterDisplayName(character.id, profile?.character_name),
    },
    goal,
    weightLogs,
    calorieLogs,
    healthStreak: stats.healthStreak,
  };
}
