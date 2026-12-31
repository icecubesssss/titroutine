"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CheckCircle2,
  Flower2,
  HandHeart,
  Shield,
  Sparkles,
} from "lucide-react";
import { SOS_DISTRACTION_CHECKLIST, type SosProfile } from "@/lib/sos";

function computeElapsedParts(cleanSinceIso: string, nowMs: number) {
  const start = Date.parse(cleanSinceIso);
  const diffSec = Number.isFinite(start)
    ? Math.max(0, Math.floor((nowMs - start) / 1000))
    : 0;
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return { days, hours, minutes, seconds };
}

export function SosPledgeTab({
  today,
  sosProfile,
  isPending,
  onMakePledge,
  onOpenMeditation,
  onGoToLog,
}: {
  today: string;
  sosProfile: SosProfile;
  isPending: boolean;
  onMakePledge: () => void;
  onOpenMeditation: () => void;
  onGoToLog: () => void;
}) {
  const t = useTranslations("Sos");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const elapsed = computeElapsedParts(sosProfile.cleanSince, nowMs);
  const pledgedToday = sosProfile.lastPledgeDate === today;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-5">
      {/* Live Clean Streak Card */}
      <section className="rounded-3xl bg-white/85 border border-theme-border p-6 shadow-sm text-center space-y-4">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
          <Shield className="h-3.5 w-3.5" />
          {t("pledge.status")}
        </div>

        <div>
          <h2 className="text-base font-black text-theme-text">
            {t("pledge.title")}
          </h2>
          <p className="text-xs font-semibold text-theme-text/65 mt-0.5">
            {t("pledge.subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2.5 max-w-md mx-auto">
          {[
            { value: elapsed.days, label: t("pledge.days") },
            { value: elapsed.hours, label: t("pledge.hours") },
            { value: elapsed.minutes, label: t("pledge.minutes") },
            { value: elapsed.seconds, label: t("pledge.seconds") },
          ].map((box) => (
            <div
              key={box.label}
              className="rounded-2xl bg-theme-bg/80 border border-theme-border py-3 px-2"
            >
              <div className="text-2xl md:text-3xl font-black tabular-nums text-theme-text">
                {String(box.value).padStart(2, "0")}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-theme-text/65 mt-0.5">
                {box.label}
              </div>
            </div>
          ))}
        </div>

        {/* Daily Pledge Button */}
        <div className="pt-1 max-w-md mx-auto space-y-2">
          <button
            type="button"
            disabled={pledgedToday || isPending}
            onClick={onMakePledge}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black shadow-sm transition ${
              pledgedToday
                ? "bg-emerald-50 border border-emerald-200 text-emerald-700 cursor-default"
                : "bg-theme-accent text-white hover:opacity-95 disabled:opacity-60"
            }`}
          >
            {pledgedToday ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {t("pledge.done")}
              </>
            ) : (
              <>
                <HandHeart className="h-4 w-4" />
                {t("pledge.make")}
              </>
            )}
          </button>
          <p className="text-[11px] font-semibold text-theme-text/65">
            {t("pledge.totals", {
              made: sosProfile.pledgeCount,
              broken: sosProfile.brokenPledgeCount,
            })}
          </p>
        </div>
      </section>

      {/* Emergency SOS Urge-Relief Card */}
      <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">
              {t("pledge.urgentEyebrow")}
            </span>
            <h3 className="text-base font-black text-theme-text mt-0.5">
              {t("pledge.urgentTitle")}
            </h3>
            <p className="text-xs font-semibold text-theme-text/65">
              {t("pledge.urgentHint")}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMeditation}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-theme-accent px-4 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 transition shrink-0"
          >
            <Flower2 className="h-4 w-4" />
            {t("pledge.openMeditation")}
          </button>
        </div>

        {/* 4-step distraction checklist */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-theme-text/70">
            {t("pledge.checklistTitle")}
          </div>
          {SOS_DISTRACTION_CHECKLIST.map((item) => {
            const done = checkedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleCheck(item.id)}
                className={`w-full flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                  done
                    ? "bg-emerald-50/80 border-emerald-200 text-emerald-800 line-through"
                    : "bg-theme-bg/50 border-theme-border text-theme-text hover:bg-white"
                }`}
              >
                <span className="text-base">{item.emoji}</span>
                <span className="text-xs font-bold flex-1">{t(`checklist.${item.id}`)}</span>
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    done ? "text-emerald-600" : "text-theme-text/20"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-theme-border/70 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-theme-text/65">
            {t("pledge.passed")}
          </span>
          <button
            type="button"
            onClick={onGoToLog}
            className="inline-flex items-center gap-1 text-xs font-black text-emerald-700 hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t("pledge.logResisted")}
          </button>
        </div>
      </section>
    </div>
  );
}
