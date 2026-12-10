"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  Bookmark,
  CalendarClock,
  Camera,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Flame,
  ImagePlus,
  Loader2,
  Plus,
  Pencil,
  Ruler,
  Scale,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Utensils,
  Activity,
  Droplets,
  X,
} from "lucide-react";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { WeightTrendChart } from "@/components/health/WeightTrendChart";
import { CalorieBarChart } from "@/components/health/CalorieBarChart";
import {
  QUICK_EXERCISE_PRESETS,
  QUICK_FOOD_PRESETS,
  WHO_SODIUM_LIMIT_MG,
  WHO_SUGAR_IDEAL_G,
  WHO_SUGAR_MAX_G,
  computeBmrTdee,
  computeHealthStats,
  shiftDateString,
  type ActivityLevel,
  type CalorieEntryType,
  type CalorieLog,
  type Gender,
  type GoalMode,
  type HealthGoal,
  type HealthPageData,
  type MealType,
  type QuickCaloriePreset,
  type SavedFood,
  type WeighInFrequency,
  type WeightLog,
} from "@/lib/health";
import {
  addCalorieLogAction,
  deleteCalorieLogAction,
  deleteSavedFoodAction,
  deleteWeightLogAction,
  logWeightAction,
  saveBodyProfileAction,
  saveHealthGoalAction,
  saveHeightAction,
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

const WHTR_META = {
  healthy: { label: "Tốt (< 0.5)", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  attention: { label: "Cần chú ý", className: "bg-amber-50 text-amber-800 border-amber-200" },
  high: { label: "Nguy cơ cao", className: "bg-rose-50 text-rose-700 border-rose-200" },
};

const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: "Ít vận động (ngồi nhiều)",
  light: "Nhẹ nhàng (1–3 buổi/tuần)",
  moderate: "Vừa phải (3–5 buổi/tuần)",
  active: "Năng động (6–7 buổi/tuần)",
};

const GOAL_MODE_LABELS: Record<GoalMode, string> = {
  lose: "Giảm cân (-400 kcal)",
  maintain: "Giữ cân",
  gain: "Tăng cân (+300 kcal)",
};

const FREQUENCY_LABELS: Record<WeighInFrequency, string> = {
  weekly: "1 lần / tuần",
  biweekly: "2 lần / tháng",
  monthly: "1 lần / tháng",
};

function formatDisplayDate(iso: string, today: string): string {
  const [y, m, d] = iso.split("-");
  if (iso === today) return `Hôm nay · ${d}/${m}/${y}`;
  if (iso === shiftDateString(today, -1)) return `Hôm qua · ${d}/${m}/${y}`;
  return `${d}/${m}/${y}`;
}

function compressImageForAi(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("File không phải ảnh hợp lệ."));
      img.onload = () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ base64: dataUrl, mimeType: file.type || "image/jpeg", previewUrl: dataUrl });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        resolve({ base64: compressed, mimeType: "image/jpeg", previewUrl: compressed });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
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
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>(data.savedFoods);

  useEffect(() => {
    setCoins(data.profile.coins);
    setGoal(data.goal);
    setWeightLogs(data.weightLogs);
    setCalorieLogs(data.calorieLogs);
    setSavedFoods(data.savedFoods);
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
  const [waistInput, setWaistInput] = useState<string>(
    selectedDayWeight?.waistCm ? String(selectedDayWeight.waistCm) : ""
  );
  const [weightNote, setWeightNote] = useState<string>(selectedDayWeight?.note ?? "");
  const weightInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedDayWeight) {
      setWeightInput(String(selectedDayWeight.weightKg));
      setWaistInput(selectedDayWeight.waistCm ? String(selectedDayWeight.waistCm) : "");
      setWeightNote(selectedDayWeight.note ?? "");
    } else if (weightLogs[0]) {
      setWeightInput(String(weightLogs[0].weightKg));
      setWaistInput("");
      setWeightNote("");
    }
  }, [selectedDate, selectedDayWeight, weightLogs]);

  // Calorie entry form state
  const [entryType, setEntryType] = useState<CalorieEntryType>("intake");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [foodName, setFoodName] = useState("");
  const [foodEmoji, setFoodEmoji] = useState("🍽️");
  const [caloriesInput, setCaloriesInput] = useState("");
  const [showMacrosInput, setShowMacrosInput] = useState(false);
  const [proteinInput, setProteinInput] = useState("");
  const [carbsInput, setCarbsInput] = useState("");
  const [fatInput, setFatInput] = useState("");
  const [sodiumInput, setSodiumInput] = useState("");
  const [sugarInput, setSugarInput] = useState("");
  const [saveFoodChecked, setSaveFoodChecked] = useState(false);
  const [autoAiMacros, setAutoAiMacros] = useState(true);

  // AI food analyzer state
  const [aiDescription, setAiDescription] = useState("");
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Quick presets & saved foods browser
  const [presetTab, setPresetTab] = useState<"saved" | "vn">(
    data.savedFoods.length > 0 ? "saved" : "vn"
  );
  const [presetSearch, setPresetSearch] = useState("");

  // Goal modal state
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);

  // Initial body profile setup (height once + current weight + optional age/gender/schedule)
  const needsInitialSetup = goal.heightCm === null || weightLogs.length === 0;
  const [setupHeightInput, setSetupHeightInput] = useState(
    goal.heightCm !== null ? String(goal.heightCm) : ""
  );
  const [setupWeightInput, setSetupWeightInput] = useState(
    weightLogs[0] ? String(weightLogs[0].weightKg) : ""
  );
  const [setupAgeInput, setSetupAgeInput] = useState(
    goal.age !== null ? String(goal.age) : ""
  );
  const [setupGender, setSetupGender] = useState<Gender | "">(
    goal.gender ?? ""
  );
  const [setupActivity, setSetupActivity] = useState<ActivityLevel>(
    goal.activityLevel
  );
  const [setupGoalMode, setSetupGoalMode] = useState<GoalMode>(goal.goalMode);
  const [setupFrequency, setSetupFrequency] = useState<WeighInFrequency>(
    goal.weighInFrequency
  );

  // Inline height edit state
  const [isEditingHeight, setIsEditingHeight] = useState(false);
  const [inlineHeightInput, setInlineHeightInput] = useState(
    goal.heightCm !== null ? String(goal.heightCm) : ""
  );

  useEffect(() => {
    if (goal.heightCm !== null) {
      setSetupHeightInput(String(goal.heightCm));
      setInlineHeightInput(String(goal.heightCm));
    }
    if (goal.age !== null) setSetupAgeInput(String(goal.age));
    if (goal.gender) setSetupGender(goal.gender);
    setSetupActivity(goal.activityLevel);
    setSetupGoalMode(goal.goalMode);
    setSetupFrequency(goal.weighInFrequency);
    if (weightLogs[0]) {
      setSetupWeightInput(String(weightLogs[0].weightKg));
    }
  }, [goal, weightLogs]);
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
  const [goalAge, setGoalAge] = useState(
    goal.age !== null ? String(goal.age) : ""
  );
  const [goalGender, setGoalGender] = useState<Gender | "">(goal.gender ?? "");
  const [goalActivity, setGoalActivity] = useState<ActivityLevel>(goal.activityLevel);
  const [goalMode, setGoalMode] = useState<GoalMode>(goal.goalMode);
  const [goalFrequency, setGoalFrequency] = useState<WeighInFrequency>(
    goal.weighInFrequency
  );

  const openGoalModal = () => {
    setGoalCalTarget(String(goal.dailyCalorieTarget));
    setGoalTargetWeight(goal.targetWeightKg !== null ? String(goal.targetWeightKg) : "");
    setGoalStartWeight(goal.startWeightKg !== null ? String(goal.startWeightKg) : "");
    setGoalHeightCm(goal.heightCm !== null ? String(goal.heightCm) : "");
    setGoalProtein(goal.proteinTargetG !== null ? String(goal.proteinTargetG) : "");
    setGoalCarbs(goal.carbsTargetG !== null ? String(goal.carbsTargetG) : "");
    setGoalFat(goal.fatTargetG !== null ? String(goal.fatTargetG) : "");
    setGoalAge(goal.age !== null ? String(goal.age) : "");
    setGoalGender(goal.gender ?? "");
    setGoalActivity(goal.activityLevel);
    setGoalMode(goal.goalMode);
    setGoalFrequency(goal.weighInFrequency);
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

    const parsedWaist = waistInput ? Number(waistInput.replace(",", ".")) : null;
    if (parsedWaist !== null && (!Number.isFinite(parsedWaist) || parsedWaist < 30 || parsedWaist > 250)) {
      setErrorMsg("Vòng eo phải nằm trong khoảng 30–250 cm.");
      return;
    }

    startTransition(async () => {
      const res = await logWeightAction({
        weightKg: parsed,
        waistCm: parsedWaist,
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
        waistCm: parsedWaist !== null ? Math.round(parsedWaist * 10) / 10 : null,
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
    sodiumMg?: number | null;
    sugarG?: number | null;
    saveFood?: boolean;
    emoji?: string;
    savedFoodId?: string;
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
        sodiumMg: payload.sodiumMg ?? null,
        sugarG: payload.sugarG ?? null,
        coinsAwarded: res.coinsAwarded ?? 0,
        createdAt: new Date().toISOString(),
      };
      setCalorieLogs((prev) => [optimistic, ...prev]);

      if (payload.saveFood && res.savedFoodId) {
        const newSaved: SavedFood = {
          id: res.savedFoodId,
          name: payload.name,
          emoji: payload.emoji || "🍽️",
          mealType: payload.mealType === "exercise" ? "other" : payload.mealType,
          calories: Math.round(payload.calories),
          proteinG: payload.proteinG ?? null,
          carbsG: payload.carbsG ?? null,
          fatG: payload.fatG ?? null,
          sodiumMg: payload.sodiumMg ?? null,
          sugarG: payload.sugarG ?? null,
          useCount: 1,
          createdAt: new Date().toISOString(),
        };
        setSavedFoods((prev) => [newSaved, ...prev]);
        setPresetTab("saved");
      }

      showSuccessToast(
        `${payload.entryType === "burn" ? "🔥 Đã ghi đốt" : "🍽️ Đã thêm"} ${payload.name} (${payload.calories} kcal)`,
        res.coinsAwarded
      );
      router.refresh();
    });
  };

  const runAiFoodAnalysis = async (opts?: {
    imageBase64?: string;
    mimeType?: string;
    previewUrl?: string;
  }) => {
    const desc = aiDescription.trim();
    if (!opts?.imageBase64 && !desc) {
      setErrorMsg("Vui lòng chụp/chọn ảnh hoặc nhập mô tả món ăn trước.");
      return;
    }

    setErrorMsg(null);
    setIsAnalyzingAi(true);
    if (opts?.previewUrl) setAiPreviewUrl(opts.previewUrl);

    try {
      const res = await fetch("/api/health/analyze-food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: opts?.imageBase64,
          mimeType: opts?.mimeType,
          description: desc || undefined,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        data?: {
          name: string;
          emoji: string;
          mealType: MealType;
          calories: number;
          proteinG: number;
          carbsG: number;
          fatG: number;
          sodiumMg: number;
          sugarG: number;
          note: string;
        };
      };

      if (!res.ok || !json.data) {
        setErrorMsg(json.error || "Không thể phân tích món ăn.");
        return;
      }

      const d = json.data;
      setEntryType("intake");
      setFoodName(d.name);
      setFoodEmoji(d.emoji || "🍽️");
      setMealType(d.mealType);
      setCaloriesInput(String(d.calories));
      setProteinInput(String(d.proteinG));
      setCarbsInput(String(d.carbsG));
      setFatInput(String(d.fatG));
      setSodiumInput(String(d.sodiumMg));
      setSugarInput(String(d.sugarG));
      setShowMacrosInput(true);
      setSaveFoodChecked(true);
      setAiNote(d.note);
      setToast("✨ AI đã ước lượng xong! Kiểm tra lại rồi bấm Thêm vào nhật ký.");
      setTimeout(() => setToast(null), 4000);
    } catch {
      setErrorMsg("Lỗi kết nối khi phân tích ảnh món ăn.");
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleAiImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressImageForAi(file);
      await runAiFoodAnalysis({
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
        previewUrl: compressed.previewUrl,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể xử lý ảnh."
      );
    }
  };

  const handleAddCustomCalorie = async (e: React.FormEvent) => {
    e.preventDefault();
    const kcal = Math.round(Number(caloriesInput));
    const trimmedName = foodName.trim();
    if (!trimmedName) {
      setErrorMsg("Vui lòng nhập tên món ăn hoặc hoạt động.");
      return;
    }
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 10000) {
      setErrorMsg("Calories phải từ 1 đến 10.000 kcal.");
      return;
    }

    let finalProtein: number | null = proteinInput !== "" ? Number(proteinInput) : null;
    let finalCarbs: number | null = carbsInput !== "" ? Number(carbsInput) : null;
    let finalFat: number | null = fatInput !== "" ? Number(fatInput) : null;
    let finalSodium: number | null = sodiumInput !== "" ? Number(sodiumInput) : null;
    let finalSugar: number | null = sugarInput !== "" ? Number(sugarInput) : null;
    let finalEmoji = foodEmoji;

    const allMacrosEmpty =
      finalProtein === null &&
      finalCarbs === null &&
      finalFat === null &&
      finalSodium === null &&
      finalSugar === null;

    if (entryType === "intake" && autoAiMacros && allMacrosEmpty) {
      setIsAnalyzingAi(true);
      try {
        const res = await fetch("/api/health/analyze-food", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: trimmedName,
            targetCalories: kcal,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: {
              emoji?: string;
              proteinG?: number;
              carbsG?: number;
              fatG?: number;
              sodiumMg?: number;
              sugarG?: number;
            };
          };
          if (json.data) {
            finalProtein = json.data.proteinG ?? null;
            finalCarbs = json.data.carbsG ?? null;
            finalFat = json.data.fatG ?? null;
            finalSodium = json.data.sodiumMg ?? null;
            finalSugar = json.data.sugarG ?? null;
            if (json.data.emoji) finalEmoji = json.data.emoji;
          }
        } else {
          const errJson = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          setErrorMsg(
            `Đã lưu calories, nhưng AI chưa ước lượng được dinh dưỡng: ${
              errJson?.error || `Lỗi ${res.status}`
            }`
          );
        }
      } catch {
        setErrorMsg(
          "Đã lưu calories, nhưng không thể kết nối AI để ước lượng dinh dưỡng."
        );
      } finally {
        setIsAnalyzingAi(false);
      }
    }

    submitCalorieEntry({
      name: trimmedName,
      calories: kcal,
      entryType,
      mealType: entryType === "burn" ? "exercise" : mealType,
      proteinG: finalProtein,
      carbsG: finalCarbs,
      fatG: finalFat,
      sodiumMg: finalSodium,
      sugarG: finalSugar,
      saveFood: entryType === "intake" && saveFoodChecked,
      emoji: finalEmoji,
    });

    setFoodName("");
    setFoodEmoji("🍽️");
    setCaloriesInput("");
    setProteinInput("");
    setCarbsInput("");
    setFatInput("");
    setSodiumInput("");
    setSugarInput("");
    setSaveFoodChecked(false);
    setAiDescription("");
    setAiPreviewUrl(null);
    setAiNote(null);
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
      sodiumMg: preset.sodiumMg ?? null,
      sugarG: preset.sugarG ?? null,
    });
  };

  const handleSavedFoodClick = (item: SavedFood) => {
    submitCalorieEntry({
      name: item.name,
      calories: item.calories,
      entryType: "intake",
      mealType: item.mealType,
      proteinG: item.proteinG,
      carbsG: item.carbsG,
      fatG: item.fatG,
      sodiumMg: item.sodiumMg,
      sugarG: item.sugarG,
      savedFoodId: item.id,
    });
  };

  const handleDeleteSavedFood = (id: string) => {
    setSavedFoods((prev) => prev.filter((s) => s.id !== id));
    startTransition(async () => {
      const res = await deleteSavedFoodAction(id);
      if (res.error) setErrorMsg(res.error);
      router.refresh();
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

  const handleSaveInitialSetup = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeight =
      goal.heightCm !== null
        ? goal.heightCm
        : Number(setupHeightInput.replace(",", "."));
    const parsedWeight = Number(setupWeightInput.replace(",", "."));

    if (!Number.isFinite(parsedHeight) || parsedHeight < 80 || parsedHeight > 250) {
      setErrorMsg("Vui lòng nhập chiều cao hợp lệ (80–250 cm).");
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight < 20 || parsedWeight > 350) {
      setErrorMsg("Vui lòng nhập cân nặng hiện tại hợp lệ (20–350 kg).");
      return;
    }

    const parsedAge = setupAgeInput ? Math.round(Number(setupAgeInput)) : null;
    if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 10 || parsedAge > 120)) {
      setErrorMsg("Tuổi phải nằm trong khoảng 10–120.");
      return;
    }
    const parsedGender: Gender | null =
      setupGender === "male" || setupGender === "female" ? setupGender : null;

    startTransition(async () => {
      let earnedCoins = 0;
      const computedTdee = computeBmrTdee(
        parsedWeight,
        parsedHeight,
        parsedAge,
        parsedGender,
        setupActivity,
        setupGoalMode
      );

      const profileRes = await saveBodyProfileAction({
        heightCm: Math.round(parsedHeight * 10) / 10,
        age: parsedAge,
        gender: parsedGender,
        activityLevel: setupActivity,
        goalMode: setupGoalMode,
        weighInFrequency: setupFrequency,
        ...(computedTdee ? { dailyCalorieTarget: computedTdee.recommendedCalories } : {}),
      });
      if (profileRes.error) {
        setErrorMsg(profileRes.error);
        return;
      }

      setGoal((prev) => ({
        ...prev,
        heightCm: Math.round(parsedHeight * 10) / 10,
        age: parsedAge,
        gender: parsedGender,
        activityLevel: setupActivity,
        goalMode: setupGoalMode,
        weighInFrequency: setupFrequency,
        ...(computedTdee ? { dailyCalorieTarget: computedTdee.recommendedCalories } : {}),
      }));

      const shouldLogWeight =
        weightLogs.length === 0 ||
        (weightLogs[0] && Math.abs(weightLogs[0].weightKg - parsedWeight) >= 0.01);

      if (shouldLogWeight) {
        const wRes = await logWeightAction({
          weightKg: parsedWeight,
          date: data.today,
        });
        if (wRes.error) {
          setErrorMsg(wRes.error);
          return;
        }
        earnedCoins = wRes.coinsAwarded ?? 0;
        const optimisticEntry: WeightLog = {
          id: wRes.logId ?? `temp-${Date.now()}`,
          date: data.today,
          weightKg: Math.round(parsedWeight * 100) / 100,
          waistCm: null,
          note: null,
          coinsAwarded: earnedCoins,
          createdAt: new Date().toISOString(),
        };
        setWeightLogs((prev) => {
          const filtered = prev.filter((w) => w.date !== data.today);
          return [optimisticEntry, ...filtered].sort((a, b) =>
            b.date.localeCompare(a.date)
          );
        });
      }

      showSuccessToast(
        "Đã lưu thông số cơ thể! Chiều cao của bạn đã được lưu tự động.",
        earnedCoins
      );
      router.refresh();
    });
  };

  const handleSaveInlineHeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(inlineHeightInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 80 || parsed > 250) {
      setErrorMsg("Chiều cao phải nằm trong khoảng 80–250 cm.");
      return;
    }
    startTransition(async () => {
      const res = await saveHeightAction(parsed);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      const rounded = Math.round(parsed * 10) / 10;
      setGoal((prev) => ({ ...prev, heightCm: rounded }));
      setIsEditingHeight(false);
      showSuccessToast(`Đã cập nhật chiều cao ${rounded} cm`);
      router.refresh();
    });
  };

  const handleApplyRecommendedCalories = () => {
    if (!stats.bmrTdee) return;
    const rec = stats.bmrTdee.recommendedCalories;
    startTransition(async () => {
      const res = await saveBodyProfileAction({ dailyCalorieTarget: rec });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setGoal((prev) => ({ ...prev, dailyCalorieTarget: rec }));
      showSuccessToast(`Đã áp dụng mục tiêu ${rec.toLocaleString()} kcal/ngày theo TDEE`);
      router.refresh();
    });
  };

  const handleChangeFrequency = (freq: WeighInFrequency) => {
    setGoal((prev) => ({ ...prev, weighInFrequency: freq }));
    startTransition(async () => {
      const res = await saveBodyProfileAction({ weighInFrequency: freq });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      showSuccessToast(`Đã đặt lịch nhắc đo: ${FREQUENCY_LABELS[freq]}`);
      router.refresh();
    });
  };

  const handleAutoFillTdeeInModal = () => {
    const w = stats.latestWeight?.weightKg ?? (goalStartWeight ? Number(goalStartWeight) : null);
    const h = goalHeightCm ? Number(goalHeightCm.replace(",", ".")) : goal.heightCm;
    const a = goalAge ? Math.round(Number(goalAge)) : null;
    const g: Gender | null =
      goalGender === "male" || goalGender === "female" ? goalGender : null;

    const computed = computeBmrTdee(w, h, a, g, goalActivity, goalMode);
    if (!computed) {
      setErrorMsg("Vui lòng nhập đủ Chiều cao, Cân nặng, Tuổi và Giới tính để tính TDEE.");
      return;
    }
    setGoalCalTarget(String(computed.recommendedCalories));
    setGoalProtein(String(computed.recommendedMacros.proteinG));
    setGoalCarbs(String(computed.recommendedMacros.carbsG));
    setGoalFat(String(computed.recommendedMacros.fatG));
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
      age: goalAge ? Math.round(Number(goalAge)) : null,
      gender: goalGender === "male" || goalGender === "female" ? goalGender : null,
      activityLevel: goalActivity,
      goalMode,
      weighInFrequency: goalFrequency,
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

  // Calorie Ring math (exercise burn is tracked separately and does NOT add to daily food budget)
  const remainingCalories = goal.dailyCalorieTarget - stats.selectedDayCalories.intake;
  const isOverBudget = remainingCalories < 0;
  const ringRatio = Math.min(
    1,
    Math.max(0, stats.selectedDayCalories.intake / Math.max(1, goal.dailyCalorieTarget))
  );
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - ringRatio);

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

          {/* Initial Body Profile Setup (shown until height + at least 1 weight log exist) */}
          {needsInitialSetup && (
            <section className="rounded-[28px] bg-gradient-to-br from-emerald-50 via-[#fbf7ef] to-amber-50 border-2 border-emerald-300/80 p-5 md:p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-emerald-950 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Thiết lập chỉ số cơ thể</span>
                  </h2>
                  <p className="text-xs font-semibold text-emerald-900/70 mt-1">
                    {goal.heightCm === null
                      ? "Nhập chiều cao (chỉ cần nhập 1 lần, tự động lưu và có thể sửa lại bất cứ lúc nào) cùng cân nặng hiện tại để tính BMI và khoảng cân nặng lý tưởng."
                      : "Chiều cao đã được lưu. Hãy nhập cân nặng hiện tại của bạn để bắt đầu theo dõi!"}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveInitialSetup} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  {goal.heightCm === null ? (
                    <div className="space-y-1">
                      <label className="text-[11px] font-black text-stone-700 flex items-center gap-1">
                        <Ruler className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Chiều cao (cm) *</span>
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="80"
                        max="250"
                        required
                        value={setupHeightInput}
                        onChange={(e) => setSetupHeightInput(e.target.value)}
                        placeholder="vd: 170"
                        className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm font-black text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white/80 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-bold text-stone-500">
                          Chiều cao đã lưu
                        </div>
                        <div className="text-sm font-black text-emerald-900">
                          {goal.heightCm} cm
                        </div>
                      </div>
                      <Ruler className="w-4 h-4 text-emerald-600" />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-[11px] font-black text-stone-700 flex items-center gap-1">
                      <Scale className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Cân nặng hiện tại (kg) *</span>
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="20"
                      max="350"
                      required
                      value={setupWeightInput}
                      onChange={(e) => setSetupWeightInput(e.target.value)}
                      placeholder="vd: 62.5"
                      className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm font-black text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-black text-stone-700 flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Lịch nhắc đo cân nặng</span>
                    </label>
                    <select
                      value={setupFrequency}
                      onChange={(e) =>
                        setSetupFrequency(e.target.value as WeighInFrequency)
                      }
                      className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    >
                      <option value="weekly">1 lần / tuần (Khuyên dùng)</option>
                      <option value="biweekly">2 lần / tháng</option>
                      <option value="monthly">1 lần / tháng</option>
                    </select>
                  </div>
                </div>

                {/* Optional 1-time BMR/TDEE fields */}
                <div className="pt-2 border-t border-emerald-200/70">
                  <div className="text-[11px] font-bold text-emerald-900/75 mb-2">
                    Tuỳ chọn (nhập 1 lần để tự tính BMR, TDEE &amp; gợi ý Calo):
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <input
                      type="number"
                      min="10"
                      max="120"
                      value={setupAgeInput}
                      onChange={(e) => setSetupAgeInput(e.target.value)}
                      placeholder="Tuổi (vd: 26)"
                      className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-stone-800"
                    />
                    <select
                      value={setupGender}
                      onChange={(e) =>
                        setSetupGender(e.target.value as Gender | "")
                      }
                      className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-stone-800"
                    >
                      <option value="">Giới tính...</option>
                      <option value="male">Nam</option>
                      <option value="female">Nữ</option>
                    </select>
                    <select
                      value={setupActivity}
                      onChange={(e) =>
                        setSetupActivity(e.target.value as ActivityLevel)
                      }
                      className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-stone-800"
                    >
                      {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={setupGoalMode}
                      onChange={(e) =>
                        setSetupGoalMode(e.target.value as GoalMode)
                      }
                      className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-stone-800"
                    >
                      {Object.entries(GOAL_MODE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full sm:w-auto py-2.5 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    Lưu &amp; Bắt đầu
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Periodic Weigh-in Reminder Banner */}
          {!needsInitialSetup && stats.weighInSchedule.isDue && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300/80 text-amber-950 shadow-xs">
              <div className="flex items-center gap-2.5">
                <CalendarClock className="w-4 h-4 text-amber-700 shrink-0" />
                <div className="text-xs font-bold">
                  <span>
                    Đến lịch đo định kỳ ({FREQUENCY_LABELS[goal.weighInFrequency]}) rồi!
                  </span>
                  {stats.weighInSchedule.daysSinceLast !== null && (
                    <span className="text-amber-800/75 font-semibold ml-1">
                      (Lần đo trước cách đây {stats.weighInSchedule.daysSinceLast} ngày)
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(data.today);
                  weightInputRef.current?.focus();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-black active:scale-95 transition-all"
              >
                Đo ngay
              </button>
            </div>
          )}

          {/* Hero Summary Cards: Calories Budget + Weight Snapshot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Calorie Budget Card */}
            <section className="rounded-[28px] bg-gradient-to-b from-[#fbf7ef] via-[#f7f0e3] to-[#f2e8d6] border border-amber-200/70 p-5 md:p-6 shadow-xs flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-500" />
                    <span>Ngân sách Calories</span>
                  </h2>
                  <p className="text-[11px] font-semibold text-amber-900/60 mt-0.5">
                    Mục tiêu ăn: {goal.dailyCalorieTarget.toLocaleString()} kcal / ngày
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
                <div className="relative w-32 h-32 sm:w-36 sm:h-36 shrink-0 flex items-center justify-center">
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

                {/* Intake / Burn / Target Breakdown */}
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between text-xs bg-white/80 rounded-xl px-3 py-2 border border-amber-200/60">
                    <span className="font-bold text-stone-600">🍽️ Đã nạp</span>
                    <span
                      className={`font-black ${
                        isOverBudget ? "text-rose-600" : "text-amber-900"
                      }`}
                    >
                      {stats.selectedDayCalories.intake.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs bg-white/80 rounded-xl px-3 py-2 border border-amber-200/60">
                    <span className="font-bold text-stone-600">🎯 Mục tiêu ăn</span>
                    <span className="font-black text-emerald-700">
                      {goal.dailyCalorieTarget.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs bg-white/90 rounded-xl px-3 py-2 border border-sky-200/70">
                    <span className="font-bold text-stone-600">🔥 Tập luyện (riêng)</span>
                    <span className="font-black text-sky-700">
                      {stats.selectedDayCalories.burn.toLocaleString()} kcal
                    </span>
                  </div>
                </div>
              </div>

              {/* Macros Strip (always visible for balanced layout) */}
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
                      className="rounded-xl bg-white/75 px-2.5 py-2 border border-amber-200/50"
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

              {/* WHO Sodium & Sugar Strip (always visible) */}
              <div className="grid grid-cols-2 gap-2">
                {(() => {
                  const na = Math.round(stats.selectedDayCalories.sodiumMg);
                  const naPct = Math.min(
                    100,
                    Math.round((na / WHO_SODIUM_LIMIT_MG) * 100)
                  );
                  const naOver = na > WHO_SODIUM_LIMIT_MG;
                  return (
                    <div
                      className={`rounded-xl px-2.5 py-2 border ${
                        naOver
                          ? "bg-rose-50/80 border-rose-200"
                          : "bg-white/75 border-amber-200/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-stone-500">
                          🧂 Natri (Muối)
                        </span>
                        {naOver && (
                          <span className="text-[9px] font-black text-rose-600">
                            Dễ tích nước
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-black text-stone-800 mt-0.5">
                        {na.toLocaleString()}mg
                        <span className="text-[10px] font-semibold text-stone-400">
                          {" "}
                          / {WHO_SODIUM_LIMIT_MG.toLocaleString()}mg
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            naOver ? "bg-rose-500" : "bg-sky-500"
                          }`}
                          style={{ width: `${naPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}
                {(() => {
                  const sg =
                    Math.round(stats.selectedDayCalories.sugarG * 10) / 10;
                  const sgPct = Math.min(
                    100,
                    Math.round((sg / WHO_SUGAR_MAX_G) * 100)
                  );
                  const sgHigh = sg > WHO_SUGAR_MAX_G;
                  const sgMid = !sgHigh && sg > WHO_SUGAR_IDEAL_G;
                  return (
                    <div
                      className={`rounded-xl px-2.5 py-2 border ${
                        sgHigh
                          ? "bg-rose-50/80 border-rose-200"
                          : sgMid
                          ? "bg-amber-50/90 border-amber-300"
                          : "bg-white/75 border-amber-200/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-stone-500">
                          🍬 Đường
                        </span>
                        {(sgHigh || sgMid) && (
                          <span
                            className={`text-[9px] font-black ${
                              sgHigh ? "text-rose-600" : "text-amber-700"
                            }`}
                          >
                            {sgHigh ? "Vượt 50g" : "Trên 25g"}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-black text-stone-800 mt-0.5">
                        {sg}g
                        <span className="text-[10px] font-semibold text-stone-400">
                          {" "}
                          / {WHO_SUGAR_IDEAL_G}g WHO
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            sgHigh
                              ? "bg-rose-500"
                              : sgMid
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                          }`}
                          style={{ width: `${sgPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Quick AI & Log Shortcut Bar */}
              <div className="mt-auto pt-2 border-t border-amber-200/60 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("calories");
                    setEntryType("intake");
                    setTimeout(() => {
                      document
                        .getElementById("calorie-entry-section")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      cameraInputRef.current?.click();
                    }, 50);
                  }}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-black shadow-2xs active:scale-[0.99] transition-all"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Chụp món tính AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("calories");
                    setEntryType("intake");
                    setTimeout(() => {
                      document
                        .getElementById("calorie-entry-section")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      galleryInputRef.current?.click();
                    }, 50);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white hover:bg-amber-50 border border-amber-300/80 text-amber-900 text-xs font-black shadow-2xs active:scale-[0.99] transition-all"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Chọn ảnh</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("calories");
                    setTimeout(() => {
                      document
                        .getElementById("calorie-entry-section")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 50);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/80 hover:bg-white border border-stone-200 text-stone-700 text-xs font-bold transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ghi món</span>
                </button>
              </div>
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

                {/* BMI (Chuẩn Châu Á) + Editable Height */}
                <div className="flex flex-col items-end gap-1.5">
                  {stats.bmi && (
                    <div
                      className={`px-2.5 py-1 rounded-xl border text-right ${
                        BMI_META[stats.bmi.category].className
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase opacity-75">
                        BMI (Châu Á)
                      </div>
                      <div className="text-xs font-black">
                        {stats.bmi.value} · {BMI_META[stats.bmi.category].label}
                      </div>
                    </div>
                  )}

                  {goal.heightCm !== null && !isEditingHeight && (
                    <button
                      type="button"
                      onClick={() => {
                        setInlineHeightInput(String(goal.heightCm));
                        setIsEditingHeight(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-stone-100 hover:bg-stone-200/80 border border-stone-200 text-[11px] font-bold text-stone-600 transition-colors"
                      title="Chỉnh sửa chiều cao"
                    >
                      <Ruler className="w-3 h-3 text-stone-500" />
                      <span>{goal.heightCm} cm</span>
                      <Pencil className="w-2.5 h-2.5 text-stone-400" />
                    </button>
                  )}

                  {isEditingHeight && (
                    <form
                      onSubmit={handleSaveInlineHeight}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="number"
                        step="0.5"
                        min="80"
                        max="250"
                        required
                        autoFocus
                        value={inlineHeightInput}
                        onChange={(e) => setInlineHeightInput(e.target.value)}
                        className="w-16 rounded-lg border border-emerald-400 bg-white px-2 py-0.5 text-xs font-black text-stone-800 focus:outline-none"
                      />
                      <span className="text-[10px] font-bold text-stone-500">cm</span>
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingHeight(false)}
                        className="px-1.5 py-0.5 rounded-lg bg-stone-100 text-stone-600 text-[10px] font-bold hover:bg-stone-200"
                      >
                        ✕
                      </button>
                    </form>
                  )}
                </div>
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

              {/* Derived Body Insights (Healthy Range, Water, WHtR, BMR/TDEE) */}
              {(stats.healthyWeightRange || stats.dailyWaterLiters || stats.whtr) && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {stats.healthyWeightRange && (
                    <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2">
                      <div className="text-[10px] font-bold text-emerald-800/80">
                        Cân nặng lý tưởng
                      </div>
                      <div className="text-xs font-black text-emerald-950 mt-0.5">
                        {stats.healthyWeightRange.minKg} – {stats.healthyWeightRange.maxKg} kg
                      </div>
                    </div>
                  )}
                  {stats.dailyWaterLiters && (
                    <div className="rounded-2xl bg-sky-50/70 border border-sky-200/70 px-3 py-2">
                      <div className="text-[10px] font-bold text-sky-800/80 flex items-center gap-1">
                        <Droplets className="w-3 h-3" />
                        <span>Nước / ngày</span>
                      </div>
                      <div className="text-xs font-black text-sky-950 mt-0.5">
                        ~{stats.dailyWaterLiters} lít
                      </div>
                    </div>
                  )}
                  {stats.whtr && (
                    <div
                      className={`rounded-2xl border px-3 py-2 ${
                        WHTR_META[stats.whtr.status].className
                      }`}
                    >
                      <div className="text-[10px] font-bold opacity-80">
                        WHtR (Eo/Cao)
                      </div>
                      <div className="text-xs font-black mt-0.5">
                        {stats.whtr.ratio} · {WHTR_META[stats.whtr.status].label}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* BMR / TDEE Card or Prompt */}
              {stats.bmrTdee ? (
                <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-black text-amber-950">
                      BMR {stats.bmrTdee.bmr.toLocaleString()}
                    </span>
                    <span className="text-amber-900/60 mx-1.5">·</span>
                    <span className="font-black text-amber-950">
                      TDEE {stats.bmrTdee.tdee.toLocaleString()} kcal
                    </span>
                    <div className="text-[11px] font-semibold text-amber-900/75 mt-0.5">
                      Gợi ý ({GOAL_MODE_LABELS[goal.goalMode]}):{" "}
                      <strong className="text-amber-950">
                        {stats.bmrTdee.recommendedCalories.toLocaleString()} kcal/ngày
                      </strong>
                    </div>
                  </div>
                  {goal.dailyCalorieTarget !== stats.bmrTdee.recommendedCalories && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleApplyRecommendedCalories}
                      className="px-2.5 py-1 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-black transition-colors disabled:opacity-50"
                    >
                      Áp dụng
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={openGoalModal}
                  className="w-full text-left rounded-2xl bg-stone-50 hover:bg-amber-50/70 border border-dashed border-stone-300 px-3.5 py-2 text-[11px] font-bold text-stone-600 transition-colors"
                >
                  ✨ Thêm tuổi &amp; giới tính để tự tính BMR, TDEE và gợi ý Calo chuẩn
                </button>
              )}

              {/* Periodic Weigh-in Schedule Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-stone-50 rounded-xl px-3 py-2 border border-stone-200/70">
                <div className="flex items-center gap-1.5 font-bold text-stone-600">
                  <CalendarClock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {stats.weighInSchedule.isDue
                      ? "Đã đến lịch đo định kỳ"
                      : `Lần đo tới: còn ${stats.weighInSchedule.daysUntilNext} ngày (${stats.weighInSchedule.nextDueDate.split("-").reverse().join("/")})`}
                  </span>
                </div>
                <select
                  value={goal.weighInFrequency}
                  onChange={(e) =>
                    handleChangeFrequency(e.target.value as WeighInFrequency)
                  }
                  aria-label="Tần suất nhắc đo"
                  className="rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-bold text-stone-700"
                >
                  <option value="weekly">1 lần / tuần</option>
                  <option value="biweekly">2 lần / tháng</option>
                  <option value="monthly">1 lần / tháng</option>
                </select>
              </div>

              {/* Quick Weigh-in Form */}
              <form
                onSubmit={handleLogWeight}
                className="pt-3 border-t border-stone-200/70 space-y-2.5"
              >
                <div className="text-[11px] font-black text-stone-600">
                  {selectedDayWeight
                    ? `Cập nhật chỉ số (${formatDisplayDate(selectedDate, data.today)})`
                    : `Ghi nhận chỉ số (${formatDisplayDate(selectedDate, data.today)})`}
                </div>
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <div className="relative w-26 shrink-0">
                    <input
                      ref={weightInputRef}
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
                  <div className="relative w-24 shrink-0">
                    <input
                      type="number"
                      step="0.5"
                      min="30"
                      max="250"
                      value={waistInput}
                      onChange={(e) => setWaistInput(e.target.value)}
                      placeholder="Eo"
                      title="Vòng eo (cm, tuỳ chọn)"
                      className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 pr-7 text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-stone-400">
                      cm
                    </span>
                  </div>
                  <input
                    type="text"
                    value={weightNote}
                    onChange={(e) => setWeightNote(e.target.value)}
                    placeholder="Ghi chú"
                    maxLength={200}
                    className="flex-1 min-w-[100px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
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
              <section
                id="calorie-entry-section"
                className="lg:col-span-5 rounded-[24px] bg-white/90 border border-stone-200/80 p-5 space-y-4 shadow-xs"
              >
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

                {/* AI Food Analyzer (Photo or Description, intake only) */}
                {entryType === "intake" && (
                  <div className="rounded-2xl bg-gradient-to-br from-amber-50/90 to-orange-50/60 border border-amber-200/80 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-amber-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>Phân tích món ăn bằng AI (Gemini)</span>
                      </span>
                      {aiPreviewUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setAiPreviewUrl(null);
                            setAiNote(null);
                          }}
                          className="text-[10px] font-bold text-stone-500 hover:text-stone-700"
                        >
                          Xóa ảnh
                        </button>
                      )}
                    </div>

                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleAiImageChange}
                      className="hidden"
                    />
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAiImageChange}
                      className="hidden"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isAnalyzingAi}
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300/80 text-xs font-black text-amber-900 shadow-2xs active:scale-[0.99] transition-all disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-700" />
                        <span>Chụp ảnh món</span>
                      </button>
                      <button
                        type="button"
                        disabled={isAnalyzingAi}
                        onClick={() => galleryInputRef.current?.click()}
                        className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300/80 text-xs font-black text-amber-900 shadow-2xs active:scale-[0.99] transition-all disabled:opacity-50"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-amber-700" />
                        <span>Chọn từ thư viện</span>
                      </button>
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={aiDescription}
                        onChange={(e) => setAiDescription(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void runAiFoodAnalysis();
                          }
                        }}
                        placeholder="Hoặc mô tả món (vd: 1 tô bún bò ít bún)..."
                        maxLength={200}
                        className="flex-1 min-w-0 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        disabled={isAnalyzingAi || !aiDescription.trim()}
                        onClick={() => void runAiFoodAnalysis()}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black shrink-0 disabled:opacity-40 transition-colors"
                      >
                        {isAnalyzingAi ? "..." : "Tính AI"}
                      </button>
                    </div>

                    {isAnalyzingAi && (
                      <div className="flex items-center gap-2 text-[11px] font-bold text-amber-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang nhận diện món, calo, muối & đường...</span>
                      </div>
                    )}

                    {(aiPreviewUrl || aiNote) && !isAnalyzingAi && (
                      <div className="flex items-start gap-2.5 rounded-xl bg-white/80 border border-amber-200/70 p-2">
                        {aiPreviewUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={aiPreviewUrl}
                            alt="Món ăn vừa chọn"
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-stone-200"
                          />
                        )}
                        <div className="text-[11px] text-stone-600 leading-snug">
                          <span className="font-bold text-amber-900">
                            Ước lượng AI:{" "}
                          </span>
                          {aiNote || "Kiểm tra lại số liệu bên dưới rồi bấm lưu."}
                        </div>
                      </div>
                    )}
                  </div>
                )}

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
                          ? "▾ Ẩn chỉ số Đạm / Tinh bột / Béo / Muối / Đường"
                          : "▸ Thêm Đạm / Carb / Béo / Muối / Đường (tuỳ chọn)"}
                      </button>
                      {showMacrosInput && (
                        <div className="space-y-2 mt-2">
                          <div className="grid grid-cols-3 gap-2">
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
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              min="0"
                              max="50000"
                              step="10"
                              value={sodiumInput}
                              onChange={(e) => setSodiumInput(e.target.value)}
                              placeholder="Natri / Muối (mg)"
                              className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-bold"
                            />
                            <input
                              type="number"
                              min="0"
                              max="1000"
                              step="0.5"
                              value={sugarInput}
                              onChange={(e) => setSugarInput(e.target.value)}
                              placeholder="Đường (g)"
                              className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>
                        </div>
                      )}
                      <div className="mt-2.5 space-y-2 rounded-xl bg-amber-50/60 border border-amber-200/70 p-2.5">
                        <label className="flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={autoAiMacros}
                            onChange={(e) => setAutoAiMacros(e.target.checked)}
                            className="rounded border-amber-300 text-amber-600 focus:ring-amber-400"
                          />
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>
                            Tự động dùng AI tính Đạm / Carb / Béo / Muối / Đường nếu để trống
                          </span>
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={saveFoodChecked}
                            onChange={(e) => setSaveFoodChecked(e.target.checked)}
                            className="rounded border-stone-300 text-amber-600 focus:ring-amber-400"
                          />
                          <Bookmark className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Lưu vào &ldquo;Món đã lưu&rdquo; để lần sau bấm lại 1 chạm</span>
                        </label>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isPending || isAnalyzingAi}
                    className={`w-full py-2.5 rounded-xl text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] transition-all disabled:opacity-50 ${
                      entryType === "burn"
                        ? "bg-sky-600 hover:bg-sky-700"
                        : "bg-amber-700 hover:bg-amber-800"
                    }`}
                  >
                    {isAnalyzingAi ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang nhờ AI tính chất dinh dưỡng...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>
                          {entryType === "burn"
                            ? "Ghi nhận vận động"
                            : "Thêm vào nhật ký"}
                        </span>
                      </>
                    )}
                  </button>
                </form>

                {/* 1-Tap Quick Presets & Saved Foods */}
                <div className="pt-3 border-t border-stone-200/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-black text-stone-500 uppercase tracking-wide">
                      Thêm nhanh 1 chạm
                    </div>
                    {entryType === "intake" && (
                      <div className="inline-flex rounded-lg bg-stone-100 p-0.5 text-[10px] font-black">
                        <button
                          type="button"
                          onClick={() => setPresetTab("saved")}
                          className={`px-2 py-1 rounded-md transition-colors ${
                            presetTab === "saved"
                              ? "bg-white text-amber-900 shadow-2xs"
                              : "text-stone-500 hover:text-stone-700"
                          }`}
                        >
                          ⭐ Món đã lưu ({savedFoods.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresetTab("vn")}
                          className={`px-2 py-1 rounded-md transition-colors ${
                            presetTab === "vn"
                              ? "bg-white text-amber-900 shadow-2xs"
                              : "text-stone-500 hover:text-stone-700"
                          }`}
                        >
                          🇻🇳 Món Việt ({QUICK_FOOD_PRESETS.length})
                        </button>
                      </div>
                    )}
                  </div>

                  {entryType === "intake" && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={presetSearch}
                        onChange={(e) => setPresetSearch(e.target.value)}
                        placeholder="Tìm nhanh món ăn (vd: phở, cơm, trứng)..."
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/70 pl-8 pr-3 py-1.5 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-300"
                      />
                    </div>
                  )}

                  {entryType === "burn" ? (
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_EXERCISE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={isPending}
                          onClick={() => handleQuickPreset(preset)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-50 hover:bg-sky-50 border border-stone-200 hover:border-sky-300 text-[11px] font-bold text-stone-700 active:scale-95 transition-all disabled:opacity-50"
                        >
                          <span>{preset.emoji}</span>
                          <span>{preset.name}</span>
                          <span className="text-[10px] font-black text-stone-400">
                            -{preset.calories}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : presetTab === "saved" ? (
                    savedFoods.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 px-3 py-3 text-[11px] font-semibold text-stone-500 text-center">
                        Chưa có món đã lưu. Dùng AI phân tích hoặc tick{" "}
                        <span className="font-bold text-amber-800">
                          &ldquo;Lưu vào Món của tôi&rdquo;
                        </span>{" "}
                        khi thêm món!
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                        {savedFoods
                          .filter((s) =>
                            s.name
                              .toLowerCase()
                              .includes(presetSearch.trim().toLowerCase())
                          )
                          .map((item) => (
                            <div
                              key={item.id}
                              className="inline-flex items-center rounded-xl bg-amber-50/70 border border-amber-200/80 overflow-hidden"
                            >
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleSavedFoodClick(item)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 hover:bg-amber-100/80 text-[11px] font-bold text-stone-800 active:scale-95 transition-all disabled:opacity-50"
                              >
                                <span>{item.emoji}</span>
                                <span>{item.name}</span>
                                <span className="text-[10px] font-black text-amber-700">
                                  +{item.calories}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedFood(item.id)}
                                className="px-1.5 py-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                aria-label={`Xóa món đã lưu ${item.name}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                      </div>
                    )
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                      {QUICK_FOOD_PRESETS.filter((p) =>
                        p.name
                          .toLowerCase()
                          .includes(presetSearch.trim().toLowerCase())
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
                            +{preset.calories}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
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
                                    item.fatG !== null ||
                                    item.sodiumMg !== null ||
                                    item.sugarG !== null) && (
                                    <div className="text-[10px] font-semibold text-stone-400 mt-0.5 flex flex-wrap gap-x-2">
                                      {item.proteinG !== null && <span>P {item.proteinG}g</span>}
                                      {item.carbsG !== null && <span>C {item.carbsG}g</span>}
                                      {item.fatG !== null && <span>F {item.fatG}g</span>}
                                      {item.sodiumMg !== null && item.sodiumMg > 0 && (
                                        <span>Na {Math.round(item.sodiumMg)}mg</span>
                                      )}
                                      {item.sugarG !== null && item.sugarG > 0 && (
                                        <span>Đường {item.sugarG}g</span>
                                      )}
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
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-black text-stone-700">
                    Mục tiêu Calories / ngày (kcal)
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoFillTdeeInModal}
                    className="text-[11px] font-black text-emerald-700 hover:underline"
                  >
                    ✨ Tính tự động theo TDEE
                  </button>
                </div>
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

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-amber-200/70">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Tuổi
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="120"
                    value={goalAge}
                    onChange={(e) => setGoalAge(e.target.value)}
                    placeholder="26"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Giới tính
                  </label>
                  <select
                    value={goalGender}
                    onChange={(e) => setGoalGender(e.target.value as Gender | "")}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="">Chọn...</option>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Mức vận động
                  </label>
                  <select
                    value={goalActivity}
                    onChange={(e) => setGoalActivity(e.target.value as ActivityLevel)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Chế độ mục tiêu
                  </label>
                  <select
                    value={goalMode}
                    onChange={(e) => setGoalMode(e.target.value as GoalMode)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    {Object.entries(GOAL_MODE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-stone-600">
                  Lịch nhắc đo cân nặng định kỳ
                </label>
                <select
                  value={goalFrequency}
                  onChange={(e) => setGoalFrequency(e.target.value as WeighInFrequency)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="weekly">1 lần / tuần</option>
                  <option value="biweekly">2 lần / tháng</option>
                  <option value="monthly">1 lần / tháng</option>
                </select>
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
