"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ModalShell } from "@/components/ui/ModalShell";
import { VinylPlayer } from "@/components/focus/VinylPlayer";

export interface FocusIntroProps {
  taskTitle: string | null;
  minutes: number;
  accent: string;
  onDone: () => void;
}

const WORD_KEYS = ["w1", "w2", "w3", "w4", "w5", "w6"] as const;
const WORD_DELAYS_MS = [350, 550, 750, 950, 1150, 1350] as const;

export function FocusIntro({
  taskTitle,
  minutes,
  accent,
  onDone,
}: FocusIntroProps) {
  const t = useTranslations("Vinyl");
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const [mounted, setMounted] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [armDropped, setArmDropped] = useState(prefersReducedMotion);

  const onDoneRef = useRef(onDone);
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setPrefersReducedMotion(mq.matches);
      if (mq.matches) setArmDropped(true);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const finishOnce = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearAllTimers();
    onDoneRef.current();
  }, [clearAllTimers]);

  useEffect(() => {
    if (!mounted) return;

    const totalMs = prefersReducedMotion ? 1200 : 2600;
    if (prefersReducedMotion) {
      setArmDropped(true);
    } else {
      const armTimer = window.setTimeout(() => {
        setArmDropped(true);
      }, 220);
      timersRef.current.push(armTimer);
    }

    const doneTimer = window.setTimeout(() => {
      finishOnce();
    }, totalMs);
    timersRef.current.push(doneTimer);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        finishOnce();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      clearAllTimers();
    };
  }, [mounted, prefersReducedMotion, finishOnce, clearAllTimers]);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  const trimmedTask = taskTitle?.trim() ?? "";
  const hasTask = trimmedTask.length > 0;
  const safeMinutes = Number.isFinite(minutes)
    ? Math.max(1, Math.round(minutes))
    : 1;
  const formattedTime = `${String(safeMinutes).padStart(2, "0")}:00`;
  const readyLine = hasTask
    ? t("ready", { minutes: safeMinutes, title: trimmedTask })
    : t("readyFree", { minutes: safeMinutes });

  const overlayAnim = `focus-intro-overlay-${uid}`;
  const recordAnim = `focus-intro-record-${uid}`;
  const wordAnim = `focus-intro-word-${uid}`;
  const readyAnim = `focus-intro-ready-${uid}`;

  const overlayClass = `focus-intro-overlay-cls-${uid}`;
  const recordClass = `focus-intro-record-cls-${uid}`;
  const wordClass = `focus-intro-word-cls-${uid}`;
  const readyClass = `focus-intro-ready-cls-${uid}`;

  const words = WORD_KEYS.map((key) => t(`words.${key}`));

  return createPortal(
    <ModalShell
      onClose={finishOnce}
      label={t("introLabel")}
      onClick={finishOnce}
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-y-auto bg-stone-950 px-4 py-6 text-stone-100 ${overlayClass}`}
    >
      <style>{`
        @keyframes ${overlayAnim} {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes ${recordAnim} {
          from { opacity: 0; transform: scale(0.86); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes ${wordAnim} {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes ${readyAnim} {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .${overlayClass} {
          animation: ${overlayAnim} 200ms ease-out both;
        }
        .${recordClass} {
          animation: ${recordAnim} 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .${wordClass} {
          opacity: 0;
          animation: ${wordAnim} 380ms ease-out forwards;
        }
        .${readyClass} {
          opacity: 0;
          animation: ${readyAnim} 380ms ease-out 1550ms forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .${overlayClass},
          .${recordClass},
          .${wordClass},
          .${readyClass} {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: accent }}
        />
        <div className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500/10 blur-2xl" />
      </div>

      <div className="relative z-10 flex w-full max-w-[343px] flex-col items-center md:max-w-[420px]">
        <div className="flex w-full flex-col items-center gap-2.5">
          <span
            className={`text-sm font-medium tracking-wide text-amber-200/90 ${wordClass}`}
            style={{ animationDelay: `${WORD_DELAYS_MS[0]}ms` }}
          >
            {words[0]}
          </span>
          <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2">
            <span
              className={`text-sm font-medium tracking-wide text-stone-200 ${wordClass}`}
              style={{ animationDelay: `${WORD_DELAYS_MS[1]}ms` }}
            >
              {words[1]}
            </span>
            <span
              className={`text-sm font-medium tracking-wide text-stone-200 ${wordClass}`}
              style={{ animationDelay: `${WORD_DELAYS_MS[2]}ms` }}
            >
              {words[2]}
            </span>
          </div>
        </div>

        <div className={`my-3 flex justify-center ${recordClass}`}>
          <VinylPlayer
            isSpinning={armDropped}
            progress={0}
            label={formattedTime}
            title={hasTask ? trimmedTask : t("untitled")}
            accent={accent}
            size={148}
            className="text-stone-100"
          />
        </div>

        <div className="flex w-full flex-col items-center gap-2.5">
          <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2">
            <span
              className={`text-sm font-medium tracking-wide text-stone-200 ${wordClass}`}
              style={{ animationDelay: `${WORD_DELAYS_MS[3]}ms` }}
            >
              {words[3]}
            </span>
            <span
              className={`text-sm font-medium tracking-wide text-stone-200 ${wordClass}`}
              style={{ animationDelay: `${WORD_DELAYS_MS[4]}ms` }}
            >
              {words[4]}
            </span>
          </div>
          <span
            className={`text-sm font-medium tracking-wide text-amber-200/90 ${wordClass}`}
            style={{ animationDelay: `${WORD_DELAYS_MS[5]}ms` }}
          >
            {words[5]}
          </span>
        </div>

        <p
          className={`mt-4 max-w-[320px] break-words text-center text-base font-medium leading-relaxed text-stone-100 md:max-w-[380px] ${readyClass}`}
        >
          {readyLine}
        </p>

        <button
          type="button"
          onClick={finishOnce}
          className="mt-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-xs text-stone-400 transition-colors hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
        >
          {t("skip")}
        </button>
      </div>
    </ModalShell>,
    document.body
  );
}
