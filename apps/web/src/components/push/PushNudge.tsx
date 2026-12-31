"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Bell, X } from "lucide-react";
import { getPushSettingsAction } from "@/app/[locale]/actions";
import { currentSubscription, pushSupport } from "@/lib/push_client";

const KEY = "titroutine:pushNudgeAgainAt";
const SNOOZE_MS = 24 * 60 * 60 * 1000;

/** Offers notifications to a device that doesn't have them yet; it comes back a day after being closed, until they are on. */
export function PushNudge({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("Push.nudge");
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    let isGone = false;
    void (async () => {
      try {
        const support = pushSupport();
        if (support === "unsupported" || Number(localStorage.getItem(KEY)) > Date.now()) return;
        if (support === "ok" && Notification.permission === "granted" && (await currentSubscription())) return;
        const { publicKey } = await getPushSettingsAction();
        if (publicKey && !isGone) setIsShown(true);
      } catch {
        // Only an offer: try again next time.
      }
    })();
    return () => {
      isGone = true;
    };
  }, []);

  const hide = () => {
    setIsShown(false);
    try {
      localStorage.setItem(KEY, String(Date.now() + SNOOZE_MS));
    } catch {}
  };

  if (!isShown) return null;
  return (
    <div
      role="status"
      className="fixed left-1/2 top-[calc(0.75rem+env(safe-area-inset-top))] z-[45] flex w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-2xl border-2 border-theme-card-border bg-theme-card-bg py-2 pl-4 pr-2 text-theme-text shadow-lg"
    >
      <Bell className="h-5 w-5 shrink-0 text-theme-accent" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold">{t("text")}</p>
      <button
        type="button"
        onClick={() => {
          hide();
          onOpen();
        }}
        className="min-h-11 shrink-0 rounded-xl bg-theme-accent px-3 text-sm font-bold text-white"
      >
        {t("open")}
      </button>
      <button type="button" onClick={hide} aria-label={t("later")} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-theme-accent-light">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
