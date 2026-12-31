// Shared by the goals components: number and date formats, and optimistic changes.

import { useMemo } from "react";
import { useLocale } from "next-intl";
import { parseISO } from "date-fns";
import type { Goal, GoalLog } from "@/lib/goals";

/**
 * Reads a typed number: "2,5", "2.5", "1 500". One separator before exactly three
 * digits means thousands only where the language writes them that way.
 */
export function parseAmount(text: string, locale: string): number {
  const raw = text.replace(/\s/g, "");
  if (!/^[+-]?[\d.,]*\d$/.test(raw)) return NaN;
  const marks = raw.match(/[.,]/g) ?? [];
  if (marks.length === 0) return Number(raw);
  const last = marks[marks.length - 1];
  const isMixed = marks.some((m) => m !== last);
  const thousands = locale === "vi" ? "." : ",";
  const isGrouped = new RegExp(`^[+-]?[1-9]\\d{0,2}(\\${last}\\d{3})+$`).test(raw);
  if (!isMixed && isGrouped && (marks.length > 1 || last === thousands)) return Number(raw.split(last).join(""));
  // Otherwise the last separator is the decimal one, so it may occur only once.
  if (marks.filter((m) => m === last).length > 1) return NaN;
  const [whole, decimals] = raw.split(last);
  return Number(`${whole.replace(/[.,]/g, "")}.${decimals}`);
}

/** Formats in the page's language. The year is only shown when it isn't `year`. */
export function useGoalFormat(year: number) {
  const locale = useLocale();
  return useMemo(() => {
    const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const compact = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, notation: "compact" });
    const input = new Intl.NumberFormat(locale, { maximumFractionDigits: 10, useGrouping: false });
    const yearOf = (day: string) => (day.startsWith(`${year}-`) ? undefined : ("numeric" as const));
    const date = (day: string) =>
      new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: locale === "en" ? "short" : "numeric",
        year: yearOf(day),
      }).format(parseISO(day));
    return {
      locale,
      number: (n: number) => plain.format(n),
      /** For narrow boxes: large amounts are shortened. */
      short: (n: number) => (Math.abs(n) >= 10_000 ? compact : plain).format(n),
      /** Without thousands separators, for the value of a text field. */
      input: (n: number) => input.format(n),
      date,
      range: (start: string, end: string) => (start === end ? date(start) : `${date(start)} – ${date(end)}`),
      month: (day: string) => {
        const name = new Intl.DateTimeFormat(locale, { month: "long", year: yearOf(day) }).format(parseISO(day));
        return name.charAt(0).toUpperCase() + name.slice(1);
      },
    };
  }, [locale, year]);
}

export type GoalPatch =
  | { type: "tick"; stepId: string; isDone: boolean }
  | { type: "rename"; stepId: string; title: string }
  | { type: "removeStep"; stepId: string }
  | { type: "log"; goalId: string; log: GoalLog }
  | { type: "removeLog"; logId: string };

export function patchGoals(goals: Goal[], patch: GoalPatch): Goal[] {
  switch (patch.type) {
    case "tick":
      return goals.map((g) => ({ ...g, steps: g.steps.map((s) => (s.id === patch.stepId ? { ...s, isDone: patch.isDone } : s)) }));
    case "rename":
      return goals.map((g) => ({ ...g, steps: g.steps.map((s) => (s.id === patch.stepId ? { ...s, title: patch.title } : s)) }));
    case "removeStep":
      return goals.map((g) => ({
        ...g,
        // Its smaller steps stay and move up, as in the database.
        steps: g.steps.filter((s) => s.id !== patch.stepId).map((s) => (s.parentId === patch.stepId ? { ...s, parentId: null } : s)),
      }));
    case "log":
      return goals.map((g) => (g.id === patch.goalId ? { ...g, logs: [...g.logs, patch.log] } : g));
    case "removeLog":
      return goals.map((g) => ({ ...g, logs: g.logs.filter((l) => l.id !== patch.logId) }));
  }
}

export interface GoalActionResult {
  error?: string;
  id?: string;
}

/**
 * Runs a server action, showing `patch` until the fresh data is in. A failure
 * undoes the patch and shows a toast; the result is still returned.
 */
export type RunGoalAction = (action: () => Promise<GoalActionResult>, patch?: GoalPatch) => Promise<GoalActionResult>;

/** Entries that are still being saved have no id of their own yet. */
export const TEMP_ID = "temp-";
