"use client";

import React, { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Trash2, X } from "lucide-react";
import { DuoButton } from "@/components/ui/DuoButton";
import { ModalShell } from "@/components/ui/ModalShell";
import {
  addHabitAction,
  archiveHabitAction,
  updateHabitAction,
} from "@/app/[locale]/actions";
import type { HabitWithLog, FrequencyType, TimeOfDay, HabitType } from "@/lib/types";
import { MAX_TIMES_PER_WEEK, MIN_TIMES_PER_WEEK } from "@/lib/habit_schedule";

interface HabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  /** When provided, the modal edits an existing habit instead of creating one. */
  habit?: HabitWithLog | null;
}

export const HabitModal: React.FC<HabitModalProps> = ({ isOpen, onClose, onSaved, habit }) => {
  const t = useTranslations("HabitModal");
  const tTimer = useTranslations("Timer");
  const isEdit = Boolean(habit);

  const [title, setTitle] = useState("");
  const [type, setType] = useState<HabitType>("boolean");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("anytime");
  const [duration, setDuration] = useState(15);
  const [targetCount, setTargetCount] = useState(5);
  const [focusMode, setFocusMode] = useState<"strict" | "normal">("strict");
  const [freqType, setFreqType] = useState<FrequencyType>("daily");
  const [freqDays, setFreqDays] = useState<number[]>([]);
  const [freqTimes, setFreqTimes] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Hydrate the form whenever the target habit changes.
  useEffect(() => {
    if (habit) {
      setTitle(habit.title);
      setType(habit.type);
      setTimeOfDay(habit.timeOfDay || "anytime");
      setDuration(habit.config.target_time ? Math.round(habit.config.target_time / 60) : 15);
      setTargetCount(habit.config.target_count || 5);
      setFocusMode(habit.config.focus_mode || "strict");
      setFreqType(habit.frequency?.type || "daily");
      setFreqDays(habit.frequency?.days || []);
      setFreqTimes(habit.frequency?.timesPerWeek || 3);
    } else {
      setTitle("");
      setType("boolean");
      setTimeOfDay("anytime");
      setDuration(15);
      setTargetCount(5);
      setFocusMode("strict");
      setFreqType("daily");
      setFreqDays([]);
      setFreqTimes(3);
    }
    setError(null);
    setConfirmDelete(false);
  }, [habit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);

    startTransition(async () => {
      // A weekly quota makes no sense for a "don't do this" habit.
      const effectiveFreq = type === "negative" && freqType === "x_times_a_week" ? "daily" : freqType;
      const frequency = {
        type: effectiveFreq,
        days: effectiveFreq === "specific_days" ? freqDays : undefined,
        timesPerWeek: effectiveFreq === "x_times_a_week" ? freqTimes : undefined,
      };

        const result = isEdit
          ? await updateHabitAction({
              id: habit!.id,
              title,
              type,
              durationMinutes: type === "timer" ? duration : undefined,
              targetCount: type === "counter" ? targetCount : undefined,
              focusMode: type === "timer" ? focusMode : undefined,
              frequency,
              timeOfDay,
            })
          : await addHabitAction({
              title,
              type: type as HabitType,
              durationMinutes: type === "timer" ? duration : undefined,
              targetCount: type === "counter" ? targetCount : undefined,
              focusMode: type === "timer" ? focusMode : undefined,
              frequency,
              timeOfDay,
            });

      if (result?.error) {
        setError(t("error"));
        return;
      }
      onSaved();
      onClose();
    });
  };

  const handleDelete = () => {
    if (!habit) return;
    // Require a second tap so a stray click can't archive a habit by accident.
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    startTransition(async () => {
      const result = await archiveHabitAction(habit.id);
      if (result?.error) {
        setError(t("error"));
        return;
      }
      onSaved();
      onClose();
    });
  };

  // Portal to <body> + dvh-capped column: the form body scrolls on small screens
  // while the save/delete buttons stay pinned at the bottom (see TaskDrawer).
  return createPortal(
    <ModalShell
      onClose={onClose}
      label={isEdit ? t("editTitle") : t("newTitle")}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-sm bg-earth-bg rounded-2xl shadow-2xl overflow-hidden border-2 border-earth-brown/10 flex flex-col max-h-[calc(100dvh-2rem)]">
        {/* Notebook spiral binding visual */}
        <div className="absolute top-0 left-0 w-full h-8 bg-amber-100 flex items-center justify-evenly border-b-2 border-earth-brown/10">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="w-2 h-6 bg-earth-brown/30 rounded-full shadow-inner translate-y-1" />
          ))}
        </div>

        <div className="shrink-0 pt-10 pb-4 px-6 flex items-center justify-between border-b-2 border-gray-100 border-dashed">
          <h2 className="text-xl font-bold text-earth-brown font-serif italic">
            {isEdit ? t("editTitle") : t("newTitle")}
          </h2>
          <button
            aria-label={t("close")}
            title={t("close")}
            onClick={onClose}
            className="p-1 rounded-full hover:bg-gray-200 transition-colors text-gray-500"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-bold text-earth-text">{t("name")}</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("namePlaceholder")}
              className="w-full p-3 bg-white border-2 border-gray-200 rounded-xl focus:border-fire-orange focus:outline-none transition-colors"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-bold text-earth-text">{t("type")}</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setType("boolean")}
                className={`flex-1 p-3 rounded-xl border-2 font-bold transition-all ${
                  type === "boolean"
                    ? "border-fire-orange bg-orange-50 text-fire-orange"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                💧 {t("typeDaily")}
              </button>
              <button
                type="button"
                onClick={() => setType("timer")}
                className={`flex-1 p-3 rounded-xl border-2 font-bold transition-all ${
                  type === "timer"
                    ? "border-fire-orange bg-orange-50 text-fire-orange"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                ⏳ {t("typeTimer")}
              </button>
              <button
                type="button"
                onClick={() => setType("counter")}
                className={`flex-1 p-3 rounded-xl border-2 font-bold transition-all ${
                  type === "counter"
                    ? "border-fire-orange bg-orange-50 text-fire-orange"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                🔢 {t("typeCounter")}
              </button>
              <button
                type="button"
                onClick={() => setType("negative")}
                className={`flex-1 p-3 rounded-xl border-2 font-bold transition-all ${
                  type === "negative"
                    ? "border-red-500 bg-red-50 text-red-600"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                💥 {t("typeNegative")}
              </button>
            </div>
          </div>

          {type === "timer" && (
            <>
              <div className="space-y-2 animate-in slide-in-from-top-2">
                <label className="block text-sm font-bold text-earth-text">{t("duration")}</label>
                <input
                  aria-label={t("duration")}
                  title={t("duration")}
                  type="number"
                  min={1}
                  max={120}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full p-3 bg-white border-2 border-gray-200 rounded-xl focus:border-fire-orange focus:outline-none transition-colors"
                />
              </div>
              <div className="space-y-2 animate-in slide-in-from-top-2">
                <label className="block text-sm font-bold text-earth-text">{tTimer("focusModeLabel")}</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusMode("strict")}
                    className={`flex-1 p-2.5 rounded-xl border-2 text-left transition-all ${
                      focusMode === "strict"
                        ? "border-fire-orange bg-orange-50 text-fire-orange"
                        : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                    }`}
                  >
                    <span className="block text-xs font-black">🔒 {tTimer("modeStrict")}</span>
                    <span className="block text-[9px] font-medium text-stone-400 mt-0.5">{tTimer("modeStrictSub")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusMode("normal")}
                    className={`flex-1 p-2.5 rounded-xl border-2 text-left transition-all ${
                      focusMode === "normal"
                        ? "border-fire-orange bg-orange-50 text-fire-orange"
                        : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                    }`}
                  >
                    <span className="block text-xs font-black">👁️ {tTimer("modeNormal")}</span>
                    <span className="block text-[9px] font-medium text-stone-400 mt-0.5">{tTimer("modeNormalSub")}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {type === "counter" && (
            <div className="space-y-2 animate-in slide-in-from-top-2">
              <label className="block text-sm font-bold text-earth-text">{t("counterLabel")}</label>
              <input
                aria-label={t("counterAria")}
                title={t("counterAria")}
                type="number"
                min={1}
                max={999}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="w-full p-3 bg-white border-2 border-gray-200 rounded-xl focus:border-fire-orange focus:outline-none transition-colors"
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-bold text-earth-text">{t("timeOfDay")}</label>
            <div className="flex gap-2">
              {[
                { id: "morning", label: `🌅 ${t("todMorning")}` },
                { id: "afternoon", label: `☀️ ${t("todAfternoon")}` },
                { id: "evening", label: `🌙 ${t("todEvening")}` },
                { id: "anytime", label: `♾️ ${t("todAnytime")}` },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setTimeOfDay(b.id as TimeOfDay)}
                  className={`flex-1 p-2 rounded-xl border-2 font-bold text-xs sm:text-sm transition-all ${
                    timeOfDay === b.id
                      ? "border-fire-orange bg-orange-50 text-fire-orange"
                      : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-bold text-earth-text">{t("schedule")}</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFreqType("daily")}
                className={`flex-1 p-2 rounded-xl border-2 font-bold transition-all ${
                  freqType === "daily"
                    ? "border-fire-orange bg-orange-50 text-fire-orange"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                {t("freqDaily")}
              </button>
              <button
                type="button"
                onClick={() => setFreqType("specific_days")}
                className={`flex-1 p-2 rounded-xl border-2 font-bold transition-all ${
                  freqType === "specific_days"
                    ? "border-fire-orange bg-orange-50 text-fire-orange"
                    : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                }`}
              >
                {t("freqSpecific")}
              </button>
              {type !== "negative" && (
                <button
                  type="button"
                  onClick={() => setFreqType("x_times_a_week")}
                  className={`flex-1 p-2 rounded-xl border-2 font-bold transition-all ${
                    freqType === "x_times_a_week"
                      ? "border-fire-orange bg-orange-50 text-fire-orange"
                      : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                  }`}
                >
                  {t("freqWeekly")}
                </button>
              )}
            </div>
            {freqType === "x_times_a_week" && type !== "negative" && (
              <div className="flex items-center justify-center gap-4 mt-2 animate-in slide-in-from-top-2">
                <button
                  type="button"
                  aria-label="-"
                  disabled={freqTimes <= MIN_TIMES_PER_WEEK}
                  onClick={() => setFreqTimes((n) => Math.max(MIN_TIMES_PER_WEEK, n - 1))}
                  className="w-10 h-10 rounded-full bg-gray-100 font-bold text-gray-600 hover:bg-gray-200 disabled:opacity-40"
                >
                  -
                </button>
                <span className="min-w-[8rem] text-center font-bold text-earth-text">
                  {t("timesPerWeek", { count: freqTimes })}
                </span>
                <button
                  type="button"
                  aria-label="+"
                  disabled={freqTimes >= MAX_TIMES_PER_WEEK}
                  onClick={() => setFreqTimes((n) => Math.min(MAX_TIMES_PER_WEEK, n + 1))}
                  className="w-10 h-10 rounded-full bg-fire-orange font-bold text-white hover:bg-orange-600 disabled:opacity-40"
                >
                  +
                </button>
              </div>
            )}
            {freqType === "specific_days" && (
              <div className="flex justify-between mt-2 gap-1 animate-in slide-in-from-top-2">
                {[1, 2, 3, 4, 5, 6, 0].map((d, index) => {
                  const labels = t("weekdaysShort").split(",");
                  const isSelected = freqDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        if (isSelected) setFreqDays(freqDays.filter(day => day !== d));
                        else setFreqDays([...freqDays, d]);
                      }}
                      className={`w-10 h-10 rounded-full font-bold transition-all ${
                        isSelected 
                          ? "bg-fire-orange text-white"
                          : "bg-gray-100 text-gray-400 hover:bg-gray-200"
                      }`}
                    >
                      {labels[index]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          </div>

          <div className="shrink-0 px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t-2 border-gray-100 border-dashed space-y-3">
            <DuoButton type="submit" variant="primary" fullWidth size="lg" disabled={isPending}>
              {isEdit ? t("save") : t("create")}
            </DuoButton>
            {isEdit && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isPending}
                className={`w-full flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-xl transition-colors disabled:opacity-50 ${
                  confirmDelete
                    ? "bg-red-500 text-white hover:bg-red-600"
                    : "text-red-500 hover:text-red-600"
                }`}
              >
                <Trash2 size={16} /> {confirmDelete ? t("deleteConfirm") : t("delete")}
              </button>
            )}
          </div>
        </form>
      </div>
    </ModalShell>,
    document.body
  );
};
