"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Flame,
  Plus,
  Scale,
  Settings2,
  Trash2,
  TrendingDown,
  TrendingUp,
  Utensils,
  Activity,
  X,
} from "lucide-react";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { WeightTrendChart } from "@/components/health/WeightTrendChart";
import { CalorieBarChart } from "@/components/health/CalorieBarChart";
import {
  QUICK_EXERCISE_PRESETS,
  QUICK_FOOD_PRESETS,
  computeHealthStats,
  shiftDateString,
  type CalorieEntryType,
  type CalorieLog,
  type HealthGoal,
  type HealthPageData,
  type MealType,
  type QuickCaloriePreset,
  type WeightLog,
} from "@/lib/health";
import {
  addCalorieLogAction,
  deleteCalorieLogAction,
  deleteWeightLogAction,
  logWeightAction,
  saveHealthGoalAction,
} from "@/app/[locale]/actions";

const MEAL_META: Record<
  MealType,
  { label: string; emoji: string; badgeClass: string }
> = {
  breakfast: {
    label: "Bữa sáng",
    emoji: "🌅",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  lunch: {
    label: "Bữa trưa",
    emoji: "☀️",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
  },
  dinner: {
    label: "Bữa tối",
    emoji: "🌙",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  snack: {
    label: "Ăn nhẹ",
    emoji: "🍎",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  exercise: {
    label: "Vận động",
    emoji: "🏃",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  other: {
    label: "Khác",
    emoji: "🍽️",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
};

const BMI_META = {
  underweight: { label: "Thiếu cân", className: "bg-sky-50 text-sky-700 border-sky-200" },
  normal: { label: "Bình thường", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  overweight: { label: "Thừa cân", className: "bg-amber-50 text-amber-800 border-amber-200" },
  obese: { label: "Béo phì", className: "bg-rose-50 text-rose-700 border-rose-200" },
};

function formatDisplayDate(iso: string, today: string): string {
  const [y, m, d] = iso.split("-");
  if (iso === today) return `Hôm nay · ${d}/${m}/${y}`;
  if (iso === shiftDateString(today, -1)) return `Hôm qua · ${d}/${m}/${y}`;
  return `${d}/${m}/${y}`;
}

export function HealthView({ data }: { data: HealthPageData }) {
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Optimistic local mirrors of server data
  const [coins, setCoins] = useState(data.profile.coins);
  const [goal, setGoal] = useState<HealthGoal>(data.goal);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>(data.weightLogs);
  const [calorieLogs, setCalorieLogs] = useState<CalorieLog[]>(data.calorieLogs);

  useEffect(() => {
    setCoins(data.profile.coins);
    setGoal(data.goal);
    setWeightLogs(data.weightLogs);
    setCalorieLogs(data.calorieLogs);
  }, [data]);

  const [selectedDate, setSelectedDate] = useState(data.today);
  const [activeSection, setActiveSection] = useState<"calories" | "charts">("calories");
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Quick weight form state
  const selectedDayWeight = useMemo(
    () => weightLogs.find((w) => w.date === selectedDate) ?? null,
    [weightLogs, selectedDate]
  );
  const [weightInput, setWeightInput] = useState<string>(
    selectedDayWeight
      ? String(selectedDayWeight.weightKg)
      : weightLogs[0]
      ? String(weightLogs[0].weightKg)
      : ""
  );
  const [weightNote, setWeightNote] = useState<string>(selectedDayWeight?.note ?? "");

  useEffect(() => {
    if (selectedDayWeight) {
      setWeightInput(String(selectedDayWeight.weightKg));
      setWeightNote(selectedDayWeight.note ?? "");
    } else if (weightLogs[0]) {
      setWeightInput(String(weightLogs[0].weightKg));
      setWeightNote("");
    }
  }, [selectedDate, selectedDayWeight, weightLogs]);

  // Calorie entry form state
  const [entryType, setEntryType] = useState<CalorieEntryType>("intake");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [foodName, setFoodName] = useState("");
  const [caloriesInput, setCaloriesInput] = useState("");
  const [showMacrosInput, setShowMacrosInput] = useState(false);
  const [proteinInput, setProteinInput] = useState("");
  const [carbsInput, setCarbsInput] = useState("");
  const [fatInput, setFatInput] = useState("");

  // Goal modal state
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [goalCalTarget, setGoalCalTarget] = useState(String(goal.dailyCalorieTarget));
  const [goalTargetWeight, setGoalTargetWeight] = useState(
    goal.targetWeightKg !== null ? String(goal.targetWeightKg) : ""
  );
  const [goalStartWeight, setGoalStartWeight] = useState(
    goal.startWeightKg !== null ? String(goal.startWeightKg) : ""
  );
  const [goalHeightCm, setGoalHeightCm] = useState(
    goal.heightCm !== null ? String(goal.heightCm) : ""
  );
  const [goalProtein, setGoalProtein] = useState(
    goal.proteinTargetG !== null ? String(goal.proteinTargetG) : ""
  );
  const [goalCarbs, setGoalCarbs] = useState(
    goal.carbsTargetG !== null ? String(goal.carbsTargetG) : ""
  );
  const [goalFat, setGoalFat] = useState(
    goal.fatTargetG !== null ? String(goal.fatTargetG) : ""
  );

  const openGoalModal = () => {
    setGoalCalTarget(String(goal.dailyCalorieTarget));
    setGoalTargetWeight(goal.targetWeightKg !== null ? String(goal.targetWeightKg) : "");
    setGoalStartWeight(goal.startWeightKg !== null ? String(goal.startWeightKg) : "");
    setGoalHeightCm(goal.heightCm !== null ? String(goal.heightCm) : "");
    setGoalProtein(goal.proteinTargetG !== null ? String(goal.proteinTargetG) : "");
    setGoalCarbs(goal.carbsTargetG !== null ? String(goal.carbsTargetG) : "");
    setGoalFat(goal.fatTargetG !== null ? String(goal.fatTargetG) : "");
    setIsGoalModalOpen(true);
  };

  const stats = useMemo(
    () =>
      computeHealthStats(
        weightLogs,
        calorieLogs,
        goal,
        selectedDate,
        data.today
      ),
    [weightLogs, calorieLogs, goal, selectedDate, data.today]
  );

  const selectedDayLogs = useMemo(
    () => calorieLogs.filter((c) => c.date === selectedDate),
    [calorieLogs, selectedDate]
  );

  const groupedDayLogs = useMemo(() => {
    const order: MealType[] = [
      "breakfast",
      "lunch",
      "dinner",
      "snack",
      "other",
      "exercise",
    ];
    return order
      .map((mt) => ({
        mealType: mt,
        items: selectedDayLogs.filter((item) => item.mealType === mt),
      }))
      .filter((group) => group.items.length > 0);
  }, [selectedDayLogs]);

  const showSuccessToast = (msg: string, coinsAwarded?: number) => {
    setErrorMsg(null);
    if (coinsAwarded && coinsAwarded > 0) {
      setCoins((c) => c + coinsAwarded);
      confetti({
        particleCount: 45,
        spread: 60,
        origin: { y: 0.72 },
      });
      setToast(`${msg} (+${coinsAwarded} 🪙 & đã tính vào chuỗi hôm nay!)`);
    } else {
      setToast(msg);
    }
  };

  const handleLogWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(weightInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 350) {
      setErrorMsg("Vui lòng nhập cân nặng hợp lệ (20–350 kg).");
      return;
    }

    startTransition(async () => {
      const res = await logWeightAction({
        weightKg: parsed,
        date: selectedDate,
        note: weightNote.trim() || null,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      const optimisticEntry: WeightLog = {
        id: res.logId ?? `temp-${Date.now()}`,
        date: selectedDate,
        weightKg: Math.round(parsed * 100) / 100,
        note: weightNote.trim() || null,
        coinsAwarded: res.coinsAwarded ?? 0,
        createdAt: new Date().toISOString(),
      };
      setWeightLogs((prev) => {
        const filtered = prev.filter((w) => w.date !== selectedDate);
        return [optimisticEntry, ...filtered].sort((a, b) =>
          b.date.localeCompare(a.date)
        );
      });
      showSuccessToast(
        `Đã lưu cân nặng ${optimisticEntry.weightKg.toFixed(1)} kg`,
        res.coinsAwarded
      );
      router.refresh();
    });
  };

  const handleDeleteWeight = (id: string) => {
    setWeightLogs((prev) => prev.filter((w) => w.id !== id));
    startTransition(async () => {
      const res = await deleteWeightLogAction(id);
      if (res.error) setErrorMsg(res.error);
      router.refresh();
    });
  };

  const submitCalorieEntry = (payload: {
    name: string;
    calories: number;
    entryType: CalorieEntryType;
    mealType: MealType;
    proteinG?: number | null;
    carbsG?: number | null;
    fatG?: number | null;
  }) => {
    startTransition(async () => {
      const res = await addCalorieLogAction({
        ...payload,
        date: selectedDate,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      const optimistic: CalorieLog = {
        id: res.logId ?? `temp-${Date.now()}`,
        date: selectedDate,
        entryType: payload.entryType,
        mealType: payload.entryType === "burn" ? "exercise" : payload.mealType,
        name: payload.name,
        calories: Math.round(payload.calories),
        proteinG: payload.proteinG ?? null,
        carbsG: payload.carbsG ?? null,
        fatG: payload.fatG ?? null,
        coinsAwarded: res.coinsAwarded ?? 0,
        createdAt: new Date().toISOString(),
      };
      setCalorieLogs((prev) => [optimistic, ...prev]);
      showSuccessToast(
        `${payload.entryType === "burn" ? "🔥 Đã ghi đốt" : "🍽️ Đã thêm"} ${payload.name} (${payload.calories} kcal)`,
        res.coinsAwarded
      );
      router.refresh();
    });
  };

  const handleAddCustomCalorie = (e: React.FormEvent) => {
    e.preventDefault();
    const kcal = Math.round(Number(caloriesInput));
    if (!foodName.trim()) {
      setErrorMsg("Vui lòng nhập tên món ăn hoặc hoạt động.");
      return;
    }
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 10000) {
      setErrorMsg("Calories phải từ 1 đến 10.000 kcal.");
      return;
    }

    submitCalorieEntry({
      name: foodName.trim(),
      calories: kcal,
      entryType,
      mealType: entryType === "burn" ? "exercise" : mealType,
      proteinG: proteinInput ? Number(proteinInput) : null,
      carbsG: carbsInput ? Number(carbsInput) : null,
      fatG: fatInput ? Number(fatInput) : null,
    });

    setFoodName("");
    setCaloriesInput("");
    setProteinInput("");
    setCarbsInput("");
    setFatInput("");
  };

  const handleQuickPreset = (preset: QuickCaloriePreset) => {
    submitCalorieEntry({
      name: preset.name,
      calories: preset.calories,
      entryType: preset.entryType,
      mealType: preset.mealType,
      proteinG: preset.proteinG ?? null,
      carbsG: preset.carbsG ?? null,
      fatG: preset.fatG ?? null,
    });
  };

  const handleDeleteCalorie = (id: string) => {
    setCalorieLogs((prev) => prev.filter((c) => c.id !== id));
    startTransition(async () => {
      const res = await deleteCalorieLogAction(id);
      if (res.error) setErrorMsg(res.error);
      router.refresh();
    });
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const nextGoal: HealthGoal = {
      dailyCalorieTarget: Math.max(
        800,
        Math.min(8000, Math.round(Number(goalCalTarget) || 2000))
      ),
      targetWeightKg: goalTargetWeight ? Number(goalTargetWeight.replace(",", ".")) : null,
      startWeightKg: goalStartWeight ? Number(goalStartWeight.replace(",", ".")) : null,
      heightCm: goalHeightCm ? Number(goalHeightCm.replace(",", ".")) : null,
      proteinTargetG: goalProtein ? Math.round(Number(goalProtein)) : null,
      carbsTargetG: goalCarbs ? Math.round(Number(goalCarbs)) : null,
      fatTargetG: goalFat ? Math.round(Number(goalFat)) : null,
    };

    startTransition(async () => {
      const res = await saveHealthGoalAction(nextGoal);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setGoal(nextGoal);
      setIsGoalModalOpen(false);
      showSuccessToast("Đã cập nhật mục tiêu sức khỏe!");
      router.refresh();
    });
  };

  // Calorie Ring math
  const remainingCalories = goal.dailyCalorieTarget - stats.selectedDayCalories.net;
  const isOverBudget = remainingCalories < 0;
  const ringRatio = Math.min(
    1,
    Math.max(0, stats.selectedDayCalories.net / Math.max(1, goal.dailyCalorieTarget))
  );
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - ringRatio);

  const hasMacros =
    stats.selectedDayCalories.proteinG > 0 ||
    stats.selectedDayCalories.carbsG > 0 ||
    stats.selectedDayCalories.fatG > 0 ||
    goal.proteinTargetG !== null ||
    goal.carbsTargetG !== null ||
    goal.fatTargetG !== null;

  const canGoNextDay = selectedDate < data.today;

  return (
    <main className="flex h-dvh w-full bg-earth-bg text-earth-text overflow-hidden relative">
      {/* Shared Desktop Sidebar */}
      <DesktopSidebar
        activeTab="health"
        onHome={() => router.push(`/${locale}`)}
        onTasks={() => router.push(`/${locale}`)}
        onMeditation={() => router.push(`/${locale}/meditation`)}
        onHealth={() => {}}
        onShop={() => router.push(`/${locale}`)}
        onAnalytics={() => router.push(`/${locale}/analytics`)}
        onSettings={() => router.push(`/${locale}`)}
      />

      {/* Main Scrollable Workspace */}
      <div className="flex-1 flex flex-col h-full overflow-y-auto">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 md:px-8 py-3.5 bg-earth-bg/90 backdrop-blur-md border-b border-theme-border/60">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push(`/${locale}`)}
              className="md:hidden w-9 h-9 rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-100 active:scale-95 transition-all"
              aria-label="Về trang chủ"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg md:text-xl font-black tracking-tight text-theme-text flex items-center gap-2">
                <span>⚖️</span>
                <span>Cân nặng &amp; Calories</span>
              </h1>
              <p className="text-[11px] font-semibold text-theme-text/55">
                Theo dõi năng lượng hằng ngày cùng {data.profile.characterName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openGoalModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-stone-200 text-xs font-bold text-stone-700 hover:bg-amber-50 active:scale-95 transition-all"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mục tiêu</span>
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-xs font-black text-amber-800">
              <span>🪙</span>
              <span>{coins}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 border border-orange-200/80 text-xs font-black text-orange-700">
              <Flame className="w-3.5 h-3.5" />
              <span>{stats.healthStreak} ngày</span>
            </div>
          </div>
        </header>

        <div className="w-full max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-6 pb-20">
          {/* Date Switcher */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-white/85 border border-stone-200 rounded-full p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 active:scale-95 transition-all"
                aria-label="Ngày trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-black text-theme-text min-w-[140px] text-center">
                {formatDisplayDate(selectedDate, data.today)}
              </span>
              <button
                type="button"
                disabled={!canGoNextDay}
                onClick={() =>
                  canGoNextDay && setSelectedDate((d) => shiftDateString(d, 1))
                }
                className="w-8 h-8 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:opacity-30 active:scale-95 transition-all"
                aria-label="Ngày sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {selectedDate !== data.today && (
              <button
                type="button"
                onClick={() => setSelectedDate(data.today)}
                className="text-xs font-bold text-amber-700 hover:underline"
              >
                Về hôm nay
              </button>
            )}
          </div>

          {/* Toast & Error Banners */}
          {toast && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-emerald-700/60 hover:text-emerald-900 text-xs font-black"
              >
                ✕
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold">
              <span>⚠️ {errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-700/60 hover:text-rose-900 text-xs font-black"
              >
                ✕
              </button>
            </div>
          )}

          {/* Hero Summary Cards: Calories Budget + Weight Snapshot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Calorie Budget Card */}
            <section className="rounded-[28px] bg-gradient-to-b from-[#fbf7ef] via-[#f7f0e3] to-[#f2e8d6] border border-amber-200/70 p-5 md:p-6 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-500" />
                    <span>Ngân sách Calories</span>
                  </h2>
                  <p className="text-[11px] font-semibold text-amber-900/60 mt-0.5">
                    Mục tiêu: {goal.dailyCalorieTarget.toLocaleString()} kcal / ngày
                  </p>
                </div>
                <div className="scale-75 -my-6 -mr-2 hidden sm:block">
                  <CharacterCompanion
                    characterId={data.profile.characterId}
                    action="idle"
                  />
                </div>
              </div>

              <div className="flex items-center gap-5">
                {/* Progress Ring */}
                <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 150 150">
                    <circle
                      cx="75"
                      cy="75"
                      r={ringRadius}
                      fill="none"
                      stroke="#e7dcc8"
                      strokeWidth="12"
                    />
                    <circle
                      cx="75"
                      cy="75"
                      r={ringRadius}
                      fill="none"
                      stroke={isOverBudget ? "#e11d48" : "#10b981"}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span
                      className={`text-2xl font-black font-mono leading-none ${
                        isOverBudget ? "text-rose-600" : "text-amber-950"
                      }`}
                    >
                      {Math.abs(remainingCalories).toLocaleString()}
                    </span>
                    <span className="text-[10px] font-bold text-amber-900/65 mt-1">
                      {isOverBudget ? "kcal vượt mức" : "kcal còn lại"}
                    </span>
                  </div>
                </div>

                {/* Intake / Burn / Net Breakdown */}
                <div className="flex-1 space-y-2.5">
                  <div className="flex items-center justify-between text-xs bg-white/75 rounded-xl px-3 py-2 border border-amber-200/60">
                    <span className="font-bold text-stone-600">🍽️ Nạp vào</span>
                    <span className="font-black text-amber-900">
                      +{stats.selectedDayCalories.intake.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs bg-white/75 rounded-xl px-3 py-2 border border-amber-200/60">
                    <span className="font-bold text-stone-600">🔥 Đốt cháy</span>
                    <span className="font-black text-sky-700">
                      -{stats.selectedDayCalories.burn.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs bg-white/90 rounded-xl px-3 py-2 border border-amber-300/60">
                    <span className="font-black text-stone-700">⚡ Thực nạp</span>
                    <span
                      className={`font-black ${
                        isOverBudget ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {stats.selectedDayCalories.net.toLocaleString()} kcal
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional Macros Strip */}
              {hasMacros && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-amber-200/60">
                  {[
                    {
                      label: "Đạm (P)",
                      val: Math.round(stats.selectedDayCalories.proteinG),
                      target: goal.proteinTargetG,
                      bar: "bg-emerald-500",
                    },
                    {
                      label: "Tinh bột (C)",
                      val: Math.round(stats.selectedDayCalories.carbsG),
                      target: goal.carbsTargetG,
                      bar: "bg-amber-500",
                    },
                    {
                      label: "Chất béo (F)",
                      val: Math.round(stats.selectedDayCalories.fatG),
                      target: goal.fatTargetG,
                      bar: "bg-rose-400",
                    },
                  ].map((m) => {
                    const pct =
                      m.target && m.target > 0
                        ? Math.min(100, Math.round((m.val / m.target) * 100))
                        : null;
                    return (
                      <div
                        key={m.label}
                        className="rounded-xl bg-white/70 px-2.5 py-2 border border-amber-200/50"
                      >
                        <div className="text-[10px] font-bold text-stone-500">
                          {m.label}
                        </div>
                        <div className="text-xs font-black text-stone-800 mt-0.5">
                          {m.val}g
                          {m.target ? (
                            <span className="text-[10px] font-semibold text-stone-400">
                              {" "}
                              / {m.target}g
                            </span>
                          ) : null}
                        </div>
                        {pct !== null && (
                          <div className="mt-1.5 h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${m.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. Weight Snapshot & Quick Check-in Card */}
            <section className="rounded-[28px] bg-white/90 border border-stone-200/80 p-5 md:p-6 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-theme-text flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-emerald-600" />
                    <span>Cân nặng hiện tại</span>
                  </h2>
                  <div className="flex items-baseline gap-2 mt-1.5">
                    <span className="text-3xl font-black font-mono text-theme-text">
                      {stats.latestWeight
                        ? stats.latestWeight.weightKg.toFixed(1)
                        : "--"}
                    </span>
                    <span className="text-xs font-bold text-stone-500">kg</span>
                    {stats.weightDeltaPrev !== null && (
                      <span
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-black ${
                          stats.weightDeltaPrev <= 0
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {stats.weightDeltaPrev <= 0 ? (
                          <TrendingDown className="w-3 h-3" />
                        ) : (
                          <TrendingUp className="w-3 h-3" />
                        )}
                        {stats.weightDeltaPrev > 0 ? "+" : ""}
                        {stats.weightDeltaPrev.toFixed(1)} kg
                      </span>
                    )}
                  </div>
                </div>

                {/* BMI Badge */}
                {stats.bmi && (
                  <div
                    className={`px-2.5 py-1 rounded-xl border text-right ${
                      BMI_META[stats.bmi.category].className
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase opacity-75">
                      BMI
                    </div>
                    <div className="text-xs font-black">
                      {stats.bmi.value} · {BMI_META[stats.bmi.category].label}
                    </div>
                  </div>
                )}
              </div>

              {/* Mini Stats: 7-day avg + Target */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-stone-50 border border-stone-200/70 px-3 py-2.5">
                  <div className="text-[10px] font-bold text-stone-500">
                    Trung bình 7 ngày
                  </div>
                  <div className="text-sm font-black text-stone-800 mt-0.5">
                    {stats.avg7DayWeight !== null
                      ? `${stats.avg7DayWeight.toFixed(1)} kg`
                      : "Chưa có"}
                  </div>
                </div>
                <div className="rounded-2xl bg-stone-50 border border-stone-200/70 px-3 py-2.5">
                  <div className="text-[10px] font-bold text-stone-500">
                    Mục tiêu cân nặng
                  </div>
                  <div className="text-sm font-black text-stone-800 mt-0.5">
                    {goal.targetWeightKg !== null
                      ? `${goal.targetWeightKg.toFixed(1)} kg`
                      : "Chưa đặt"}
                    {stats.weightGoalProgressPct !== null && (
                      <span className="ml-1.5 text-[11px] text-emerald-600">
                        ({stats.weightGoalProgressPct}%)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Weigh-in Form */}
              <form
                onSubmit={handleLogWeight}
                className="pt-3 border-t border-stone-200/70 space-y-2.5"
              >
                <div className="text-[11px] font-black text-stone-600">
                  {selectedDayWeight
                    ? `Cập nhật cân nặng (${formatDisplayDate(selectedDate, data.today)})`
                    : `Ghi nhận cân nặng (${formatDisplayDate(selectedDate, data.today)})`}
                </div>
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <div className="relative w-28 shrink-0">
                    <input
                      type="number"
                      step="0.1"
                      min="20"
                      max="350"
                      required
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      placeholder="60.5"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 pr-8 text-sm font-black text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-stone-400">
                      kg
                    </span>
                  </div>
                  <input
                    type="text"
                    value={weightNote}
                    onChange={(e) => setWeightNote(e.target.value)}
                    placeholder="Ghi chú (vd: sau khi thức dậy)"
                    maxLength={200}
                    className="flex-1 min-w-[140px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs active:scale-95 transition-all disabled:opacity-50 shrink-0"
                  >
                    {selectedDayWeight ? "Cập nhật" : "Lưu"}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Section Switcher Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection("calories")}
              className={`px-4 py-2 rounded-2xl text-xs font-black border transition-all flex items-center gap-1.5 ${
                activeSection === "calories"
                  ? "bg-amber-900 text-white border-amber-900 shadow-xs"
                  : "bg-white/85 text-stone-600 border-stone-200 hover:bg-white"
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Nhật ký Calories ({selectedDayLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection("charts")}
              className={`px-4 py-2 rounded-2xl text-xs font-black border transition-all flex items-center gap-1.5 ${
                activeSection === "charts"
                  ? "bg-amber-900 text-white border-amber-900 shadow-xs"
                  : "bg-white/85 text-stone-600 border-stone-200 hover:bg-white"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Biểu đồ &amp; Lịch sử cân nặng</span>
            </button>
          </div>

          {/* SECTION 1: CALORIES LOG & QUICK ADD */}
          {activeSection === "calories" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Add Entry + Quick Presets */}
              <section className="lg:col-span-5 rounded-[24px] bg-white/90 border border-stone-200/80 p-5 space-y-4 shadow-xs">
                {/* Intake vs Burn toggle */}
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-stone-100 border border-stone-200/70">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType("intake");
                      if (mealType === "exercise") setMealType("lunch");
                    }}
                    className={`py-1.5 rounded-xl text-xs font-black transition-all ${
                      entryType === "intake"
                        ? "bg-white text-amber-900 shadow-xs"
                        : "text-stone-500 hover:text-stone-700"
                    }`}
                  >
                    🍽️ Nạp vào (Đồ ăn)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType("burn");
                      setMealType("exercise");
                    }}
                    className={`py-1.5 rounded-xl text-xs font-black transition-all ${
                      entryType === "burn"
                        ? "bg-white text-sky-700 shadow-xs"
                        : "text-stone-500 hover:text-stone-700"
                    }`}
                  >
                    🔥 Đốt cháy (Tập luyện)
                  </button>
                </div>

                {/* Custom Form */}
                <form onSubmit={handleAddCustomCalorie} className="space-y-3">
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={foodName}
                      onChange={(e) => setFoodName(e.target.value)}
                      placeholder={
                        entryType === "intake"
                          ? "Tên món ăn (vd: Bún bò Huế)"
                          : "Hoạt động (vd: Chạy bộ 5km)"
                      }
                      maxLength={120}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          required
                          min="1"
                          max="10000"
                          value={caloriesInput}
                          onChange={(e) => setCaloriesInput(e.target.value)}
                          placeholder="Calories"
                          className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 pr-12 text-sm font-black text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-stone-400">
                          kcal
                        </span>
                      </div>

                      {entryType === "intake" && (
                        <select
                          value={mealType}
                          onChange={(e) => setMealType(e.target.value as MealType)}
                          aria-label="Chọn bữa ăn"
                          className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        >
                          <option value="breakfast">🌅 Sáng</option>
                          <option value="lunch">☀️ Trưa</option>
                          <option value="dinner">🌙 Tối</option>
                          <option value="snack">🍎 Ăn nhẹ</option>
                          <option value="other">🍽️ Khác</option>
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Optional Macros Toggle (intake only) */}
                  {entryType === "intake" && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowMacrosInput((v) => !v)}
                        className="text-[11px] font-bold text-amber-800 hover:underline"
                      >
                        {showMacrosInput
                          ? "▾ Ẩn chỉ số Đạm / Tinh bột / Béo"
                          : "▸ Thêm Đạm / Tinh bột / Chất béo (tuỳ chọn)"}
                      </button>
                      {showMacrosInput && (
                        <div className="grid grid-cols-3 gap-2 mt-2">
                          <input
                            type="number"
                            min="0"
                            max="500"
                            step="0.5"
                            value={proteinInput}
                            onChange={(e) => setProteinInput(e.target.value)}
                            placeholder="Đạm (g)"
                            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-bold"
                          />
                          <input
                            type="number"
                            min="0"
                            max="1000"
                            step="0.5"
                            value={carbsInput}
                            onChange={(e) => setCarbsInput(e.target.value)}
                            placeholder="Carb (g)"
                            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-bold"
                          />
                          <input
                            type="number"
                            min="0"
                            max="300"
                            step="0.5"
                            value={fatInput}
                            onChange={(e) => setFatInput(e.target.value)}
                            placeholder="Béo (g)"
                            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isPending}
                    className={`w-full py-2.5 rounded-xl text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] transition-all disabled:opacity-50 ${
                      entryType === "burn"
                        ? "bg-sky-600 hover:bg-sky-700"
                        : "bg-amber-700 hover:bg-amber-800"
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {entryType === "burn"
                        ? "Ghi nhận vận động"
                        : "Thêm vào nhật ký"}
                    </span>
                  </button>
                </form>

                {/* 1-Tap Quick Presets */}
                <div className="pt-3 border-t border-stone-200/70 space-y-2">
                  <div className="text-[11px] font-black text-stone-500 uppercase tracking-wide">
                    Thêm nhanh 1 chạm
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(entryType === "intake"
                      ? QUICK_FOOD_PRESETS
                      : QUICK_EXERCISE_PRESETS
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleQuickPreset(preset)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-50 hover:bg-amber-50 border border-stone-200 hover:border-amber-300 text-[11px] font-bold text-stone-700 active:scale-95 transition-all disabled:opacity-50"
                      >
                        <span>{preset.emoji}</span>
                        <span>{preset.name}</span>
                        <span className="text-[10px] font-black text-stone-400">
                          {preset.entryType === "burn" ? "-" : "+"}
                          {preset.calories}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Right: Selected Day Meal Log */}
              <section className="lg:col-span-7 rounded-[24px] bg-white/90 border border-stone-200/80 p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-theme-text">
                    Chi tiết trong ngày
                  </h3>
                  <span className="text-xs font-bold text-stone-500">
                    {selectedDayLogs.length} mục
                  </span>
                </div>

                {groupedDayLogs.length === 0 ? (
                  <div className="py-12 text-center space-y-2 rounded-2xl bg-stone-50/70 border border-dashed border-stone-200">
                    <div className="text-3xl">🥗</div>
                    <p className="text-xs font-bold text-stone-500">
                      Chưa có món ăn hoặc hoạt động nào trong ngày này.
                    </p>
                    <p className="text-[11px] text-stone-400">
                      Bấm nút &ldquo;Thêm nhanh 1 chạm&rdquo; hoặc nhập tay ở bên trái!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {groupedDayLogs.map(({ mealType: mt, items }) => {
                      const meta = MEAL_META[mt];
                      const subtotal = items.reduce((s, x) => s + x.calories, 0);
                      const isBurnGroup = mt === "exercise";

                      return (
                        <div key={mt} className="space-y-1.5">
                          <div className="flex items-center justify-between px-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-black ${meta.badgeClass}`}
                            >
                              <span>{meta.emoji}</span>
                              <span>{meta.label}</span>
                            </span>
                            <span
                              className={`text-xs font-black ${
                                isBurnGroup ? "text-sky-700" : "text-stone-700"
                              }`}
                            >
                              {isBurnGroup ? "-" : "+"}
                              {subtotal.toLocaleString()} kcal
                            </span>
                          </div>

                          <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200/70 bg-stone-50/40 overflow-hidden">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/80 transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-stone-800 truncate">
                                    {item.name}
                                  </div>
                                  {(item.proteinG !== null ||
                                    item.carbsG !== null ||
                                    item.fatG !== null) && (
                                    <div className="text-[10px] font-semibold text-stone-400 mt-0.5">
                                      {item.proteinG !== null ? `P ${item.proteinG}g` : ""}
                                      {item.carbsG !== null ? ` · C ${item.carbsG}g` : ""}
                                      {item.fatG !== null ? ` · F ${item.fatG}g` : ""}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-xs font-black font-mono ${
                                      item.entryType === "burn"
                                        ? "text-sky-700"
                                        : "text-amber-900"
                                    }`}
                                  >
                                    {item.entryType === "burn" ? "-" : "+"}
                                    {item.calories} kcal
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCalorie(item.id)}
                                    className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                    aria-label="Xóa mục này"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SECTION 2: CHARTS & WEIGHT HISTORY */}
          {activeSection === "charts" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-[24px] bg-white/90 border border-stone-200/80 p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-theme-text">
                      📈 Xu hướng cân nặng (30 lần gần nhất)
                    </h3>
                  </div>
                  <WeightTrendChart
                    logs={weightLogs}
                    targetWeightKg={goal.targetWeightKg}
                  />
                </section>

                <section className="rounded-[24px] bg-white/90 border border-stone-200/80 p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-theme-text">
                      🔥 Calories ròng 14 ngày qua
                    </h3>
                    <span className="text-[10px] font-semibold text-stone-400">
                      Bấm vào cột để xem ngày
                    </span>
                  </div>
                  <CalorieBarChart
                    days={stats.last14DaysCalories}
                    dailyTarget={goal.dailyCalorieTarget}
                    selectedDate={selectedDate}
                    onSelectDate={(d) => {
                      setSelectedDate(d);
                      setActiveSection("calories");
                    }}
                  />
                </section>
              </div>

              {/* Weight History List */}
              <section className="rounded-[24px] bg-white/90 border border-stone-200/80 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-theme-text">
                    ⚖️ Lịch sử cân nặng ({weightLogs.length})
                  </h3>
                </div>

                {weightLogs.length === 0 ? (
                  <p className="text-xs font-semibold text-stone-500 py-6 text-center">
                    Chưa có bản ghi cân nặng nào.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                    {weightLogs.map((entry, idx) => {
                      const prev = weightLogs[idx + 1];
                      const delta = prev
                        ? Math.round((entry.weightKg - prev.weightKg) * 100) / 100
                        : null;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 py-2.5 px-1"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-bold text-stone-500 font-mono shrink-0">
                              {entry.date}
                            </span>
                            <span className="text-sm font-black text-stone-800">
                              {entry.weightKg.toFixed(1)} kg
                            </span>
                            {delta !== null && (
                              <span
                                className={`text-[11px] font-bold ${
                                  delta <= 0 ? "text-emerald-600" : "text-amber-700"
                                }`}
                              >
                                {delta > 0 ? "+" : ""}
                                {delta.toFixed(1)} kg
                              </span>
                            )}
                            {entry.note && (
                              <span className="text-xs text-stone-400 truncate hidden sm:inline">
                                · {entry.note}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteWeight(entry.id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            aria-label="Xóa bản ghi cân nặng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* GOAL SETTINGS MODAL */}
      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[28px] bg-[#fbf7ef] border border-amber-200 shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-950">
                🎯 Mục tiêu Cân nặng &amp; Calories
              </h3>
              <button
                type="button"
                onClick={() => setIsGoalModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-600 hover:bg-stone-100"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-stone-700">
                  Mục tiêu Calories / ngày (kcal)
                </label>
                <input
                  type="number"
                  required
                  min="800"
                  max="8000"
                  value={goalCalTarget}
                  onChange={(e) => setGoalCalTarget(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-black text-stone-800"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[1500, 1800, 2000, 2200, 2500].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setGoalCalTarget(String(v))}
                      className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Bắt đầu (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="20"
                    max="350"
                    value={goalStartWeight}
                    onChange={(e) => setGoalStartWeight(e.target.value)}
                    placeholder="68.0"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Mục tiêu (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="20"
                    max="350"
                    value={goalTargetWeight}
                    onChange={(e) => setGoalTargetWeight(e.target.value)}
                    placeholder="62.0"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Chiều cao (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="80"
                    max="250"
                    value={goalHeightCm}
                    onChange={(e) => setGoalHeightCm(e.target.value)}
                    placeholder="170"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-amber-200/70">
                <div className="text-[11px] font-black text-stone-600">
                  Mục tiêu Macro hằng ngày (tuỳ chọn, tính bằng gram)
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={goalProtein}
                    onChange={(e) => setGoalProtein(e.target.value)}
                    placeholder="Đạm (g)"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={goalCarbs}
                    onChange={(e) => setGoalCarbs(e.target.value)}
                    placeholder="Carb (g)"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                  <input
                    type="number"
                    min="0"
                    max="300"
                    value={goalFat}
                    onChange={(e) => setGoalFat(e.target.value)}
                    placeholder="Béo (g)"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-stone-600 hover:bg-stone-50"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex-1 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-black shadow-xs disabled:opacity-50"
                >
                  Lưu mục tiêu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
