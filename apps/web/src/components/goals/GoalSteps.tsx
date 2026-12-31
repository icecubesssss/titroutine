"use client";

import React, { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, MoreHorizontal } from "lucide-react";
import { updateTaskStatusAction } from "@/app/[locale]/actions";
import { leafSteps, periodRange, type Goal, type GoalStep } from "@/lib/goals";
import { AddSteps } from "./AddSteps";
import { StepSheet } from "./StepSheet";
import { useGoalFormat, type RunGoalAction } from "./goal_ui";

const UNDATED = "undated";

/** The steps of a goal by month, with smaller steps under the one they belong to. */
export function GoalSteps({ goal, today, isOwner, run }: { goal: Goal; today: string; isOwner: boolean; run: RunGoalAction }) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const saving = useRef(new Set<string>());
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const ids = new Set(goal.steps.map((s) => s.id));
  const isTop = (step: GoalStep) => !step.parentId || !ids.has(step.parentId);
  const childrenOf = (step: GoalStep) => goal.steps.filter((s) => s.parentId === step.id);
  const top = goal.steps.filter(isTop);
  const months = [...new Set(top.map((s) => s.due?.slice(0, 7) ?? UNDATED))].sort((a, b) =>
    a === UNDATED ? 1 : b === UNDATED ? -1 : a.localeCompare(b)
  );
  const openStep = goal.steps.find((s) => s.id === menuFor);

  const toggle = async (step: GoalStep) => {
    if (saving.current.has(step.id)) return;
    saving.current.add(step.id);
    const isDone = !step.isDone;
    await run(() => updateTaskStatusAction(step.id, isDone ? "done" : "todo"), { type: "tick", stepId: step.id, isDone });
    saving.current.delete(step.id);
  };

  const whenLabel = ({ period, due }: GoalStep) => {
    if (!due) return null;
    if (period === "month") return format.month(due);
    if (period === "week") {
      const { start, end } = periodRange("week", due);
      return t("weekOf", { range: format.range(start, end) });
    }
    return format.date(due);
  };

  const row = (step: GoalStep) => {
    const children = childrenOf(step);
    const isParent = children.length > 0;
    const doneCount = children.filter((c) => c.isDone).length;
    const isDone = isParent ? doneCount === children.length : step.isDone;
    const isLate = !isDone && step.due !== null && step.due < today;
    const details = [whenLabel(step), isParent && t("smallSteps", { done: doneCount, total: children.length }), isLate && t("late")].filter(Boolean);
    const box = (
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 ${
          isDone ? "border-emerald-700 bg-emerald-700 text-white" : "border-stone-400 bg-white"
        }`}
      >
        {isDone && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
      </span>
    );
    return (
      <li key={step.id}>
        <div className="flex items-start">
          {isOwner && !isParent ? (
            <button
              type="button"
              role="checkbox"
              aria-checked={isDone}
              aria-label={step.title}
              onClick={() => void toggle(step)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            >
              {box}
            </button>
          ) : (
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
              {/* A step with smaller ones is done when they are: nothing to tick. */}
              {isParent ? <Check className={`h-5 w-5 ${isDone ? "text-emerald-700" : "text-stone-300"}`} strokeWidth={3} aria-hidden /> : box}
              <span className="sr-only">{t(isDone ? "stepDone" : "stepOpen")}</span>
            </span>
          )}
          <div className="min-w-0 flex-1 py-2.5">
            <p className={`break-words text-sm font-bold leading-snug ${isDone ? "line-through opacity-70" : ""}`}>{step.title}</p>
            {details.length > 0 && (
              <p className={`mt-0.5 text-xs font-semibold ${isLate ? "text-red-700" : "opacity-80"}`}>{details.join(", ")}</p>
            )}
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={() => setMenuFor(step.id)}
              aria-haspopup="dialog"
              aria-label={t("stepMenu", { title: step.title })}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-theme-accent-light"
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden />
            </button>
          )}
        </div>
        {isParent && <ul className="ml-5 border-l-2 border-theme-card-border pl-1">{children.map(row)}</ul>}
      </li>
    );
  };

  return (
    <section className="space-y-3">
      {!isOwner && top.length === 0 && <p className="text-sm">{t("status.empty")}</p>}
      {months.map((month) => {
        const steps = top.filter((s) => (s.due?.slice(0, 7) ?? UNDATED) === month);
        const leaves = leafSteps(steps.flatMap((s) => [s, ...childrenOf(s)]));
        const doneCount = leaves.filter((s) => s.isDone).length;
        return (
          <MonthGroup
            key={month}
            title={month === UNDATED ? t("undated") : format.month(`${month}-01`)}
            count={`${doneCount}/${leaves.length}`}
            startsOpen={month >= today.slice(0, 7) || doneCount < leaves.length}
          >
            {steps.map(row)}
          </MonthGroup>
        );
      })}
      {isOwner && <AddSteps goalId={goal.id} run={run} />}
      {openStep && (
        <StepSheet
          key={openStep.id}
          goal={goal}
          step={openStep}
          today={today}
          canSplit={isTop(openStep) && !openStep.isDone}
          hasChildren={childrenOf(openStep).length > 0}
          run={run}
          onClose={() => setMenuFor(null)}
        />
      )}
    </section>
  );
}

/** Past months where everything is done start closed, so the list begins at what is left. */
function MonthGroup({ title, count, startsOpen, children }: { title: string; count: string; startsOpen: boolean; children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <div>
      <h4>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((v) => !v)}
          className="flex min-h-11 w-full items-center gap-2 px-1 text-left text-sm font-black"
        >
          <span className="min-w-0 flex-1">{title}</span>
          <span className="text-xs font-bold tabular-nums">{count}</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h4>
      {isOpen && <ul>{children}</ul>}
    </div>
  );
}
