// The daily streak, derived from what the user actually did instead of being
// counted up tap by tap. That is what makes undo, filling in a past day and
// habits that are not due every day all give the right number. Pure: no I/O, so
// it can be tested on its own. Reading and saving live in streak_server.ts.

import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { isScheduledDay, weeklyTarget } from "./habit_schedule";
import type { HabitFrequency } from "./types";

/** A break this short can still be repaired on the day the user comes back. */
export const MAX_REPAIR_DAYS = 3;
/** Not worth offering to repair less than this. */
const MIN_REPAIR_GAIN = 3;
/** How far back history is read; the base stands in for everything older. */
export const STREAK_WINDOW_DAYS = 45;
const BASE_AGE_DAYS = 30;
const MAX_WALK_DAYS = 800;

export interface StreakState {
  /** Streak as it stood at the end of `date`: history before it is not re-read. */
  base: { date: string; streak: number } | null;
  /** Missed days paid for with a streak freeze. */
  covered: string[];
  /** Vacations; `to: null` while one is running. */
  pauses: { from: string; to: string | null }[];
  /** Days a "don't do this" habit was slipped on: they end the streak. */
  slips: string[];
}

export interface StreakHabit {
  id: string;
  frequency: HabitFrequency;
  createdOn: string;
  archivedOn: string | null;
}

export interface StreakHistory {
  state: StreakState;
  /** Days with at least one thing done. */
  active: Set<string>;
  /** Habits to do (never the "don't" kind), archived ones included. */
  habits: StreakHabit[];
  doneByHabit: Map<string, Set<string>>;
}

export const shiftDay = (day: string, delta: number) => format(addDays(parseISO(day), delta), "yyyy-MM-dd");

/** Whether nothing done on `day` counts as a miss, seen from `today`. */
export function isDue(h: StreakHistory, day: string, today: string): boolean {
  const existing = h.habits.filter((x) => x.createdOn <= day && (!x.archivedOn || x.archivedOn > day));
  // People who only meditate or log their weight: every day counts, as before.
  if (existing.length === 0) return true;
  return existing.some((x) => {
    if (x.createdOn === day) return false;
    const target = weeklyTarget(x.frequency);
    if (target === 0) return isScheduledDay(parseISO(day), x.frequency);
    // Weekly quota: a day off is fine for as long as the week can still be met.
    const monday = format(startOfWeek(parseISO(day), { weekStartsOn: 1 }), "yyyy-MM-dd");
    if (x.createdOn > monday) return false;
    const done = h.doneByHabit.get(x.id);
    let possible = 0;
    for (let i = 0; i < 7; i++) {
      const d = shiftDay(monday, i);
      if (done?.has(d) || d >= today) possible++;
    }
    return possible < target;
  });
}

/**
 * Walks back from `today`. An unfinished today is never a miss. Up to `freezes`
 * missed days are bridged, but only in the latest gap: an old break stays broken.
 * `spent` lists the days that need a freeze for this streak to hold.
 */
export function resolveStreak(
  h: StreakHistory,
  today: string,
  freezes: number,
  ignoreToday = false
): { streak: number; spent: string[] } {
  const { base, covered, pauses, slips } = h.state;
  if (!ignoreToday && slips.includes(today)) return { streak: 0, spent: [] };

  let count = 0;
  let spent: string[] = [];
  let gap: string[] = [];
  let latestGapClosed = false;
  let viaBase: { streak: number; spent: string[] } | null = null;

  for (let i = 0, day = today; i < MAX_WALK_DAYS; i++, day = shiftDay(day, -1)) {
    const isToday = i === 0;
    if (isToday && ignoreToday) continue;
    if (!isToday && slips.includes(day)) break;
    if (base && day === base.date && base.streak > 0) {
      viaBase = { streak: count + base.streak, spent: [...spent, ...gap] };
    }
    if (h.active.has(day)) {
      count++;
      spent = [...spent, ...gap];
      gap = [];
      if (!isToday) latestGapClosed = true;
      continue;
    }
    if (isToday || covered.includes(day)) continue;
    if (pauses.some((p) => day >= p.from && (!p.to || day <= p.to))) continue;
    if (!isDue(h, day, today)) continue;
    if (latestGapClosed || gap.length >= freezes) break;
    gap.push(day);
  }
  return viaBase && viaBase.streak >= count ? viaBase : { streak: count, spent };
}

export interface RepairOffer {
  /** The streak they would have again. */
  streak: number;
  missedDays: number;
  /** Freezes they still have to pay for. */
  freezesToBuy: number;
}

/** What it takes to get a just-broken streak back, or null when there is nothing to offer. */
export function repairOffer(h: StreakHistory, today: string, freezes: number): RepairOffer | null {
  const now = resolveStreak(h, today, freezes);
  const repaired = resolveStreak(h, today, MAX_REPAIR_DAYS);
  if (repaired.spent.length <= freezes || repaired.streak - now.streak < MIN_REPAIR_GAIN) return null;
  return {
    streak: repaired.streak,
    missedDays: repaired.spent.length,
    freezesToBuy: repaired.spent.length - freezes,
  };
}

/**
 * Fixes the past in place before a habit's schedule or type changes, so editing a
 * habit can't retroactively turn earlier days into misses.
 */
export function checkpoint(h: StreakHistory, today: string): StreakState {
  const { spent } = resolveStreak(h, today, MAX_WALK_DAYS, true);
  const date = shiftDay(spent.length ? spent.reduce((a, b) => (a < b ? a : b)) : today, -1);
  const { streak } = resolveStreak(h, shiftDay(date, 1), 0, true);
  return streak > 0 ? { ...h.state, base: { date, streak } } : h.state;
}

/** Moves an old base forward and forgets what lies before it, so reads stay small. */
export function compact(h: StreakHistory, today: string): StreakState {
  const { state } = h;
  if (state.base && state.base.date >= shiftDay(today, -STREAK_WINDOW_DAYS + 5)) return state;
  const date = shiftDay(today, -BASE_AGE_DAYS);
  // The latest day a pause may still need its older base.
  if (state.pauses.some((p) => !p.to || p.to >= date)) return state;
  const { streak } = resolveStreak(h, shiftDay(date, 1), 0, true);
  return {
    base: { date, streak },
    covered: state.covered.filter((d) => d > date),
    pauses: state.pauses.filter((p) => !p.to || p.to > date),
    slips: state.slips.filter((d) => d > date),
  };
}

/** Last day this streak is safe through, for readers that only see the profile row. */
export function safeThrough(h: StreakHistory, today: string, spent: string[]): string {
  if (spent.length) return shiftDay(spent.reduce((a, b) => (a < b ? a : b)), -1);
  let day = h.active.has(today) ? today : shiftDay(today, -1);
  for (let i = 0; i < 14 && !isDue(h, shiftDay(day, 1), shiftDay(day, 2)); i++) day = shiftDay(day, 1);
  return day;
}

/** State for an account that only has the old counter: whatever it says is kept. */
export function initialState(
  stored: { streak: number; lastActive: string | null; onVacation: boolean },
  active: Set<string>,
  today: string
): StreakState {
  let base: StreakState["base"] = null;
  if (stored.lastActive && stored.streak > 0) {
    // The base never includes today, so today can still be done or undone.
    base =
      stored.lastActive >= today
        ? { date: shiftDay(today, -1), streak: stored.streak - (active.has(today) ? 1 : 0) }
        : { date: stored.lastActive, streak: stored.streak };
  }
  const pauses = stored.onVacation ? [{ from: shiftDay(base?.date ?? today, 1), to: null }] : [];
  return { base, covered: [], pauses, slips: [] };
}

export function parseState(raw: unknown): StreakState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<StreakState>;
  const days = (v: unknown) => (Array.isArray(v) ? v.filter((d): d is string => typeof d === "string") : []);
  return {
    base:
      s.base && typeof s.base.date === "string" && Number.isFinite(s.base.streak)
        ? { date: s.base.date, streak: s.base.streak }
        : null,
    covered: days(s.covered),
    pauses: Array.isArray(s.pauses) ? s.pauses.filter((p) => p && typeof p.from === "string") : [],
    slips: days(s.slips),
  };
}
