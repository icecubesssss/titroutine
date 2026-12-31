"use client";

import React, { useMemo, useState, useTransition } from "react";
import confetti from "canvas-confetti";
import { useLocale, useTranslations } from "next-intl";
import {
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
import { Page, PageHeader } from "@/components/shell/Page";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { WeightTrendChart, formatLogDate } from "@/components/health/WeightTrendChart";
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
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    barColor: "bg-sky-400",
  },
  normal: {
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barColor: "bg-emerald-500",
  },
  overweight: {
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    barColor: "bg-amber-400",
  },
  obese: {
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    barColor: "bg-rose-500",
  },
} as const;

function bmiMarkerPercent(bmiValue: number): number {
  // Visual range 15 -> 32
  const clamped = Math.max(15, Math.min(32, bmiValue));
  return ((clamped - 15) / (32 - 15)) * 100;
}

export function HealthView({ data }: { data: HealthPageData }) {
  const t = useTranslations("Health");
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
      showToast("err", t("errorWeightInput"));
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
          t("savedWithCoins", { weight: parsed, coins: res.coinsAwarded ?? 0 })
        );
      } else {
        showToast("ok", t("weightUpdated", { weight: parsed }));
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
      showToast("ok", t("deleted"));
    });
  };

  const handleSaveMetrics = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeight = Number(heightInput.replace(",", "."));
    if (!Number.isFinite(parsedHeight) || parsedHeight < 80 || parsedHeight > 250) {
      showToast("err", t("errorHeightInput"));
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
      showToast("err", t("errorTargetInput"));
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
      showToast("ok", t("metricsSaved"));
    });
  };

  const bmiCategory = stats.bmi?.category ?? null;
  const bmiMeta = bmiCategory ? BMI_META[bmiCategory] : null;

  return (
    <Page>
          <PageHeader Icon={Scale} title={t("title")} subtitle={t("subtitle")}>
              <GuideButton id="health" auto />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-theme-border px-3 py-1.5 text-xs font-extrabold shadow-xs">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span>{t("days", { count: stats.healthStreak })}</span>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-extrabold text-amber-800">
                <span>🪙</span>
                <span>{coins}</span>
              </div>
          </PageHeader>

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
                    {t("logTitle")}
                  </h2>
                  <p className="text-xs font-semibold text-theme-text/65 mt-0.5">
                    {t("logHint")}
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
                    <span className="text-[11px] font-bold text-theme-text/65">
                      {t("weightLabel")}
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="20"
                      max="300"
                      required
                      placeholder={t("weightPlaceholder")}
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-base font-black text-theme-text outline-none focus:border-theme-accent"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-bold text-theme-text/65">
                      {t("dateLabel")}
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
                  <span className="text-[11px] font-bold text-theme-text/65">
                    {t("noteLabel")}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder={t("notePlaceholder")}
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
                    ? t("saving")
                    : todayExisting && weightDate === data.today
                    ? t("updateToday")
                    : t("saveWeight")}
                </button>
              </form>
            </section>

            {/* BMI Card */}
            <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-theme-text">
                    {t("bmiTitle")}
                  </h2>
                  <p className="text-xs font-semibold text-theme-text/65 mt-0.5">
                    {t("bmiSubtitle")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMetrics((v) => !v)}
                  className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border border-theme-border bg-white px-2.5 py-1.5 text-[11px] font-bold text-theme-text/75 hover:bg-theme-accent-light hover:text-theme-accent transition"
                >
                  <Pencil className="h-3 w-3" />
                  {editingMetrics ? t("close") : t("height")}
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
                        <Ruler className="h-3 w-3" /> {t("heightLabel")}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="80"
                        max="250"
                        required
                        placeholder={t("heightPlaceholder")}
                        value={heightInput}
                        onChange={(e) => setHeightInput(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-theme-border bg-white px-3 py-2 text-sm font-black outline-none focus:border-theme-accent"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-bold text-theme-text/65 flex items-center gap-1">
                        <Target className="h-3 w-3" /> {t("targetLabel")}
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="25"
                        max="250"
                        placeholder={t("optional")}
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
                    {isPending ? t("saving") : t("saveMetrics")}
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
                        {t(`bmi.${bmiCategory}.label`)}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-theme-text/65">
                      {t("heightValue", { height: goal.heightCm ?? 0 })}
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
                    <div className="relative h-4 text-[10px] font-bold text-theme-text/65">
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
                    {t(`bmi.${bmiCategory}.hint`)}
                  </p>

                  {stats.healthyWeightRange && (
                    <div className="rounded-2xl bg-theme-bg/70 border border-theme-border px-3.5 py-2 text-xs font-bold text-theme-text/75 flex items-center justify-between">
                      <span>{t("idealWeight")}</span>
                      <span className="font-black text-emerald-700">
                        {stats.healthyWeightRange.minKg} – {stats.healthyWeightRange.maxKg} kg
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-theme-border bg-theme-bg/40 p-5 text-center space-y-2">
                  <p className="text-xs font-bold text-theme-text/65">
                    {t("bmiEmpty")}
                  </p>
                  {!goal.heightCm && (
                    <button
                      type="button"
                      onClick={() => setEditingMetrics(true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3.5 py-1.5 text-xs font-black text-white"
                    >
                      <Ruler className="h-3.5 w-3.5" /> {t("enterHeight")}
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Quick Stats Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/65">
                {t("latestWeight")}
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
                  {t("deltaPrev", {
                    delta: `${stats.weightDeltaPrev > 0 ? "+" : ""}${stats.weightDeltaPrev}`,
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/65">
                {t("avg7")}
              </div>
              <div className="mt-1 text-xl font-black">
                {stats.avg7DayWeight ? `${stats.avg7DayWeight} kg` : "--"}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/65">
                {t("avg7Hint")}
              </div>
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/65">
                {t("goalTitle")}
              </div>
              <div className="mt-1 text-xl font-black">
                {goal.targetWeightKg ? `${goal.targetWeightKg} kg` : t("notSet")}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/65">
                {stats.weightGoalProgressPct !== null
                  ? t("goalProgress", { percent: stats.weightGoalProgressPct })
                  : t("goalHint")}
              </div>
            </div>

            <div className="rounded-2xl bg-white/80 border border-theme-border p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-theme-text/65">
                {t("totalLogs")}
              </div>
              <div className="mt-1 text-xl font-black">{weightLogs.length}</div>
              <div className="mt-1 text-[11px] font-semibold text-theme-text/65">
                {t("last90")}
              </div>
            </div>
          </section>

          {/* Weight Trend Chart */}
          <section className="rounded-3xl bg-white/80 backdrop-blur-md border border-theme-border p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-theme-text">
                  {t("trendTitle")}
                </h2>
                <p className="text-xs font-semibold text-theme-text/65">
                  {t("trendHint")}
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
              {t("historyTitle")}
            </h2>

            {weightLogs.length === 0 ? (
              <p className="text-xs font-semibold text-theme-text/65 py-4 text-center">
                {t("historyEmpty")}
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
                        <span className="text-xs font-bold text-theme-text/65">
                          {log.date === data.today ? t("today") : formatLogDate(log.date, locale)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-xs font-medium text-theme-text/65 truncate mt-0.5">
                          {log.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteWeight(log.id)}
                      className="rounded-xl p-2 text-theme-text/65 hover:bg-rose-50 hover:text-rose-600 transition"
                      aria-label={t("deleteLog")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
    </Page>
  );
}
