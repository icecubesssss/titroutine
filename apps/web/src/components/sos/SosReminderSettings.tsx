"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import {
  DEFAULT_REMINDER_PREFS,
  loadReminderPrefs,
  saveReminderPrefs,
  type SosReminderPrefs,
} from "@/components/sos/reminderPrefs";

export function SosReminderSettings() {
  const t = useTranslations("Sos.reminder");
  const [prefs, setPrefs] = useState<SosReminderPrefs>(DEFAULT_REMINDER_PREFS);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => setPrefs(loadReminderPrefs()), []);

  const update = (patch: Partial<SosReminderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveReminderPrefs(next);
  };

  const togglePush = async () => {
    setHint(null);
    if (prefs.push) return update({ push: false });
    if (!("Notification" in window)) {
      setHint(t("unsupported"));
      return;
    }
    if ((await Notification.requestPermission()) !== "granted") {
      setHint(t("blocked"));
      return;
    }
    update({ push: true });
  };

  return (
    <section className="rounded-3xl border border-theme-border bg-white/85 p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-black text-theme-text">
          <Bell className="h-4 w-4 text-theme-accent" />
          {t("title")}
        </h3>
        <label className="flex items-center gap-2 text-xs font-bold text-theme-text/70">
          {t("from")}
          <select
            value={prefs.hour}
            disabled={!prefs.enabled}
            onChange={(e) => update({ hour: Number(e.target.value) })}
            className="rounded-xl border border-theme-border bg-white px-2 py-1.5 text-xs font-bold text-theme-text outline-none focus:border-theme-accent disabled:opacity-50"
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-theme-text/75">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={prefs.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="h-4 w-4 accent-[var(--theme-accent)]"
          />
          {t("inApp")}
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={prefs.enabled && prefs.push}
            disabled={!prefs.enabled}
            onChange={togglePush}
            className="h-4 w-4 accent-[var(--theme-accent)]"
          />
          {t("system")}
        </label>
      </div>

      <p className="text-[11px] font-semibold text-theme-text/65">
        {hint ?? t("hint")}
      </p>
    </section>
  );
}
