import type { CharacterId } from "@/lib/characters";

export type CalorieEntryType = "intake" | "burn";
export type MealType =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "exercise"
  | "other";
export type Gender = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active";
export type GoalMode = "lose" | "maintain" | "gain";
export type WeighInFrequency = "weekly" | "biweekly" | "monthly";

export interface HealthGoal {
  dailyCalorieTarget: number;
  targetWeightKg: number | null;
  startWeightKg: number | null;
  heightCm: number | null;
  proteinTargetG: number | null;
  carbsTargetG: number | null;
  fatTargetG: number | null;
  age: number | null;
  gender: Gender | null;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
  weighInFrequency: WeighInFrequency;
}

export interface WeightLog {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  waistCm: number | null;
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
  sodiumMg: number | null;
  sugarG: number | null;
  coinsAwarded: number;
  createdAt: string;
}

export interface SavedFood {
  id: string;
  name: string;
  emoji: string;
  mealType: MealType;
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  sodiumMg: number | null;
  sugarG: number | null;
  useCount: number;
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
  sodiumMg: number;
  sugarG: number;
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
  sodiumMg?: number;
  sugarG?: number;
}

/** WHO daily recommendations for adults (sodium < 2000mg, free sugars ideal < 25g, max < 50g). */
export const WHO_SODIUM_LIMIT_MG = 2000;
export const WHO_SUGAR_IDEAL_G = 25;
export const WHO_SUGAR_MAX_G = 50;

export const DEFAULT_HEALTH_GOAL: HealthGoal = {
  dailyCalorieTarget: 2000,
  targetWeightKg: null,
  startWeightKg: null,
  heightCm: null,
  proteinTargetG: null,
  carbsTargetG: null,
  fatTargetG: null,
  age: null,
  gender: null,
  activityLevel: "light",
  goalMode: "maintain",
  weighInFrequency: "weekly",
};

export const QUICK_FOOD_PRESETS: QuickCaloriePreset[] = [
  // Bữa sáng & món nước
  { id: "pho_bo", emoji: "🍜", name: "Phở bò tái chín", calories: 450, entryType: "intake", mealType: "breakfast", proteinG: 26, carbsG: 58, fatG: 12, sodiumMg: 1450, sugarG: 4 },
  { id: "pho_ga", emoji: "🍜", name: "Phở gà ta", calories: 410, entryType: "intake", mealType: "breakfast", proteinG: 28, carbsG: 54, fatG: 9, sodiumMg: 1300, sugarG: 3 },
  { id: "bun_bo_hue", emoji: "🍲", name: "Bún bò Huế", calories: 520, entryType: "intake", mealType: "breakfast", proteinG: 27, carbsG: 62, fatG: 18, sodiumMg: 1650, sugarG: 5 },
  { id: "bun_rieu", emoji: "🦀", name: "Bún riêu cua", calories: 430, entryType: "intake", mealType: "breakfast", proteinG: 22, carbsG: 56, fatG: 12, sodiumMg: 1380, sugarG: 4 },
  { id: "bun_cha", emoji: "🥢", name: "Bún chả Hà Nội", calories: 550, entryType: "intake", mealType: "lunch", proteinG: 26, carbsG: 64, fatG: 20, sodiumMg: 1350, sugarG: 14 },
  { id: "bun_thit_nuong", emoji: "🥗", name: "Bún thịt nướng", calories: 490, entryType: "intake", mealType: "lunch", proteinG: 24, carbsG: 60, fatG: 16, sodiumMg: 1100, sugarG: 11 },
  { id: "hu_tieu", emoji: "🍜", name: "Hủ tiếu Nam Vang", calories: 440, entryType: "intake", mealType: "breakfast", proteinG: 22, carbsG: 58, fatG: 12, sodiumMg: 1420, sugarG: 5 },
  { id: "mien_ga", emoji: "🍲", name: "Miến gà", calories: 360, entryType: "intake", mealType: "breakfast", proteinG: 24, carbsG: 46, fatG: 8, sodiumMg: 1150, sugarG: 2 },
  { id: "banh_mi", emoji: "🥖", name: "Bánh mì thịt chả", calories: 420, entryType: "intake", mealType: "breakfast", proteinG: 18, carbsG: 48, fatG: 16, sodiumMg: 890, sugarG: 5 },
  { id: "banh_mi_trung", emoji: "🍳", name: "Bánh mì 2 trứng ốp la", calories: 380, entryType: "intake", mealType: "breakfast", proteinG: 17, carbsG: 44, fatG: 14, sodiumMg: 680, sugarG: 4 },
  { id: "xoi_xeo", emoji: "🍙", name: "Xôi xéo chả (1 gói)", calories: 480, entryType: "intake", mealType: "breakfast", proteinG: 14, carbsG: 72, fatG: 14, sodiumMg: 540, sugarG: 3 },
  { id: "banh_cuon", emoji: "🥟", name: "Bánh cuốn chả lụa", calories: 390, entryType: "intake", mealType: "breakfast", proteinG: 16, carbsG: 52, fatG: 12, sodiumMg: 920, sugarG: 5 },
  { id: "chao_thit", emoji: "🥣", name: "Cháo thịt bằm", calories: 280, entryType: "intake", mealType: "breakfast", proteinG: 14, carbsG: 40, fatG: 6, sodiumMg: 780, sugarG: 1 },
  // Cơm & bữa chính
  { id: "com_tam", emoji: "🍛", name: "Cơm tấm sườn bì chả", calories: 680, entryType: "intake", mealType: "lunch", proteinG: 34, carbsG: 78, fatG: 24, sodiumMg: 1180, sugarG: 10 },
  { id: "com_tam_suon", emoji: "🍖", name: "Cơm tấm sườn nướng", calories: 560, entryType: "intake", mealType: "lunch", proteinG: 29, carbsG: 72, fatG: 16, sodiumMg: 960, sugarG: 9 },
  { id: "com_van_phong", emoji: "🍱", name: "Cơm trưa văn phòng", calories: 580, entryType: "intake", mealType: "lunch", proteinG: 28, carbsG: 72, fatG: 18, sodiumMg: 1050, sugarG: 5 },
  { id: "com_ga_xoi_mo", emoji: "🍗", name: "Cơm gà xối mỡ", calories: 670, entryType: "intake", mealType: "lunch", proteinG: 30, carbsG: 74, fatG: 27, sodiumMg: 1120, sugarG: 6 },
  { id: "com_rang_dua_bo", emoji: "🥘", name: "Cơm rang dưa bò", calories: 620, entryType: "intake", mealType: "lunch", proteinG: 26, carbsG: 75, fatG: 22, sodiumMg: 1250, sugarG: 4 },
  { id: "com_trang_1_chen", emoji: "🍚", name: "Cơm trắng (1 chén vừa)", calories: 200, entryType: "intake", mealType: "lunch", proteinG: 4, carbsG: 44, fatG: 0.5, sodiumMg: 5, sugarG: 0 },
  { id: "thit_kho_trung", emoji: "🥚", name: "Thịt kho trứng (1 phần)", calories: 340, entryType: "intake", mealType: "dinner", proteinG: 22, carbsG: 8, fatG: 24, sodiumMg: 920, sugarG: 8 },
  { id: "ca_kho_to", emoji: "🐟", name: "Cá kho tộ (1 khúc)", calories: 260, entryType: "intake", mealType: "dinner", proteinG: 24, carbsG: 7, fatG: 14, sodiumMg: 880, sugarG: 6 },
  { id: "canh_chua_ca", emoji: "🍲", name: "Canh chua cá lóc (1 tô)", calories: 190, entryType: "intake", mealType: "dinner", proteinG: 18, carbsG: 14, fatG: 6, sodiumMg: 780, sugarG: 6 },
  { id: "rau_muong_xao", emoji: "🥬", name: "Rau muống xào tỏi", calories: 120, entryType: "intake", mealType: "dinner", proteinG: 3, carbsG: 7, fatG: 9, sodiumMg: 460, sugarG: 1 },
  { id: "uc_ga", emoji: "🍗", name: "Ức gà áp chảo (150g)", calories: 250, entryType: "intake", mealType: "dinner", proteinG: 46, carbsG: 0, fatG: 5, sodiumMg: 320, sugarG: 0 },
  { id: "salad", emoji: "🥗", name: "Salad rau trộn dầu giấm", calories: 160, entryType: "intake", mealType: "dinner", proteinG: 6, carbsG: 14, fatG: 9, sodiumMg: 290, sugarG: 4 },
  { id: "goi_cuon", emoji: "🌯", name: "Gỏi cuốn tôm thịt (2 cuốn)", calories: 210, entryType: "intake", mealType: "snack", proteinG: 13, carbsG: 26, fatG: 5, sodiumMg: 520, sugarG: 5 },
  // Ăn nhẹ & Đồ uống
  { id: "trung_luoc", emoji: "🥚", name: "2 trứng gà luộc", calories: 155, entryType: "intake", mealType: "snack", proteinG: 13, carbsG: 1, fatG: 11, sodiumMg: 140, sugarG: 0.5 },
  { id: "khoai_lang", emoji: "🍠", name: "Khoai lang luộc (150g)", calories: 135, entryType: "intake", mealType: "snack", proteinG: 2, carbsG: 31, fatG: 0, sodiumMg: 45, sugarG: 6 },
  { id: "cafe_sua", emoji: "🧋", name: "Cà phê sữa đá", calories: 180, entryType: "intake", mealType: "snack", proteinG: 4, carbsG: 26, fatG: 6, sodiumMg: 55, sugarG: 22 },
  { id: "cafe_den", emoji: "☕", name: "Cà phê đen không đường", calories: 10, entryType: "intake", mealType: "snack", proteinG: 0, carbsG: 2, fatG: 0, sodiumMg: 5, sugarG: 0 },
  { id: "tra_sua", emoji: "🧋", name: "Trà sữa trân châu (size M)", calories: 380, entryType: "intake", mealType: "snack", proteinG: 4, carbsG: 66, fatG: 11, sodiumMg: 95, sugarG: 38 },
  { id: "tra_dao", emoji: "🍑", name: "Trà đào cam sả", calories: 150, entryType: "intake", mealType: "snack", proteinG: 0, carbsG: 36, fatG: 0, sodiumMg: 20, sugarG: 30 },
  { id: "sua_dau_nanh", emoji: "🥛", name: "Sữa đậu nành ít đường (250ml)", calories: 125, entryType: "intake", mealType: "snack", proteinG: 7, carbsG: 13, fatG: 4.5, sodiumMg: 80, sugarG: 8 },
  { id: "sua_chua", emoji: "🥛", name: "Sữa chua ít đường (1 hộp)", calories: 100, entryType: "intake", mealType: "snack", proteinG: 5, carbsG: 14, fatG: 3, sodiumMg: 55, sugarG: 11 },
  { id: "chuoi", emoji: "🍌", name: "Chuối (1 quả vừa)", calories: 105, entryType: "intake", mealType: "snack", proteinG: 1, carbsG: 27, fatG: 0, sodiumMg: 1, sugarG: 14 },
  { id: "tao", emoji: "🍎", name: "Táo (1 quả vừa)", calories: 95, entryType: "intake", mealType: "snack", proteinG: 0.5, carbsG: 25, fatG: 0, sodiumMg: 2, sugarG: 19 },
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
  savedFoods: SavedFood[];
  healthStreak: number;
}

export function shiftDateString(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * BMI using WHO Asia-Pacific cutoffs (<18.5 underweight, 18.5-22.9 normal, 23-24.9 overweight, >=25 obese).
 */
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
      : value < 23
      ? "normal"
      : value < 25
      ? "overweight"
      : "obese";
  return { value, category };
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

/**
 * BMR (Mifflin-St Jeor) & TDEE + calorie/macro recommendations.
 */
export function computeBmrTdee(
  weightKg: number | null,
  heightCm: number | null,
  age: number | null,
  gender: Gender | null,
  activityLevel: ActivityLevel,
  goalMode: GoalMode
): {
  bmr: number;
  tdee: number;
  recommendedCalories: number;
  recommendedMacros: { proteinG: number; carbsG: number; fatG: number };
} | null {
  if (!weightKg || !heightCm || !age || !gender) return null;
  if (heightCm < 80 || weightKg < 20 || age < 10 || age > 120) return null;

  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const bmr = Math.round(gender === "male" ? base + 5 : base - 161);
  const mult = ACTIVITY_MULTIPLIERS[activityLevel] ?? 1.375;
  const tdee = Math.round(bmr * mult);

  const recommendedCalories =
    goalMode === "lose"
      ? Math.max(1200, tdee - 400)
      : goalMode === "gain"
      ? tdee + 300
      : tdee;

  const proteinG = Math.round(weightKg * 1.6);
  const fatG = Math.round((recommendedCalories * 0.25) / 9);
  const carbsG = Math.max(
    0,
    Math.round((recommendedCalories - proteinG * 4 - fatG * 9) / 4)
  );

  return {
    bmr,
    tdee,
    recommendedCalories,
    recommendedMacros: { proteinG, carbsG, fatG },
  };
}

/**
 * Waist-to-Height Ratio (WHtR): < 0.5 healthy, 0.5-0.59 attention, >= 0.6 high risk.
 */
export function computeWhtr(
  waistCm: number | null,
  heightCm: number | null
): { ratio: number; status: "healthy" | "attention" | "high" } | null {
  if (!waistCm || !heightCm || heightCm < 80 || waistCm < 30) return null;
  const ratio = Math.round((waistCm / heightCm) * 100) / 100;
  const status = ratio < 0.5 ? "healthy" : ratio < 0.6 ? "attention" : "high";
  return { ratio, status };
}

const WEIGH_IN_INTERVAL_DAYS: Record<WeighInFrequency, number> = {
  weekly: 7,
  biweekly: 14,
  monthly: 30,
};

/**
 * Computes when the next periodic weigh-in is due based on latest weight log & frequency.
 */
export function computeWeighInSchedule(
  latestWeightDate: string | null,
  frequency: WeighInFrequency,
  today: string
): {
  isDue: boolean;
  daysSinceLast: number | null;
  daysUntilNext: number;
  nextDueDate: string;
  intervalDays: number;
} {
  const intervalDays = WEIGH_IN_INTERVAL_DAYS[frequency] ?? 7;
  if (!latestWeightDate) {
    return {
      isDue: true,
      daysSinceLast: null,
      daysUntilNext: 0,
      nextDueDate: today,
      intervalDays,
    };
  }
  const diffMs = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestWeightDate}T00:00:00Z`);
  const daysSinceLast = Math.max(0, Math.round(diffMs / 86_400_000));
  const nextDueDate = shiftDateString(latestWeightDate, intervalDays);
  const daysUntilNext = Math.max(0, intervalDays - daysSinceLast);
  return {
    isDue: daysSinceLast >= intervalDays,
    daysSinceLast,
    daysUntilNext,
    nextDueDate,
    intervalDays,
  };
}

/**
 * Recommended healthy weight range (WHO Asia-Pacific BMI 18.5 - 22.9) for a given height.
 */
export function computeHealthyWeightRange(
  heightCm: number | null
): { minKg: number; maxKg: number } | null {
  if (!heightCm || heightCm < 80) return null;
  const hM = heightCm / 100;
  const minKg = Math.round(18.5 * hM * hM * 10) / 10;
  const maxKg = Math.round(22.9 * hM * hM * 10) / 10;
  return { minKg, maxKg };
}

/**
 * Estimated daily water intake (~35 ml per kg of body weight).
 */
export function computeDailyWaterLiters(weightKg: number | null): number | null {
  if (!weightKg || weightKg < 20) return null;
  return Math.round((weightKg * 0.035) * 10) / 10;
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
      sodiumMg: 0,
      sugarG: 0,
      entryCount: 0,
    };
    if (log.entryType === "burn") {
      cur.burn += log.calories;
    } else {
      cur.intake += log.calories;
      cur.proteinG += log.proteinG ?? 0;
      cur.carbsG += log.carbsG ?? 0;
      cur.fatG += log.fatG ?? 0;
      cur.sodiumMg += log.sodiumMg ?? 0;
      cur.sugarG += log.sugarG ?? 0;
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
      sodiumMg: 0,
      sugarG: 0,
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
        sodiumMg: 0,
        sugarG: 0,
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
  const healthyWeightRange = computeHealthyWeightRange(goal.heightCm);
  const dailyWaterLiters = computeDailyWaterLiters(latestWeight?.weightKg ?? null);
  const latestWaistLog = sortedWeightsDesc.find((w) => w.waistCm !== null) ?? null;
  const whtr = computeWhtr(latestWaistLog?.waistCm ?? null, goal.heightCm);
  const bmrTdee = computeBmrTdee(
    latestWeight?.weightKg ?? null,
    goal.heightCm,
    goal.age,
    goal.gender,
    goal.activityLevel,
    goal.goalMode
  );
  const weighInSchedule = computeWeighInSchedule(
    latestWeight?.date ?? null,
    goal.weighInFrequency,
    today
  );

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
    healthyWeightRange,
    dailyWaterLiters,
    latestWaistCm: latestWaistLog?.waistCm ?? null,
    whtr,
    bmrTdee,
    weighInSchedule,
  };
}
