"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";
import { isNavShown, type NavChoice } from "@/lib/nav";

const GROUPS = [
  {
    key: "care",
    items: [
      { key: "meditation", emoji: "🪷" },
      { key: "health", emoji: "⚖️" },
      { key: "sos", emoji: "🛟" },
      { key: "focusMusic", emoji: "🍅" },
    ],
  },
  {
    key: "fun",
    items: [
      { key: "shop", emoji: "🛒" },
      { key: "neighbor", emoji: "🏡" },
      { key: "chibi", emoji: "🪄" },
    ],
  },
  {
    key: "you",
    items: [
      { key: "goals", emoji: "🎯" },
      { key: "analytics", emoji: "📊" },
      { key: "notifications", emoji: "🔔" },
      { key: "settings", emoji: "⚙️" },
      { key: "guides", emoji: "❔" },
    ],
  },
] as const;

export type MoreItem = (typeof GROUPS)[number]["items"][number]["key"];

/** Everything that is not used every day, grouped by what it is for. */
export function MoreSheet({
  companionName,
  affection,
  hasShopNews,
  nav,
  onSelect,
  onClose,
}: {
  companionName: string;
  affection: number;
  hasShopNews: boolean;
  /** Features the user shows or hides (Settings). */
  nav?: NavChoice;
  onSelect: (item: MoreItem) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Home");
  const groups = GROUPS.map(({ key, items }) => ({ key, items: items.filter((item) => isNavShown(item.key, nav)) })).filter(
    ({ items }) => items.length > 0
  );

  return (
    <ModalShell
      label={t("more")}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 animate-in fade-in duration-200 md:items-center md:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-theme-card-bg px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 text-theme-text shadow-2xl animate-in slide-in-from-bottom-4 duration-200 md:rounded-3xl">
        <div className="flex items-center gap-3 pl-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-black">{companionName}</p>
            <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-theme-text/70">
              <span>{t("affection")}</span>
              <span className="h-2 w-24 overflow-hidden rounded-full bg-stone-200" aria-hidden>
                <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${affection}%` }} />
              </span>
              <span className="tabular-nums">{affection}%</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("freezeClose")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-theme-accent-light"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {groups.map((group) => (
          <section key={group.key} className="mt-4">
            <h2 className="px-1 text-sm font-bold text-theme-text/70">{t(`moreGroups.${group.key}`)}</h2>
            <div className="mt-1 grid grid-cols-4 gap-1">
              {group.items.map(({ key, emoji }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelect(key);
                  }}
                  className="flex min-h-20 flex-col items-center gap-1.5 rounded-2xl px-1 py-2 hover:bg-theme-accent-light active:scale-95"
                >
                  <span aria-hidden className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-theme-accent-light text-xl">
                    {emoji}
                    {key === "shop" && hasShopNews && (
                      <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-rose-500" />
                    )}
                  </span>
                  <span className="text-center text-xs font-semibold leading-tight">{t(key)}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </ModalShell>
  );
}
