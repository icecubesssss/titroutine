"use client";

import React, { useState, useTransition, useEffect, useRef } from "react";
import { X, CheckCircle, Lock, Sparkles, Volume2, Square, Snowflake, Award, Shirt } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Image from "next/image";
import confetti from "canvas-confetti";
import { BADGES } from "@/lib/badges";
import { STREAK_FREEZE_COST } from "@/lib/game";
import {
  SHOP_POMODORO_THEMES,
  pomodoroThemeShopKey,
  type PomodoroThemeId,
} from "@/lib/pomodoroThemes";
import {
  SHOP_AMBIENT_CHANNELS,
  AmbientAudioEngine,
  ambientSoundShopKey,
  type AmbientChannelId,
} from "@/lib/ambientAudio";
import {
  buyBadgeAction,
  buyFocusUnlockAction,
  buyFreezeAction,
} from "@/app/[locale]/actions";
import type { Wearable, Worn } from "@/lib/wardrobe";
import { WardrobeTab } from "./WardrobeTab";
import { GuideButton } from "@/components/guide/GuideButton";
import { ModalShell } from "@/components/ui/ModalShell";

export interface ShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  coins: number;
  focusTokens?: number;
  streakFreezes?: number;
  unlockedItems: string[];
  /** The companion being dressed, and what it has on right now. */
  characterId: string;
  worn: Worn;
  onBuyWearablesOptimistic: (items: Wearable[]) => void;
  onWearOptimistic: (worn: Worn) => void;
  /** Undo an optimistic wardrobe change. `refund` is set when a purchase failed. */
  onWardrobeRollback: (worn: Worn, refund?: Wearable[]) => void;
  /** Current streak, gates which badges can be bought. */
  currentStreak?: number;
  /** Badge keys already purchased (see lib/badges.ts). */
  ownedBadgeKeys?: string[];
  onBuyFocusUnlockOptimistic?: (shopKey: string, price: number) => void;
  onBuyFocusUnlockRollback?: (shopKey: string, price: number) => void;
  onBuyFreezeOptimistic?: (price: number) => void;
  onBuyFreezeRollback?: (price: number) => void;
  onBuyBadgeOptimistic?: (badgeKey: string, price: number) => void;
  onBuyBadgeRollback?: (badgeKey: string, price: number) => void;
  onApplyPomodoroTheme?: (themeId: PomodoroThemeId) => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  isOpen,
  onClose,
  coins,
  focusTokens = 0,
  streakFreezes = 0,
  unlockedItems,
  characterId,
  worn,
  onBuyWearablesOptimistic,
  onWearOptimistic,
  onWardrobeRollback,
  currentStreak = 0,
  ownedBadgeKeys = [],
  onBuyFocusUnlockOptimistic,
  onBuyFocusUnlockRollback,
  onBuyFreezeOptimistic,
  onBuyFreezeRollback,
  onBuyBadgeOptimistic,
  onBuyBadgeRollback,
  onApplyPomodoroTheme,
}) => {
  const t = useTranslations("Shop");
  const tFocus = useTranslations("Focus");
  const [activeTab, setActiveTab] = useState<"wardrobe" | "focus" | "habits">("wardrobe");
  const [, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appliedThemeId, setAppliedThemeId] = useState<PomodoroThemeId | null>(null);
  const [previewingSound, setPreviewingSound] = useState<AmbientChannelId | null>(null);

  const previewEngineRef = useRef<AmbientAudioEngine | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const router = useRouter();

  const stopSoundPreview = () => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewEngineRef.current) {
      previewEngineRef.current.dispose();
      previewEngineRef.current = null;
    }
    setPreviewingSound(null);
  };

  // Clean up preview audio whenever modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopSoundPreview();
      setError(null);
      setAppliedThemeId(null);
    }
    return () => {
      stopSoundPreview();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleSoundPreview = (channelId: AmbientChannelId) => {
    if (previewingSound === channelId) {
      stopSoundPreview();
      return;
    }
    stopSoundPreview();
    const engine = new AmbientAudioEngine();
    previewEngineRef.current = engine;
    engine.setChannel(channelId, 0.7);
    setPreviewingSound(channelId);
    previewTimerRef.current = window.setTimeout(() => {
      stopSoundPreview();
    }, 3500);
  };

  const handleBuyFocusUnlock = (shopKey: string, price: number) => {
    if (pendingId) return;
    setError(null);
    if (focusTokens < price) {
      setError(t("notEnoughTokens"));
      return;
    }
    setPendingId(shopKey);
    onBuyFocusUnlockOptimistic?.(shopKey, price);
    startTransition(async () => {
      try {
        const res = await buyFocusUnlockAction(shopKey);
        if (res?.error) {
          onBuyFocusUnlockRollback?.(shopKey, price);
          setError(
            res.error === "not_enough_tokens"
              ? t("notEnoughTokens")
              : t("buyFailed")
          );
        } else {
          confetti({ particleCount: 75, spread: 60, origin: { y: 0.75 } });
        }
      } catch {
        onBuyFocusUnlockRollback?.(shopKey, price);
        setError(t("buyFailed"));
      } finally {
        setPendingId(null);
        router.refresh();
      }
    });
  };

  const handleBuyFreeze = () => {
    if (pendingId) return;
    setError(null);
    if (coins < STREAK_FREEZE_COST) {
      setError(t("notEnough"));
      return;
    }
    setPendingId("streak_freeze");
    onBuyFreezeOptimistic?.(STREAK_FREEZE_COST);
    startTransition(async () => {
      try {
        const res = await buyFreezeAction();
        if (res?.error) {
          onBuyFreezeRollback?.(STREAK_FREEZE_COST);
          setError(res.error === "not_enough_coins" ? t("notEnough") : t("buyFailed"));
        } else {
          confetti({ particleCount: 60, spread: 50, origin: { y: 0.75 } });
        }
      } catch {
        onBuyFreezeRollback?.(STREAK_FREEZE_COST);
        setError(t("buyFailed"));
      } finally {
        setPendingId(null);
        router.refresh();
      }
    });
  };

  const handleBuyBadge = (badgeKey: string, price: number) => {
    if (pendingId) return;
    setError(null);
    if (coins < price) {
      setError(t("notEnough"));
      return;
    }
    setPendingId(badgeKey);
    onBuyBadgeOptimistic?.(badgeKey, price);
    startTransition(async () => {
      try {
        const res = await buyBadgeAction(badgeKey);
        if (res?.error) {
          onBuyBadgeRollback?.(badgeKey, price);
          setError(res.error === "not_enough_coins" ? t("notEnough") : t("buyFailed"));
        } else {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.7 } });
        }
      } catch {
        onBuyBadgeRollback?.(badgeKey, price);
        setError(t("buyFailed"));
      } finally {
        setPendingId(null);
        router.refresh();
      }
    });
  };

  return (
    <ModalShell onClose={onClose} label={t("title")} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-[#fdfaf6] rounded-3xl shadow-2xl overflow-hidden border-4 border-[#ebdcc5] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="pt-5 pb-4 px-6 flex items-center justify-between border-b-2 border-[#ebdcc5] bg-white sticky top-0 z-10">
          <h2 className="text-xl font-black text-[#5c4033] flex items-center gap-2">
            🛒 {t("title")}
            <GuideButton id="shop" auto />
          </h2>
          <div className="flex items-center gap-2">
            <div
              className="bg-amber-100 text-amber-900 px-3 py-1 rounded-full font-black text-xs shadow-sm flex items-center gap-1"
              title="Xu (Habit Coins)"
            >
              <Image
                src="/assets/ui/icon_coin.png"
                alt=""
                width={14}
                height={14}
                className="h-3.5 w-3.5 object-contain"
              />
              <span>{coins}</span>
            </div>
            <div
              className="bg-orange-100 text-orange-950 px-3 py-1 rounded-full font-black text-xs shadow-sm flex items-center gap-1"
              title="Focus Tokens"
            >
              <span>🎯</span>
              <span>{focusTokens}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 transition-colors text-stone-500"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex px-6 pt-3 gap-5 border-b border-stone-100 bg-white shadow-sm overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              stopSoundPreview();
              setActiveTab("wardrobe");
            }}
            className={`pb-2.5 px-1 font-bold text-sm flex items-center gap-1.5 border-b-4 transition-colors shrink-0 ${
              activeTab === "wardrobe"
                ? "border-orange-500 text-orange-600"
                : "border-transparent text-stone-400 hover:text-stone-600"
            }`}
          >
            <Shirt size={15} /> {t("tabWardrobe")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("focus")}
            className={`pb-2.5 px-1 font-bold text-sm flex items-center gap-1.5 border-b-4 transition-colors shrink-0 ${
              activeTab === "focus"
                ? "border-orange-500 text-orange-600"
                : "border-transparent text-stone-400 hover:text-stone-600"
            }`}
          >
            <Sparkles size={15} /> {t("tabFocus")}
          </button>
          <button
            type="button"
            onClick={() => {
              stopSoundPreview();
              setActiveTab("habits");
            }}
            className={`pb-2.5 px-1 font-bold text-sm flex items-center gap-1.5 border-b-4 transition-colors shrink-0 ${
              activeTab === "habits"
                ? "border-orange-500 text-orange-600"
                : "border-transparent text-stone-400 hover:text-stone-600"
            }`}
          >
            <Award size={15} /> {t("tabHabits")}
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1 bg-[#fdfaf6]">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
              {error}
            </div>
          )}

          {activeTab === "wardrobe" && (
            <WardrobeTab
              characterId={characterId}
              worn={worn}
              coins={coins}
              unlockedItems={unlockedItems}
              onBuyOptimistic={onBuyWearablesOptimistic}
              onWearOptimistic={onWearOptimistic}
              onRollback={onWardrobeRollback}
            />
          )}

          {activeTab === "focus" && (
            <div className="space-y-6">
              {/* Focus Token Hint */}
              <div className="rounded-2xl bg-orange-50/80 border border-orange-200/70 px-3.5 py-2.5 text-[11px] font-semibold text-orange-900/90 flex items-center gap-2">
                <span className="text-base">🎯</span>
                <span>{t("focusHint")}</span>
              </div>

              {/* Section 1: Pomodoro Themes */}
              <div>
                <h3 className="text-xs font-black text-[#8b7355] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  🎨 {t("pomodoroThemesTitle")}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {SHOP_POMODORO_THEMES.map((theme) => {
                    const shopKey = pomodoroThemeShopKey(theme.id);
                    const isOwned = unlockedItems.includes(shopKey);
                    const canAfford = focusTokens >= theme.price;
                    const isApplied = appliedThemeId === theme.id;

                    return (
                      <div
                        key={theme.id}
                        className={`bg-white rounded-2xl border-2 p-3 flex flex-col justify-between shadow-sm transition-all ${
                          isOwned ? "border-emerald-300" : "border-[#ebdcc5]"
                        }`}
                      >
                        {/* Live Mini-Preview of the Pomodoro theme */}
                        <div
                          className={`rounded-xl border-2 p-2.5 mb-2.5 flex items-center justify-between ${theme.cardBg} ${theme.cardBorder}`}
                        >
                          <div className="flex items-center gap-2">
                            <svg width="32" height="32" viewBox="0 0 36 36" className="-rotate-90 shrink-0">
                              <circle
                                cx="18"
                                cy="18"
                                r="14"
                                fill="none"
                                stroke={theme.ringTrack}
                                strokeWidth="4"
                              />
                              <circle
                                cx="18"
                                cy="18"
                                r="14"
                                fill="none"
                                stroke={theme.ringFocus}
                                strokeWidth="4"
                                strokeLinecap="round"
                                strokeDasharray="88"
                                strokeDashoffset="24"
                              />
                            </svg>
                            <span className={`text-xs font-black tabular-nums ${theme.textPrimary}`}>
                              25:00
                            </span>
                          </div>
                          <span
                            className={`text-[9px] font-black px-2 py-0.5 rounded-full ${theme.accentBg} ${theme.accentText}`}
                          >
                            ▶
                          </span>
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatch }}
                            />
                            <h4 className="font-bold text-[#5c4033] text-xs leading-tight">
                              {theme.name}
                            </h4>
                          </div>
                          <p className="text-[10px] text-[#8b7355] mt-1 leading-snug">
                            {tFocus(`themes.${theme.id}.description`)}
                          </p>
                        </div>

                        <div className="mt-3">
                          {isOwned ? (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyPomodoroTheme?.(theme.id);
                                setAppliedThemeId(theme.id);
                              }}
                              className={`w-full py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-colors ${
                                isApplied
                                  ? "bg-emerald-500 text-white"
                                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              }`}
                            >
                              <CheckCircle size={12} />
                              {isApplied ? t("applied") : t("applyTheme")}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBuyFocusUnlock(shopKey, theme.price)}
                              disabled={!canAfford || pendingId === shopKey}
                              className={`w-full py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-colors ${
                                canAfford
                                  ? "bg-orange-100 text-orange-800 hover:bg-orange-200"
                                  : "bg-stone-100 text-stone-400 cursor-not-allowed"
                              }`}
                            >
                              <span>🎯</span>
                              <span>{theme.price}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Ambient Sound Packs */}
              <div>
                <h3 className="text-xs font-black text-[#8b7355] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  🎧 {t("ambientSoundsTitle")}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {SHOP_AMBIENT_CHANNELS.map((ch) => {
                    const shopKey = ambientSoundShopKey(ch.id);
                    const isOwned = unlockedItems.includes(shopKey);
                    const canAfford = focusTokens >= ch.price;
                    const isPreviewing = previewingSound === ch.id;

                    return (
                      <div
                        key={ch.id}
                        className={`bg-white rounded-2xl border-2 p-3 flex flex-col justify-between shadow-sm transition-all ${
                          isOwned ? "border-emerald-300" : "border-[#ebdcc5]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="text-2xl select-none shrink-0">{ch.emoji}</span>
                            <div className="min-w-0">
                              <h4 className="font-bold text-[#5c4033] text-xs leading-tight">
                                {tFocus(`ambient.${ch.id}.label`)}
                              </h4>
                              <p className="text-[10px] text-[#8b7355] mt-0.5 leading-snug">
                                {tFocus(`ambient.${ch.id}.description`)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleSoundPreview(ch.id)}
                            className={`px-2 py-1.5 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1 transition-colors shrink-0 ${
                              isPreviewing
                                ? "bg-indigo-500 text-white"
                                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                            }`}
                            title={isPreviewing ? t("stopPreview") : t("previewSound")}
                          >
                            {isPreviewing ? <Square size={10} /> : <Volume2 size={11} />}
                            <span>{isPreviewing ? t("stopPreview") : t("previewSound")}</span>
                          </button>

                          {isOwned ? (
                            <div className="flex-1 text-center py-1.5 bg-emerald-50 text-emerald-700 rounded-xl text-[10px] font-black flex items-center justify-center gap-1">
                              <CheckCircle size={11} /> {t("ownedShort")}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBuyFocusUnlock(shopKey, ch.price)}
                              disabled={!canAfford || pendingId === shopKey}
                              className={`flex-1 py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-colors ${
                                canAfford
                                  ? "bg-orange-100 text-orange-800 hover:bg-orange-200"
                                  : "bg-stone-100 text-stone-400 cursor-not-allowed"
                              }`}
                            >
                              <span>🎯</span>
                              <span>{ch.price}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "habits" && (
            <div className="space-y-6">
              {/* Section 1: Streak Freeze */}
              <div>
                <h3 className="text-xs font-black text-[#8b7355] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Snowflake size={14} className="text-sky-500" /> {t("freezeSectionTitle")}
                </h3>
                <div className="bg-gradient-to-r from-sky-50 to-white rounded-2xl border-2 border-sky-200 p-4 flex items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-sky-100 flex items-center justify-center text-2xl shrink-0">
                      ❄️
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-black text-[#5c4033] text-sm">
                          {t("freezeItemName")}
                        </h4>
                        <span className="text-[10px] font-black bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full">
                          {t("freezeOwned", { count: streakFreezes })}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8b7355] mt-1 leading-snug">
                        {t("freezeItemDesc")}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleBuyFreeze}
                    disabled={coins < STREAK_FREEZE_COST || pendingId === "streak_freeze"}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 shrink-0 transition-colors ${
                      coins >= STREAK_FREEZE_COST
                        ? "bg-sky-500 text-white hover:bg-sky-600 shadow-sm"
                        : "bg-stone-100 text-stone-400 cursor-not-allowed"
                    }`}
                  >
                    <Image
                      src="/assets/ui/icon_coin.png"
                      alt=""
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 object-contain"
                    />
                    <span>{STREAK_FREEZE_COST}</span>
                  </button>
                </div>
              </div>

              {/* Section 2: Streak Milestone Badges */}
              <div>
                <h3 className="text-xs font-black text-[#8b7355] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  🎖️ {t("badgesTitle")}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {BADGES.map((badge) => {
                    const isOwned = ownedBadgeKeys.includes(badge.key);
                    const isEligible = currentStreak >= badge.requiredStreak;
                    const canAfford = coins >= badge.price;
                    return (
                      <div
                        key={badge.key}
                        className={`bg-white rounded-2xl border-2 p-3 flex flex-col justify-between shadow-sm transition-colors ${
                          isOwned
                            ? "border-emerald-300"
                            : isEligible
                            ? "border-orange-400 ring-2 ring-orange-200"
                            : "border-[#ebdcc5] opacity-75"
                        }`}
                      >
                        <div className="flex gap-2.5 items-start">
                          <span className="text-3xl select-none pt-0.5 w-11 h-11 flex items-center justify-center shrink-0">
                            {badge.emoji}
                          </span>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-[#5c4033] text-xs leading-tight">
                              {t(`badge_${badge.key}_name`)}
                            </h4>
                            <p className="text-[10px] text-[#8b7355] mt-0.5 leading-snug">
                              {isEligible
                                ? t(`badge_${badge.key}_desc`)
                                : t("badgeLocked", { days: badge.requiredStreak })}
                            </p>
                            {isEligible && !isOwned && (
                              <span className="inline-block mt-1 text-[9px] bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded-full font-bold">
                                ✨ {t("badgeNewHint")}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="mt-3">
                          {isOwned ? (
                            <div className="w-full text-center py-1.5 bg-emerald-50 text-emerald-600 rounded-xl text-[10px] font-black flex items-center justify-center gap-1">
                              <CheckCircle size={11} /> {t("ownedShort")}
                            </div>
                          ) : isEligible ? (
                            <button
                              type="button"
                              onClick={() => handleBuyBadge(badge.key, badge.price)}
                              disabled={!canAfford || pendingId === badge.key}
                              className={`w-full py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-colors ${
                                canAfford
                                  ? "bg-orange-100 text-orange-700 hover:bg-orange-200"
                                  : "bg-stone-100 text-stone-400 cursor-not-allowed"
                              }`}
                            >
                              <Image
                                src="/assets/ui/icon_coin.png"
                                alt=""
                                width={12}
                                height={12}
                                className="h-3 w-3 object-contain"
                              />
                              {badge.price}
                            </button>
                          ) : (
                            <div className="w-full text-center py-1.5 bg-stone-100 text-stone-400 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1">
                              <Lock size={10} /> {badge.requiredStreak} {t("days")}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
