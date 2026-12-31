"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { BottomNav } from "@/components/home/BottomNav";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { Toaster } from "@/components/ui/Toaster";
import type { NavChoice } from "@/lib/nav";

/**
 * Frame of every page except the home screen, which draws its own: navigation around a
 * full-height area. The body never scrolls, so the page inside must (see Page).
 */
export function AppShell({ nav, children }: { nav: NavChoice; children: React.ReactNode }) {
  const locale = useLocale();
  const router = useRouter();
  const page = usePathname().split("/")[2];
  const go = (path: string) => () => router.push(`/${locale}${path}`);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-theme-bg text-theme-text">
      <DesktopSidebar
        nav={nav}
        activeTab={page as React.ComponentProps<typeof DesktopSidebar>["activeTab"]}
        onHome={go("")}
        onTasks={go("?tab=tasks")}
        onMeditation={go("/meditation")}
        onSos={go("/sos")}
        onHealth={go("/health")}
        onShop={go("?open=shop")}
        onAnalytics={go("/analytics")}
        onSettings={go("?open=settings")}
        onNeighbor={go("?open=neighbor")}
      />
      <div className="h-full min-w-0 flex-1">{children}</div>
      <div className="fixed inset-x-0 bottom-0 z-40 md:hidden">
        <BottomNav
          isMoreOpen={false}
          hasNews={false}
          onSelect={(screen) => go(screen === "home" ? "" : `?tab=${screen}`)()}
          onMore={go("?open=more")}
        />
      </div>
      <Toaster />
    </div>
  );
}
