"use client";

import React, { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Task } from "@/lib/types";

const PRIORITY_COLORS = { low: "text-blue-700", medium: "text-orange-700", high: "text-red-700" };

/** Computer only: everything known about a task, as labelled facts across the row. */
export function TaskFacts({ task, today, onEdit }: { task: Task; today: string; onEdit: () => void }) {
  const t = useTranslations("TaskList.facts");
  const tTasks = useTranslations("Tasks");
  const locale = useLocale();
  // Times are in the browser's timezone, which the server does not know.
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  const isDone = task.status === "done";
  const due = task.deadline?.slice(0, 10) ?? null;
  const daysLeft = due ? differenceInCalendarDays(parseISO(due), parseISO(today)) : null;
  const isLate = !isDone && daysLeft !== null && daysLeft < 0;
  const relative = (days: number) => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
  const date = (value: Date) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit" }).format(value);
  const moment = (iso: string) => {
    if (!isMounted) return { value: "…" };
    const at = new Date(iso);
    const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(at);
    return { value: `${date(at)}, ${time}`, note: relative(differenceInCalendarDays(at, new Date())) };
  };

  const facts: { key: string; value: React.ReactNode; note?: string; color?: string }[] = [
    due
      ? { key: "due", value: date(parseISO(due)), note: isDone ? undefined : relative(daysLeft!), color: isLate ? "text-red-700" : undefined }
      : {
          key: "due",
          value: isDone ? (
            t("noDue")
          ) : (
            <button type="button" onClick={onEdit} className="text-theme-accent underline underline-offset-2">
              {t("setDue")}
            </button>
          ),
        },
    { key: "focus", value: tTasks("minutes", { count: task.focusDuration }), note: t("reward", { count: task.focusDuration }) },
    { key: "priority", value: tTasks(`priority.${task.priority}`), color: PRIORITY_COLORS[task.priority] },
    { key: "assignee", value: tTasks(task.assigneeType === "self" ? "self" : "pet") },
    { key: "created", ...moment(task.createdAt) },
    isDone ? { key: "completed", ...moment(task.completedAt ?? task.updatedAt) } : { key: "updated", ...moment(task.updatedAt) },
  ];

  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-4 gap-y-3 rounded-xl bg-theme-bg px-4 py-3">
      {facts.map(({ key, value, note, color }) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs font-semibold text-theme-text/65">{t(key)}</dt>
          <dd className={`mt-0.5 text-sm font-bold ${color ?? ""}`}>
            {value}
            {note && <span className={`block text-xs font-semibold ${color ?? "text-theme-text/65"}`}>{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
