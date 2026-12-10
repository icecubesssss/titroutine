"use client";

import React, { useState } from "react";
import type { DailyCalorieSummary } from "@/lib/health";

function formatDay(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function CalorieBarChart({
  days,
  dailyTarget,
  selectedDate,
  onSelectDate,
}: {
  days: DailyCalorieSummary[];
  dailyTarget: number;
  selectedDate: string;
  onSelectDate?: (date: string) => void;
}) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const maxCal = Math.max(
    dailyTarget * 1.15,
    ...days.map((d) => Math.max(d.intake, d.net, 0)),
    500
  );

  const activeDay =
    days.find((d) => d.date === (hoveredDate ?? selectedDate)) ??
    days[days.length - 1];

  const targetPct = Math.min(100, Math.round((dailyTarget / maxCal) * 100));

  return (
    <div className="space-y-3">
      {activeDay && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
          <span className="font-bold text-theme-text/70">
            {formatDay(activeDay.date)}: Nạp{" "}
            <strong className="text-amber-700 font-black">
              {activeDay.intake.toLocaleString()}
            </strong>{" "}
            · Đốt{" "}
            <strong className="text-sky-700 font-black">
              {activeDay.burn.toLocaleString()}
            </strong>{" "}
            · Ròng{" "}
            <strong
              className={`font-black ${
                activeDay.net > dailyTarget ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              {activeDay.net.toLocaleString()} kcal
            </strong>
          </span>
          <span className="text-[11px] font-bold text-amber-700/80">
            Mục tiêu: {dailyTarget.toLocaleString()} kcal
          </span>
        </div>
      )}

      <div className="relative h-40 pt-2 pb-6 px-1">
        {/* Target horizontal reference line */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1 right-1 border-t-2 border-dashed border-amber-400/80 z-10"
          style={{ bottom: `calc(1.5rem + ${targetPct * 0.78}%)` }}
        />

        <div className="h-full flex items-end gap-1.5">
          {days.map((day) => {
            const netClamped = Math.max(0, day.net);
            const heightPct = Math.min(100, (netClamped / maxCal) * 100);
            const isOver = day.net > dailyTarget;
            const isSelected = day.date === selectedDate;

            return (
              <button
                key={day.date}
                type="button"
                onMouseEnter={() => setHoveredDate(day.date)}
                onMouseLeave={() => setHoveredDate(null)}
                onClick={() => onSelectDate?.(day.date)}
                className="flex-1 h-full flex flex-col items-center justify-end gap-1 group focus:outline-none"
                title={`${formatDay(day.date)}: ${day.net} kcal`}
              >
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[22px] rounded-t-lg transition-all duration-300 ${
                      day.entryCount === 0
                        ? "bg-stone-200/70"
                        : isOver
                        ? "bg-rose-400 group-hover:bg-rose-500"
                        : "bg-emerald-400 group-hover:bg-emerald-500"
                    } ${
                      isSelected ? "ring-2 ring-amber-600 ring-offset-1" : ""
                    }`}
                    style={{
                      height: `${day.entryCount === 0 ? 4 : Math.max(8, heightPct)}%`,
                    }}
                  />
                </div>
                <span
                  className={`text-[9px] font-bold leading-none ${
                    isSelected ? "text-amber-800 font-black" : "text-stone-400"
                  }`}
                >
                  {day.date.slice(8)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
