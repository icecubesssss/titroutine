"use client";

import React, { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { getPushSettingsAction, savePushSettingsAction } from "@/app/[locale]/actions";
import { GuideButton } from "@/components/guide/GuideButton";
import { DuoButton } from "@/components/ui/DuoButton";
import { currentSubscription, disablePush, enablePush, isFocusNotifyOn, pushSupport, setFocusNotify, testPush } from "@/lib/push_client";
import { PushSetupHelp } from "./PushSetupHelp";
import { MAX_REMINDER_HOUR, MIN_REMINDER_HOUR, type PushSettings as Settings } from "@/lib/reminders";

type Device = "loading" | "off" | "on" | "denied" | "install_first" | "unsupported" | "not_ready";

const HOURS = Array.from({ length: MAX_REMINDER_HOUR - MIN_REMINDER_HOUR + 1 }, (_, i) => MIN_REMINDER_HOUR + i);

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-gray-300"}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-all ${on ? "left-7" : "left-1"}`} />
    </button>
  );
}

/** Notifications part of the settings: this device on or off, and what to be told about. */
export function PushSettings() {
  const t = useTranslations("Push");
  const locale = useLocale();
  const [device, setDevice] = useState<Device>("loading");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [isFocusOn, setIsFocusOn] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [note, setNote] = useState<"error" | "testSending" | "testShown" | "testNotReceived" | null>(null);

  useEffect(() => {
    let isGone = false;
    setIsFocusOn(isFocusNotifyOn());
    void (async () => {
      const support = pushSupport();
      try {
        const [res, subscription] = await Promise.all([getPushSettingsAction(), currentSubscription()]);
        if (isGone) return;
        setSettings(res.settings ?? null);
        setPublicKey(res.publicKey ?? null);
        if (support !== "ok") setDevice(support);
        else if (!res.publicKey || !res.settings) setDevice("not_ready");
        else if (Notification.permission === "denied") setDevice("denied");
        else setDevice(subscription && Notification.permission === "granted" ? "on" : "off");
      } catch {
        if (!isGone) setDevice("not_ready");
      }
    })();
    return () => {
      isGone = true;
    };
  }, []);

  const toggleDevice = async () => {
    if (!publicKey) return;
    setIsBusy(true);
    setNote(null);
    try {
      if (device === "on") {
        await disablePush();
        setDevice("off");
      } else {
        const result = await enablePush(publicKey, locale);
        if (result === "error") setNote("error");
        // Closing the question without an answer leaves it open to ask again.
        else setDevice(result === "on" ? "on" : Notification.permission === "denied" ? "denied" : "off");
      }
    } catch {
      setNote("error");
    }
    setIsBusy(false);
  };

  const save = async (patch: Partial<Settings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    setNote(null);
    const res = await savePushSettingsAction(next).catch(() => ({ error: "network" }));
    if (res.error) {
      setSettings(settings);
      setNote("error");
    }
  };

  const test = async () => {
    setIsBusy(true);
    setNote("testSending");
    const result = await testPush().catch(() => "error" as const);
    setNote(result === "shown" ? "testShown" : result === "not_received" ? "testNotReceived" : "error");
    setIsBusy(false);
  };

  const canSwitch = device === "on" || device === "off";
  const hour = (key: "habitsHour" | "tasksHour", label: string) =>
    settings && (
      <select
        aria-label={label}
        value={settings[key]}
        onChange={(e) => void save({ [key]: Number(e.target.value) })}
        className="min-h-11 rounded-xl border-2 border-theme-card-border bg-theme-card-bg px-2 text-sm font-bold"
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, "0")}:00
          </option>
        ))}
      </select>
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-gray-400">
          <Bell size={16} aria-hidden /> {t("section")}
        </h3>
        <GuideButton id="notifications" />
      </div>
      <div className="space-y-3 rounded-2xl border-2 border-theme-card-border p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold">{t("device")}</p>
            <p className="text-xs opacity-80">{t(`state.${device}`)}</p>
          </div>
          {(canSwitch || device === "loading") && (
            <Switch on={device === "on"} label={t("device")} disabled={isBusy || device === "loading"} onChange={() => void toggleDevice()} />
          )}
        </div>

        {device === "on" && settings && (
          <ul className="space-y-2 border-t-2 border-theme-card-border pt-3">
            <li className="flex min-h-11 items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold">{t("habits")}</span>
              {settings.habits && hour("habitsHour", t("habitsHour"))}
              <Switch on={settings.habits} label={t("habits")} onChange={() => void save({ habits: !settings.habits })} />
            </li>
            <li className="flex min-h-11 items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold">{t("tasks")}</span>
              {settings.tasks && hour("tasksHour", t("tasksHour"))}
              <Switch on={settings.tasks} label={t("tasks")} onChange={() => void save({ tasks: !settings.tasks })} />
            </li>
            <li className="flex min-h-11 items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold">{t("neighbours")}</span>
              <Switch on={settings.neighbours} label={t("neighbours")} onChange={() => void save({ neighbours: !settings.neighbours })} />
            </li>
            <li className="flex min-h-11 items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold">{t("focus")}</span>
              <Switch
                on={isFocusOn}
                label={t("focus")}
                onChange={() => {
                  setFocusNotify(!isFocusOn);
                  setIsFocusOn(!isFocusOn);
                }}
              />
            </li>
            <li>
              <DuoButton type="button" variant="secondary" size="sm" disabled={isBusy} onClick={() => void test()} className="min-h-11 w-full">
                {t("test")}
              </DuoButton>
            </li>
          </ul>
        )}
        {note && (
          <p role="status" className={`text-sm font-semibold ${note === "error" || note === "testNotReceived" ? "text-red-700" : "text-emerald-700"}`}>
            {t(note)}
          </p>
        )}
        {device !== "loading" && <PushSetupHelp isServerReady={Boolean(publicKey)} isOn={device === "on"} />}
      </div>
    </div>
  );
}
