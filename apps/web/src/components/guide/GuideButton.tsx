"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CircleHelp } from "lucide-react";
import { markGuidesSeenAction } from "@/app/[locale]/actions";
import type { GuideId } from "@/lib/guides";
import { GuideDialog } from "./GuideDialog";

const STORAGE_KEY = "titroutine:seenGuides";
/** Only one guide may open by itself at a time, however many are on screen. */
let autoOpenBusy = false;

function readSeen(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function rememberSeen(ids: GuideId[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(new Set([...readSeen(), ...ids]))));
  } catch {}
}

/** Skip the automatic opening of these guides, e.g. because onboarding covered them. */
export function markGuidesSeen(ids: GuideId[]) {
  rememberSeen(ids);
  void markGuidesSeenAction(ids).catch(() => {});
}

/**
 * The "?" button of a feature. With `auto`, the guide also opens by itself the
 * first time the button is actually visible, once per account.
 */
export function GuideButton({ id, auto = false, className = "" }: { id: GuideId; auto?: boolean; className?: string }) {
  const t = useTranslations("Guide");
  const ref = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const button = ref.current;
    if (!auto || !button || typeof IntersectionObserver === "undefined" || readSeen().includes(id)) return;
    let cancelled = false;

    // Visibility matters: on phones the habits panel is mounted but hidden.
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting) || autoOpenBusy) return;
      observer.disconnect();
      autoOpenBusy = true;
      markGuidesSeenAction([id])
        // Offline or a failed save: still show it once on this device.
        .catch(() => ({ firstTime: true, error: "network" }))
        .then((res) => {
          rememberSeen([id]);
          if (!cancelled && (res.firstTime || res.error)) setIsOpen(true);
          else autoOpenBusy = false;
        });
    });
    observer.observe(button);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [auto, id]);

  // Leaving the page with the guide open must not block the next one.
  useEffect(() => {
    if (!isOpen) return;
    autoOpenBusy = true;
    return () => {
      autoOpenBusy = false;
    };
  }, [isOpen]);

  const label = t("open", { name: t(`items.${id}.title`) });
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={label}
        title={label}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-current opacity-60 transition hover:bg-black/5 hover:opacity-100 active:scale-95 ${className}`}
      >
        <CircleHelp className="h-5 w-5" />
      </button>
      {isOpen && <GuideDialog id={id} onClose={() => setIsOpen(false)} />}
    </>
  );
}
