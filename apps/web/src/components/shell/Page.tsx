import React from "react";
import type { LucideIcon } from "lucide-react";

/** Body of every page except the home screen: it scrolls inside the shell, clear of the bottom bar. */
export function Page({ width = "max-w-4xl", children }: { width?: string; children: React.ReactNode }) {
  return (
    <main className="h-full overflow-y-auto bg-theme-bg px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] text-theme-text md:px-8 md:pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:pt-7">
      <div className={`mx-auto space-y-5 ${width}`}>{children}</div>
    </main>
  );
}

/** Title row of a page; `children` are its buttons and counters. */
export function PageHeader({
  Icon,
  title,
  subtitle,
  children,
}: {
  Icon: LucideIcon;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 grow basis-64 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-theme-accent-light text-theme-accent" aria-hidden>
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h1 className="break-words text-xl font-black tracking-tight md:text-2xl">{title}</h1>
          {subtitle && <p className="text-xs font-semibold text-theme-text/65">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  );
}
