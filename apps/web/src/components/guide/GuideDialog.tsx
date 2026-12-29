"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { DuoButton } from "@/components/ui/DuoButton";
import { ModalShell } from "@/components/ui/ModalShell";
import { GUIDES, GUIDE_IDS, type GuideId } from "@/lib/guides";

/** Bottom sheet on phones, centred card on larger screens. */
function Sheet({
  label,
  onClose,
  onBack,
  children,
  footer,
}: {
  label: string;
  onClose: () => void;
  onBack?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("Guide");
  return createPortal(
    <ModalShell
      label={label}
      onClose={onClose}
      // React events bubble through portals: without this a click in here would
      // also reach the modal or page the guide was opened from.
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 md:items-center md:p-4"
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-theme-card-bg text-theme-text shadow-2xl animate-in slide-in-from-bottom-4 duration-300 md:rounded-3xl">
        <div className="flex shrink-0 items-center gap-2 px-4 pt-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={t("back")}
              className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-theme-accent-light"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="h-11 w-11" aria-hidden />
          )}
          <span className="flex-1 text-center text-sm font-bold text-theme-text/60">{t("heading")}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-theme-accent-light"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-theme-card-border px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            {footer}
          </div>
        )}
      </div>
    </ModalShell>,
    document.body
  );
}

/** The guide of one feature. Mount it only while it is open. */
export function GuideDialog({ id, onClose, onBack }: { id: GuideId; onClose: () => void; onBack?: () => void }) {
  const t = useTranslations("Guide");
  const guide = GUIDES[id];
  return (
    <Sheet
      label={t(`items.${id}.title`)}
      onClose={onClose}
      onBack={onBack}
      footer={
        <DuoButton type="button" fullWidth onClick={onClose} className="normal-case tracking-normal">
          {t("gotIt")}
        </DuoButton>
      }
    >
      <div className="pb-5 pt-1 text-center">
        <div className="text-5xl leading-none" aria-hidden>
          {guide.emoji}
        </div>
        <h2 className="mt-3 text-xl font-black">{t(`items.${id}.title`)}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-theme-text/70">{t(`items.${id}.purpose`)}</p>
      </div>
      <ol className="space-y-4">
        {guide.steps.map((emoji, i) => (
          <li key={i} className="flex items-start gap-3">
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-theme-accent-light text-lg"
            >
              {emoji}
            </span>
            <p className="pt-2 text-sm leading-relaxed">{t(`items.${id}.s${i + 1}`)}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
        💡 {t(`items.${id}.tip`)}
      </p>
    </Sheet>
  );
}

/** Every guide in one list, so help is never more than two taps away. */
export function GuideCenter({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Guide");
  const [openId, setOpenId] = React.useState<GuideId | null>(null);

  if (openId) return <GuideDialog id={openId} onClose={onClose} onBack={() => setOpenId(null)} />;

  return (
    <Sheet label={t("centerTitle")} onClose={onClose}>
      <h2 className="pt-1 text-xl font-black">{t("centerTitle")}</h2>
      <p className="mt-1 text-sm text-theme-text/70">{t("centerSub")}</p>
      <ul className="mt-4 divide-y divide-theme-card-border">
        {GUIDE_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => setOpenId(id)}
              className="flex w-full items-center gap-3 py-3 text-left hover:bg-theme-accent-light/50"
            >
              <span aria-hidden className="w-8 shrink-0 text-center text-2xl">
                {GUIDES[id].emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{t(`items.${id}.title`)}</span>
                <span className="block truncate text-xs text-theme-text/60">{t(`items.${id}.purpose`)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-theme-text/40" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
