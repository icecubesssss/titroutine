"use client";

import React, { useState } from "react";
import { CalendarCheck2, Leaf, RotateCcw } from "lucide-react";
import type { SosBackfillEntry } from "@/lib/sos";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const DEFAULT_HOUR = 23;

type Draft = { status: "clean" | "relapse"; hour: number };

function dayLabel(date: string, today: string): string {
  const diff = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000
  );
  const [, month, day] = date.split("-");
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const relative = ["Hôm nay", "Hôm qua", "Hôm kia"][diff];
  return `${relative ?? weekday}, ${day}/${month}`;
}

/** Declare every day that has no record yet, several at a time. */
export function SosBackfillPanel({
  today,
  days,
  isPending,
  onSave,
}: {
  today: string;
  days: string[];
  isPending: boolean;
  onSave: (entries: SosBackfillEntry[]) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  if (days.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-bold text-emerald-800">
        <CalendarCheck2 className="h-4 w-4 shrink-0" />
        Mọi ngày đều đã được khai báo. Dữ liệu gọn gàng!
      </div>
    );
  }

  const setStatus = (date: string, status: Draft["status"]) =>
    setDrafts((prev) => {
      if (prev[date]?.status === status) {
        const next = { ...prev };
        delete next[date];
        return next;
      }
      const defaultHour =
        date === today ? Math.min(DEFAULT_HOUR, new Date().getHours()) : DEFAULT_HOUR;
      return { ...prev, [date]: { status, hour: prev[date]?.hour ?? defaultHour } };
    });

  // Drafts can outlive a day once it has been saved, so only look at listed days.
  const chosen = days.filter((d) => drafts[d]);
  const unchosenPast = days.filter((d) => d !== today && !drafts[d]);

  const save = () =>
    onSave(
      chosen.map((date) => {
        const { status, hour } = drafts[date];
        if (status === "clean") return { date, status };
        const at = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`);
        return { date, status, occurredAtIso: at.toISOString(), localHour: hour };
      })
    );

  return (
    <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm space-y-3">
      <div>
        <h3 className="text-sm font-black text-amber-950">Khai báo bù</h3>
        <p className="mt-0.5 text-xs font-semibold text-amber-900/70">
          Những ngày này chưa có dữ liệu. Lỡ thì ghi là lỡ, số liệu đúng mới giúp được bạn.
        </p>
      </div>

      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {days.map((date) => {
          const draft = drafts[date];
          return (
            <li
              key={date}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/70 bg-white px-3.5 py-2.5"
            >
              <span className="text-xs font-extrabold text-theme-text">
                {dayLabel(date, today)}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {draft?.status === "relapse" && (
                  <select
                    value={draft.hour}
                    aria-label={`Khoảng mấy giờ, ${dayLabel(date, today)}`}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [date]: { status: "relapse", hour: Number(e.target.value) },
                      }))
                    }
                    className="rounded-xl border border-theme-border bg-white px-2 py-1.5 text-xs font-bold text-theme-text outline-none focus:border-theme-accent"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option
                        key={h}
                        value={h}
                        disabled={date === today && h > new Date().getHours()}
                      >
                        Khoảng {String(h).padStart(2, "0")}h
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  aria-pressed={draft?.status === "clean"}
                  onClick={() => setStatus(date, "clean")}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    draft?.status === "clean"
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  <Leaf className="h-3.5 w-3.5" />
                  Sạch
                </button>
                <button
                  type="button"
                  aria-pressed={draft?.status === "relapse"}
                  onClick={() => setStatus(date, "relapse")}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    draft?.status === "relapse"
                      ? "bg-rose-600 text-white"
                      : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Lỡ rồi
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={isPending || chosen.length === 0}
          onClick={save}
          className="flex-1 rounded-2xl bg-theme-accent py-2.5 text-xs font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
        >
          {isPending ? "Đang lưu…" : `Lưu ${chosen.length} ngày`}
        </button>
        {chosen.length > 0 && unchosenPast.length > 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              setDrafts((prev) => ({
                ...prev,
                ...Object.fromEntries(
                  unchosenPast.map((d) => [d, { status: "clean", hour: DEFAULT_HOUR }])
                ),
              }))
            }
            className="rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-xs font-extrabold text-amber-900 transition hover:bg-amber-50"
          >
            {unchosenPast.length} ngày cũ còn lại đều sạch
          </button>
        )}
      </div>
    </section>
  );
}
