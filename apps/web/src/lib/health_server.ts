import { createClient } from "@/utils/supabase/server";
import { todayInTimezone } from "@/lib/game";
import { characterDisplayName, getCharacter } from "@/lib/characters";
import {
  DEFAULT_HEALTH_GOAL,
  computeHealthStats,
  shiftDateString,
  type ActivityLevel,
  type CalorieLog,
  type Gender,
  type GoalMode,
  type HealthGoal,
  type HealthPageData,
  type MealType,
  type SavedFood,
  type WeighInFrequency,
  type WeightLog,
} from "@/lib/health";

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

  const [
    { data: goalRow },
    { data: weightRows },
    calorieRes,
    { data: savedFoodRows },
  ] = await Promise.all([
    supabase
      .from("health_goals")
      .select(
        "daily_calorie_target, target_weight_kg, start_weight_kg, height_cm, protein_target_g, carbs_target_g, fat_target_g, age, gender, activity_level, goal_mode, weigh_in_frequency"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("weight_logs")
      .select("id, date, weight_kg, waist_cm, note, coins_awarded, created_at")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(90),
    supabase
      .from("calorie_logs")
      .select(
        "id, date, entry_type, meal_type, name, calories, protein_g, carbs_g, fat_g, sodium_mg, sugar_g, coins_awarded, created_at"
      )
      .eq("user_id", user.id)
      .gte("date", sixtyDaysAgo)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("saved_foods")
      .select(
        "id, name, emoji, meal_type, calories, protein_g, carbs_g, fat_g, sodium_mg, sugar_g, use_count, created_at"
      )
      .eq("user_id", user.id)
      .order("use_count", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  let calorieRows: Record<string, unknown>[] | null = calorieRes.data as
    | Record<string, unknown>[]
    | null;
  if (calorieRes.error) {
    const fallbackRes = await supabase
      .from("calorie_logs")
      .select(
        "id, date, entry_type, meal_type, name, calories, protein_g, carbs_g, fat_g, coins_awarded, created_at"
      )
      .eq("user_id", user.id)
      .gte("date", sixtyDaysAgo)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);
    calorieRows = fallbackRes.data as Record<string, unknown>[] | null;
  }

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
        age: goalRow.age !== null && goalRow.age !== undefined ? Number(goalRow.age) : null,
        gender:
          goalRow.gender === "male" || goalRow.gender === "female"
            ? (goalRow.gender as Gender)
            : null,
        activityLevel:
          (goalRow.activity_level as ActivityLevel) || "light",
        goalMode: (goalRow.goal_mode as GoalMode) || "maintain",
        weighInFrequency:
          (goalRow.weigh_in_frequency as WeighInFrequency) || "weekly",
      }
    : DEFAULT_HEALTH_GOAL;

  const weightLogs: WeightLog[] = (weightRows ?? []).map((row) => ({
    id: row.id as string,
    date: row.date as string,
    weightKg: Number(row.weight_kg),
    waistCm: row.waist_cm !== null && row.waist_cm !== undefined ? Number(row.waist_cm) : null,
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
    proteinG: row.protein_g !== null && row.protein_g !== undefined ? Number(row.protein_g) : null,
    carbsG: row.carbs_g !== null && row.carbs_g !== undefined ? Number(row.carbs_g) : null,
    fatG: row.fat_g !== null && row.fat_g !== undefined ? Number(row.fat_g) : null,
    sodiumMg: row.sodium_mg !== null && row.sodium_mg !== undefined ? Number(row.sodium_mg) : null,
    sugarG: row.sugar_g !== null && row.sugar_g !== undefined ? Number(row.sugar_g) : null,
    coinsAwarded: Number(row.coins_awarded) || 0,
    createdAt: row.created_at as string,
  }));

  const savedFoods: SavedFood[] = (savedFoodRows ?? []).map((row) => ({
    id: row.id as string,
    name: (row.name as string) || "",
    emoji: (row.emoji as string) || "🍽️",
    mealType: (row.meal_type as MealType) || "other",
    calories: Number(row.calories) || 0,
    proteinG: row.protein_g !== null && row.protein_g !== undefined ? Number(row.protein_g) : null,
    carbsG: row.carbs_g !== null && row.carbs_g !== undefined ? Number(row.carbs_g) : null,
    fatG: row.fat_g !== null && row.fat_g !== undefined ? Number(row.fat_g) : null,
    sodiumMg: row.sodium_mg !== null && row.sodium_mg !== undefined ? Number(row.sodium_mg) : null,
    sugarG: row.sugar_g !== null && row.sugar_g !== undefined ? Number(row.sugar_g) : null,
    useCount: Number(row.use_count) || 1,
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
    savedFoods,
    healthStreak: stats.healthStreak,
  };
}
