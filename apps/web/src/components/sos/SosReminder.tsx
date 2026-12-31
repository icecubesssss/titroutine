"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { Bell, X } from "lucide-react";
import { loadReminderPrefs } from "@/components/sos/reminderPrefs";

const POLL_MS = 15 * 60_000;
const SNOOZE_KEY = "titroutine:sosReminderSnoozed";
const NOTIFIED_KEY = "titroutine:sosReminderNotified";

interface ReminderStatus {
  active: boolean;
  today: string;
  missedDays: number;
  todayDeclared: boolean;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

/**
 * App-wide nudge to declare the day. The wording never names the SOS module,
 * since it can pop up while someone else is looking at the screen.
 */
export function SosReminder() {
  const t = useTranslations("SosReminder");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const suppressed = /\/(login|sos)(\/|$)/.test(pathname);

  const [due, setDue] = useState<{ missed: number; slot: string } | null>(null);

  const check = useCallback(async () => {
    const prefs = loadReminderPrefs();
    if (suppressed || !prefs.enabled) return setDue(null);

    let status: ReminderStatus;
    try {
      const res = await fetch("/api/sos/reminder", { cache: "no-store" });
      if (!res.ok) return setDue(null);
      status = (await res.json()) as ReminderStatus;
    } catch {
      return; // offline: keep whatever is on screen
    }

    const evening = new Date().getHours() >= prefs.hour;
    const todayDue = evening && !status.todayDeclared;
    if (!status.active || (status.missedDays === 0 && !todayDue)) return setDue(null);

    // Snoozing the daytime reminder must not swallow the evening one.
    const slot = `${status.today}:${todayDue ? "evening" : "day"}`;
    setDue(read(SNOOZE_KEY) === slot ? null : { missed: status.missedDays, slot });

    if (
      prefs.push &&
      evening &&
      read(NOTIFIED_KEY) !== status.today &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        const notification = new Notification(t("title"), {
          body: t("push"),
          tag: "titroutine-checkin",
        });
        notification.onclick = () => {
          window.focus();
          router.push(`/${locale}/sos?tab=log`);
          notification.close();
        };
        write(NOTIFIED_KEY, status.today);
      } catch {
        // Android Chrome only allows notifications from a service worker.
      }
    }
  }, [suppressed, locale, router, t]);

  useEffect(() => {
    void check();
    const timer = window.setInterval(check, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check, pathname]);

  if (!due || suppressed) return null;

  return (
    <div
      role="status"
      className="fixed left-1/2 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] flex w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-amber-200 bg-white/95 px-4 py-3 text-theme-text shadow-lg backdrop-blur-md"
    >
      <Bell className="h-5 w-5 shrink-0 text-amber-600" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black">{t("title")}</p>
        <p className="text-[11px] font-semibold text-theme-text/65">
          {due.missed > 0 ? t("missed", { count: due.missed }) : t("today")}
        </p>
      </div>
      <button
        type="button"
        onClick={() => router.push(`/${locale}/sos?tab=log`)}
        className="shrink-0 rounded-xl bg-theme-accent px-3 py-2 text-xs font-black text-white"
      >
        {t("open")}
      </button>
      <button
        type="button"
        aria-label={t("later")}
        title={t("later")}
        onClick={() => {
          write(SNOOZE_KEY, due.slot);
          setDue(null);
        }}
        className="shrink-0 rounded-lg p-1 text-theme-text/65 hover:text-theme-text"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
