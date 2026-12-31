"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { addGoalStepsAction } from "@/app/[locale]/actions";
import { MAX_STEPS_AT_ONCE, type GoalStep } from "@/lib/goals";
import { fieldClass, labelClass, primaryButtonClass, Segmented } from "./GoalControls";
import type { RunGoalAction } from "./goal_ui";

type Spread = "month" | "week" | "same" | "none";

/** Many steps at once, one per line. With `parent` they become its smaller steps. */
export function AddSteps({ goalId, parent, run, onAdded }: { goalId: string; parent?: GoalStep; run: RunGoalAction; onAdded?: () => void }) {
  const t = useTranslations("Goals");
  const choices: Spread[] = !parent?.due ? ["month", "week", "none"] : parent.period === "month" ? ["week", "same", "none"] : ["same", "none"];
  const [text, setText] = useState("");
  const [spread, setSpread] = useState<Spread>(choices[0]);
  const [isSaving, setIsSaving] = useState(false);
  const titles = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const isTooMany = titles.length > MAX_STEPS_AT_ONCE;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isTooMany || titles.length === 0) return;
    setIsSaving(true);
    const res = await run(() =>
      addGoalStepsAction({
        goalId,
        titles,
        parentId: parent?.id ?? null,
        period: spread === "month" || spread === "week" ? spread : null,
        due: spread === "same" ? parent?.due : null,
      })
    );
    setIsSaving(false);
    if (res.error) return;
    setText("");
    onAdded?.();
  };

  return (
    <form onSubmit={submit} className={parent ? "space-y-4" : "space-y-4 rounded-2xl bg-theme-bg p-3"}>
      <label className="block">
        <span className={labelClass}>{t(parent ? "splitLabel" : "addLabel")}</span>
        <textarea
          rows={3}
          value={text}
          readOnly={isSaving}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(parent ? "splitPlaceholder" : "addPlaceholder")}
          className={fieldClass}
        />
      </label>
      <Segmented
        label={t("spreadLabel")}
        value={spread}
        onChange={setSpread}
        options={choices.map((value) => ({ value, label: t(`spread.${value}`) }))}
      />
      {isTooMany && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {t("tooManySteps", { max: MAX_STEPS_AT_ONCE })}
        </p>
      )}
      <button type="submit" disabled={isSaving || isTooMany || titles.length === 0} className={`${primaryButtonClass} w-full`}>
        <Plus className="h-4 w-4" aria-hidden /> {titles.length > 1 ? t("addMany", { count: titles.length }) : t("addOne")}
      </button>
    </form>
  );
}
