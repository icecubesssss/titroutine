"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, LayoutGrid } from "lucide-react";
import { createWidgetKeyAction, removeWidgetKeyAction } from "@/app/[locale]/actions";
import { DuoButton } from "@/components/ui/DuoButton";
import { widgetScript } from "@/lib/widget_script";

const STEPS = 5;

/** Settings: the script for an iPhone/iPad home screen widget, and how to put it there. */
export function PhoneWidget() {
  const t = useTranslations("PhoneWidget");
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [script, setScript] = useState("");
  const [note, setNote] = useState<"copied" | "copyFailed" | "removed" | "error" | null>(null);

  const create = async () => {
    setIsBusy(true);
    setNote(null);
    const res = await createWidgetKeyAction().catch(() => ({ error: "network", key: undefined }));
    if (res.key) {
      const word = (key: string) => t(`script.${key}`);
      setScript(
        widgetScript({
          origin: window.location.origin,
          key: res.key,
          texts: {
            streak: word("streak"),
            habits: word("habits"),
            tasks: word("tasks"),
            allDone: word("allDone"),
            failed: word("failed"),
            signIn: word("signIn"),
            openApp: word("openApp"),
            addTask: word("addTask"),
            taskName: word("taskName"),
            add: word("add"),
            addToday: word("addToday"),
            cancel: word("cancel"),
          },
        })
      );
    } else setNote("error");
    setIsBusy(false);
  };

  // Its own button: Safari only copies straight from a tap, not after waiting for the server.
  const copy = () =>
    navigator.clipboard.writeText(script).then(
      () => setNote("copied"),
      () => setNote("copyFailed")
    );

  const remove = async () => {
    setIsBusy(true);
    const res = await removeWidgetKeyAction().catch(() => ({ error: "network" }));
    if (!res.error) setScript("");
    setNote(res.error ? "error" : "removed");
    setIsBusy(false);
  };

  return (
    <div className="space-y-4">
      <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-gray-400">
        <LayoutGrid size={16} aria-hidden /> {t("section")}
      </h3>
      <div className="rounded-2xl border-2 border-theme-card-border px-4 py-2">
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className="flex min-h-11 w-full items-center gap-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{t("title")}</span>
            <span className="block text-xs opacity-80">{t("sub")}</span>
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {isOpen && (
          <div className="space-y-3 pb-2 pt-3">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
              {Array.from({ length: STEPS }, (_, i) => (
                <li key={i}>{t(`s${i + 1}`)}</li>
              ))}
            </ol>
            {script ? (
              <>
                <textarea
                  readOnly
                  value={script}
                  aria-label={t("code")}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-24 w-full rounded-xl border-2 border-theme-card-border bg-theme-card-bg p-2 font-mono text-xs"
                />
                <DuoButton type="button" size="sm" onClick={() => void copy()} className="min-h-11 w-full">
                  {t("copy")}
                </DuoButton>
              </>
            ) : (
              <DuoButton type="button" size="sm" disabled={isBusy} onClick={() => void create()} className="min-h-11 w-full">
                {t("create")}
              </DuoButton>
            )}
            {note && (
              <p role="status" className={`text-sm font-semibold ${note === "copied" || note === "removed" ? "text-emerald-700" : "text-red-700"}`}>
                {t(note)}
              </p>
            )}
            <p className="rounded-xl bg-theme-accent-light p-3 text-xs leading-relaxed">{t("tip")}</p>
            <button type="button" disabled={isBusy} onClick={() => void remove()} className="min-h-11 text-sm font-bold text-red-700 underline disabled:opacity-50">
              {t("remove")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
