// Yearly goals: how far along they are and how they split into months and weeks.
// Pure, no I/O: tested in tests/goals.test.ts. Loading lives in goals_server.ts.
// Days are "YYYY-MM-DD" strings, which compare correctly as text.

import { addDays, addMonths, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

export const GOAL_AREAS = {
  career: "💼",
  finance: "💰",
  health: "💪",
  mind: "🧠",
  growth: "🌱",
  learning: "📚",
  relationships: "💞",
  home: "🏡",
  community: "🤝",
  fun: "🎉",
} as const;
export type GoalArea = keyof typeof GOAL_AREAS;
export const GOAL_AREA_IDS = Object.keys(GOAL_AREAS) as GoalArea[];
export const toGoalArea = (v: unknown): GoalArea =>
  typeof v === "string" && Object.hasOwn(GOAL_AREAS, v) ? (v as GoalArea) : "growth";

export type GoalKind = "steps" | "number";
export type GoalPeriod = "week" | "month";

export interface GoalStep {
  id: string;
  parentId: string | null;
  title: string;
  isDone: boolean;
  /** A week or month step; null for a plain day (or undated) one. */
  period: GoalPeriod | null;
  /** Last day of its week or month, or its own day. */
  due: string | null;
  completedOn: string | null;
}

export interface GoalLog {
  id: string;
  date: string;
  amount: number;
}

export interface Goal {
  id: string;
  year: number;
  title: string;
  why: string | null;
  area: GoalArea;
  kind: GoalKind;
  target: number | null;
  unit: string | null;
  startsOn: string;
  dueOn: string;
  steps: GoalStep[];
  logs: GoalLog[];
  /** Habits that serve this goal, with their ticks since it started. */
  habits: { id: string; title: string; doneCount: number }[];
}

export type GoalStatus = "empty" | "upcoming" | "on_track" | "behind" | "done";

export interface GoalProgress {
  done: number;
  total: number;
  percent: number;
  /** Where it should be today, 0..100. */
  expected: number;
  status: GoalStatus;
}

export interface GoalSlice {
  key: string;
  start: string;
  end: string;
  done: number;
  target: number;
  state: "past" | "current" | "future";
}

const day = (d: Date) => format(d, "yyyy-MM-dd");
const percentOf = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.max(0, Math.round((part / whole) * 100))) : 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** First and last day of the week (Monday first) or month that holds `date`. */
export function periodRange(period: GoalPeriod, date: string): { start: string; end: string } {
  const d = parseISO(date);
  if (period === "month") return { start: day(startOfMonth(d)), end: day(endOfMonth(d)) };
  const monday = startOfWeek(d, { weekStartsOn: 1 });
  return { start: day(monday), end: day(addDays(monday, 6)) };
}

/** Every week or month touching from..to, trimmed to that range. */
export function periodsBetween(from: string, to: string, period: GoalPeriod): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  let cursor = from;
  while (cursor <= to) {
    const { end } = periodRange(period, cursor);
    out.push({ start: cursor, end: end < to ? end : to });
    cursor = day(addDays(parseISO(end), 1));
  }
  return out;
}

/** Due days for `count` steps spread evenly over the weeks or months from..to. */
export function spreadDue(count: number, from: string, to: string, period: GoalPeriod): string[] {
  const slots = periodsBetween(from <= to ? from : to, to, period);
  return Array.from({ length: count }, (_, i) => slots[Math.floor((i * slots.length) / count)].end);
}

/** Steps that count: one split into smaller ones is represented by those. */
export function leafSteps(steps: GoalStep[]): GoalStep[] {
  const parents = new Set(steps.map((s) => s.parentId).filter(Boolean));
  return steps.filter((s) => !parents.has(s.id));
}

export function goalProgress(goal: Goal, today: string): GoalProgress {
  let done: number;
  let total: number;
  let expected: number;
  if (goal.kind === "number") {
    total = goal.target ?? 0;
    done = round2(goal.logs.reduce((sum, l) => sum + l.amount, 0));
    // Days that are over: on the first day nothing is expected yet.
    const span = differenceInCalendarDays(parseISO(goal.dueOn), parseISO(goal.startsOn)) + 1;
    expected = percentOf(differenceInCalendarDays(parseISO(today), parseISO(goal.startsOn)), span);
  } else {
    const leaves = leafSteps(goal.steps);
    total = leaves.length;
    done = leaves.filter((s) => s.isDone).length;
    expected = percentOf(leaves.filter((s) => s.due !== null && s.due < today).length, total);
    if (today > goal.dueOn) expected = 100;
  }
  const percent = percentOf(done, total);
  let status: GoalStatus;
  if (total === 0) status = "empty";
  else if (done >= total) status = "done";
  else if (today < goal.startsOn && done === 0) status = "upcoming";
  // A number goal moves in jumps, so allow a little slack.
  else status = percent + (goal.kind === "number" && today <= goal.dueOn ? 5 : 0) < expected ? "behind" : "on_track";
  // 99.6% must not read as finished.
  return { done, total, percent: status === "done" ? 100 : Math.min(percent, 99), expected, status };
}

/** The goal month by month or week by week: what was planned and what got done. */
export function goalSlices(goal: Goal, period: GoalPeriod, today: string): GoalSlice[] {
  const slots = periodsBetween(goal.startsOn, goal.dueOn, period);
  const leaves = leafSteps(goal.steps);
  const target = goal.target ?? 0;
  const isWhole = Number.isInteger(target);
  const upTo = (i: number) => {
    const share = (target * i) / slots.length;
    return isWhole ? Math.round(share) : round2(share);
  };
  const last = slots.length - 1;
  return slots.map(({ start, end }, i) => {
    // The first and last slot also take what falls outside the goal's own dates.
    const holds = (d: string) => (i === 0 || d >= start) && (i === last || d <= end);
    const state = today > end ? "past" : today < start ? "future" : "current";
    if (goal.kind === "number") {
      const sum = goal.logs.filter((l) => holds(l.date)).reduce((acc, l) => acc + l.amount, 0);
      return { key: start, start, end, state, done: round2(sum), target: round2(upTo(i + 1) - upTo(i)) };
    }
    const mine = leaves.filter((s) => s.due !== null && holds(s.due));
    return { key: start, start, end, state, done: mine.filter((s) => s.isDone).length, target: mine.length };
  });
}

/** The day the goal was reached, or null. */
export function achievedOn(goal: Goal): string | null {
  if (goal.kind === "number") {
    if (!goal.target) return null;
    let sum = 0;
    let reached: string | null = null;
    for (const log of [...goal.logs].sort((a, b) => a.date.localeCompare(b.date))) {
      sum += log.amount;
      if (round2(sum) >= goal.target) reached ??= log.date;
      else reached = null;
    }
    return reached;
  }
  const leaves = leafSteps(goal.steps);
  if (leaves.length === 0 || leaves.some((s) => !s.isDone)) return null;
  return leaves.map((s) => s.completedOn ?? "").sort().pop() || goal.dueOn;
}

/** The year as a whole: the average of its goals, so a big one doesn't drown the rest. */
export function yearProgress(goals: Goal[], today: string): { percent: number; achieved: number; behind: number; total: number } {
  const all = goals.map((g) => goalProgress(g, today));
  return {
    total: all.length,
    achieved: all.filter((p) => p.status === "done").length,
    behind: all.filter((p) => p.status === "behind").length,
    percent: all.length ? Math.floor(all.reduce((sum, p) => sum + p.percent, 0) / all.length) : 0,
  };
}

/** Which year to open: in December, with nothing set for this year, plan the next. */
export function defaultGoalYear(today: string, hasGoalsThisYear: boolean): number {
  const year = Number(today.slice(0, 4));
  return today.slice(5, 7) === "12" && !hasGoalsThisYear ? year + 1 : year;
}

/** Same day `n` months later; used to prefill the form. */
export const monthsLater = (date: string, n: number) => day(addMonths(parseISO(date), n));

/** Stored so that the date part is `date` in UTC and the evening is still in time. */
export const dueTimestamp = (date: string) => `${date}T16:00:00.000Z`;

// ── Vision board ─────────────────────────────────────────────────────────────

export const MAX_VISION_IMAGES = 30;

/** Steps that can be added in one go. */
export const MAX_STEPS_AT_ONCE = 60;

export interface VisionImage {
  id: string;
  /** Signed link, valid for a few hours. */
  url: string;
  caption: string | null;
  area: GoalArea | null;
}

export interface VisionBoardData {
  year: number;
  theme: string | null;
  letter: string | null;
  images: VisionImage[];
}

export interface YearReviewData {
  year: number;
  /** 12 entries, January first. */
  months: { tasks: number; habits: number }[];
  tasksDone: number;
  habitTicks: number;
  /** Days with at least one task or habit done. */
  activeDays: number;
  onTime: number;
  late: number;
  areas: { area: GoalArea; percent: number; achieved: number; total: number }[];
  achieved: { id: string; title: string; area: GoalArea; date: string }[];
  goalsTotal: number;
}
