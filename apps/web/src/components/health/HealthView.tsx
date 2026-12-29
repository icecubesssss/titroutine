"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Pencil,
  Ruler,
  Scale,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { GuideButton } from "@/components/guide/GuideButton";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { WeightTrendChart } from "@/components/health/WeightTrendChart";
import {
  computeHealthStats,
  type HealthGoal,
  type HealthPageData,
  type WeightLog,
} from "@/lib/health";
import {
  deleteWeightLogAction,
  logWeightAction,
  saveHealthGoalAction,
  saveHeightAction,
} from "@/app/[locale]/actions";

const BMI_META = {
  underweight: {
    label: "Thiếu cân",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    barColor: "bg-sky-400",
    hint: "BMI < 18.5 — Nên bổ sung thêm dinh dưỡng và nghỉ ngơi hợp lý.",
  },
  normal: {
    label: "Bình thường",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barColor: "bg-emerald-500",
    hint: "BMI 18.5 – 22.9 (chuẩn châu Á) — Chỉ số rất tốt, tiếp tục duy trì nhé!",
  },
  overweight: {
    label: "Thừa cân",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    barColor: "bg-amber-400",
    hint: "BMI 23.0 – 24.9 — Vận động nhẹ đều đặn giúp quay lại vùng lý tưởng.",
  },
  obese: {
    label: "Béo phì",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    barColor: "bg-rose-500",
    hint: "BMI ≥ 25.0 — Nên đặt mục tiêu giảm cân từ từ, bền vững mỗi tuần.",
  },
} as const;

function formatDateVi(iso: string, today: string): string {
  if (iso === today) return "Hôm nay";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function bmiMarkerPercent(bmiValue: number): number {
  // Visual range 15 -> 32
  const clamped = Math.max(15, Math.min(32, bmiValue));
  return ((clamped - 15) / (32 - 15)) * 100;
}

export function HealthView({ data }: { data: HealthPageData }) {
  const router = useRouter();
  const locale = useLocale();
  const [isPending, startTransition] = useTransition();

  const [weightLogs, setWeightLogs] = useState<WeightLog[]>(data.weightLogs);
  const [goal, setGoal] = useState<HealthGoal>(data.goal);
  const [coins, setCoins] = useState(data.profile.coins);

  // Daily weight form
  const todayExisting = useMemo(
    () => weightLogs.find((w) => w.date === data.today) ?? null,
    [weightLogs, data.today]
  );
  const [weightDate, setWeightDate] = useState(data.today);
  const [weightInput, setWeightInput] = useState(
    todayExisting
      ? String(todayExisting.weightKg)
      : weightLogs[0]
      ? String(weightLogs[0].weightKg)
      : ""
  );
  const [weightNote, setWeightNote] = useState(todayExisting?.note ?? "");

  // Inline height / target weight editor
  const [editingMetrics, setEditingMetrics] = useState(!goal.heightCm);
  const [heightInput, setHeightInput] = useState(
    goal.heightCm ? String(goal.heightCm) : ""
  );
  const [targetWeightInput, setTargetWeightInput] = useState(
    goal.targetWeightKg ? String(goal.targetWeightKg) : ""
  );

  // Feedback banner
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const stats = useMemo(
    () => computeHealthStats(weightLogs, [], goal, data.today, data.today),
    [weightLogs, goal, data.today]
  );

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3500);
  };

  const handleLogWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(weightInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 300) {
      showToast("err", "Vui lòng nhập cân nặng hợp lệ (20 – 300 kg).");
      return;
    }

    startTransition(async () => {
      const res = await logWeightAction({
        weightKg: parsed,
        date: weightDate,
        note: weightNote.trim() || null,
      });

      if (res.error) {
        showToast("err", res.error);
        return;
      }

      const saved: WeightLog = {
        id: res.logId ?? `local-${weightDate}`,
        date: weightDate,
        weightKg: Math.round(parsed * 100) / 100,
        waistCm: null,
        note: weightNote.trim() || null,
        coinsAwarded: res.coinsAwarded ?? 0,
        createdAt: new Date().toISOString(),
      };
      setWeightLogs((prev) => {
        const withoutSameDate = prev.filter((w) => w.date !== saved.date);
        return [saved, ...withoutSameDate].sort((a, b) =>
          b.date.localeCompare(a.date)
        );
      });

      if ((res.coinsAwarded ?? 0) > 0) {
        setCoins((c) => c + (res.coinsAwarded ?? 0));
        confetti({
          particleCount: 45,
          spread: 60,
          origin: { y: 0.7 },
        });
        showToast(
          "ok",
          `Đã lưu ${parsed} kg! +${res.coinsAwarded} xu chăm chỉ 🪙`
        );
      } else {
        showToast("ok", `Đã cập nhật cân nặng ${parsed} kg.`);
      }
      setWeightNote("");
    });
  };

  const handleDeleteWeight = (logId: string) => {
    startTransition(async () => {
      const res = await deleteWeightLogAction(logId);
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      setWeightLogs((prev) => prev.filter((w) => w.id !== logId));
      showToast("ok", "Đã xóa bản ghi cân nặng.");
    });
  };

  const handleSaveMetrics = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeight = Number(heightInput.replace(",", "."));
    if (!Number.isFinite(parsedHeight) || parsedHeight < 80 || parsedHeight > 250) {
      showToast("err", "Chiều cao cần nằm trong khoảng 80 – 250 cm.");
      return;
    }
    const parsedTarget =
      targetWeightInput.trim() === ""
        ? null
        : Number(targetWeightInput.replace(",", "."));
    if (
      parsedTarget !== null &&
      (!Number.isFinite(parsedTarget) || parsedTarget < 25 || parsedTarget > 250)
    ) {
      showToast("err", "Cân nặng mục tiêu cần nằm trong khoảng 25 – 250 kg.");
      return;
    }

    startTransition(async () => {
      const hRes = await saveHeightAction(parsedHeight);
      if (hRes.error) {
        showToast("err", hRes.error);
        return;
      }

      const gRes = await saveHealthGoalAction({
        dailyCalorieTarget: goal.dailyCalorieTarget,
        heightCm: parsedHeight,
        targetWeightKg: parsedTarget,
        startWeightKg:
          goal.startWeightKg ?? stats.latestWeight?.weightKg ?? null,
      });

      if (gRes.error) {
        showToast("err", gRes.error);
        return;
      }

      setGoal((prev) => ({
        ...prev,
        heightCm: parsedHeight,
        targetWeightKg: parsedTarget,
        startWeightKg:
          prev.startWeightKg ?? stats.latestWeight?.weightKg ?? null,
      }));
      setEditingMetrics(false);
      showToast("ok", "Đã cập nhật chiều cao & mục tiêu BMI.");
    });
  };

  const bmiMeta = stats.bmi ? BMI_META[stats.bmi.category] : null;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-theme-bg text-theme-text">
      <DesktopSidebar
        activeTab="health"
        onHome={() => router.push(`/${locale}`)}
        onTasks={() => router.push(`/${locale}?tab=tasks`)}
        onMeditation={() => router.push(`/${locale}/meditation`)}
        onSos={() => router.push(`/${locale}/sos`)}
        onHealth={() => {}}
        onShop={() => router.push(`/${locale}?open=shop`)}
        onAnalytics={() => router.push(`/${locale}/analytics`)}
        onSettings={() => router.push(`/${locale}?open=settings`)}
        onNeighbor={() => router.push(`/${locale}?open=neighbor`)}
      />

      <main className="flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        <div className="mx-auto max-w-4xl space-y-5 pb-12">
          {/* Top Header */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => router.push(`/${locale}`)}
                className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/75 border border-theme-border text-theme-text shadow-sm"
                aria-label="Quay lại"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2">
                  <Scale className="h-6 w-6 text-theme-accent" />
                  Cân nặng & BMI
                </h1>
                <p className="text-xs font-semibold text-theme-text/55">
                  Ghi nhận cân nặng mỗi ngày và theo dõi chỉ số BMI đơn giản, gọn nhẹ.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <GuideButton id="health" auto />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-theme-border px-3 py-1.5 text-xs font-extrabold shadow-xs">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span>{stats.healthStreak} ngày</span>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-extrabold text-amber-800">
                <span>🪙</span>
                <span>{coins}</span>
              </div>
            </div>
          </header>

          {/* Toast */}
          {toast && (
            <div
              className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-xs ${
                toast.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{toast.text}</span>
            </div>
          )}

          {/* Top Grid: Daily Weight Input + BMI Card */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Daily Weight Input Card */}
            <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-theme-text">
                    Nhập cân nặng mỗi ngày
                  </h2>
                  <p className="text-xs font-semibold text-theme-text/55 mt-0.5">
                    Cân vào buổi sáng trước khi ăn để số liệu ổn định nhất.
                  </p>
                </div>
                <div className="w-12 h-14 shrink-0 -mt-1 flex items-center justify-center overflow-hidden">
                  <CharacterCompanion
                    characterId={data.profile.characterId}
                    action="idle"
                    scale={0.07}
                  />
                </div>
              </div>

              <form onSubmit={handleLogWeight} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-bold text-theme-text/60">
                      Cân nặng (kg)
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="20"
                      max="300"
                      required
                      placeholder="VD: 65.5"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-base font-black text-theme-text outline-none focus:border-theme-accent"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-bold text-theme-text/60">
                      Ngày cân
                    </span>
                    <input
                      type="date"
                      max={data.today}
                      value={weightDate}
                      onChange={(e) => setWeightDate(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-theme-border bg-white px-3 py-2.5 text-sm font-bold text-theme-text outline-none focus:border-theme-accent"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-bold text-theme-text/60">
                    Ghi chú (tuỳ chọn)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="VD: Sau khi chạy bộ, ngủ đủ giấc..."
                    value={weightNote}
                    onChange={(e) => setWeightNote(e.target.value)}
                    className="mt-1 w-full rounded-2xl border border-theme-border bg-white px-3.5 py-2 text-xs font-semibold text-theme-text outline-none focus:border-theme-accent"
                  />
                </label>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full rounded-2xl bg-theme-accent py-2.5 text-sm font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                >
                  {isPending
                    ? "Đang lưu..."
                    : todayExisting && weightDate === data.today
                    ? "Cập nhật cân nặng hôm nay"
                    : "Lưu cân nặng"}
                </button>
              </form>
            </section>

            {/* BMI Card */}
            <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-theme-text">
                    Chỉ số BMI của bạn
                  </h2>
                  <p className="text-xs font-semibold text-theme-text/55 mt-0.5">
                    Tính tự động từ cân nặng mới nhất & chiều cao (chuẩn WHO châu Á).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMetrics((v) => !v)}
                  className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border border-theme-border bg-white px-2.5 py-1.5 text-[11px] font-bold text-theme-text/75 hover:bg-theme-accent-light hover:text-theme-accent transition"
                >
                  <Pencil className="h-3 w-3" />
                  {editingMetrics ? "Đóng" : "Chiều cao"}
                </button>
              </div>

              {editingMetrics ? (
                <form
                  onSubmit={handleSaveMetrics}
                  className="rounded-2xl bg-theme-bg/70 border border-theme-border p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] font-bold text-theme-text/65 flex items-center gap-1">
                        <Ruler className="h-3 w-3" /> Chiều cao (cm)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="80"
                        max="250"
                        required
                        placeholder="VD: 170"
                        value={heightInput}
                        onChange={(e) => setHeightInput(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-theme-border bg-white px-3 py-2 text-sm font-black outline-none focus:border-theme-accent"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-bold text-theme-text/65 flex items-center gap-1">
                        <Target className="h-3 w-3" /> Mục tiêu (kg)
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="25"
                        max="250"
                        placeholder="Tuỳ chọn"
                        value={targetWeightInput}
                        onChange={(e) => setTargetWeightInput(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-theme-border bg-white px-3 py-2 text-sm font-black outline-none focus:border-theme-accent"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full rounded-xl bg-theme-accent py-2 text-xs font-black text-white shadow-xs hover:opacity-95 disabled:opacity-60"
                  >
                    {isPending ? "Đang lưu..." : "Lưu thông số"}
                  </button>
                </form>
              ) : stats.bmi && bmiMeta ? (
                <div className="space-y-3">
                  <div className="flex items-end justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-4xl font-black tracking-tight text-theme-text">
                        {stats.bmi.value}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${bmiMeta.badgeClass}`}
                      >
                        {bmiMeta.label}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-theme-text/55">
                      Cao {goal.heightCm} cm
                    </span>
                  </div>

                  {/* BMI Visual Bar */}
                  <div className="space-y-1.5">
                    <div className="relative h-3 w-full rounded-full overflow-hidden flex">
                      <div className="h-full bg-sky-300" style={{ width: "20.6%" }} />
                      <div className="h-full bg-emerald-400" style={{ width: "26.5%" }} />
                      <div className="h-full bg-amber-300" style={{ width: "11.8%" }} />
                      <div className="h-full bg-rose-400 flex-1" />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-4 w-2 rounded-full bg-theme-text ring-2 ring-white shadow"
                        style={{ left: `${bmiMarkerPercent(stats.bmi.value)}%` }}
                      />
                    </div>
                    <div className="relative h-4 text-[10px] font-bold text-theme-text/45">
                      <span className="absolute left-0">15</span>
                      <span
                        className="absolute -translate-x-1/2"
                        style={{ left: `${bmiMarkerPercent(18.5)}%` }}
                      >
                        18.5
                      </span>
                      <span
                        className="absolute -translate-x-1/2"
                        style={{ left: `${bmiMarkerPercent(23)}%` }}
                      >
                        23
                      </span>
                      <span
                        className="absolute -translate-x-1/2"
                        style={{ left: `${bmiMarkerPercent(25)}%` }}
                      >
                        25
                      </span>
                      <span className="absolute right-0">32+</span>
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-theme-text/65 leading-relaxed">
                    {bmiMeta.hint}
                  </p>

                  {stats.healthyWeightRange && (
                    <div className="rounded-2xl bg-theme-bg/70 border border-theme-border px-3.5 py-2 text-xs font-bold text-theme-text/75 flex items-center justify-between">
                      <span>Cân nặng lý tưởng theo chiều cao</span>
                      <span className="font-black text-emerald-700">
                        {stats.healthyWeightRange.minKg} – {stats.healthyWeightRange.maxKg} kg
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-theme-border bg-theme-bg/40 p-5 text-center space-y-2">
                  <p className="text-xs font-bold text-theme-text/65">
                    Nhập chiều cao và ít nhất 1 lần cân để tính chỉ số BMI tự động.
                  </p>
                  {!goal.heightCm && (
                    <button
                      type="button"
                      onClick={() => setEditingMetrics(true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3.5 py-1.5 text-xs font-black text-white"
                    >
                      <Ruler className="h-3.5 w-3.5" /> Nhập chiều cao ngay
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Quick Stats Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/55">
                Cân nặng gần nhất
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black">
                  {stats.latestWeight ? `${stats.latestWeight.weightKg} kg` : "--"}
                </span>
              </div>
              {stats.weightDeltaPrev !== null && (
                <div
                  className={`mt-1 inline-flex items-center gap-0.5 text-[11px] font-extrabold ${
                    stats.weightDeltaPrev <= 0
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                >
                  {stats.weightDeltaPrev <= 0 ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : (
                    <TrendingUp className="h-3 w-3" />
                  )}
                  {stats.weightDeltaPrev > 0 ? "+" : ""}
                  {stats.weightDeltaPrev} kg so với lần trước
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/55">
                Trung bình 7 ngày
              </div>
              <div className="mt-1 text-xl font-black">
                {stats.avg7DayWeight ? `${stats.avg7DayWeight} kg` : "--"}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/45">
                Giảm nhiễu dao động ngày
              </div>
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/55">
                Mục tiêu cân nặng
              </div>
              <div className="mt-1 text-xl font-black">
                {goal.targetWeightKg ? `${goal.targetWeightKg} kg` : "Chưa đặt"}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/45">
                {stats.weightGoalProgressPct !== null
                  ? `Đạt ${stats.weightGoalProgressPct}% lộ trình`
                  : "Bấm Chiều cao để đặt"}
              </div>
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/55">
                Tổng số lần cân
              </div>
              <div className="mt-1 text-xl font-black">{weightLogs.length}</div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/45">
                Trong 90 ngày gần nhất
              </div>
            </div>
          </section>

          {/* Weight Trend Chart */}
          <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-theme-text">
                  Biểu đồ xu hướng cân nặng
                </h2>
                <p className="text-xs font-semibold text-theme-text/55">
                  Hiển thị tối đa 30 lần cân gần nhất.
                </p>
              </div>
            </div>
            <WeightTrendChart
              logs={weightLogs}
              targetWeightKg={goal.targetWeightKg}
            />
          </section>

          {/* Weight History List */}
          <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm space-y-3">
            <h2 className="text-base font-black text-theme-text">
              Lịch sử cân nặng
            </h2>

            {weightLogs.length === 0 ? (
              <p className="text-xs font-semibold text-theme-text/50 py-4 text-center">
                Chưa có bản ghi nào. Nhập cân nặng hôm nay ở khung phía trên nhé!
              </p>
            ) : (
              <div className="divide-y divide-theme-border/60">
                {weightLogs.slice(0, 30).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-theme-text">
                          {log.weightKg} kg
                        </span>
                        <span className="text-xs font-bold text-theme-text/50">
                          {formatDateVi(log.date, data.today)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-xs font-medium text-theme-text/60 truncate mt-0.5">
                          {log.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteWeight(log.id)}
                      className="rounded-xl p-2 text-theme-text/40 hover:bg-rose-50 hover:text-rose-600 transition"
                      aria-label="Xóa bản ghi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
