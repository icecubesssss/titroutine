"use client";
 
import { TitHead } from "@/components/ui/TitHead";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Home, ListTodo, ShoppingBag, BarChart3, Settings, Users, Flower2, Scale, ShieldAlert, Target, WandSparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { isNavShown, type NavChoice } from "@/lib/nav";

export function DesktopSidebar({
  activeTab = "habits",
  nav,
  onHome,
  onTasks,
  onMeditation,
  onSos,
  onHealth,
  onShop,
  onAnalytics,
  onSettings,
  onNeighbor,
}: {
  activeTab?: "habits" | "tasks" | "meditation" | "sos" | "health" | "chibi" | "goals";
  /** Features the user shows or hides (Settings). */
  nav?: NavChoice;
  onHome: () => void;
  onTasks: () => void;
  onMeditation?: () => void;
  onSos?: () => void;
  onHealth?: () => void;
  onShop: () => void;
  onAnalytics: () => void;
  onSettings: () => void;
  onNeighbor?: () => void;
}) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const router = useRouter();

  const items: { 
    key: string; 
    label: string; 
    Icon: LucideIcon; 
    onClick: () => void; 
    active?: boolean;
    locked?: boolean;
  }[] = [
    { key: "home", label: t("home"), Icon: Home, onClick: onHome, active: activeTab === "habits" },
    { key: "tasks", label: t("tasks"), Icon: ListTodo, onClick: onTasks, active: activeTab === "tasks" },
    { key: "goals", label: t("goals"), Icon: Target, onClick: () => router.push(`/${locale}/goals`), active: activeTab === "goals" },
    ...(onMeditation
      ? [{ key: "meditation", label: t("meditation"), Icon: Flower2, onClick: onMeditation, active: activeTab === "meditation" }]
      : []),
    ...(onSos
      ? [{ key: "sos", label: t("sos"), Icon: ShieldAlert, onClick: onSos, active: activeTab === "sos" }]
      : []),
    ...(onHealth
      ? [{ key: "health", label: t("health"), Icon: Scale, onClick: onHealth, active: activeTab === "health" }]
      : []),
    { key: "chibi", label: t("chibi"), Icon: WandSparkles, onClick: () => router.push(`/${locale}/chibi`), active: activeTab === "chibi" },
    ...(onNeighbor ? [{ key: "neighbor", label: t("neighborSidebar"), Icon: Users, onClick: onNeighbor }] : []),
    { key: "shop", label: t("shop"), Icon: ShoppingBag, onClick: onShop },
    { key: "analytics", label: t("analytics"), Icon: BarChart3, onClick: onAnalytics },
    { key: "settings", label: t("settings"), Icon: Settings, onClick: onSettings },
  ];
 
  return (
    <aside className="hidden md:flex w-56 shrink-0 flex-col justify-between border-r border-theme-border bg-white/50 backdrop-blur-md p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] h-full text-theme-text select-none">
      <div className="flex flex-col gap-6 overflow-y-auto no-scrollbar">
        {/* Logo / Brand */}
        <div className="flex items-center gap-2.5 px-2 shrink-0">
          <TitHead size={40} />
          <div>
            <h1 className="text-lg font-black tracking-tight leading-none text-theme-text">Titroutine</h1>
            <span className="text-[10px] font-bold text-theme-text/65 tracking-wider uppercase">Workspace</span>
          </div>
        </div>
 
        {/* Navigation Items */}
        <nav className="flex flex-col gap-1">
          {items.filter(({ key }) => isNavShown(key, nav)).map(({ key, label, Icon, onClick, active }) => (
            <button
              key={key}
              type="button"
              onClick={onClick}
              className={`flex items-center justify-between w-full px-3.5 py-2 rounded-2xl transition-all font-bold text-sm ${
                active
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-text/65 hover:bg-theme-accent-light hover:text-theme-accent"
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={active ? 2.5 : 2} />
                <span className="truncate max-w-[130px]">{label}</span>
              </div>
            </button>
          ))}
        </nav>
      </div>
 
      {/* Footer Vibe signature */}
      <div className="flex flex-col gap-1.5 bg-white/40 border border-white/20 p-4 rounded-[20px] shadow-sm backdrop-blur-sm text-center shrink-0">
        <span className="text-xs font-black text-theme-text/80 leading-snug">
          {t("footerGreeting")}
        </span>
        <span className="text-[9px] font-bold text-theme-text/65 tracking-wide">
          {t("footerSub")}
        </span>
      </div>
    </aside>
  );
}
