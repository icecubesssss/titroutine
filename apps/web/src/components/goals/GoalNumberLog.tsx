"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { deleteGoalLogAction, logGoalAction } from "@/app/[locale]/actions";
import { showToast } from "@/components/ui/Toaster";
import { goalSlices, type Goal, type GoalLog } from "@/lib/goals";
import { fieldClass, labelClass, primaryButtonClass, softButtonClass } from "./GoalControls";
import { parseAmount, TEMP_ID, useGoalFormat, type RunGoalAction } from "./goal_ui";

const LOGS_SHOWN = 5;

const withUnit = (amount: string, unit: string | null) => (unit ? `${amount} ${unit}` : amount);

function useGoalLog(goal: Goal, run: RunGoalAction) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const signed = (n: number) => withUnit(`${n > 0 ? "+" : ""}${format.number(n)}`, goal.unit);

  const add = async (amount: number, date: string) => {
    const res = await run(() => logGoalAction({ goalId: goal.id, amount, date }), {
      type: "log",
      goalId: goal.id,
      log: { id: `${TEMP_ID}${Date.now()}`, date, amount },
    });
    const { id } = res;
    if (res.error || !id) return false;
    showToast({
      message: t("logged", { amount: signed(amount) }),
      action: { label: t("undo"), onClick: () => void run(() => deleteGoalLogAction(id), { type: "removeLog", logId: id }) },
    });
    return true;
  };

  const remove = async (log: GoalLog) => {
    const res = await run(() => deleteGoalLogAction(log.id), { type: "removeLog", logId: log.id });
    if (res.error) return;
    showToast({
      message: t("logDeleted", { amount: signed(log.amount) }),
      action: { label: t("undo"), onClick: () => void add(log.amount, log.date) },
    });
  };

  return { add, remove, signed };
}

/** "This month: x / y" and, for the owner, the quick ways to add progress. */
export function GoalQuickLog({ goal, today, isOwner, run }: { goal: Goal; today: string; isOwner: boolean; run: RunGoalAction }) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const { add } = useGoalLog(goal, run);
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const month = goalSlices(goal, "month", today).find((s) => s.state === "current");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const value = parseAmount(amount, format.locale);
    if (!Number.isFinite(value) || value === 0) return setError(t("errorAmount"));
    if (!date || date > today) return setError(t("errorLogDate"));
    setError(null);
    setIsSaving(true);
    const isSaved = await add(value, date);
    setIsSaving(false);
    if (!isSaved) return;
    setAmount("");
    setDate(today);
    setIsOpen(false);
  };

  return (
    <div className="space-y-3">
      {month && (
        <p className="text-sm font-semibold">
          {t("thisMonth", {
            progress: withUnit(month.target > 0 ? `${format.number(month.done)} / ${format.number(month.target)}` : format.number(month.done), goal.unit),
          })}
        </p>
      )}
      {isOwner && (
        <div className="flex gap-2">
          <button type="button" onClick={() => void add(1, today)} className={`${primaryButtonClass} min-w-0 flex-1`}>
            <span className="truncate">{withUnit("+1", goal.unit)}</span>
          </button>
          <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className={`${softButtonClass} flex-1`}>
            {t("otherAmount")}
          </button>
        </div>
      )}
      {isOwner && isOpen && (
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-theme-accent-light p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0">
              <span className={labelClass}>{goal.unit ? t("amountIn", { unit: goal.unit }) : t("amount")}</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={format.number(2.5)}
                className={fieldClass}
              />
            </label>
            <label className="min-w-0">
              <span className={labelClass}>{t("logDate")}</span>
              <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <button type="submit" disabled={isSaving} className={`${primaryButtonClass} w-full`}>
            <Plus className="h-4 w-4" aria-hidden /> {t("logSubmit")}
          </button>
        </form>
      )}
    </div>
  );
}

/** The entries behind the number, newest first. */
export function GoalLogList({ goal, isOwner, run }: { goal: Goal; isOwner: boolean; run: RunGoalAction }) {
  const t = useTranslations("Goals");
  const format = useGoalFormat(goal.year);
  const { remove, signed } = useGoalLog(goal, run);
  const [showAll, setShowAll] = useState(false);
  const logs = [...goal.logs].reverse().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section>
      <h4 className="text-sm font-bold">{t("logs")}</h4>
      {logs.length === 0 && <p className="mt-1 text-sm opacity-80">{t("noLogs")}</p>}
      <ul className="divide-y divide-theme-card-border">
        {(showAll ? logs : logs.slice(0, LOGS_SHOWN)).map((log) => (
          <li key={log.id} className="flex min-h-11 items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 break-words font-bold tabular-nums">{signed(log.amount)}</span>
            <span className="shrink-0 opacity-80">{format.date(log.date)}</span>
            {isOwner && (
              <button
                type="button"
                disabled={log.id.startsWith(TEMP_ID)}
                onClick={() => void remove(log)}
                aria-label={t("deleteLog", { amount: signed(log.amount), date: format.date(log.date) })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-theme-accent-light disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {logs.length > LOGS_SHOWN && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="min-h-11 text-sm font-bold text-theme-accent">
          {showAll ? t("fewerLogs") : t("allLogs", { count: logs.length })}
        </button>
      )}
    </section>
  );
}
