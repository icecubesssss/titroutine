"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Minus, X } from "lucide-react";
import { detectPlatform, hasExtension, isHomeScreenApp, pushSupport, type Platform } from "@/lib/push_client";

/** Steps per platform; the texts are `Push.help.<platform>.s1..sN`. */
const STEPS: Record<Platform | "extension", number> = { ios: 4, android: 3, desktop: 3, safari: 3, extension: 5 };
const PLATFORMS = Object.keys(STEPS) as (keyof typeof STEPS)[];
const ZIP = "/titroutine-extension.zip";

type State = "yes" | "no" | "optional";
interface Item {
  key: "home" | "browser" | "server" | "permission" | "device" | "extension";
  state: State;
}

/** "Is it set up?" for this device, and how to do it on every kind of device. */
export function PushSetupHelp({ isServerReady, isOn }: { isServerReady: boolean; isOn: boolean }) {
  const t = useTranslations("Push");
  const [items, setItems] = useState<Item[]>([]);
  const [platform, setPlatform] = useState<keyof typeof STEPS>("desktop");
  const [origin, setOrigin] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => setPlatform(detectPlatform()), []);

  useEffect(() => {
    const check = () => {
      setOrigin(window.location.origin);
      const support = pushSupport();
      const mine = detectPlatform();
      const isAllowed = "Notification" in window && Notification.permission === "granted";
      const yesNo = (value: boolean): State => (value ? "yes" : "no");
      setItems([
        ...(mine === "ios" ? [{ key: "home" as const, state: yesNo(isHomeScreenApp()) }] : []),
        // Before it is on the home screen an iPhone hides the feature: not the browser's fault.
        ...(support === "install_first" ? [] : [{ key: "browser" as const, state: yesNo(support === "ok") }]),
        { key: "server", state: yesNo(isServerReady) },
        { key: "permission", state: yesNo(isAllowed) },
        { key: "device", state: yesNo(isOn) },
        ...(mine === "desktop" || mine === "safari" ? [{ key: "extension" as const, state: hasExtension() ? ("yes" as const) : ("optional" as const) }] : []),
      ]);
    };
    check();
    // Coming back from the browser's settings or from installing the extension.
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [isServerReady, isOn]);

  const missing = items.filter((i) => i.state === "no").length;

  return (
    <div className="border-t-2 border-theme-card-border pt-1">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-bold"
      >
        <span className="min-w-0 flex-1">{t("help.toggle")}</span>
        <span className={`text-xs ${missing > 0 ? "text-amber-800" : "text-emerald-700"}`}>{missing > 0 ? t("help.missing", { count: missing }) : t("help.allSet")}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {isOpen && (
        <div className="space-y-4 pb-1 pt-1">
          <ul className="space-y-2">
            {items.map(({ key, state }) => {
              const Icon = state === "yes" ? Check : state === "no" ? X : Minus;
              return (
                <li key={key} className="flex items-start gap-2 text-sm">
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${state === "yes" ? "text-emerald-700" : state === "no" ? "text-red-700" : "text-gray-500"}`}
                    strokeWidth={3}
                    aria-hidden
                  />
                  <span className="min-w-0">
                    <span className="font-bold">{t(`check.${key}`)}</span>
                    <span className="sr-only">: {t(`check.state.${state}`)}</span>
                    {state !== "yes" && <span className="block text-xs opacity-80">{t(`check.fix.${key}`)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2">
            <label className="block text-sm font-bold">
              {t("help.how")}
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as keyof typeof STEPS)}
                className="mt-1 min-h-11 w-full rounded-xl border-2 border-theme-card-border bg-theme-card-bg px-3 text-sm font-bold"
              >
                {PLATFORMS.map((id) => (
                  <option key={id} value={id}>
                    {t(`help.${id}.name`)}
                  </option>
                ))}
              </select>
            </label>
            {platform === "extension" && (
              <a
                href={ZIP}
                download
                className="flex min-h-11 items-center justify-center rounded-2xl border-2 border-theme-accent px-4 text-sm font-bold text-theme-accent"
              >
                {t("help.download")}
              </a>
            )}
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
              {Array.from({ length: STEPS[platform] }, (_, i) => (
                <li key={i} className="break-words">
                  {t(`help.${platform}.s${i + 1}`, { address: origin })}
                </li>
              ))}
            </ol>
            <p className="rounded-xl bg-theme-accent-light p-3 text-xs leading-relaxed">{t(`help.${platform}.tip`)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
