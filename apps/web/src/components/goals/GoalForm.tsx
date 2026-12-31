"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { deleteGoalAction, saveGoalAction } from "@/app/[locale]/actions";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { GOAL_AREA_IDS, GOAL_AREAS, toGoalArea, type Goal, type GoalArea, type GoalKind } from "@/lib/goals";
import type { GoalsPageData } from "@/lib/goals_server";
import { fieldClass, GoalSheet, labelClass, primaryButtonClass } from "./GoalControls";
import { parseAmount, useGoalFormat, type RunGoalAction } from "./goal_ui";

export interface GoalPreset {
  area: GoalArea | null;
  title: string;
}

/** Create a goal, or edit `goal`. Mount it only while it is open. */
export function GoalForm({
  goal,
  preset,
  data,
  run,
  onSaved,
  onClose,
}: {
  goal?: Goal;
  preset?: GoalPreset;
  data: GoalsPageData;
  run: RunGoalAction;
  /** With the year the goal now belongs to. */
  onSaved: (year: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Goals");
  const tArea = useTranslations("GoalAreas");
  const format = useGoalFormat(data.year);
  // Also set when a new goal was saved but linking its habits failed: a second
  // try must not create it again.
  const [goalId, setGoalId] = useState(goal?.id);
  const [title, setTitle] = useState(goal?.title ?? preset?.title ?? "");
  const [area, setArea] = useState<GoalArea>(goal?.area ?? preset?.area ?? "growth");
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "steps");
  const [target, setTarget] = useState(goal?.target ? format.input(goal.target) : "");
  const [unit, setUnit] = useState(goal?.unit ?? "");
  const [startsOn, setStartsOn] = useState(goal?.startsOn ?? (data.today.startsWith(`${data.year}-`) ? data.today : `${data.year}-01-01`));
  const [dueOn, setDueOn] = useState(goal?.dueOn ?? `${data.year}-12-31`);
  const [why, setWhy] = useState(goal?.why ?? "");
  const [habitIds, setHabitIds] = useState(() => (goal ? data.habits.filter((h) => h.goalId === goal.id).map((h) => h.id) : []));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const hidesData = goal && kind !== goal.kind && (goal.kind === "steps" ? goal.steps : goal.logs).length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const targetValue = parseAmount(target, format.locale);
    if (!title.trim()) return setError(t("errorTitle"));
    if (kind === "number" && !(targetValue > 0)) return setError(t("errorTarget"));
    if (!startsOn || !dueOn || dueOn < startsOn) return setError(t("errorDates"));
    setError(null);
    setIsSaving(true);
    const res = await run(() =>
      saveGoalAction({ id: goalId, title, why, area, kind, target: kind === "number" ? targetValue : null, unit, startsOn, dueOn, habitIds })
    );
    setIsSaving(false);
    if (res.id) setGoalId(res.id);
    if (!res.error) onSaved(Number(dueOn.slice(0, 4)));
  };

  const remove = async () => {
    setIsConfirming(false);
    if (!goal || isSaving) return;
    setIsSaving(true);
    const res = await run(() => deleteGoalAction(goal.id));
    setIsSaving(false);
    if (!res.error) onClose();
  };

  const takenBy = (linkedTo: string | null) => {
    if (!linkedTo || linkedTo === goalId) return null;
    const other = data.goals.find((g) => g.id === linkedTo);
    return other ? t("habitTaken", { goal: other.title }) : t("habitTakenElsewhere");
  };

  return (
    <GoalSheet title={t(goal ? "formEdit" : "formNew")} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <label className="block">
          <span className={labelClass}>{t("title")}</span>
          <input autoFocus={!goal} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("titlePlaceholder")} className={fieldClass} />
        </label>

        <label className="block">
          <span className={labelClass}>{t("area")}</span>
          <select value={area} onChange={(e) => setArea(toGoalArea(e.target.value))} className={fieldClass}>
            {GOAL_AREA_IDS.map((id) => (
              <option key={id} value={id}>
                {GOAL_AREAS[id]} {tArea(id)}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className={labelClass}>{t("kind")}</legend>
          <div className="space-y-2">
            {(["steps", "number"] as const).map((id) => (
              <label
                key={id}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 ${kind === id ? "border-theme-accent bg-theme-accent-light" : "border-theme-card-border"}`}
              >
                <input type="radio" name="goal-kind" checked={kind === id} onChange={() => setKind(id)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--theme-accent)]" />
                <span>
                  <span className="block text-sm font-bold">{t(`kinds.${id}.name`)}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed">{t(`kinds.${id}.hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          {hidesData && <p className="mt-2 text-xs font-semibold text-amber-800">{t(goal.kind === "steps" ? "kindHidesSteps" : "kindHidesLogs")}</p>}
        </fieldset>

        {kind === "number" && (
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0">
              <span className={labelClass}>{t("target")}</span>
              <input type="text" inputMode="decimal" autoComplete="off" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="24" className={fieldClass} />
            </label>
            <label className="min-w-0">
              <span className={labelClass}>{t("unit")}</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t("unitPlaceholder")} className={fieldClass} />
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="min-w-0">
            <span className={labelClass}>{t("startsOn")}</span>
            <input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={fieldClass} />
          </label>
          <label className="min-w-0">
            <span className={labelClass}>{t("dueOn")}</span>
            <input type="date" min={startsOn} value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={fieldClass} />
          </label>
        </div>

        <label className="block">
          <span className={labelClass}>{t("why")}</span>
          <textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("whyPlaceholder")} className={fieldClass} />
        </label>

        {data.habits.length > 0 && (
          <fieldset>
            <legend className="text-sm font-bold">{t("habits")}</legend>
            <p className="mb-1 mt-0.5 text-xs">{t("habitsHint")}</p>
            {data.habits.map((habit) => {
              const taken = takenBy(habit.goalId);
              return (
                <label key={habit.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                  <input
                    type="checkbox"
                    checked={habitIds.includes(habit.id)}
                    onChange={(e) => setHabitIds(e.target.checked ? [...habitIds, habit.id] : habitIds.filter((id) => id !== habit.id))}
                    className="h-5 w-5 shrink-0 accent-[var(--theme-accent)]"
                  />
                  <span className="min-w-0 break-words text-sm font-semibold">
                    {habit.title}
                    {taken && <span className="block text-xs font-medium opacity-80">{taken}</span>}
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={isSaving} className={`${primaryButtonClass} w-full`}>
          {t(isSaving ? "saving" : goal ? "save" : "create")}
        </button>
        {goal && (
          <button
            type="button"
            disabled={isSaving}
            onClick={() => setIsConfirming(true)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> {t("deleteGoal")}
          </button>
        )}
      </form>
      {goal && isConfirming && (
        <ConfirmDialog
          title={t("deleteGoalTitle", { title: goal.title })}
          body={t(goal.kind === "number" ? "deleteGoalBodyNumber" : "deleteGoalBody")}
          confirmLabel={t("deleteGoal")}
          cancelLabel={t("keep")}
          onCancel={() => setIsConfirming(false)}
          onConfirm={() => void remove()}
        />
      )}
    </GoalSheet>
  );
}
