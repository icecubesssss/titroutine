// The three states of a habit's box for one day: empty, ✓ and ✗, and how they are
// stored in `habit_logs`. Pure: shared by the UI and the server action.
//
// For a "don't do this" (negative) habit ✓ means "kept away from it" and ✗ means
// "slipped". Its `is_completed` has always meant slipped (streaks and analytics rely
// on that), so ✓ is kept in `value`, which this type of habit does not use otherwise.

import { COINS_PER_HABIT } from "./game";
import type { HabitType, HabitWithLog } from "./types";

export type HabitMark = "none" | "done" | "failed";

const KEPT = 1;

export const isHabitMark = (v: unknown): v is HabitMark => v === "none" || v === "done" || v === "failed";

/** One tap ✓, two taps ✗, three taps empty again. */
export function nextMark(mark: HabitMark): HabitMark {
  return mark === "none" ? "done" : mark === "done" ? "failed" : "none";
}

interface LogState {
  is_completed?: boolean | null;
  is_failed?: boolean | null;
  value?: number | null;
}

export function readMark(type: HabitType, log: LogState | null | undefined): HabitMark {
  if (!log) return "none";
  if (type === "negative") return log.is_completed ? "failed" : log.value === KEPT ? "done" : "none";
  return log.is_completed ? "done" : log.is_failed ? "failed" : "none";
}

/**
 * What to store for `mark`. `value` is the seconds of a timer or the count so far. A
 * counter keeps its partial count through ✓ and ✗, so going round to empty loses nothing.
 */
export function logForMark(
  type: HabitType,
  mark: HabitMark,
  value: number | null,
  targetCount = 1
): { is_completed: boolean; is_failed: boolean; value: number | null } {
  if (type === "negative") {
    return { is_completed: mark === "failed", is_failed: false, value: mark === "done" ? KEPT : null };
  }
  const kept = type === "counter" ? (mark === "none" && (value ?? 0) >= targetCount ? null : value) : mark === "done" ? value : null;
  return { is_completed: mark === "done", is_failed: mark === "failed", value: kept };
}

/** Coins a mark is worth today. Past days never pay. */
export function markCoins(type: HabitType, mark: HabitMark): number {
  if (type === "negative") return mark === "failed" ? -COINS_PER_HABIT : 0;
  return mark === "done" ? COINS_PER_HABIT : 0;
}

/** The mark of the day the dashboard is showing. */
export function currentMark(h: HabitWithLog): HabitMark {
  return readMark(h.type, { is_completed: h.isCompleted, is_failed: h.isFailed, value: h.value });
}

/** `habit` as it looks once `date` carries `mark`. */
export function withMark(habit: HabitWithLog, date: string, mark: HabitMark, currentDate: string): HabitWithLog {
  const log = logForMark(habit.type, mark, date === currentDate ? habit.value : null, habit.config.target_count);
  return {
    ...habit,
    ...(date === currentDate && { isCompleted: log.is_completed, isFailed: log.is_failed, value: log.value }),
    weeklyMarks: { ...habit.weeklyMarks, [date]: mark },
    weeklyLogs: { ...habit.weeklyLogs, [date]: log.is_completed },
    weeklyFailed: { ...habit.weeklyFailed, [date]: log.is_failed },
  };
}
