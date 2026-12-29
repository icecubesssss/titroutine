"use client";

import React, { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";
import { DuoButton } from "@/components/ui/DuoButton";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import type { CharacterId } from "@/lib/characters";
import type { HabitType } from "@/lib/types";
import { addHabitAction } from "@/app/[locale]/actions";

const MAX_PICKS = 3;

/** Starter habits: small enough to finish on day one. Names: `Onboarding.presets`. */
const PRESETS: {
  key: string;
  emoji: string;
  type: HabitType;
  timeOfDay: string;
  durationMinutes?: number;
  targetCount?: number;
}[] = [
  { key: "water", emoji: "💧", type: "counter", targetCount: 6, timeOfDay: "anytime" },
  { key: "read", emoji: "📖", type: "timer", durationMinutes: 10, timeOfDay: "evening" },
  { key: "walk", emoji: "🚶", type: "boolean", timeOfDay: "afternoon" },
  { key: "bed", emoji: "🛏️", type: "boolean", timeOfDay: "morning" },
  { key: "stretch", emoji: "🤸", type: "boolean", timeOfDay: "morning" },
  { key: "sleep", emoji: "🌙", type: "boolean", timeOfDay: "evening" },
];

const TOUR = [
  { key: "tick", emoji: "✅" },
  { key: "streak", emoji: "🔥" },
  { key: "coins", emoji: "🪙" },
  { key: "help", emoji: "❔" },
];

/** First run: meet the companion, pick 1–3 habits, learn the four basics. */
export function Onboarding({
  characterId,
  characterName,
  onFinish,
}: {
  characterId: CharacterId;
  characterName: string;
  onFinish: () => void;
}) {
  const t = useTranslations("Onboarding");
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  // Survives a retry after a partial failure, so nothing is created twice.
  const created = useRef<Set<string>>(new Set());

  const toggle = (key: string) =>
    setPicked((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : prev.length < MAX_PICKS ? [...prev, key] : prev
    );

  const save = () => {
    setFailed(false);
    startSaving(async () => {
      try {
        for (const preset of PRESETS.filter((p) => picked.includes(p.key) && !created.current.has(p.key))) {
          const res = await addHabitAction({
            title: t(`presets.${preset.key}`),
            type: preset.type,
            durationMinutes: preset.durationMinutes,
            targetCount: preset.targetCount,
            focusMode: preset.type === "timer" ? "normal" : undefined,
            timeOfDay: preset.timeOfDay,
          });
          if (res.error) throw new Error(res.error);
          created.current.add(preset.key);
        }
        setStep(2);
      } catch {
        setFailed(true);
      }
    });
  };

  const button = "normal-case tracking-normal";
  // Not a portal: this can be part of the very first (server) render.
  return (
    <ModalShell label={t("label")} className="fixed inset-0 z-[70] flex justify-center bg-theme-bg text-theme-text">
      <div className="flex h-dvh w-full max-w-md flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
        <div className="flex shrink-0 gap-2" role="img" aria-label={t("progress", { step: step + 1, total: 3 })}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-theme-accent" : "bg-theme-border"}`} />
          ))}
        </div>

        <div key={step} className="flex min-h-0 flex-1 flex-col overflow-y-auto py-6 animate-in fade-in duration-300">
          {step === 0 && (
            <div className="my-auto text-center">
              <div className="flex justify-center">
                <CharacterCompanion characterId={characterId} action="idle" />
              </div>
              <h1 className="mt-6 text-2xl font-black">{t("welcomeTitle", { name: characterName })}</h1>
              <p className="mt-3 text-base leading-relaxed text-theme-text/70">{t("welcomeBody")}</p>
            </div>
          )}

          {step === 1 && (
            <>
              <h1 className="text-2xl font-black">{t("pickTitle")}</h1>
              <p className="mt-2 text-sm leading-relaxed text-theme-text/70">{t("pickBody")}</p>
              <div className="mt-5 space-y-2.5">
                {PRESETS.map(({ key, emoji }) => {
                  const isPicked = picked.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isPicked}
                      disabled={isSaving || created.current.has(key) || (!isPicked && picked.length >= MAX_PICKS)}
                      onClick={() => toggle(key)}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 bg-theme-card-bg px-4 text-left font-bold transition disabled:opacity-50 ${
                        isPicked ? "border-theme-accent" : "border-theme-card-border"
                      }`}
                    >
                      <span aria-hidden className="text-2xl">{emoji}</span>
                      <span className="flex-1">{t(`presets.${key}`)}</span>
                      {isPicked && <Check className="h-5 w-5 text-theme-accent" />}
                    </button>
                  );
                })}
              </div>
              {failed && (
                <p role="alert" className="mt-4 text-sm font-semibold text-red-700">
                  {t("saveError")}
                </p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-2xl font-black">{t("tourTitle")}</h1>
              <ul className="mt-6 space-y-6">
                {TOUR.map(({ key, emoji }) => (
                  <li key={key} className="flex gap-4">
                    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-theme-accent-light text-2xl">
                      {emoji}
                    </span>
                    <div>
                      <h2 className="font-black">{t(`tour.${key}.title`)}</h2>
                      <p className="mt-0.5 text-sm leading-relaxed text-theme-text/70">{t(`tour.${key}.body`)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="shrink-0 space-y-2">
          {step === 0 && (
            <DuoButton type="button" size="lg" fullWidth className={button} onClick={() => setStep(1)}>
              {t("start")}
            </DuoButton>
          )}
          {step === 1 && (
            <>
              <DuoButton type="button" size="lg" fullWidth className={button} disabled={picked.length === 0 || isSaving} onClick={save}>
                {isSaving ? t("saving") : t("continue")}
              </DuoButton>
              <DuoButton type="button" variant="ghost" fullWidth className={button} disabled={isSaving} onClick={() => setStep(2)}>
                {t("skipPick")}
              </DuoButton>
            </>
          )}
          {step === 2 && (
            <DuoButton type="button" size="lg" fullWidth className={button} onClick={onFinish}>
              {t("finish")}
            </DuoButton>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
