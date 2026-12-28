"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Home, ListTodo, ShoppingBag, BarChart3, Settings, Users, Flower2, Scale, ShieldAlert, WandSparkles } from "lucide-react";
import { ModalShell } from "@/components/ui/ModalShell";

// Mobile slide-over navigation (md:hidden). Mirrors the desktop sidebar's route
// set. Each entry's behaviour lives in HomeView (passed as semantic callbacks);
// this component only owns the layout + locked/active styling.
export function MobileSidebar({
  open,
  onClose,
  activeTab,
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
  open: boolean;
  onClose: () => void;
  activeTab: "habits" | "tasks" | "meditation" | "sos" | "health";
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

  if (!open) return null;

  const items = [
    { key: "home", label: t("home"), Icon: Home, onClick: onHome, active: activeTab === "habits" },
    { key: "tasks", label: t("tasks"), Icon: ListTodo, onClick: onTasks, active: activeTab === "tasks" },
    ...(onMeditation
      ? [{ key: "meditation", label: t("meditation"), Icon: Flower2, onClick: onMeditation, active: activeTab === "meditation" }]
      : []),
    ...(onSos
      ? [{ key: "sos", label: t("sos"), Icon: ShieldAlert, onClick: onSos, active: activeTab === "sos" }]
      : []),
    ...(onHealth
      ? [{ key: "health", label: t("health"), Icon: Scale, onClick: onHealth, active: activeTab === "health" }]
      : []),
    { key: "chibi", label: t("chibi"), Icon: WandSparkles, onClick: () => { router.push(`/${locale}/chibi`); onClose(); }, active: false },
    ...(onNeighbor ? [{ key: "neighbor", label: "Hàng Xóm 🏡", Icon: Users, onClick: onNeighbor }] : []),
    { key: "shop", label: t("shop"), Icon: ShoppingBag, onClick: onShop },
    { key: "stats", label: t("analytics"), Icon: BarChart3, onClick: onAnalytics },
    { key: "settings", label: t("settings"), Icon: Settings, onClick: onSettings },
  ];

  return (
    <ModalShell
      className="fixed inset-0 z-50 flex md:hidden bg-black/45 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      onClose={onClose}
      label="Titroutine"
    >
      <div
        className="w-64 h-full bg-theme-bg shadow-2xl border-r border-theme-card-border p-5 flex flex-col justify-between animate-slide-right text-theme-text"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col gap-6 overflow-y-auto no-scrollbar">
          {/* Header with Close */}
          <div className="flex items-center justify-between shrink-0 px-1 border-b border-theme-card-border pb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🐰</span>
              <div>
                <h1 className="text-base font-black tracking-tight leading-none text-theme-text">Titroutine</h1>
                <span className="text-[9px] font-bold text-theme-text/45 tracking-wider uppercase">Workspace</span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-theme-text/45 hover:text-theme-text/80 font-bold p-1 rounded-full hover:bg-black/[0.03]"
              aria-label="Đóng"
            >
              ✕
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="flex flex-col gap-1">
            {items.map(({ key, label, Icon, onClick, active }) => (
              <button
                key={key}
                type="button"
                onClick={onClick}
                className={`flex items-center justify-between w-full px-3.5 py-2.5 rounded-2xl transition-all font-bold text-sm ${
                  active
                    ? "bg-theme-accent text-white shadow-sm"
                    : "text-theme-text/65 hover:bg-theme-accent-light hover:text-theme-accent"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={active ? 2.5 : 2} />
                  <span>{label}</span>
                </div>
              </button>
            ))}
          </nav>
        </div>

        {/* Footer vibe in slide-over */}
        <div className="flex flex-col gap-1.5 bg-white/40 border border-white/20 p-4 rounded-[20px] shadow-sm backdrop-blur-sm text-center shrink-0">
          <span className="text-xs font-black text-theme-text/80 leading-snug">
            {t("footerGreeting")}
          </span>
          <span className="text-[9px] font-bold text-theme-text/45 tracking-wide">
            {t("footerSub")}
          </span>
        </div>
      </div>
    </ModalShell>
  );
}
