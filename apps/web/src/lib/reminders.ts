// When to send a push reminder and about what. Pure: the server only loads the data.

import { parseISO, startOfWeek, format } from "date-fns";
import { isScheduledDay, weeklyTarget } from "./habit_schedule";
import type { HabitFrequency } from "./types";

export interface PushSettings {
  habits: boolean;
  /** Local hour of the habit reminder. */
  habitsHour: number;
  tasks: boolean;
  tasksHour: number;
  neighbours: boolean;
}

export const DEFAULT_PUSH_SETTINGS: PushSettings = { habits: true, habitsHour: 20, tasks: true, tasksHour: 8, neighbours: true };
export const MIN_REMINDER_HOUR = 5;
export const MAX_REMINDER_HOUR = 22;
/** Last call of the day, when nothing was ticked and a streak is about to end. */
export const STREAK_HOUR = 21;

export type ReminderKind = "habits" | "streak" | "tasks";

export const isReminderHour = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= MIN_REMINDER_HOUR && (v as number) <= MAX_REMINDER_HOUR;

/** The hour itself and the next one, in case a run was missed. */
const isTime = (hour: number, wanted: number) => hour === wanted || hour === wanted + 1;

/** Hour of the day (0-23) in `timezone`. */
export function hourIn(timezone: string, now: Date): number {
  const read = (timeZone: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
  try {
    return read(timezone);
  } catch {
    return read("UTC");
  }
}

export interface ReminderHabit {
  id: string;
  title: string;
  type: string;
  frequency: HabitFrequency;
}

/** `date` is YYYY-MM-DD; logs from Monday to today are enough. */
export interface ReminderLog {
  habitId: string;
  date: string;
  isCompleted: boolean;
  isFailed: boolean;
}

/** Habits to do that are still empty today. Kinds to avoid are never nagged about. */
export function openHabits(habits: ReminderHabit[], logs: ReminderLog[], today: string): ReminderHabit[] {
  const day = parseISO(today);
  const monday = format(startOfWeek(day, { weekStartsOn: 1 }), "yyyy-MM-dd");
  return habits.filter((h) => {
    if (h.type === "negative" || !isScheduledDay(day, h.frequency)) return false;
    const mine = logs.filter((l) => l.habitId === h.id);
    if (mine.some((l) => l.date === today && (l.isCompleted || l.isFailed))) return false;
    const target = weeklyTarget(h.frequency);
    return target === 0 || mine.filter((l) => l.isCompleted && l.date >= monday && l.date <= today).length < target;
  });
}

export function habitReminder(input: {
  hour: number;
  settings: PushSettings;
  onVacation: boolean;
  streak: number;
  /** Last day the streak is safe through (`profiles.last_active_date`). */
  safeThrough: string | null;
  today: string;
  open: ReminderHabit[];
}): { kind: ReminderKind; streak: number } | null {
  const { hour, settings, open } = input;
  if (!settings.habits || input.onVacation || open.length === 0) return null;
  const isAtRisk = input.streak > 0 && (input.safeThrough ?? "") < input.today;
  const streak = isAtRisk ? input.streak : 0;
  if (isAtRisk && settings.habitsHour < STREAK_HOUR && isTime(hour, STREAK_HOUR)) return { kind: "streak", streak };
  return isTime(hour, settings.habitsHour) ? { kind: "habits", streak } : null;
}

export interface ReminderTask {
  id: string;
  title: string;
  /** YYYY-MM-DD, or null without a deadline. */
  due: string | null;
  isInProgress?: boolean;
  /** A step of a yearly goal. */
  isGoalStep?: boolean;
  parentId?: string | null;
}

/**
 * Once a day, everything not done yet: due today, late, and the others (started first,
 * then by deadline). Steps of a goal only count from their due day on or once started,
 * or a year split into weeks would add dozens. Goals that lag behind come once a month, on the 1st.
 */
export function taskReminder(input: {
  hour: number;
  settings: PushSettings;
  onVacation: boolean;
  today: string;
  /** Not done. */
  tasks: ReminderTask[];
  goalsBehind: number;
}): { due: ReminderTask[]; late: ReminderTask[]; others: ReminderTask[]; goalsBehind: number } | null {
  const { settings, today } = input;
  if (!settings.tasks || input.onVacation || !isTime(input.hour, settings.tasksHour)) return null;
  // A split step is represented by its parts.
  const parents = new Set(input.tasks.map((t) => t.parentId).filter(Boolean));
  const tasks = input.tasks.filter((t) => !parents.has(t.id));
  const due = tasks.filter((t) => t.due === today);
  const late = tasks.filter((t) => t.due !== null && t.due < today);
  const others = tasks
    .filter((t) => (t.due === null || t.due > today) && (!t.isGoalStep || t.isInProgress))
    .sort((a, b) => Number(b.isInProgress ?? false) - Number(a.isInProgress ?? false) || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const goalsBehind = today.endsWith("-01") ? input.goalsBehind : 0;
  if (due.length + late.length + others.length + goalsBehind === 0) return null;
  return { due, late, others, goalsBehind };
}

/** Push services of the browsers. Anything else is refused: the server posts to this address. */
export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const { protocol, hostname, port, username } = new URL(value);
    const isKnown =
      hostname === "fcm.googleapis.com" ||
      [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"].some((s) => hostname.endsWith(s));
    return protocol === "https:" && port === "" && username === "" && isKnown;
  } catch {
    return false;
  }
}
