"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Headphones, Plus } from "lucide-react";
import { periodRange } from "@/lib/goals";
import type { Task } from "@/lib/types";

/** How many finished tasks the collapsed section shows at most. */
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
 * The phone version of the task board: a list where a task is either open or done.
 * One tap on the circle switches it. "In progress" is only a label here, set by
 * starting a focus session; the three-column board stays available via the calendar.
 */
export function MobileTaskList({
  tasks,
  today,
  onAdd,
  onEdit,
  onToggleDone,
  onFocus,
}: {
  tasks: Task[];
  today: string;
  onAdd: () => void;
  onEdit: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onFocus: (task: Task) => void;
}) {
  const t = useTranslations("TaskList");
  const tGoals = useTranslations("TaskGoals");
  const [showDone, setShowDone] = useState(false);
  const due = (task: Task) => task.deadline?.slice(0, 10) ?? null;
  const open = tasks
    .filter((task) => task.status !== "done")
    .sort((a, b) => (due(a) ?? "9999").localeCompare(due(b) ?? "9999"));
  const done = tasks
    .filter((task) => task.status === "done")
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const isNow = (task: Task) => task.status === "in_progress" || (due(task) !== null && due(task)! <= today);
  const groups = [
    { key: "now", items: open.filter(isNow) },
    { key: "later", items: open.filter((task) => !isNow(task) && due(task) !== null) },
    { key: "someday", items: open.filter((task) => !isNow(task) && due(task) === null) },
  ] as const;

  const row = (task: Task) => {
    const isDone = task.status === "done";
    const day = due(task);
    const isLate = !isDone && day !== null && day < today;
    const steps = subtaskProgress(task.notes);
    const goalLabel = goalLabelKey(task, today);
    const details = [
      goalLabel && tGoals(goalLabel),
      task.status === "in_progress" && t("inProgress"),
      !isDone && day && (isLate ? t("late", { date: dayMonth(day) }) : day === today ? t("dueToday") : t("due", { date: dayMonth(day) })),
      !isDone && task.priority === "high" && t("urgent"),
      steps && t("steps", { progress: steps }),
    ].filter(Boolean);
    return (
      <li key={task.id} className="flex items-center rounded-2xl border border-theme-card-border bg-theme-card-bg pr-1">
        <button
          type="button"
          role="checkbox"
          aria-checked={isDone}
          aria-label={task.title}
          onClick={() => onToggleDone(task)}
          className="flex h-14 w-14 shrink-0 items-center justify-center"
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors ${
              isDone ? "border-green-600 bg-green-600 text-white" : "border-theme-text/40"
            }`}
          >
            {isDone && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
          </span>
        </button>
        <button type="button" onClick={() => onEdit(task)} className="min-h-14 min-w-0 flex-1 py-2.5 text-left">
          <span className={`block break-words text-[15px] font-bold leading-snug ${isDone ? "text-theme-text/60 line-through" : ""}`}>
            {task.title}
          </span>
          {details.length > 0 && (
            <span className={`mt-0.5 block text-xs font-semibold ${isLate ? "text-red-700" : "text-theme-text/70"}`}>
              {details.join(", ")}
            </span>
          )}
        </button>
        {!isDone && (
          <button
            type="button"
            onClick={() => onFocus(task)}
            aria-label={t("focus", { title: task.title })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-theme-text/60"
          >
            <Headphones className="h-5 w-5" />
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

      {open.length === 0 && (
        <p className="px-4 py-8 text-center text-sm font-semibold text-theme-text/70">{t(done.length ? "allDone" : "empty")}</p>
      )}
      {groups.map(
        ({ key, items }) =>
          items.length > 0 && (
            <section key={key}>
              <h3 className="mb-2 px-1 text-sm font-bold text-theme-text/70">{t(key)}</h3>
              <ul className="space-y-2">{items.map(row)}</ul>
            </section>
          )
      )}
      {done.length > 0 && (
        <section>
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setShowDone((v) => !v)}
            className="flex min-h-11 w-full items-center gap-1 px-1 text-sm font-bold text-theme-text/70"
          >
            {t("done", { count: done.length })}
            <ChevronDown className={`h-4 w-4 transition-transform ${showDone ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showDone && <ul className="space-y-2">{done.slice(0, DONE_LIMIT).map(row)}</ul>}
        </section>
      )}
    </div>
  );
}

/** "2026-12-29" -> "29/12" */
const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
