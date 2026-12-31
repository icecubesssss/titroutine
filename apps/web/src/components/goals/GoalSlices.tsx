"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { goalSlices, type Goal, type GoalPeriod } from "@/lib/goals";
import { Segmented } from "./GoalControls";
import { useGoalFormat } from "./goal_ui";

/** How many weeks show before asking for all of them. */
const WEEKS_SHOWN = 6;

/** The goal month by month or week by week: done against planned. */
export function GoalSlices({ goal, today }: { goal: Goal; today: string }) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const [period, setPeriod] = useState<GoalPeriod>("month");
  const [showAll, setShowAll] = useState(false);

  const slices = goalSlices(goal, period, today);
  const isLong = period === "week" && slices.length > WEEKS_SHOWN;
  // From the current week on; near the end, simply the last few.
  const next = slices.findIndex((s) => s.state !== "past");
  const from = Math.min(next === -1 ? slices.length : next, slices.length - WEEKS_SHOWN);
  const shown = isLong && !showAll ? slices.slice(from, from + WEEKS_SHOWN) : slices;

  return (
    <section>
      <Segmented
        label={t("slicesLabel")}
        hideLabel
        value={period}
        onChange={setPeriod}
        options={[
          { value: "month", label: t("byMonth") },
          { value: "week", label: t("byWeek") },
        ]}
      />
      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {shown.map((slice) => {
          const isReached = slice.target > 0 && slice.done >= slice.target;
          const isMissed = slice.state === "past" && slice.done < slice.target;
          return (
            <li
              key={slice.key}
              aria-current={slice.state === "current" ? "date" : undefined}
              className={`min-w-0 rounded-2xl border-2 px-2 py-2 text-center ${
                slice.state === "current" ? "border-theme-accent" : "border-transparent"
              } ${isReached ? "bg-emerald-50 text-emerald-900" : isMissed ? "bg-amber-50 text-amber-900" : "bg-stone-100"}`}
            >
              <span className="block text-xs font-semibold">
                {period === "month" ? format.month(slice.start) : format.range(slice.start, slice.end)}
              </span>
              <span className="mt-0.5 flex items-center justify-center gap-1 text-sm font-black tabular-nums">
                {isReached && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden />}
                <span className="min-w-0 break-words">
                  {slice.target > 0 ? `${format.short(slice.done)}/${format.short(slice.target)}` : slice.done !== 0 ? format.short(slice.done) : "–"}
                </span>
              </span>
              {slice.state === "current" && <span className="block text-xs font-bold">{t("now")}</span>}
            </li>
          );
        })}
      </ul>
      {isLong && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="mt-1 min-h-11 w-full text-sm font-bold text-theme-accent"
        >
          {showAll ? t("fewerWeeks") : t("allWeeks", { count: slices.length })}
        </button>
      )}
    </section>
  );
}
