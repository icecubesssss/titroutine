import { createClient } from "@/utils/supabase/server";
import { todayInTimezone } from "@/lib/game";
import { characterDisplayName, getCharacter } from "@/lib/characters";
import {
  DEFAULT_HEALTH_GOAL,
  computeHealthStats,
  type ActivityLevel,
  type CalorieLog,
  type Gender,
  type GoalMode,
  type HealthGoal,
  type HealthPageData,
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

  const [{ data: goalRow }, { data: weightRows }] = await Promise.all([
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

  const calorieLogs: CalorieLog[] = [];
  const savedFoods: SavedFood[] = [];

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
