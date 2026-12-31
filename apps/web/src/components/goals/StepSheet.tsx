"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { CalendarDays, ListTree, Pencil, Trash2 } from "lucide-react";
import { deleteTaskAction, rescheduleStepAction, updateTaskDetailsAction } from "@/app/[locale]/actions";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { periodsBetween, type Goal, type GoalPeriod, type GoalStep } from "@/lib/goals";
import { AddSteps } from "./AddSteps";
import { fieldClass, GoalSheet, labelClass, primaryButtonClass, Segmented } from "./GoalControls";
import { useGoalFormat, type RunGoalAction } from "./goal_ui";

/** What the owner can do with one step. */
export function StepSheet({
  goal,
  step,
  today,
  canSplit,
  hasChildren,
  run,
  onClose,
}: {
  goal: Goal;
  step: GoalStep;
  today: string;
  canSplit: boolean;
  hasChildren: boolean;
  run: RunGoalAction;
  onClose: () => void;
}) {
  const t = useTranslations("Goals");
  const [view, setView] = useState<"menu" | "rename" | "move" | "split">("menu");
  const [isConfirming, setIsConfirming] = useState(false);

  if (isConfirming) {
    return (
      <ConfirmDialog
        title={t("deleteStepTitle", { title: step.title })}
        body={t(hasChildren ? "deleteStepBodyChildren" : "deleteStepBody")}
        confirmLabel={t("deleteStepConfirm")}
        cancelLabel={t("keep")}
        onCancel={() => setIsConfirming(false)}
        onConfirm={() => {
          onClose();
          void run(() => deleteTaskAction(step.id), { type: "removeStep", stepId: step.id });
        }}
      />
    );
  }

  const item = "flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-bold hover:bg-theme-accent-light";
  return (
    <GoalSheet title={view === "menu" ? step.title : t(`stepViews.${view}`)} onClose={onClose}>
      {view === "menu" && (
        <div className="-mx-2">
          <button type="button" onClick={() => setView("rename")} className={item}>
            <Pencil className="h-5 w-5" aria-hidden /> {t("stepViews.rename")}
          </button>
          <button type="button" onClick={() => setView("move")} className={item}>
            <CalendarDays className="h-5 w-5" aria-hidden /> {t("stepViews.move")}
          </button>
          {canSplit && (
            <button type="button" onClick={() => setView("split")} className={item}>
              <ListTree className="h-5 w-5" aria-hidden /> {t("stepViews.split")}
            </button>
          )}
          <button type="button" onClick={() => setIsConfirming(true)} className={`${item} text-red-700`}>
            <Trash2 className="h-5 w-5" aria-hidden /> {t("deleteStepConfirm")}
          </button>
        </div>
      )}
      {view === "rename" && <RenameStep step={step} run={run} onClose={onClose} />}
      {view === "move" && <MoveStep goal={goal} step={step} today={today} run={run} onClose={onClose} />}
      {view === "split" && <AddSteps goalId={goal.id} parent={step} run={run} onAdded={onClose} />}
    </GoalSheet>
  );
}

function RenameStep({ step, run, onClose }: { step: GoalStep; run: RunGoalAction; onClose: () => void }) {
  const t = useTranslations("Goals");
  const [title, setTitle] = useState(step.title);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = title.trim();
    if (!next) return;
    onClose();
    if (next !== step.title) void run(() => updateTaskDetailsAction(step.id, { title: next }), { type: "rename", stepId: step.id, title: next });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className={labelClass}>{t("stepName")}</span>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
      </label>
      <button type="submit" disabled={!title.trim()} className={`${primaryButtonClass} w-full`}>
        {t("save")}
      </button>
    </form>
  );
}

type MoveMode = GoalPeriod | "day" | "none";

function MoveStep({ goal, step, today, run, onClose }: { goal: Goal; step: GoalStep; today: string; run: RunGoalAction; onClose: () => void }) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const [mode, setMode] = useState<MoveMode>(step.period ?? (step.due ? "day" : "month"));
  const slots = {
    month: periodsBetween(goal.startsOn, goal.dueOn, "month"),
    week: periodsBetween(goal.startsOn, goal.dueOn, "week"),
  };
  // Where the step is now, else the present, else the start of the goal.
  const initial = (period: GoalPeriod) => {
    const holding = (day: string | null) => day && slots[period].find((s) => day >= s.start && day <= s.end);
    return (holding(step.due) || holding(today) || slots[period][0]).start;
  };
  const [month, setMonth] = useState(() => initial("month"));
  const [week, setWeek] = useState(() => initial("week"));
  const [day, setDay] = useState(step.due ?? today);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const date = { month, week, day, none: null }[mode];
    setIsSaving(true);
    const res = await run(() => rescheduleStepAction({ stepId: step.id, period: mode === "month" || mode === "week" ? mode : null, date }));
    setIsSaving(false);
    if (!res.error) onClose();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Segmented
        label={t("moveLabel")}
        value={mode}
        onChange={setMode}
        options={(["month", "week", "day", "none"] as const).map((value) => ({ value, label: t(`moveTo.${value}`) }))}
      />
      {(mode === "month" || mode === "week") && (
        <label className="block">
          <span className={labelClass}>{t(mode === "month" ? "pickMonth" : "pickWeek")}</span>
          <select
            value={mode === "month" ? month : week}
            onChange={(e) => (mode === "month" ? setMonth : setWeek)(e.target.value)}
            className={fieldClass}
          >
            {slots[mode].map((s) => (
              <option key={s.start} value={s.start}>
                {mode === "month" ? format.month(s.start) : format.range(s.start, s.end)}
              </option>
            ))}
          </select>
        </label>
      )}
      {mode === "day" && (
        <label className="block">
          <span className={labelClass}>{t("pickDay")}</span>
          <input type="date" required value={day} onChange={(e) => setDay(e.target.value)} className={fieldClass} />
        </label>
      )}
      <button type="submit" disabled={isSaving} className={`${primaryButtonClass} w-full`}>
        {t("save")}
      </button>
    </form>
  );
}
