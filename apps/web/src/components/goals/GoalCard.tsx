"use client";

import React, { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Pencil } from "lucide-react";
import { GOAL_AREAS, goalProgress, type Goal, type GoalStatus } from "@/lib/goals";
import { GoalLogList, GoalQuickLog } from "./GoalNumberLog";
import { GoalSlices } from "./GoalSlices";
import { GoalSteps } from "./GoalSteps";
import { useGoalFormat, type RunGoalAction } from "./goal_ui";

const STATUS_CLASS: Record<GoalStatus, string> = {
  done: "bg-emerald-100 text-emerald-900",
  on_track: "bg-emerald-50 text-emerald-800",
  behind: "bg-amber-100 text-amber-900",
  upcoming: "bg-stone-100 text-stone-700",
  empty: "bg-stone-100 text-stone-700",
};

export function GoalCard({
  goal,
  today,
  isOwner,
  run,
  onEdit,
}: {
  goal: Goal;
  today: string;
  isOwner: boolean;
  run: RunGoalAction;
  onEdit: () => void;
}) {
  const t = useTranslations("Goals");
  const tArea = useTranslations("GoalAreas");
  const format = useGoalFormat(goal.year);
  const detailId = useId();
  const isNumber = goal.kind === "number";
  // A goal without steps opens on the form to add them.
  const [isOpen, setIsOpen] = useState(isOwner && !isNumber && goal.steps.length === 0);
  const progress = goalProgress(goal, today);
  const isRunning = progress.status === "on_track" || progress.status === "behind";
  const amount = `${format.number(progress.done)}/${format.number(progress.total)}`;

  return (
    <article className="rounded-3xl border border-theme-card-border bg-theme-card-bg p-4 shadow-sm md:p-5">
      <header className="flex items-start gap-3">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-theme-accent-light text-xl">
          {GOAL_AREAS[goal.area]}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-black leading-snug md:text-lg">{goal.title}</h3>
          <p className="mt-0.5 text-xs font-semibold opacity-80">
            {tArea(goal.area)}, {t(today > goal.dueOn ? "duePast" : "due", { date: format.date(goal.dueOn) })}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={t("editGoal", { title: goal.title })}
            className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-theme-accent-light"
          >
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
        )}
      </header>

      {goal.why && <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed">{goal.why}</p>}

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_CLASS[progress.status]}`}>{t(`status.${progress.status}`)}</span>
          {progress.total > 0 && <span className="text-lg font-black tabular-nums">{progress.percent}%</span>}
        </div>
        {progress.total > 0 && (
          <>
            <div
              role="progressbar"
              aria-label={goal.title}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              className="relative mt-2 h-3 rounded-full bg-stone-200"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${progress.status === "behind" ? "bg-amber-500" : "bg-emerald-600"}`}
                style={{ width: `${progress.percent}%` }}
              />
              {isRunning && progress.expected > 0 && (
                <span
                  className="absolute -bottom-1 -top-1 box-content w-1 -translate-x-1/2 rounded-full border border-white bg-stone-800"
                  style={{ left: `${Math.min(progress.expected, 99)}%` }}
                />
              )}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-xs font-semibold">
              <span>{isNumber ? (goal.unit ? `${amount} ${goal.unit}` : amount) : t("stepsDone", { progress: amount })}</span>
              {isRunning && progress.expected > 0 && <span className="opacity-80">{t("expected", { percent: progress.expected })}</span>}
            </div>
          </>
        )}
      </div>

      {isNumber && (
        <div className="mt-3">
          <GoalQuickLog goal={goal} today={today} isOwner={isOwner} run={run} />
        </div>
      )}

      {goal.habits.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-bold opacity-80">{t("linkedHabits")}</h4>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {goal.habits.map((habit) => (
              <li key={habit.id} className="max-w-full break-words rounded-2xl bg-theme-accent-light px-3 py-1.5 text-xs font-semibold">
                {t("habitTicks", { title: habit.title, count: habit.doneCount })}
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailId}
        onClick={() => setIsOpen((v) => !v)}
        className="-mb-2 mt-2 flex min-h-11 w-full items-center justify-center gap-1 text-sm font-bold text-theme-accent"
      >
        {t(isOpen ? "hideDetail" : isNumber ? "showDetailNumber" : "showDetailSteps")}
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <div id={detailId} hidden={!isOpen} className="mt-4 space-y-5 border-t border-theme-card-border pt-4">
        {isOpen && (
          <>
            {progress.total > 0 && <GoalSlices goal={goal} today={today} />}
            {isNumber ? (
              <GoalLogList goal={goal} isOwner={isOwner} run={run} />
            ) : (
              <GoalSteps goal={goal} today={today} isOwner={isOwner} run={run} />
            )}
          </>
        )}
      </div>
    </article>
  );
}
