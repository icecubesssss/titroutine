"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { nextMark, type HabitMark } from "@/lib/habit_mark";

/** The box of a habit for one day: tap once for ✓, twice for ✗, three times to clear. */
export function HabitMarkBox({
  mark,
  title,
  day,
  isNegative = false,
  size = "lg",
  disabled = false,
  onMark,
}: {
  mark: HabitMark;
  title: string;
  /** Weekday shown while a small box is empty. */
  day?: string;
  isNegative?: boolean;
  size?: "lg" | "sm";
  disabled?: boolean;
  onMark: (next: HabitMark) => void;
}) {
  const t = useTranslations("Home");
  const state =
    mark === "done"
      ? t(isNegative ? "keptText" : "completedText")
      : mark === "failed"
      ? t(isNegative ? "violate" : "failedText")
      : t("notDone");
  const look =
    mark === "done"
      ? "border-green-600 bg-green-600 text-white"
      : mark === "failed"
      ? "border-red-500 bg-red-500 text-white"
      : size === "lg"
      ? "border-theme-text/35 bg-white/60 group-hover:border-green-600"
      : "border-theme-text/20 bg-black/[0.03] text-theme-text/60 group-hover:border-green-600";
  const icon = size === "lg" ? "h-6 w-6" : "h-4 w-4";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onMark(nextMark(mark))}
      aria-label={`${title}${day ? `, ${day}` : ""}: ${state}`}
      title={`${day ? `${day}: ` : ""}${state}`}
      className={`group flex shrink-0 touch-manipulation select-none items-center justify-center disabled:cursor-default disabled:opacity-35 ${
        size === "lg" ? "h-11 w-11" : "h-9 w-9 md:h-8 md:w-8"
      }`}
    >
      <span
        className={`flex items-center justify-center font-extrabold transition-transform group-active:scale-90 ${look} ${
          size === "lg" ? "h-9 w-9 rounded-xl border-[3px]" : "h-8 w-8 rounded-lg border-2 text-[10px] md:h-7 md:w-7"
        }`}
      >
        {mark === "done" ? (
          <Check className={icon} strokeWidth={3.5} aria-hidden />
        ) : mark === "failed" ? (
          <X className={icon} strokeWidth={3.5} aria-hidden />
        ) : (
          <span aria-hidden>{day}</span>
        )}
      </span>
    </button>
  );
}
