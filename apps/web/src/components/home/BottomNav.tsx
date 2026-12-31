"use client";

import { useTranslations } from "next-intl";
import { Home, LayoutGrid, ListTodo, Sprout, type LucideIcon } from "lucide-react";

export type PhoneScreen = "home" | "habits" | "tasks";

/**
 * Phone navigation: the three places used every day, and "More" for the rest
 * (see MoreSheet). Keep it at four.
 */
export function BottomNav({
  screen,
  isMoreOpen,
  hasNews,
  onSelect,
  onMore,
}: {
  /** Left out on pages that are not one of these. */
  screen?: PhoneScreen;
  isMoreOpen: boolean;
  /** Something new behind "More" (a badge that can be bought). */
  hasNews: boolean;
  onSelect: (screen: PhoneScreen) => void;
  onMore: () => void;
}) {
  const t = useTranslations("Home");
  const places: { key: PhoneScreen; Icon: LucideIcon }[] = [
    { key: "home", Icon: Home },
    { key: "habits", Icon: Sprout },
    { key: "tasks", Icon: ListTodo },
  ];
  const item = (active: boolean) =>
    `relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
      active ? "text-earth-brown" : "text-stone-500"
    }`;

  return (
    <nav className="shrink-0 border-t border-black/[0.06] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-stretch px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5">
        {places.map(({ key, Icon }) => {
          const active = screen === key;
          return (
            <button
              key={key}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onSelect(key)}
              className={item(active)}
            >
              <Icon className="h-6 w-6" strokeWidth={active ? 2.5 : 2} aria-hidden />
              <span className="text-[11px] font-bold leading-none">{t(key)}</span>
            </button>
          );
        })}
        <button type="button" aria-haspopup="dialog" aria-expanded={isMoreOpen} onClick={onMore} className={item(isMoreOpen)}>
          <LayoutGrid className="h-6 w-6" aria-hidden />
          <span className="text-[11px] font-bold leading-none">{t("more")}</span>
          {hasNews && <span className="absolute right-[calc(50%-1rem)] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />}
        </button>
      </div>
    </nav>
  );
}
