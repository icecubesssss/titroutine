"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import type { HabitWithLog } from "@/lib/types";

/**
 * Phones only: today's progress and the next habit, on top of the room, so the
 * main job of the app is one tap away instead of hidden behind the ☰ menu.
 */
export function TodayCard({
  habits,
  isToday,
  pendingIds,
  onOpen,
  onAdd,
  onDoIt,
  onIncrement,
}: {
  habits: HabitWithLog[];
  /** False while another day is being viewed: progress only, no actions. */
  isToday: boolean;
  /** Ids of habits with a save in flight. */
  pendingIds: Set<string>;
  onOpen: () => void;
  onAdd: () => void;
  onDoIt: (habit: HabitWithLog) => void;
  onIncrement: (habit: HabitWithLog, amount: number) => void;
}) {
  const t = useTranslations("Home");
  // "Don't do this" habits are never something to go and do.
  const doable = habits.filter((h) => h.type !== "negative");
  const done = doable.filter((h) => h.isCompleted).length;
  const next = isToday ? doable.find((h) => !h.isCompleted && !h.isFailed) : undefined;
  const card = "mx-3 mt-2 z-20 rounded-2xl border border-white/60 bg-white/90 text-stone-800 shadow-sm backdrop-blur-md md:hidden";

  if (habits.length === 0) {
    return (
      <div className={`${card} flex items-center gap-3 p-3`}>
        <p className="min-w-0 flex-1 text-sm font-semibold">{t("empty")}</p>
        <button
          type="button"
          onClick={onAdd}
          className="min-h-11 shrink-0 rounded-xl bg-theme-accent px-4 text-sm font-bold text-white active:scale-95"
        >
          {t("addHabit")}
        </button>
      </div>
    );
  }

  return (
    <div className={card}>
      <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center gap-3 px-3.5 pt-2 text-left">
        <span className="text-sm font-black">{t(isToday ? "todayHeading" : "otherDayHeading")}</span>
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200" aria-hidden>
          <span
            className="block h-full rounded-full bg-theme-accent transition-all duration-500"
            style={{ width: `${doable.length ? (done / doable.length) * 100 : 0}%` }}
          />
        </span>
        <span className="text-sm font-bold tabular-nums">
          {done}/{doable.length}
        </span>
        <ChevronRight className="h-4 w-4 text-stone-400" aria-hidden />
        <span className="sr-only">{t("openHabits")}</span>
      </button>
      <div className="flex items-center gap-3 px-3.5 pb-3 pt-1">
        {next ? (
          <>
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              <span className="text-stone-500">{t("nextUp")}</span> {next.title}
              {next.type === "counter" && ` (${next.value || 0}/${next.config.target_count || 1})`}
            </p>
            <button
              type="button"
              disabled={pendingIds.has(next.id)}
              onClick={() => (next.type === "counter" ? onIncrement(next, 1) : onDoIt(next))}
              className="min-h-11 shrink-0 rounded-xl bg-theme-accent px-4 text-sm font-bold text-white active:scale-95 disabled:opacity-50"
            >
              {next.type === "counter" ? "+1" : t(next.type === "timer" ? "startTimer" : "markDone")}
            </button>
          </>
        ) : (
          <p className="pb-1 text-sm font-semibold text-stone-600">
            {t(isToday && doable.length > 0 && done === doable.length ? "allDone" : "tapToSee")}
          </p>
        )}
      </div>
    </div>
  );
}
