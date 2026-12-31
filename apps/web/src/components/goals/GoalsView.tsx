"use client";

import React, { useCallback, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { GuideButton } from "@/components/guide/GuideButton";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { Toaster, showToast } from "@/components/ui/Toaster";
import { GOAL_AREA_IDS, GOAL_AREAS, yearProgress, type Goal, type GoalArea } from "@/lib/goals";
import type { GoalsPageData } from "@/lib/goals_server";
import { GoalCard } from "./GoalCard";
import { primaryButtonClass } from "./GoalControls";
import { GoalForm, type GoalPreset } from "./GoalForm";
import { VisionBoard } from "./VisionBoard";
import { patchGoals, type GoalActionResult, type RunGoalAction } from "./goal_ui";

export function GoalsView({ data }: { data: GoalsPageData }) {
  const t = useTranslations("Goals");
  const tArea = useTranslations("GoalAreas");
  const locale = useLocale();
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Falls back to `data.goals` by itself once every running change has settled.
  const [goals, applyPatch] = useOptimistic(data.goals, patchGoals);
  const [form, setForm] = useState<{ goal?: Goal; preset?: GoalPreset } | null>(null);
  const [filter, setFilter] = useState<GoalArea | null>(null);

  const { isOwner, year, today } = data;
  const hrefFor = (y: number) => `/${locale}/goals?year=${y}${isOwner ? "" : `&user=${data.ownerId}`}`;
  const areas = GOAL_AREA_IDS.filter((area) => goals.some((g) => g.area === area));
  const activeFilter = areas.length > 1 && filter && areas.includes(filter) ? filter : null;
  const shown = activeFilter ? goals.filter((g) => g.area === activeFilter) : goals;
  const summary = yearProgress(goals, today);

  const run = useCallback<RunGoalAction>(
    (action, patch) =>
      new Promise((resolve) => {
        startTransition(async () => {
          if (patch) applyPatch(patch);
          let result: GoalActionResult;
          try {
            result = await action();
          } catch {
            result = { error: "network" };
          }
          if (result.error) showToast({ message: t("saveError"), tone: "error" });
          // Also after an error: part of it may have been saved.
          startTransition(() => router.refresh());
          resolve(result);
        });
      }),
    [applyPatch, router, t]
  );

  const chip = (isActive: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${
      isActive ? "border-theme-accent bg-theme-accent text-white" : "border-theme-card-border bg-theme-card-bg"
    }`;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-theme-bg text-theme-text">
      <DesktopSidebar
        activeTab="goals"
        onHome={() => router.push(`/${locale}`)}
        onTasks={() => router.push(`/${locale}?tab=tasks`)}
        onMeditation={() => router.push(`/${locale}/meditation`)}
        onSos={() => router.push(`/${locale}/sos`)}
        onHealth={() => router.push(`/${locale}/health`)}
        onShop={() => router.push(`/${locale}?open=shop`)}
        onAnalytics={() => router.push(`/${locale}/analytics`)}
        onSettings={() => router.push(`/${locale}?open=settings`)}
        onNeighbor={() => router.push(`/${locale}?open=neighbor`)}
      />

      <main className="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        <div className="mx-auto max-w-4xl space-y-5 pb-12">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link
              href={`/${locale}`}
              aria-label={t("back")}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-card-border bg-theme-card-bg md:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </Link>
            <h1 className="min-w-0 flex-1 break-words text-xl font-black tracking-tight md:text-2xl">
              {isOwner ? t("heading") : t("headingOf", { name: data.ownerName || t("neighbour") })}
            </h1>
            <GuideButton id="goals" auto={isOwner && data.isReady} className="!h-11 !w-11" />
            <nav aria-label={t("yearNav")} className="flex w-full items-center justify-center gap-2 md:w-auto">
              <Link
                href={hrefFor(year - 1)}
                aria-label={t("goToYear", { year: String(year - 1) })}
                className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-theme-accent-light"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </Link>
              <span className="min-w-16 text-center text-xl font-black tabular-nums">{year}</span>
              <Link
                href={hrefFor(year + 1)}
                aria-label={t("goToYear", { year: String(year + 1) })}
                className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-theme-accent-light"
              >
                <ChevronRight className="h-5 w-5" aria-hidden />
              </Link>
            </nav>
          </header>

          {!data.isReady ? (
            <section className="rounded-3xl border border-theme-card-border bg-theme-card-bg p-6 text-center">
              <p aria-hidden className="text-3xl">
                🌱
              </p>
              <h2 className="mt-2 text-base font-black">{t("notReadyTitle")}</h2>
              <p className="mt-1 text-sm leading-relaxed">{t("notReadyBody")}</p>
            </section>
          ) : (
            <>
              <VisionBoard
                key={`${data.ownerId}-${year}`}
                board={data.board}
                ownerId={data.ownerId}
                ownerName={data.ownerName}
                isOwner={isOwner}
                onChanged={() => router.refresh()}
                onCreateGoal={(preset) => setForm({ preset })}
              />

              {goals.length > 0 && (
                <section aria-label={t("summary", { year: String(year) })}>
                  <dl className="grid grid-cols-3 gap-2 rounded-3xl border border-theme-card-border bg-theme-card-bg p-4 text-center shadow-sm">
                    {[
                      { label: t("summaryAverage"), value: `${summary.percent}%` },
                      { label: t("summaryAchieved"), value: `${summary.achieved}/${summary.total}` },
                      { label: t("summaryBehind"), value: summary.behind },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
                        <dt className="text-xs font-semibold">{label}</dt>
                        <dd className="text-2xl font-black tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              <section className="space-y-4">
                <div className="flex min-h-11 items-center justify-between gap-3">
                  <h2 className="text-lg font-black">{t("listHeading", { year: String(year) })}</h2>
                  {isOwner && goals.length > 0 && (
                    <button type="button" onClick={() => setForm({})} className={`${primaryButtonClass} shrink-0`}>
                      <Plus className="h-4 w-4" aria-hidden /> {t("add")}
                    </button>
                  )}
                </div>

                {areas.length > 1 && (
                  <div role="group" aria-label={t("filter")} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
                    <button type="button" aria-pressed={!activeFilter} onClick={() => setFilter(null)} className={chip(!activeFilter)}>
                      {t("allAreas")}
                    </button>
                    {areas.map((area) => (
                      <button key={area} type="button" aria-pressed={activeFilter === area} onClick={() => setFilter(area)} className={chip(activeFilter === area)}>
                        <span aria-hidden>{GOAL_AREAS[area]}</span> {tArea(area)}
                      </button>
                    ))}
                  </div>
                )}

                {goals.length === 0 && (
                  <div className="rounded-3xl border border-theme-card-border bg-theme-card-bg p-6 text-center">
                    <p className="text-sm font-semibold leading-relaxed">
                      {t(isOwner ? "empty" : "emptyNeighbour", { year: String(year) })}
                    </p>
                    {isOwner && (
                      <button type="button" onClick={() => setForm({})} className={`${primaryButtonClass} mt-4`}>
                        <Plus className="h-4 w-4" aria-hidden /> {t("addFirst")}
                      </button>
                    )}
                  </div>
                )}

                {shown.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} today={today} isOwner={isOwner} run={run} onEdit={() => setForm({ goal })} />
                ))}
              </section>
            </>
          )}
        </div>
      </main>

      {form && isOwner && (
        <GoalForm
          goal={form.goal}
          preset={form.preset}
          data={data}
          run={run}
          onClose={() => setForm(null)}
          onSaved={(savedYear) => {
            setForm(null);
            if (savedYear !== year) router.push(hrefFor(savedYear));
          }}
        />
      )}
      <Toaster />
    </div>
  );
}
