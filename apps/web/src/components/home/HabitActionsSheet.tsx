"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { CalendarDays, Globe, Lock, Pencil, X } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";
import type { HabitWithLog } from "@/lib/types";

/** The "⋯" menu of a habit card: everything except the one main action. */
export function HabitActionsSheet({
  habit,
  isPrivate,
  onClose,
  onEdit,
  onFail,
  onHistory,
  isHistoryOpen,
  onTogglePrivacy,
}: {
  habit: HabitWithLog;
  isPrivate: boolean;
  onClose: () => void;
  onEdit: () => void;
  /** Left out when marking a miss makes no sense (already done, or a "don't" habit). */
  onFail?: () => void;
  /** Phones: the week and month of this habit are hidden until asked for. */
  onHistory?: () => void;
  isHistoryOpen?: boolean;
  onTogglePrivacy: () => void;
}) {
  const t = useTranslations("Home");
  const items = [
    { key: "edit", Icon: Pencil, label: t("edit"), run: onEdit },
    ...(onFail ? [{ key: "fail", Icon: X, label: t("cannotToday"), hint: t("cannotTodayHint"), run: onFail }] : []),
    ...(onHistory
      ? [{ key: "history", Icon: CalendarDays, label: t(isHistoryOpen ? "collapseMonth" : "expandMonth"), run: onHistory }]
      : []),
    {
      key: "privacy",
      Icon: isPrivate ? Globe : Lock,
      label: t(isPrivate ? "makePublic" : "makePrivate"),
      hint: t(isPrivate ? "nowPrivate" : "nowPublic"),
      run: onTogglePrivacy,
    },
  ];

  return createPortal(
    <ModalShell
      label={habit.title}
      onClose={onClose}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 animate-in fade-in duration-200 md:items-center md:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-theme-card-bg px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 text-theme-text shadow-2xl animate-in slide-in-from-bottom-4 duration-200 md:max-w-sm md:rounded-3xl">
        <h2 className="truncate px-3 pb-2 text-base font-black">{habit.title}</h2>
        {items.map(({ key, Icon, label, hint, run }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onClose();
              run();
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-theme-accent-light"
          >
            <Icon className="h-5 w-5 shrink-0 text-theme-text/60" />
            <span>
              <span className="block text-sm font-bold">{label}</span>
              {hint && <span className="block text-xs text-theme-text/60">{hint}</span>}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="mt-2 min-h-12 w-full rounded-2xl bg-theme-accent-light text-sm font-bold"
        >
          {t("freezeClose")}
        </button>
      </div>
    </ModalShell>,
    document.body
  );
}
