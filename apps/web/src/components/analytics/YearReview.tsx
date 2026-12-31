"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Flame,
  Target,
} from "lucide-react";
import { GOAL_AREAS, type YearReviewData } from "@/lib/goals";

const CARD = "bg-white p-5 md:p-6 rounded-3xl shadow-sm border-2 border-stone-100";
const INITIAL_ACHIEVED_COUNT = 5;
const DONUT_RADIUS = 44;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const MONTH_KEYS = [
  "month1",
  "month2",
  "month3",
  "month4",
  "month5",
  "month6",
  "month7",
  "month8",
  "month9",
  "month10",
  "month11",
  "month12",
] as const;

type MonthlyMetric = "tasks" | "habits";

/** Parse YYYY-MM-DD in local time so negative UTC offsets never shift the day backward. */
function formatLocalDay(day: string, formatter: Intl.DateTimeFormat): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(parsed.getTime()) ? day : formatter.format(parsed);
}

export function YearReview({
  review,
  today,
  locale,
}: {
  review: YearReviewData;
  today: string;
  locale: string;
}) {
  const t = useTranslations("YearReview");
  const tArea = useTranslations("GoalAreas");

  const [metric, setMetric] = useState<MonthlyMetric>("tasks");
  // Storing the expanded year automatically collapses the list when navigating years.
  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const showAllAchieved = expandedYear === review.year;

  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const canGoNext = review.year < todayYear;

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const longMonthFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "long" }),
    [locale]
  );
  const dayFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    [locale]
  );

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => review.months[i] ?? { tasks: 0, habits: 0 }),
    [review.months]
  );

  const hasAnyActivity =
    review.tasksDone > 0 ||
    review.habitTicks > 0 ||
    review.activeDays > 0 ||
    review.goalsTotal > 0 ||
    review.onTime > 0 ||
    review.late > 0 ||
    review.areas.length > 0 ||
    review.achieved.length > 0 ||
    months.some((m) => m.tasks > 0 || m.habits > 0);

  const monthValues = months.map((m) => (metric === "tasks" ? m.tasks : m.habits));
  const maxMonthValue = Math.max(0, ...monthValues);
  const bestMonthIndex = maxMonthValue > 0 ? monthValues.indexOf(maxMonthValue) : -1;
  const bestMonthName =
    bestMonthIndex >= 0
      ? longMonthFormatter.format(new Date(review.year, bestMonthIndex, 1))
      : "";

  const deadlineTotal = review.onTime + review.late;
  const onTimePercent =
    deadlineTotal > 0 ? Math.round((review.onTime / deadlineTotal) * 100) : 0;
  const onTimeArcLength =
    deadlineTotal > 0 ? (review.onTime / deadlineTotal) * DONUT_CIRCUMFERENCE : 0;

  const visibleAchieved = showAllAchieved
    ? review.achieved
    : review.achieved.slice(0, INITIAL_ACHIEVED_COUNT);

  return (
    <section
      id="year-review"
      aria-labelledby="year-review-heading"
      className="scroll-mt-24 space-y-6"
    >
      {/* Header with year and previous/next year navigation */}
      <div className="flex items-center justify-between gap-3">
        <h2
          id="year-review-heading"
          className="text-lg md:text-xl font-black tracking-tight text-stone-800"
        >
          {t("title", { year: review.year })}
        </h2>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={`/${locale}/analytics?year=${review.year - 1}#year-review`}
            aria-label={t("prevYear", { year: review.year - 1 })}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-100 motion-safe:transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </Link>

          <span className="text-sm font-black text-stone-700 tabular-nums px-2">
            {review.year}
          </span>

          {canGoNext ? (
            <Link
              href={`/${locale}/analytics?year=${review.year + 1}#year-review`}
              aria-label={t("nextYear", { year: review.year + 1 })}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-100 motion-safe:transition-colors"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              disabled
              aria-label={t("nextYear", { year: review.year + 1 })}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full bg-stone-50 border-2 border-stone-100 text-stone-300 cursor-not-allowed"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {!hasAnyActivity ? (
        <div className={`${CARD} text-center py-10 px-6 flex flex-col items-center gap-4`}>
          <p className="text-sm font-medium text-stone-600 max-w-md">
            {t("emptyYear", { year: review.year })}
          </p>
          <Link
            href={`/${locale}/goals`}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 motion-safe:transition-colors"
          >
            {t("emptyYearLink")}
          </Link>
        </div>
      ) : (
        <>
          {/* Four summary figures */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="bg-white p-4 md:p-5 rounded-3xl shadow-sm border-2 border-stone-100 flex items-center gap-3">
              <div
                aria-hidden="true"
                className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-50 flex items-center justify-center"
              >
                <CheckSquare className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-600 uppercase">
                  {t("statTasksDone")}
                </div>
                <div className="text-2xl md:text-3xl font-black text-stone-800 tabular-nums mt-0.5">
                  {numberFormatter.format(review.tasksDone)}
                </div>
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-3xl shadow-sm border-2 border-stone-100 flex items-center gap-3">
              <div
                aria-hidden="true"
                className="w-11 h-11 shrink-0 rounded-2xl bg-amber-50 flex items-center justify-center"
              >
                <Flame className="w-5 h-5 text-amber-600" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-600 uppercase">
                  {t("statHabitTicks")}
                </div>
                <div className="text-2xl md:text-3xl font-black text-stone-800 tabular-nums mt-0.5">
                  {numberFormatter.format(review.habitTicks)}
                </div>
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-3xl shadow-sm border-2 border-stone-100 flex items-center gap-3">
              <div
                aria-hidden="true"
                className="w-11 h-11 shrink-0 rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <CalendarDays className="w-5 h-5 text-stone-700" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-600 uppercase">
                  {t("statActiveDays")}
                </div>
                <div className="text-2xl md:text-3xl font-black text-stone-800 tabular-nums mt-0.5">
                  {numberFormatter.format(review.activeDays)}
                </div>
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-3xl shadow-sm border-2 border-stone-100 flex items-center gap-3">
              <div
                aria-hidden="true"
                className="w-11 h-11 shrink-0 rounded-2xl bg-rose-50 flex items-center justify-center"
              >
                <Target className="w-5 h-5 text-rose-600" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-600 uppercase">
                  {t("statGoalsReached")}
                </div>
                <div className="text-2xl md:text-3xl font-black text-stone-800 tabular-nums mt-0.5">
                  {`${review.achieved.length}/${review.goalsTotal}`}
                </div>
              </div>
            </div>
          </div>

          {/* Monthly chart + On-time donut */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className={`${CARD} lg:col-span-2 flex flex-col gap-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-stone-800">
                  {t("monthlyTitle")}
                </h3>
                <div
                  role="group"
                  aria-label={t("metricSwitchLabel")}
                  className="inline-flex rounded-full bg-stone-100 p-1 gap-1"
                >
                  <button
                    type="button"
                    aria-pressed={metric === "tasks"}
                    onClick={() => setMetric("tasks")}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-bold motion-safe:transition-colors ${
                      metric === "tasks"
                        ? "bg-white text-stone-800 shadow-sm"
                        : "text-stone-600 hover:text-stone-800"
                    }`}
                  >
                    {t("metricTasks")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={metric === "habits"}
                    onClick={() => setMetric("habits")}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-bold motion-safe:transition-colors ${
                      metric === "habits"
                        ? "bg-white text-stone-800 shadow-sm"
                        : "text-stone-600 hover:text-stone-800"
                    }`}
                  >
                    {t("metricHabits")}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto -mx-1 px-1">
                <div
                  aria-hidden="true"
                  className="grid grid-cols-12 gap-1 sm:gap-2 items-end min-w-[292px] pt-2"
                >
                  {months.map((m, i) => {
                    const value = metric === "tasks" ? m.tasks : m.habits;
                    const isFuture =
                      review.year > todayYear ||
                      (review.year === todayYear && i + 1 > todayMonth);
                    const heightPct =
                      maxMonthValue > 0
                        ? Math.max(Math.round((value / maxMonthValue) * 100), 6)
                        : 0;

                    return (
                      <div
                        key={i}
                        className="flex flex-col items-center justify-end gap-1.5 min-w-0"
                      >
                        <span
                          className={`text-xs font-bold tabular-nums leading-none h-4 flex items-center whitespace-nowrap ${
                            isFuture ? "text-stone-600/60" : "text-stone-700"
                          }`}
                        >
                          {value > 0 ? numberFormatter.format(value) : ""}
                        </span>
                        <div className="w-full h-28 flex items-end justify-center">
                          <div
                            className={`w-full max-w-[28px] rounded-t-md motion-safe:transition-all ${
                              value > 0
                                ? isFuture
                                  ? "bg-emerald-500/30"
                                  : "bg-emerald-500"
                                : isFuture
                                  ? "bg-stone-100"
                                  : "bg-stone-200"
                            }`}
                            style={{
                              height: value > 0 ? `${heightPct}%` : "4px",
                            }}
                          />
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums whitespace-nowrap ${
                            isFuture ? "text-stone-600/70" : "text-stone-600"
                          }`}
                        >
                          {t(MONTH_KEYS[i])}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Text alternative for screen readers */}
              <div className="sr-only">
              <table>
                <caption>{t("monthlyTableCaption", { year: review.year })}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("colMonth")}</th>
                    <th scope="col">{t("metricTasks")}</th>
                    <th scope="col">{t("metricHabits")}</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m, i) => (
                    <tr key={i}>
                      <th scope="row">
                        {longMonthFormatter.format(new Date(review.year, i, 1))}
                      </th>
                      <td>{m.tasks}</td>
                      <td>{m.habits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>

              <p className="text-sm font-medium text-stone-600">
                {bestMonthIndex >= 0
                  ? metric === "tasks"
                    ? t("bestMonthTasks", {
                        month: bestMonthName,
                        count: maxMonthValue,
                      })
                    : t("bestMonthHabits", {
                        month: bestMonthName,
                        count: maxMonthValue,
                      })
                  : metric === "tasks"
                    ? t("monthlyEmptyTasks")
                    : t("monthlyEmptyHabits")}
              </p>
            </div>

            {/* On-time donut */}
            <div className={`${CARD} flex flex-col justify-between gap-4`}>
              <h3 className="text-base font-bold text-stone-800">
                {t("onTimeTitle")}
              </h3>

              {deadlineTotal === 0 ? (
                <p className="text-sm font-medium text-stone-600 py-8 text-center">
                  {t("noDeadlineTasks")}
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row lg:flex-col items-center justify-center gap-5 my-auto">
                  <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                    <svg
                      viewBox="0 0 120 120"
                      className="w-full h-full"
                      aria-hidden="true"
                    >
                      <circle
                        cx={60}
                        cy={60}
                        r={DONUT_RADIUS}
                        fill="none"
                        strokeWidth={14}
                        className={
                          review.late > 0 ? "stroke-amber-400" : "stroke-stone-200"
                        }
                      />
                      {review.onTime > 0 && (
                        <circle
                          cx={60}
                          cy={60}
                          r={DONUT_RADIUS}
                          fill="none"
                          strokeWidth={14}
                          strokeDasharray={`${onTimeArcLength} ${DONUT_CIRCUMFERENCE}`}
                          transform="rotate(-90 60 60)"
                          className="stroke-emerald-500"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-black text-stone-800 tabular-nums leading-none">
                        {`${onTimePercent}%`}
                      </span>
                      <span className="text-xs font-semibold text-stone-600 mt-1">
                        {t("onTimeShareLabel")}
                      </span>
                    </div>
                  </div>

                  <ul className="flex flex-col gap-2 text-sm font-semibold text-stone-700">
                    <li className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-full bg-emerald-500 shrink-0"
                      />
                      <span className="tabular-nums">
                        {t("onTimeCount", { count: review.onTime })}
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-full bg-amber-400 shrink-0"
                      />
                      <span className="tabular-nums">
                        {t("lateCount", { count: review.late })}
                      </span>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* By area + Achieved goals */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`${CARD} flex flex-col gap-4`}>
              <h3 className="text-base font-bold text-stone-800">
                {t("areasTitle")}
              </h3>

              {review.areas.length === 0 ? (
                <div className="py-6 flex flex-col items-center text-center gap-3">
                  <p className="text-sm font-medium text-stone-600">
                    {t("areasEmpty")}
                  </p>
                  <Link
                    href={`/${locale}/goals`}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-stone-100 text-stone-700 text-sm font-bold hover:bg-stone-200 motion-safe:transition-colors"
                  >
                    {t("goToGoals")}
                  </Link>
                </div>
              ) : (
                <ul className="flex flex-col gap-3.5">
                  {review.areas.map((item) => {
                    const barWidth = Math.min(100, Math.max(0, item.percent));
                    return (
                      <li key={item.area} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-bold text-stone-800 flex items-center gap-2 min-w-0">
                            <span aria-hidden="true">
                              {GOAL_AREAS[item.area]}
                            </span>
                            <span className="truncate">{tArea(item.area)}</span>
                          </span>
                          <span className="text-xs font-bold text-stone-600 tabular-nums shrink-0">
                            {`${item.percent}% · ${item.achieved}/${item.total}`}
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="w-full h-2.5 rounded-full bg-stone-100 overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bg-emerald-500 motion-safe:transition-all"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className={`${CARD} flex flex-col gap-4`}>
              <h3 className="text-base font-bold text-stone-800">
                {t("achievedTitle")}
              </h3>

              {review.achieved.length === 0 ? (
                <div className="py-6 flex flex-col items-center text-center gap-3">
                  <p className="text-sm font-medium text-stone-600">
                    {t("achievedEmpty")}
                  </p>
                  <Link
                    href={`/${locale}/goals`}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-stone-100 text-stone-700 text-sm font-bold hover:bg-stone-200 motion-safe:transition-colors"
                  >
                    {t("goToGoals")}
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <ul className="flex flex-col divide-y divide-stone-100">
                    {visibleAchieved.map((goal) => (
                      <li
                        key={goal.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <span className="flex items-center gap-2.5 min-w-0 text-sm font-bold text-stone-800">
                          <span aria-hidden="true" className="shrink-0">
                            {GOAL_AREAS[goal.area]}
                          </span>
                          <span className="truncate">{goal.title}</span>
                        </span>
                        <span className="text-xs font-semibold text-stone-600 tabular-nums shrink-0">
                          {formatLocalDay(goal.date, dayFormatter)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {review.achieved.length > INITIAL_ACHIEVED_COUNT && (
                    <button
                      type="button"
                      aria-expanded={showAllAchieved}
                      onClick={() =>
                        setExpandedYear(showAllAchieved ? null : review.year)
                      }
                      className="self-start inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-stone-100 text-stone-700 text-xs font-bold hover:bg-stone-200 motion-safe:transition-colors"
                    >
                      {showAllAchieved
                        ? t("showLess")
                        : t("showAll", { count: review.achieved.length })}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
