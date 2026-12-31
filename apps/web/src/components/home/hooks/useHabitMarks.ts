import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setHabitMarkAction } from "@/app/[locale]/actions";
import { withMark, type HabitMark } from "@/lib/habit_mark";
import type { DashboardData, HabitWithLog } from "@/lib/types";

/** Long enough for a second tap, so ✓✗ is saved once, as ✗. */
const SETTLE_MS = 450;

export interface MarkChange {
  habit: HabitWithLog;
  date: string;
  /** The mark before this round of taps. */
  from: HabitMark;
  to: HabitMark;
  /** Seconds, when a timer finished. */
  value?: number;
}

interface Job extends MarkChange {
  /** What the server has, as far as we know. */
  saved: HabitMark;
  timer?: ReturnType<typeof setTimeout>;
  isRunning: boolean;
}

export const markKey = (habitId: string, date: string) => `${habitId}:${date}`;

/**
 * Marks shown at once and saved in the background. Taps are never dropped: the box
 * can be tapped again while an earlier tap is being saved, and the last one wins.
 */
export function useHabitMarks({
  data,
  habits,
  onSaved,
  onFailed,
  onIdle,
}: {
  data: DashboardData;
  habits: HabitWithLog[];
  onSaved: (change: MarkChange) => void;
  onFailed: (change: MarkChange) => void;
  /** Nothing left to save: a good moment to refresh. */
  onIdle: () => void;
}) {
  const [pending, setPending] = useState<Record<string, HabitMark>>({});
  const [confirmed, setConfirmed] = useState<Record<string, HabitMark>>({});
  const jobs = useRef(new Map<string, Job>());
  const handlers = useRef({ onSaved, onFailed, onIdle });
  useEffect(() => {
    handlers.current = { onSaved, onFailed, onIdle };
  });

  // Fresh server data already contains what was saved, so only running jobs stay on top.
  useEffect(() => {
    setPending((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => jobs.current.has(key))));
  }, [data]);

  const run = useCallback(async (key: string) => {
    const job = jobs.current.get(key);
    if (!job || job.isRunning) return;
    job.isRunning = true;
    try {
      while (job.to !== job.saved || job.value !== undefined) {
        const { to, value } = job;
        job.value = undefined;
        const res = await setHabitMarkAction({ habitId: job.habit.id, date: job.date, mark: to, value });
        if (res?.error) throw new Error(res.error);
        job.saved = to;
        setConfirmed((prev) => ({ ...prev, [key]: to }));
      }
      jobs.current.delete(key);
      if (job.to !== job.from) handlers.current.onSaved(job);
    } catch {
      clearTimeout(job.timer);
      jobs.current.delete(key);
      setPending((prev) => ({ ...prev, [key]: job.saved }));
      handlers.current.onFailed({ ...job, from: job.saved });
    }
    if (jobs.current.size === 0) handlers.current.onIdle();
  }, []);

  const setMark = useCallback(
    ({ habit, date, from, to, value }: MarkChange) => {
      const key = markKey(habit.id, date);
      let job = jobs.current.get(key);
      if (!job) {
        job = { habit, date, from, to, value, saved: from, isRunning: false };
        jobs.current.set(key, job);
      } else {
        job.to = to;
        job.value = value;
      }
      setPending((prev) => ({ ...prev, [key]: to }));
      clearTimeout(job.timer);
      job.timer = setTimeout(() => run(key), SETTLE_MS);
    },
    [run]
  );

  const shown = useMemo(
    () =>
      habits.map((habit) =>
        [...new Set([data.currentDate, ...(data.weekDates ?? [])])].reduce((h, date) => {
          const mark = pending[markKey(habit.id, date)];
          return mark ? withMark(h, date, mark, data.currentDate) : h;
        }, habit)
      ),
    [habits, pending, data.currentDate, data.weekDates]
  );
  const overrides = useMemo(() => ({ ...confirmed, ...pending }), [confirmed, pending]);

  return { habits: shown, setMark, pending, overrides };
}
