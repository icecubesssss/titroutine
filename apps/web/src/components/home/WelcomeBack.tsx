"use client";

import React, { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";
import { DuoButton } from "@/components/ui/DuoButton";
import { showToast } from "@/components/ui/Toaster";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { recordYesterdayAction, repairStreakAction } from "@/app/[locale]/actions";
import type { CharacterId } from "@/lib/characters";
import type { StreakRepair } from "@/lib/types";

/**
 * First thing on a new day: tick what was done yesterday but not recorded, then,
 * if the streak still broke, a chance to get it back. Never scolds.
 */
export function WelcomeBack({
  habits,
  daysAway,
  repair: initialRepair,
  coins,
  characterId,
  startWithRepair,
  onDone,
}: {
  habits: { id: string; title: string }[];
  daysAway: number;
  repair: StreakRepair | null;
  coins: number;
  characterId: CharacterId;
  startWithRepair: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("WelcomeBack");
  // Kept as they were on opening: saving refreshes the props underneath.
  const [items] = useState(habits);
  const [repair, setRepair] = useState(initialRepair);
  const [step, setStep] = useState<"review" | "repair">(startWithRepair || habits.length === 0 ? "repair" : "review");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const button = "normal-case tracking-normal";
  const wasAway = daysAway >= 2;

  const next = () => {
    setError(false);
    if (picked.length === 0) {
      if (repair) setStep("repair");
      else onDone();
      return;
    }
    startSaving(async () => {
      try {
        const res = await recordYesterdayAction(picked);
        if (res.error) throw new Error(res.error);
        if (res.repair) {
          setRepair(res.repair);
          setStep("repair");
        } else onDone();
      } catch {
        setError(true);
      }
    });
  };

  const buyBack = () => {
    setError(false);
    startSaving(async () => {
      try {
        const res = await repairStreakAction();
        if (res.error) throw new Error(res.error);
        showToast({ message: t("repaired", { count: res.streak ?? 0 }) });
        onDone();
      } catch {
        setError(true);
      }
    });
  };

  if (step === "repair" && !repair) return null;
  const canAfford = repair ? coins >= repair.cost : false;
  const title =
    step === "repair" ? t("repairTitle", { count: repair!.streak }) : t(wasAway ? "awayTitle" : "yesterdayTitle");

  return (
    <ModalShell
      label={title}
      onClose={isSaving ? undefined : onDone}
      className="fixed inset-0 z-[68] flex items-end justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 md:items-center md:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-theme-card-bg text-theme-text shadow-2xl animate-in slide-in-from-bottom-4 duration-300 md:rounded-3xl">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6">
          <div className="flex justify-center">
            <CharacterCompanion characterId={characterId} action="idle" scale={0.16} />
          </div>
          <h2 className="mt-3 text-center text-xl font-black">{title}</h2>
          <p className="mt-1.5 text-center text-sm leading-relaxed text-theme-text/70">
            {step === "repair"
              ? t("repairBody", { count: repair!.missedDays })
              : t(wasAway ? "awayBody" : "yesterdayBody")}
          </p>

          {step === "review" && (
            <ul className="mt-5 space-y-2.5">
              {items.map((habit) => {
                const isPicked = picked.includes(habit.id);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      aria-pressed={isPicked}
                      disabled={isSaving}
                      onClick={() =>
                        setPicked((prev) => (isPicked ? prev.filter((id) => id !== habit.id) : [...prev, habit.id]))
                      }
                      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-4 text-left font-bold transition ${
                        isPicked ? "border-theme-accent bg-theme-accent-light" : "border-theme-card-border"
                      }`}
                    >
                      <span className="min-w-0 flex-1 break-words py-2">{habit.title}</span>
                      <span
                        aria-hidden
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                          isPicked ? "border-theme-accent bg-theme-accent text-white" : "border-theme-card-border"
                        }`}
                      >
                        {isPicked && <Check className="h-4 w-4" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {step === "repair" && !canAfford && (
            <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {t("needCoins", { count: repair!.cost - coins })}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 text-center text-sm font-semibold text-red-700">
              {t("error")}
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-2 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
          {step === "review" ? (
            <DuoButton type="button" size="lg" fullWidth disabled={isSaving} onClick={next} className={button}>
              {isSaving ? t("saving") : picked.length > 0 ? t("save", { count: picked.length }) : t("skip")}
            </DuoButton>
          ) : (
            <>
              <DuoButton
                type="button"
                size="lg"
                fullWidth
                disabled={isSaving || !canAfford}
                onClick={buyBack}
                className={button}
              >
                {isSaving ? t("saving") : t("repairBuy", { cost: repair!.cost })}
              </DuoButton>
              <DuoButton type="button" variant="ghost" fullWidth disabled={isSaving} onClick={onDone} className={button}>
                {t("startFresh")}
              </DuoButton>
            </>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
