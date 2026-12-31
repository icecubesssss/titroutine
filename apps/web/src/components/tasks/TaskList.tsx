"use client";

import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import { Check, Play, Plus, Undo2 } from "lucide-react";
import { periodRange } from "@/lib/goals";
import type { Task } from "@/lib/types";
import { TaskFacts } from "./TaskFacts";

/** How many finished tasks are listed at first. */
const DONE_LIMIT = 20;

interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

/** `notes` holds either a list of subtasks (JSON) or plain text written long ago. */
function parseNotes(notes: string | null): { steps: Subtask[]; text: string | null } {
  if (!notes) return { steps: [], text: null };
  try {
    const items = JSON.parse(notes);
    if (Array.isArray(items)) return { steps: items, text: null };
  } catch {}
  return { steps: [], text: notes };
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
 * The task board as a list, for phones and as a view on a computer: its three columns as tabs. Pending: ▶ starts a
 * task (on a phone it also opens the focus screen). In progress: ✓ finishes it, ↩ puts it back. Done: the
 * green ✓ puts it back to pending.
 */
export function TaskList({
  isDetailed = false,
  tasks,
  today,
  onAdd,
  onEdit,
  onMove,
  onStart,
  onUpdateNotes,
}: {
  /** Computer: every row also shows its subtasks and TaskFacts. */
  isDetailed?: boolean;
  tasks: Task[];
  today: string;
  onAdd: () => void;
  onEdit: (task: Task) => void;
  onMove: (task: Task, status: Task["status"]) => void;
  /** ▶ on a pending task. */
  onStart: (task: Task) => void;
  onUpdateNotes: (taskId: string, notesJson: string) => void;
}) {
  const t = useTranslations("TaskList");
  const locale = useLocale();
  const tGoals = useTranslations("TaskGoals");
  const [tab, setTab] = useState<Task["status"]>("todo");
  const [doneLimit, setDoneLimit] = useState(DONE_LIMIT);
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
    const { steps, text } = parseNotes(task.notes);
    const progress = steps.length > 0 && `${steps.filter((s) => s.completed).length}/${steps.length}`;
    const goalLabel = goalLabelKey(task, today);
    const details = [
      goalLabel && tGoals(goalLabel),
      !isDetailed && !isDone && day && (isLate ? t("late", { date: dayMonth(day, locale) }) : day === today ? t("dueToday") : t("due", { date: dayMonth(day, locale) })),
      !isDetailed && !isDone && task.priority === "high" && t("urgent"),
      progress && t("steps", { progress }),
    ].filter(Boolean);
    return (
      <li key={task.id} className="rounded-2xl border border-theme-card-border bg-theme-card-bg">
        <div className="flex items-center pr-1">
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
            <span className={`mt-0.5 block text-xs font-semibold ${isLate && !isDetailed ? "text-red-700" : "text-theme-text/70"}`}>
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
              onStart(task);
            }}
            aria-label={t("start", { title: task.title })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-theme-accent"
          >
            <Play className="h-5 w-5" />
          </button>
        )}
        </div>
        {isDetailed && (
          <div className={`space-y-2.5 pb-3.5 pr-4 ${task.status === "todo" ? "pl-4" : "pl-14"}`}>
            <TaskFacts task={task} today={today} onEdit={() => onEdit(task)} />
            {text && <p className="whitespace-pre-wrap break-words text-sm text-theme-text/75">{text}</p>}
            {steps.length === 0 && !text && !isDone && (
              <button type="button" onClick={() => onEdit(task)} className="flex min-h-8 items-center gap-1.5 text-sm font-semibold text-theme-accent">
                <Plus className="h-4 w-4" aria-hidden /> {t("addSteps")}
              </button>
            )}
            {steps.length > 0 && (
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-200" aria-hidden>
                <div className="h-full rounded-full bg-green-600" style={{ width: `${(steps.filter((s) => s.completed).length / steps.length) * 100}%` }} />
              </div>
            )}
            {steps.length > 0 && (
              <ul className="grid gap-x-6 lg:grid-cols-2">
                {steps.map((step) => (
                  <li key={step.id}>
                    <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={step.completed}
                        onChange={() =>
                          onUpdateNotes(task.id, JSON.stringify(steps.map((s) => (s.id === step.id ? { ...s, completed: !s.completed } : s))))
                        }
                        className="h-4 w-4 shrink-0 accent-green-600"
                      />
                      <span className={`min-w-0 break-words ${step.completed ? "text-theme-text/65 line-through" : ""}`}>{step.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {/* The computer's header has its own button. */}
      {!isDetailed && (
        <button
          type="button"
          onClick={onAdd}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent text-sm font-bold text-white active:scale-[0.99]"
        >
          <Plus className="h-5 w-5" aria-hidden /> {t("add")}
        </button>
      )}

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
        : shown.length > 0 && <ul className="space-y-2">{shown.slice(0, tab === "done" ? doneLimit : undefined).map(row)}</ul>}
      {isDetailed && tab === "done" && done.length > doneLimit && (
        <button
          type="button"
          onClick={() => setDoneLimit((n) => n + DONE_LIMIT)}
          className="min-h-11 w-full rounded-2xl border border-theme-card-border bg-theme-card-bg text-sm font-bold text-theme-accent"
        >
          {t("showMore", { count: done.length - doneLimit })}
        </button>
      )}
    </div>
  );
}

/** Day and month of a YYYY-MM-DD date, in the page's language: 31/12, Dec 31, 12/31. */
export function dayMonth(day: string, locale: string) {
  if (locale === "vi") return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: locale === "en" ? "short" : "numeric" }).format(parseISO(day));
}
