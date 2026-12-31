"use client";

import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import { Check, Play, Plus, Undo2 } from "lucide-react";
import { periodRange } from "@/lib/goals";
import type { Task } from "@/lib/types";

/** How many finished tasks are listed at most. */
const DONE_LIMIT = 20;

function subtaskProgress(notes: string | null): string | null {
  if (!notes) return null;
  try {
    const items = JSON.parse(notes);
    if (!Array.isArray(items) || items.length === 0) return null;
    return `${items.filter((s) => s.completed).length}/${items.length}`;
  } catch {
    return null;
  }
}

/**
 * `TaskGoals` key of the label for a step of a yearly goal, or null for other tasks.
 * The period is left out once the deadline was moved off its last day.
 */
export function goalLabelKey(task: Task, today: string) {
  if (!task.goalId) return null;
  const due = task.deadline?.slice(0, 10);
  if (!due || !task.period || periodRange(task.period, due).end !== due) return "goal";
  const isCurrent = periodRange(task.period, today).end === due;
  if (task.period === "week") return isCurrent ? "thisWeek" : "inWeek";
  return isCurrent ? "thisMonth" : "inMonth";
}

/**
 * The phone version of the task board: its three columns as tabs. Pending: ▶ starts a
 * task and opens the focus screen. In progress: ✓ finishes it, ↩ puts it back. Done: the
 * green ✓ puts it back to pending.
 */
export function MobileTaskList({
  tasks,
  today,
  onAdd,
  onEdit,
  onMove,
  onFocus,
}: {
  tasks: Task[];
  today: string;
  onAdd: () => void;
  onEdit: (task: Task) => void;
  onMove: (task: Task, status: Task["status"]) => void;
  /** Moves the task to in progress and opens the focus screen. */
  onFocus: (task: Task) => void;
}) {
  const t = useTranslations("TaskList");
  const locale = useLocale();
  const tGoals = useTranslations("TaskGoals");
  const [tab, setTab] = useState<Task["status"]>("todo");
  const due = (task: Task) => task.deadline?.slice(0, 10) ?? null;
  const byDue = (status: Task["status"]) =>
    tasks.filter((task) => task.status === status).sort((a, b) => (due(a) ?? "9999").localeCompare(due(b) ?? "9999"));
  const pending = byDue("todo");
  const running = byDue("in_progress");
  const done = tasks
    .filter((task) => task.status === "done")
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const isNow = (task: Task) => due(task) !== null && due(task)! <= today;
  const tabs = [
    { key: "todo", items: pending },
    { key: "in_progress", items: running },
    { key: "done", items: done },
  ] as const;
  const groups = [
    { key: "now", items: pending.filter(isNow) },
    { key: "later", items: pending.filter((task) => !isNow(task) && due(task) !== null) },
    { key: "someday", items: pending.filter((task) => due(task) === null) },
  ] as const;
  const shown = tabs.find(({ key }) => key === tab)!.items;

  const row = (task: Task) => {
    const isDone = task.status === "done";
    const day = due(task);
    const isLate = !isDone && day !== null && day < today;
    const steps = subtaskProgress(task.notes);
    const goalLabel = goalLabelKey(task, today);
    const details = [
      goalLabel && tGoals(goalLabel),
      !isDone && day && (isLate ? t("late", { date: dayMonth(day, locale) }) : day === today ? t("dueToday") : t("due", { date: dayMonth(day, locale) })),
      !isDone && task.priority === "high" && t("urgent"),
      steps && t("steps", { progress: steps }),
    ].filter(Boolean);
    return (
      <li key={task.id} className="flex items-center rounded-2xl border border-theme-card-border bg-theme-card-bg pr-1">
        {task.status !== "todo" && (
          <button
            type="button"
            onClick={() => onMove(task, isDone ? "todo" : "done")}
            aria-label={t(isDone ? "backToPending" : "finish", { title: task.title })}
            className="flex h-14 w-14 shrink-0 items-center justify-center"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-green-600 ${
                isDone ? "bg-green-600 text-white" : "text-green-600"
              }`}
            >
              <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
            </span>
          </button>
        )}
        <button type="button" onClick={() => onEdit(task)} className={`min-h-14 min-w-0 flex-1 py-2.5 text-left ${task.status === "todo" ? "pl-4" : ""}`}>
          <span className={`block break-words text-[15px] font-bold leading-snug ${isDone ? "text-theme-text/65 line-through" : ""}`}>
            {task.title}
          </span>
          {details.length > 0 && (
            <span className={`mt-0.5 block text-xs font-semibold ${isLate ? "text-red-700" : "text-theme-text/70"}`}>
              {details.join(", ")}
            </span>
          )}
        </button>
        {task.status === "in_progress" && (
          <button
            type="button"
            onClick={() => onMove(task, "todo")}
            aria-label={t("backToPending", { title: task.title })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-500"
          >
            <Undo2 className="h-5 w-5" />
          </button>
        )}
        {task.status === "todo" && (
          <button
            type="button"
            onClick={() => {
              setTab("in_progress");
              onFocus(task);
            }}
            aria-label={t("start", { title: task.title })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-theme-accent"
          >
            <Play className="h-5 w-5" />
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onAdd}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent text-sm font-bold text-white active:scale-[0.99]"
      >
        <Plus className="h-5 w-5" aria-hidden /> {t("add")}
      </button>

      <div role="tablist" aria-label={t("status")} className="flex rounded-2xl bg-theme-accent-light p-1">
        {tabs.map(({ key, items }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-bold ${
              tab === key ? "bg-theme-card-bg text-theme-accent shadow-sm" : "text-stone-600"
            }`}
          >
            {t(`tab.${key}`)}
            <span className="tabular-nums text-xs font-semibold">{items.length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="px-4 py-8 text-center text-sm font-semibold text-stone-600">
          {t(tab === "todo" ? (tasks.length > 0 ? "allDone" : "empty") : `none.${tab}`)}
        </p>
      )}
      {tab === "todo"
        ? groups.map(
            ({ key, items }) =>
              items.length > 0 && (
                <section key={key}>
                  <h3 className="mb-2 px-1 text-sm font-bold text-stone-600">{t(key)}</h3>
                  <ul className="space-y-2">{items.map(row)}</ul>
                </section>
              )
          )
        : shown.length > 0 && <ul className="space-y-2">{shown.slice(0, tab === "done" ? DONE_LIMIT : undefined).map(row)}</ul>}
    </div>
  );
}

/** Day and month of a YYYY-MM-DD date, in the page's language: 31/12, Dec 31, 12/31. */
export function dayMonth(day: string, locale: string) {
  if (locale === "vi") return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: locale === "en" ? "short" : "numeric" }).format(parseISO(day));
}
