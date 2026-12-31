"use client";

import React, { useId } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";

// text-base: iOS zooms in on fields with smaller text.
export const fieldClass =
  "block min-h-11 w-full min-w-0 rounded-2xl border border-stone-300 bg-white px-3 py-2 text-base font-semibold text-theme-text placeholder:font-medium placeholder:text-stone-500 focus:border-theme-accent focus:outline focus:outline-1 focus:outline-theme-accent";
export const labelClass = "mb-1.5 block text-sm font-bold";
export const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-theme-accent px-4 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50";
export const softButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-theme-accent-light px-4 text-sm font-bold text-theme-accent active:scale-[0.98] disabled:opacity-50";

/** Dialog that is a bottom sheet on phones. Mount it only while it is open. */
export function GoalSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useTranslations("Goals");
  return createPortal(
    <ModalShell
      label={title}
      onClose={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 animate-in fade-in duration-200 md:items-center md:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-theme-card-bg text-theme-text shadow-2xl md:rounded-3xl">
        <div className="flex shrink-0 items-center gap-2 pb-1 pl-5 pr-3 pt-3">
          <h2 className="line-clamp-2 min-w-0 flex-1 break-words text-lg font-black">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-theme-accent-light"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </ModalShell>,
    document.body
  );
}

/** One choice out of a few short ones. */
export function Segmented<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : labelClass}>{label}</legend>
      <div className="flex gap-1 rounded-2xl bg-theme-accent-light p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-1.5 text-center text-sm font-bold leading-tight has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-theme-accent ${
              option.value === value ? "bg-white text-theme-accent shadow-sm" : ""
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
