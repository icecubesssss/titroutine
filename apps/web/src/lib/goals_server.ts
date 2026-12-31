import "server-only";

import type { Supabase } from "@/app/[locale]/actions/_shared";
import { createClient } from "@/utils/supabase/server";
import { calendarDateIn } from "./data";
import { todayInTimezone } from "./game";
import {
  achievedOn,
  defaultGoalYear,
  GOAL_AREA_IDS,
  goalProgress,
  toGoalArea,
  type Goal,
  type GoalPeriod,
  type VisionBoardData,
  type YearReviewData,
} from "./goals";

const PAGE_SIZE = 1000; // PostgREST's default max rows per request
const SIGNED_URL_SECONDS = 60 * 60 * 6;

export interface GoalsPageData {
  /** False when migration 24 has not been run yet. */
  isReady: boolean;
  /** Looking at one's own goals; a neighbour's are read-only. */
  isOwner: boolean;
  ownerId: string;
  ownerName: string;
  year: number;
  today: string;
  goals: Goal[];
  board: VisionBoardData;
  /** The owner's habits, to link to a goal. Empty for a neighbour. */
  habits: { id: string; title: string; goalId: string | null }[];
}

/** All rows of a query, page by page. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

export async function loadGoals(supabase: Supabase, userId: string, year: number, timezone: string): Promise<Goal[]> {
  const { data: rows, error } = await supabase
    .from("goals")
    .select("*")
    .eq("user_id", userId)
    .eq("year", year)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  if (!rows?.length) return [];
  const ids = rows.map((g) => g.id as string);
  const since = rows.map((g) => g.starts_on as string).sort()[0];

  type StepRow = { id: string; goal_id: string; parent_id: string | null; title: string; status: string; period: GoalPeriod | null; deadline: string | null; completed_at: string | null };
  type LogRow = { id: string; goal_id: string; local_date: string; amount: number };
  const [steps, logs, { data: habits }] = await Promise.all([
    fetchAll<StepRow>((a, b) =>
      supabase
        .from("tasks")
        .select("id, goal_id, parent_id, title, status, period, deadline, completed_at")
        .eq("user_id", userId)
        .in("goal_id", ids)
        .order("deadline", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true })
        .order("id")
        .range(a, b)
    ),
    fetchAll<LogRow>((a, b) =>
      supabase.from("goal_logs").select("id, goal_id, local_date, amount").in("goal_id", ids).order("local_date").order("id").range(a, b)
    ),
    supabase.from("habits").select("id, title, goal_id").eq("user_id", userId).in("goal_id", ids).is("archived_at", null),
  ]);
  const habitIds = (habits ?? []).map((h) => h.id as string);
  const ticks = habitIds.length
    ? await fetchAll<{ habit_id: string; date: string }>((a, b) =>
        supabase.from("habit_logs").select("habit_id, date").in("habit_id", habitIds).eq("is_completed", true).gte("date", since).order("date").order("id").range(a, b)
      )
    : [];

  return rows.map((g) => ({
    id: g.id,
    year: g.year,
    title: g.title,
    why: g.why,
    area: toGoalArea(g.area),
    kind: g.kind === "number" ? "number" : "steps",
    target: g.target_value === null ? null : Number(g.target_value),
    unit: g.unit,
    startsOn: g.starts_on,
    dueOn: g.due_on,
    steps: steps
      .filter((s) => s.goal_id === g.id)
      .map((s) => ({
        id: s.id,
        parentId: s.parent_id,
        title: s.title,
        isDone: s.status === "done",
        period: s.period,
        due: s.deadline ? s.deadline.slice(0, 10) : null,
        completedOn: s.completed_at ? calendarDateIn(timezone, s.completed_at) : null,
      })),
    logs: logs.filter((l) => l.goal_id === g.id).map((l) => ({ id: l.id, date: l.local_date, amount: Number(l.amount) })),
    habits: (habits ?? [])
      .filter((h) => h.goal_id === g.id)
      .map((h) => ({ id: h.id, title: h.title, doneCount: ticks.filter((t) => t.habit_id === h.id && t.date >= g.starts_on && t.date <= g.due_on).length })),
  }));
}

async function loadBoard(supabase: Supabase, userId: string, year: number): Promise<VisionBoardData> {
  const [{ data: board }, { data: images }] = await Promise.all([
    supabase.from("vision_boards").select("theme, letter").eq("user_id", userId).eq("year", year).maybeSingle(),
    supabase.from("vision_images").select("id, path, caption, area").eq("user_id", userId).eq("year", year).order("position").order("created_at"),
  ]);
  const { data: signed } = images?.length
    ? await supabase.storage.from("vision").createSignedUrls(images.map((i) => i.path as string), SIGNED_URL_SECONDS)
    : { data: [] };
  const urlOf = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return {
    year,
    theme: board?.theme ?? null,
    letter: board?.letter ?? null,
    images: (images ?? []).flatMap((i) => {
      const url = urlOf.get(i.path);
      return url ? [{ id: i.id, url, caption: i.caption, area: i.area ? toGoalArea(i.area) : null }] : [];
    }),
  };
}

/** The goals page: one's own, or a neighbour's when `ownerId` is given. Null without a session. */
export async function getGoalsPage(opts: { year?: number; ownerId?: string } = {}): Promise<GoalsPageData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  let ownerId = opts.ownerId && /^[0-9a-f-]{36}$/i.test(opts.ownerId) ? opts.ownerId : user.id;
  const readProfile = (id: string) => supabase.from("profiles").select("username, timezone").eq("id", id).maybeSingle();
  let { data: profile } = await readProfile(ownerId);
  if (!profile && ownerId !== user.id) {
    ownerId = user.id;
    ({ data: profile } = await readProfile(ownerId));
  }
  const isOwner = ownerId === user.id;
  const timezone = profile?.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const thisYear = Number(today.slice(0, 4));

  const { count, error } = await supabase
    .from("goals")
    .select("id", { count: "exact", head: true })
    .eq("user_id", ownerId)
    .eq("year", thisYear);
  const year = opts.year && opts.year >= 2000 && opts.year <= 2200 ? opts.year : defaultGoalYear(today, (count ?? 0) > 0);
  const base = { isOwner, ownerId, ownerName: profile?.username || "", year, today };
  if (error) return { ...base, isReady: false, goals: [], habits: [], board: { year, theme: null, letter: null, images: [] } };

  const [goals, board, { data: habits }] = await Promise.all([
    loadGoals(supabase, ownerId, year, timezone),
    loadBoard(supabase, ownerId, year),
    isOwner
      ? supabase.from("habits").select("id, title, goal_id").eq("user_id", ownerId).is("archived_at", null).neq("type", "negative").order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  return {
    ...base,
    isReady: true,
    goals,
    board,
    habits: (habits ?? []).map((h) => ({ id: h.id, title: h.title, goalId: h.goal_id ?? null })),
  };
}

/** The year at a glance for the statistics page. Null before migration 24 or without a session. */
export async function getYearReview(requested?: number): Promise<YearReviewData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
  const timezone = profile?.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const year = requested && requested >= 2000 && requested <= 2200 ? requested : Number(today.slice(0, 4));

  try {
    const [goals, tasks, ticks] = await Promise.all([
      loadGoals(supabase, user.id, year, timezone),
      fetchAll<{ completed_at: string; deadline: string | null }>((a, b) =>
        supabase
          .from("tasks")
          .select("completed_at, deadline")
          .eq("user_id", user.id)
          .eq("status", "done")
          // A day wider on both sides: the exact day depends on the timezone.
          .gte("completed_at", `${year - 1}-12-31`)
          .lte("completed_at", `${year + 1}-01-02`)
          .order("completed_at")
          .order("id")
          .range(a, b)
      ),
      fetchAll<{ date: string; habits: { type: string | null } | null }>((a, b) =>
        supabase
          .from("habit_logs")
          .select("date, habits(type)")
          .eq("user_id", user.id)
          .eq("is_completed", true)
          .gte("date", `${year}-01-01`)
          .lte("date", `${year}-12-31`)
          .order("date")
          .order("id")
          .range(a, b)
      ),
    ]);

    const months = Array.from({ length: 12 }, () => ({ tasks: 0, habits: 0 }));
    const activeDays = new Set<string>();
    const review: YearReviewData = {
      year, months, tasksDone: 0, habitTicks: 0, activeDays: 0, onTime: 0, late: 0,
      areas: [], achieved: [], goalsTotal: goals.length,
    };
    for (const task of tasks) {
      const date = calendarDateIn(timezone, task.completed_at);
      if (!date.startsWith(`${year}-`)) continue;
      months[Number(date.slice(5, 7)) - 1].tasks++;
      review.tasksDone++;
      activeDays.add(date);
      if (task.deadline) {
        if (date <= task.deadline.slice(0, 10)) review.onTime++;
        else review.late++;
      }
    }
    for (const tick of ticks) {
      // For a "don't do this" habit, completed means slipped.
      if (tick.habits?.type === "negative") continue;
      months[Number(tick.date.slice(5, 7)) - 1].habits++;
      review.habitTicks++;
      activeDays.add(tick.date);
    }
    review.activeDays = activeDays.size;

    for (const area of GOAL_AREA_IDS) {
      const all = goals.filter((g) => g.area === area).map((g) => goalProgress(g, today));
      if (all.length === 0) continue;
      review.areas.push({
        area,
        total: all.length,
        achieved: all.filter((p) => p.status === "done").length,
        percent: Math.floor(all.reduce((sum, p) => sum + p.percent, 0) / all.length),
      });
    }
    review.achieved = goals
      .flatMap((g) => {
        const date = achievedOn(g);
        return date ? [{ id: g.id, title: g.title, area: g.area, date }] : [];
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    return review;
  } catch {
    return null;
  }
}
