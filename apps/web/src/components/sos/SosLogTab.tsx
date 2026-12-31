"use client";

import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Flag, ShieldCheck, Trash2 } from "lucide-react";
import { SosBackfillPanel } from "@/components/sos/SosBackfillPanel";
import { SosReminderSettings } from "@/components/sos/SosReminderSettings";
import { useSosText } from "@/components/sos/useSosText";
import {
  MOOD_AFTER_OPTIONS,
  MOOD_BEFORE_OPTIONS,
  SOS_RESISTED_MOOD,
  TRIGGER_REASON_OPTIONS,
  type SosBackfillEntry,
  type SosIncident,
} from "@/lib/sos";

function formatLocalDateTimeInput(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function daysAgo(localDate: string, today: string): number {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${localDate}T00:00:00Z`)) /
      86_400_000
  );
}

export function SosLogTab({
  today,
  incidents,
  isPending,
  undeclaredDays,
  onBackfill,
  onSubmitIncident,
  onDeleteIncident,
}: {
  today: string;
  incidents: SosIncident[];
  isPending: boolean;
  undeclaredDays: string[];
  onBackfill: (entries: SosBackfillEntry[]) => void;
  onSubmitIncident: (payload: {
    occurredAtIso: string;
    localDate: string;
    localHour: number;
    moodBefore: string;
    moodAfter: string;
    triggerReason: string;
    note: string;
    wasResisted: boolean;
  }) => void;
  onDeleteIncident: (id: string) => void;
}) {
  const t = useTranslations("Sos.log");
  const locale = useLocale();
  const text = useSosText();
  const [dateTimeLocal, setDateTimeLocal] = useState(() =>
    formatLocalDateTimeInput(new Date())
  );
  const [moodBefore, setMoodBefore] = useState<string>(MOOD_BEFORE_OPTIONS[0]);
  const [moodAfter, setMoodAfter] = useState<string>(MOOD_AFTER_OPTIONS[0]);
  const [triggerReason, setTriggerReason] = useState<string>(
    TRIGGER_REASON_OPTIONS[0]
  );
  const [note, setNote] = useState("");

  const relapseCount = incidents.filter((i) => !i.wasResisted).length;

  const submitWithType = (wasResisted: boolean) => {
    const dt = new Date(dateTimeLocal);
    const valid = Number.isFinite(dt.getTime()) ? dt : new Date();
    const localDate = dateTimeLocal.slice(0, 10) || today;
    const localHour = valid.getHours();

    onSubmitIncident({
      occurredAtIso: valid.toISOString(),
      localDate,
      localHour,
      moodBefore,
      moodAfter: wasResisted ? SOS_RESISTED_MOOD : moodAfter,
      triggerReason,
      note,
      wasResisted,
    });
    setNote("");
    setDateTimeLocal(formatLocalDateTimeInput(new Date()));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm flex items-start justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">
            {t("eyebrow")}
          </span>
          <h2 className="text-lg md:text-xl font-black text-theme-text mt-0.5">
            {t("title")}
          </h2>
          <p className="text-xs font-semibold text-theme-text/65">
            {t("subtitle")}
          </p>
        </div>
        <span className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-extrabold text-rose-700 shrink-0">
          {t("incidents", { count: relapseCount })}
        </span>
      </div>

      <SosBackfillPanel
        today={today}
        days={undeclaredDays}
        isPending={isPending}
        onSave={onBackfill}
      />

      <SosReminderSettings />

      {/* Form Card */}
      <div className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-4">
        <label className="block">
          <span className="text-xs font-bold text-theme-text/65">
            {t("when")}
          </span>
          <input
            type="datetime-local"
            value={dateTimeLocal}
            onChange={(e) => setDateTimeLocal(e.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-sm font-bold text-theme-text outline-none focus:border-theme-accent"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-bold text-theme-text/65">
              {t("moodBefore")}
            </span>
            <select
              value={moodBefore}
              onChange={(e) => setMoodBefore(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-theme-border bg-white px-3 py-2.5 text-xs font-bold text-theme-text outline-none focus:border-theme-accent"
            >
              {MOOD_BEFORE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {text.option(opt)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-bold text-theme-text/65">
              {t("moodAfter")}
            </span>
            <select
              value={moodAfter}
              onChange={(e) => setMoodAfter(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-theme-border bg-white px-3 py-2.5 text-xs font-bold text-theme-text outline-none focus:border-theme-accent"
            >
              {MOOD_AFTER_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {text.option(opt)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-bold text-theme-text/65">
            {t("trigger")}
          </span>
          <select
            value={triggerReason}
            onChange={(e) => setTriggerReason(e.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-theme-border bg-white px-3 py-2.5 text-xs font-bold text-theme-text outline-none focus:border-theme-accent"
          >
            {TRIGGER_REASON_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {text.option(opt)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-bold text-theme-text/65">
            {t("note")}
          </span>
          <textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("notePlaceholder")}
            className="mt-1.5 w-full rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-xs font-semibold text-theme-text outline-none focus:border-theme-accent resize-none"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isPending}
            onClick={() => submitWithType(false)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 py-3 text-xs font-black text-white shadow-sm hover:bg-rose-700 transition disabled:opacity-60"
          >
            <Flag className="h-4 w-4" />
            {t("submitSlip")}
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() => submitWithType(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-xs font-black text-white shadow-sm hover:bg-emerald-700 transition disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {t("submitResisted")}
          </button>
        </div>
      </div>

      {/* History List */}
      <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-black text-theme-text">
          {t("historyTitle")}
        </h3>

        {incidents.length === 0 ? (
          <p className="text-xs font-semibold text-theme-text/65 py-5 text-center">
            {t("historyEmpty")}
          </p>
        ) : (
          <div className="space-y-2.5">
            {incidents.slice(0, 30).map((item, idx) => {
              const code = `#SOS-${String(incidents.length - idx).padStart(
                3,
                "0"
              )}`;
              const timeStr = new Date(item.occurredAt).toLocaleTimeString(
                locale,
                { hour: "2-digit", minute: "2-digit" }
              );
              const reason = text.option(item.triggerReason);
              const ago = daysAgo(item.localDate, today);
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-theme-border bg-theme-bg/45 p-3.5"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                        item.wasResisted
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {item.wasResisted ? "✓" : "↘"}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-theme-text truncate">
                        {item.wasResisted
                          ? t("resistedItem", { reason })
                          : reason}
                      </div>
                      <div className="text-[11px] font-bold text-theme-text/65 mt-0.5">
                        {code} • {timeStr} • {text.option(item.moodBefore)}
                      </div>
                      {item.note && (
                        <p className="text-xs font-medium text-theme-text/70 mt-1 break-words">
                          “{item.note}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-extrabold ${
                        item.wasResisted ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {ago <= 0 ? t("today") : t("daysAgo", { count: ago })}
                    </span>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onDeleteIncident(item.id)}
                      className="rounded-lg p-1.5 text-theme-text/65 hover:bg-rose-50 hover:text-rose-600 transition"
                      aria-label={t("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
