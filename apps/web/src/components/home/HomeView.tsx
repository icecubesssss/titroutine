"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { DuoButton } from "@/components/ui/DuoButton";
import { HabitModal } from "@/components/home/HabitModal";
import { SettingsModal } from "@/components/home/SettingsModal";
import { TimerModal } from "@/components/home/TimerModal";
import { ShopModal } from "@/components/home/ShopModal";
import { CelebrationModal } from "@/components/home/CelebrationModal";
import { BottomNav } from "@/components/home/BottomNav";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import { HabitsPanel } from "@/components/home/HabitsPanel";
import type { ActiveOverlay } from "@/components/home/overlayTypes";
import { useAutoHideToolbars } from "@/components/home/hooks/useAutoHideToolbars";
import { useCaptureTimezone } from "@/components/home/hooks/useCaptureTimezone";
import { useSound } from "@/hooks/useSound";
import {
  toggleHabitAction,
  failHabitAction,
  claimDailyCheckinAction,
  incrementCounterHabitAction,
  setVacationModeAction,
  moveBadgeAction,
  setBadgeVisibilityAction,
  acknowledgeBadgeMilestoneAction,
  buyFreezeAction,
  acknowledgeWhatsNewAction,
  updateUserPreferencesAction,
  updateTaskStatusAction,
} from "@/app/[locale]/actions";
import type { DashboardData, HabitWithLog, UserPreferences } from "@/lib/types";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { wearShopKey, wornFrom, type Worn } from "@/lib/wardrobe";
import { hasSheet } from "@/lib/characters";
import { usePandaAction } from "@/components/home/hooks/usePandaAction";
import { MinimalCozyRoom } from "@/components/room/MinimalCozyRoom";
import { NeighborVisitModal } from "@/components/social/NeighborVisitModal";
import { VisitLayer } from "@/components/social/VisitLayer";
import { COOP_KINDS, type CoopKind } from "@/lib/coop";
import { getBadge, eligibleBadgeKeys, nextUncelebratedBadge } from "@/lib/badges";
import { COINS_PER_HABIT, STREAK_FREEZE_COST } from "@/lib/game";
import { RoomBadge } from "@/components/home/RoomBadge";
import { FeedbackChat } from "@/components/feedback/FeedbackChat";
import { WhatsNewModal } from "@/components/home/WhatsNewModal";
import { FloatingPomodoro } from "@/components/focus/FloatingPomodoro";
import type { PomodoroThemeId } from "@/lib/pomodoroThemes";
import { WHATS_NEW_VERSION } from "@/lib/announcements";
import { TodayCard } from "@/components/home/TodayCard";
import { WelcomeBack } from "@/components/home/WelcomeBack";
import { Onboarding } from "@/components/home/Onboarding";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Toaster, showToast } from "@/components/ui/Toaster";
import { GuideCenter, GuideDialog } from "@/components/guide/GuideDialog";
import { markGuidesSeen } from "@/components/guide/GuideButton";
import type { GuideId } from "@/lib/guides";


/** How long a co-op duo animation plays before both companions go back to idle. */
const COOP_ANIMATION_MS = 4000;
// Per-tab "maximized over the pet room" flag. The tasks key predates the habits
// one, so it keeps its original name.
const MAXIMIZED_STORAGE_KEYS = {
  habits: "titroutine:habitsMaximized",
  tasks: "titroutine:taskBoardMaximized",
} as const;
const VIEW_STATE_STORAGE_KEY = "titroutine:lastViewState";

export function HomeView({
  data,
  initialOpen,
  initialTab,
}: {
  data: DashboardData;
  /** `?open=` from other pages' sidebars: shop, settings or neighbor. */
  initialOpen?: string;
  /** `?tab=tasks` from other pages' sidebars. */
  initialTab?: string;
}) {
  const locale = useLocale();
  const router = useRouter();
  const { playTing, playSwoosh } = useSound();

  const { currentAction } = usePandaAction();

  // Server data is the source of truth; mirror it locally for optimistic UI.
  const [habits, setHabits] = useState(data.habits);
  const [coins, setCoins] = useState(data.profile.coins);
  const [focusTokens, setFocusTokens] = useState(data.profile.focusTokens ?? 0);
  const [streakFreezes, setStreakFreezes] = useState(data.profile.streakFreezes ?? 0);
  const [unlockedItems, setUnlockedItems] = useState(data.inventory.unlockedItems ?? []);
  const [worn, setWorn] = useState<Worn>(() => wornFrom(data.inventory.equippedItems));
  const [vacationMode, setVacationMode] = useState(data.profile.vacationMode ?? false);
  const [badges, setBadges] = useState(data.badges);
  const [isPomodoroOpen, setIsPomodoroOpen] = useState(false);
  const [pomodoroTaskId, setPomodoroTaskId] = useState<string | null>(null);
  const [pomodoroThemeOverride, setPomodoroThemeOverride] = useState<PomodoroThemeId | null>(null);

  useEffect(() => {
    setHabits(data.habits);
    setCoins(data.profile.coins);
    setFocusTokens(data.profile.focusTokens ?? 0);
    setStreakFreezes(data.profile.streakFreezes ?? 0);
    setUnlockedItems(data.inventory.unlockedItems ?? []);
    setWorn(wornFrom(data.inventory.equippedItems));
    setVacationMode(data.profile.vacationMode ?? false);
    setBadges(data.badges);
  }, [data]);
  const initialPreferences: UserPreferences = data.profile.preferences || {
    activeTab: "habits",
    calendarView: "week",
    taskView: "kanban",
    claimedFreezeMilestones: []
  };
  const [preferences, setPreferences] = useState<UserPreferences>(initialPreferences);
  const prefsRef = useRef<UserPreferences>(initialPreferences);

  const handlePreferencesUpdate = useCallback((patch: Partial<UserPreferences>, persist = true) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPreferences(next);
    try {
      window.localStorage.setItem(
        VIEW_STATE_STORAGE_KEY,
        JSON.stringify({
          activeTab: next.activeTab,
          calendarView: next.calendarView,
          taskView: next.taskView,
        })
      );
    } catch {}
    if (persist) {
      updateUserPreferencesAction({
        activeTab: next.activeTab,
        calendarView: next.calendarView,
        taskView: next.taskView,
        ...(patch.claimedFreezeMilestones !== undefined
          ? { claimedFreezeMilestones: next.claimedFreezeMilestones }
          : {}),
      });
    }
  }, []);
  const roomCanvasRef = useRef<HTMLDivElement>(null);

  const handleBadgeMove = (key: string, x: number, y: number) => {
    setBadges((prev) => prev.map((b) => (b.key === key ? { ...b, x, y } : b)));
    startTransition(async () => {
      await moveBadgeAction(key, x, y);
    });
  };

  const handleBadgeHide = (key: string) => {
    setBadges((prev) => prev.map((b) => (b.key === key ? { ...b, visible: false } : b)));
    startTransition(async () => {
      await setBadgeVisibilityAction(key, false);
    });
  };

  const hasUnpurchasedBadge = eligibleBadgeKeys(data.profile.currentStreak).some(
    (key) => !badges.some((b) => b.key === key)
  );
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [activeTab, setActiveTab] = useState<"habits" | "tasks">(
    initialPreferences.activeTab ?? "habits"
  );
  const selectTab = useCallback((tab: "habits" | "tasks") => {
    setActiveTab(tab);
    if (tab === "tasks" && prefsRef.current.calendarView === "year") {
      handlePreferencesUpdate({ activeTab: tab, calendarView: "week" });
      return;
    }
    handlePreferencesUpdate({ activeTab: tab });
  }, [handlePreferencesUpdate]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(VIEW_STATE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      const patch: Partial<UserPreferences> = {};
      if (parsed.activeTab === "habits" || parsed.activeTab === "tasks") {
        patch.activeTab = parsed.activeTab;
        setActiveTab(parsed.activeTab);
      }
      if (
        parsed.calendarView === "week" ||
        parsed.calendarView === "month" ||
        parsed.calendarView === "year"
      ) {
        patch.calendarView = parsed.calendarView;
      }
      if (
        parsed.taskView === "kanban" ||
        parsed.taskView === "calendar" ||
        parsed.taskView === "week" ||
        parsed.taskView === "month"
      ) {
        patch.taskView = parsed.taskView;
      }
      if (Object.keys(patch).length > 0) {
        const next = { ...prefsRef.current, ...patch };
        prefsRef.current = next;
        setPreferences(next);
      }
    } catch {}
  }, []);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Drag-to-walk: the companion can be dragged anywhere within the room floor
  // (Study Bunny style). Pure client UI state — resets on reload, never persisted.
  const floorBoundsRef = useRef<HTMLDivElement>(null);
  const companionDragElRef = useRef<HTMLDivElement>(null);
  const [companionOffset, setCompanionOffset] = useState({ x: 0, y: 0 });
  const [companionFacingLeft, setCompanionFacingLeft] = useState(false);
  const companionDrag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffset: { x: number; y: number };
    minDx: number;
    maxDx: number;
    minDy: number;
    maxDy: number;
  } | null>(null);
  // Survives past pointerup (unlike the ref above, which is cleared there) so the
  // click handler that fires right after can tell a drag from a tap.
  const companionWasDragged = useRef(false);

  const handleCompanionPointerDown = (e: React.PointerEvent) => {
    const el = companionDragElRef.current;
    const bounds = floorBoundsRef.current;
    if (!el || !bounds) return;
    const elRect = el.getBoundingClientRect();
    const boundsRect = bounds.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    companionWasDragged.current = false;
    companionDrag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: companionOffset,
      minDx: boundsRect.left - elRect.left,
      maxDx: boundsRect.right - elRect.right,
      minDy: boundsRect.top - elRect.top,
      maxDy: boundsRect.bottom - elRect.bottom,
    };
  };

  const handleCompanionPointerMove = (e: React.PointerEvent) => {
    const drag = companionDrag.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const rawDx = e.clientX - drag.startX;
    const rawDy = e.clientY - drag.startY;
    if (Math.abs(rawDx) > 4 || Math.abs(rawDy) > 4) companionWasDragged.current = true;
    if (Math.abs(rawDx) > 2) setCompanionFacingLeft(rawDx < 0);
    const dx = Math.min(Math.max(rawDx, drag.minDx), drag.maxDx);
    const dy = Math.min(Math.max(rawDy, drag.minDy), drag.maxDy);
    setCompanionOffset({ x: drag.startOffset.x + dx, y: drag.startOffset.y + dy });
  };

  const handleCompanionPointerUp = (e: React.PointerEvent) => {
    const drag = companionDrag.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    companionDrag.current = null;
  };

  const handleCompanionClick = () => {
    // A real drag shouldn't also count as a tap-to-open-shop.
    if (companionWasDragged.current) {
      companionWasDragged.current = false;
      return;
    }
    setIsShopOpen(true);
  };

  // Mobile only: the habits/tasks panel is a full-screen overlay over the room,
  // opened from the room's ☰ menu or the bottom nav. Desktop always shows both
  // side-by-side and ignores this flag entirely.
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);

  // Co-op animation currently playing in the room. Set when a co-op action is
  // sent, cleared on a timer so the companions return to their idle loop.
  const [activeCoop, setActiveCoop] = useState<CoopKind | null>(null);
  const visit = data.activeVisit;
  // Duo sheets are still being drawn. Until one exists, playing it would just
  // swap in the idle fallback and make the partner vanish — so keep both sprites
  // and let the emoji in the speech bubbles carry the moment instead.
  const coopConfig = activeCoop ? COOP_KINDS[activeCoop] : null;
  const coopDuoReady = coopConfig
    ? hasSheet(data.profile.characterId, coopConfig.action)
    : false;

  /**
   * Without a duo sheet, both companions play the co-op's solo action in sync
   * (greeting = both wave). Resolved per character, since one may have the sheet
   * while the other doesn't — whoever is missing it just keeps idling.
   */
  const coopSoloFor = (characterId: string) =>
    !coopDuoReady && coopConfig?.soloAction && hasSheet(characterId, coopConfig.soloAction)
      ? coopConfig.soloAction
      : null;
  const myCoopAction = coopSoloFor(data.profile.characterId);
  const partnerCoopAction = visit ? coopSoloFor(visit.partner.characterId) : null;

  useEffect(() => {
    if (!activeCoop) return;
    const timeoutId = setTimeout(() => setActiveCoop(null), COOP_ANIMATION_MS);
    return () => clearTimeout(timeoutId);
  }, [activeCoop]);

  // A visit that ended elsewhere shouldn't leave a duo animation frozen mid-room.
  useEffect(() => {
    if (!visit) setActiveCoop(null);
  }, [visit]);

  
  // Theme state: default is 'matcha' to highlight the upgraded aesthetic!
  const [theme, setTheme] = useState<"neutral" | "matcha" | "ube">("matcha");
  
  useEffect(() => {
    const saved = window.localStorage.getItem("titroutine:theme") as "neutral" | "matcha" | "ube" | null;
    if (saved) setTheme(saved);
  }, []);

  const handleThemeChange = (newTheme: "neutral" | "matcha" | "ube") => {
    setTheme(newTheme);
    window.localStorage.setItem("titroutine:theme", newTheme);
  };

  // Desktop: each tab (habits / task board) can be maximized over the pet room,
  // independently. Remembered per browser, so switching tabs and back (or
  // reloading) keeps each tab's choice.
  const [maximizedTabs, setMaximizedTabs] = useState<Record<"habits" | "tasks", boolean>>({
    habits: false,
    tasks: false,
  });
  useEffect(() => {
    try {
      setMaximizedTabs({
        habits: window.localStorage.getItem(MAXIMIZED_STORAGE_KEYS.habits) === "1",
        tasks: window.localStorage.getItem(MAXIMIZED_STORAGE_KEYS.tasks) === "1",
      });
    } catch {}
  }, []);
  const togglePanelMaximized = () => {
    const tab = activeTab;
    setMaximizedTabs((prev) => {
      const next = !prev[tab];
      try {
        window.localStorage.setItem(MAXIMIZED_STORAGE_KEYS[tab], next ? "1" : "0");
      } catch {}
      return { ...prev, [tab]: next };
    });
  };
  const isPanelMaximized = maximizedTabs[activeTab];
  // Synchronous guard so a rapid double-tap can't double-award coins/EXP.
  const inFlight = useRef<Set<string>>(new Set());
  // The internally-scrolling habits pane (the shell itself never scrolls).
  const habitsRef = useRef<HTMLElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const [, startTransition] = useTransition();
  const [isNavigating, startNavigation] = useTransition();
  const tHome = useTranslations("Home");

  // Streak-freeze popover in the HUD (buying refreshes via revalidatePath).
  const [isFreezeOpen, setIsFreezeOpen] = useState(false);
  const [freezeError, setFreezeError] = useState<string | null>(null);
  const [isBuyingFreeze, startBuyFreeze] = useTransition();
  const handleBuyFreeze = () => {
    setFreezeError(null);
    if (data.profile.coins < STREAK_FREEZE_COST) {
      setFreezeError(tHome("freezeNotEnough"));
      return;
    }
    startBuyFreeze(async () => {
      const res = await buyFreezeAction();
      if (res?.error) setFreezeError(res.error === "not_enough_coins" ? tHome("freezeNotEnough") : res.error);
    });
  };

  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>(null);

  const isAddOpen = activeOverlay === "add_habit";
  const setIsAddOpen = (val: boolean) => setActiveOverlay(val ? "add_habit" : null);

  const [editingHabit, _setEditingHabit] = useState<HabitWithLog | null>(null);
  const setEditingHabit = (val: HabitWithLog | null) => {
    _setEditingHabit(val);
    setActiveOverlay(val ? "edit_habit" : null);
  };

  const [timerHabit, _setTimerHabit] = useState<HabitWithLog | null>(null);
  const setTimerHabit = (val: HabitWithLog | null) => {
    _setTimerHabit(val);
    setActiveOverlay(val ? "timer" : null);
  };

  const isSettingsOpen = activeOverlay === "settings";
  const setIsSettingsOpen = (val: boolean) => setActiveOverlay(val ? "settings" : null);

  const isShopOpen = activeOverlay === "shop";
  const setIsShopOpen = (val: boolean) => setActiveOverlay(val ? "shop" : null);

  const isNeighborVisitOpen = activeOverlay === "neighbor";
  const setIsNeighborVisitOpen = (val: boolean) => setActiveOverlay(val ? "neighbor" : null);

  const [openGuide, setOpenGuide] = useState<GuideId | "center" | null>(null);
  // A "don't do this" habit about to be recorded as slipped (resets the streak).
  const [slipHabit, setSlipHabit] = useState<HabitWithLog | null>(null);

  // Other pages link here with ?open=… / ?tab=…: act on it once, then clean the
  // URL so a reload does not reopen it.
  useEffect(() => {
    if (initialOpen === "shop" || initialOpen === "settings" || initialOpen === "neighbor") {
      setActiveOverlay(initialOpen);
    }
    if (initialTab === "tasks") {
      selectTab("tasks");
      setIsMobilePanelOpen(true);
    }
    if (initialOpen || initialTab) window.history.replaceState(null, "", window.location.pathname);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  // Brand-new account: never checked in and nothing created yet. Kept in state
  // because creating the first habit refreshes `data` halfway through.
  const [isOnboarding, setIsOnboarding] = useState(
    () => data.profile.lastCheckinDate === null && data.profile.currentStreak === 0 && data.habits.length === 0
  );

  // First visit of the day: ask about yesterday before anything else. Later in the
  // day the ❄️ popover opens it again for the repair alone.
  const [welcomeBack, setWelcomeBack] = useState<"review" | "repair" | null>(() =>
    !isOnboarding &&
    data.isToday &&
    data.profile.lastCheckinDate !== data.today &&
    (data.yesterdayOpen.length > 0 || data.streakRepair !== null)
      ? "review"
      : null
  );

  const [celebration, setCelebration] = useState<{
    isOpen: boolean;
    type: "streak" | "checkin" | "badge";
    streakCount?: number;
    coinsAwarded?: number;
    badgeEmoji?: string;
    badgeDays?: number;
  }>({ isOpen: false, type: "streak" });




  const showToolbars = useAutoHideToolbars(habitsRef, mobileScrollRef);

  // Auto-trigger daily checkin popup
  useEffect(() => {
    if (!isOnboarding && !welcomeBack && data.profile.lastCheckinDate !== data.today) {
      setCelebration({
        isOpen: true,
        type: "checkin",
        coinsAwarded: 15,
      });
    }
  }, [data.profile.lastCheckinDate, data.today, isOnboarding, welcomeBack]);

  // Auto-trigger the "you unlocked a badge!" popup once per newly-reached milestone.
  useEffect(() => {
    const badge = nextUncelebratedBadge(data.profile.currentStreak, data.profile.badgeMilestoneSeen);
    if (badge) {
      setCelebration({
        isOpen: true,
        type: "badge",
        badgeEmoji: badge.emoji,
        badgeDays: badge.requiredStreak,
      });
    }
  }, [data.profile.currentStreak, data.profile.badgeMilestoneSeen]);

  // One-time "what's new" popup. Waits for the check-in/badge celebration so the
  // two never stack; hidden locally right away, persisted server-side.
  const [whatsNewDismissed, setWhatsNewDismissed] = useState(false);
  // (The check-in popup opens in an effect after first paint, hence the date check.)
  const showWhatsNew =
    !whatsNewDismissed &&
    data.profile.whatsNewSeen !== WHATS_NEW_VERSION &&
    data.profile.lastCheckinDate === data.today &&
    !welcomeBack &&
    !celebration.isOpen;
  const handleCloseWhatsNew = () => {
    setWhatsNewDismissed(true);
    startTransition(async () => {
      await acknowledgeWhatsNewAction(WHATS_NEW_VERSION);
    });
  };

  const handleFinishOnboarding = () => {
    // The tour covered these, and "what's new" means nothing on day one.
    markGuidesSeen(["home", "habits"]);
    handleCloseWhatsNew();
    setIsOnboarding(false);
    router.refresh();
  };

  // Guides may open by themselves only once every other popup is out of the way.
  const canAutoGuide =
    !isOnboarding &&
    !welcomeBack &&
    !celebration.isOpen &&
    !showWhatsNew &&
    data.profile.lastCheckinDate === data.today &&
    activeOverlay === null;

  // Capture the user's real timezone once so streaks roll over on their local day.
  useCaptureTimezone(data.profile.timezone, () => router.refresh());

  const completedCount = habits.filter((h) => h.isCompleted).length;
  const totalCount = habits.length;

  useEffect(() => {
    if (totalCount > 0 && completedCount === totalCount) {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.4 },
        colors: ["#FF3B30", "#FF9500", "#FFCC00", "#4CD964", "#5AC8FA", "#007AFF"],
      });
    }
  }, [completedCount, totalCount]);

  const releaseHabit = (actionKey: string) => {
    inFlight.current.delete(actionKey);
    setPendingIds((prev) => {
      const next = new Set(prev);
      next.delete(actionKey);
      return next;
    });
  };

  const patchHabit = (id: string, patch: Partial<HabitWithLog>) =>
    setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  /** Confirmation with an undo, instead of a popup to dismiss after every tick. */
  const toastCompleted = (habit: HabitWithLog, paysCoins: boolean) =>
    showToast({
      message: tHome(paysCoins ? "toastDoneCoins" : "toastDone", { title: habit.title, count: COINS_PER_HABIT }),
      action: { label: tHome("undo"), onClick: () => commitToggle({ ...habit, isCompleted: true }) },
    });

  const commitToggle = (habit: HabitWithLog, value?: number) => {
    const targetDate = data.currentDate;
    const actionKey = `${habit.id}:${targetDate}`;
    if (inFlight.current.has(actionKey)) return; // ignore re-entrant taps
    inFlight.current.add(actionKey);
    setPendingIds((prev) => new Set(prev).add(actionKey));

    const willComplete = !habit.isCompleted;
    const isNegative = habit.type === "negative";
    const paysCoins = targetDate === data.today;
    const delta = paysCoins ? (willComplete ? 1 : -1) * (isNegative ? -1 : 1) * COINS_PER_HABIT : 0;

    // Optimistic update.
    patchHabit(habit.id, { isCompleted: willComplete, value: value ?? null });
    setCoins((c) => Math.max(0, c + delta));
    if (willComplete && !isNegative) playTing();

    startTransition(async () => {
      try {
        const res = await toggleHabitAction({ habitId: habit.id, value, date: targetDate });
        if (res?.error) throw new Error(res.error);
        if (willComplete && !isNegative) toastCompleted(habit, paysCoins);
      } catch {
        patchHabit(habit.id, { isCompleted: habit.isCompleted, value: habit.value });
        setCoins((c) => Math.max(0, c - delta));
        showToast({ message: tHome("saveFailed"), tone: "error" });
      } finally {
        releaseHabit(actionKey);
        router.refresh();
      }
    });
  };

  // Mark/unmark the habit as failed for the viewed day. No economy effect, so
  // the optimistic update is just the flag; rolled back if the server refuses.
  const commitFail = (habit: HabitWithLog) => {
    const targetDate = data.currentDate;
    const actionKey = `${habit.id}:${targetDate}`;
    if (inFlight.current.has(actionKey)) return;
    inFlight.current.add(actionKey);
    setPendingIds((prev) => new Set(prev).add(actionKey));

    const willFail = !habit.isFailed;
    patchHabit(habit.id, { isFailed: willFail });
    playSwoosh();

    startTransition(async () => {
      try {
        const res = await failHabitAction({ habitId: habit.id, date: targetDate });
        if (res?.error) throw new Error(res.error);
        if (willFail) {
          showToast({
            message: tHome("toastFailed", { title: habit.title }),
            action: { label: tHome("undo"), onClick: () => commitFail({ ...habit, isFailed: true }) },
          });
        }
      } catch {
        patchHabit(habit.id, { isFailed: !willFail });
        showToast({ message: tHome("saveFailed"), tone: "error" });
      } finally {
        releaseHabit(actionKey);
        router.refresh();
      }
    });
  };

  const handleIncrementCounter = (habit: HabitWithLog, amount: number) => {
    const targetDate = data.currentDate;
    const actionKey = `${habit.id}:${targetDate}`;
    if (inFlight.current.has(actionKey)) return;
    const currentVal = habit.value || 0;
    const target = habit.config.target_count || 1;
    const nextVal = currentVal + amount;
    if (nextVal < 0) return;

    const completes = nextVal >= target;
    inFlight.current.add(actionKey);
    setPendingIds((prev) => new Set(prev).add(actionKey));
    patchHabit(habit.id, { value: nextVal, isCompleted: completes });
    if (completes) playTing();
    else playSwoosh();

    startTransition(async () => {
      try {
        const res = await incrementCounterHabitAction({
          habitId: habit.id,
          incrementAmount: amount,
          targetCount: target,
          date: targetDate,
        });
        if (res?.error) throw new Error(res.error);
        if (completes) toastCompleted(habit, targetDate === data.today);
      } catch {
        patchHabit(habit.id, { value: habit.value, isCompleted: habit.isCompleted });
        showToast({ message: tHome("saveFailed"), tone: "error" });
      } finally {
        releaseHabit(actionKey);
        router.refresh();
      }
    });
  };

  const handleCloseCelebration = () => {
    const isCheckin = celebration.type === "checkin";
    const isBadge = celebration.type === "badge";
    setCelebration((prev) => ({ ...prev, isOpen: false }));
    if (isCheckin) {
      setCoins((c) => c + 15);
      startTransition(async () => {
        await claimDailyCheckinAction();
        router.refresh();
      });
    } else if (isBadge) {
      startTransition(async () => {
        await acknowledgeBadgeMilestoneAction();
        router.refresh();
      });
    }
  };

  const handleDoIt = (habit: HabitWithLog) => {
    // Timer habits open the focus countdown on both mobile and desktop.
    if (habit.type === "timer") {
      playSwoosh();
      setTimerHabit(habit);
      return;
    }
    // Only today's slip costs coins and the streak; past days are just a record.
    if (habit.type === "negative" && data.isToday) {
      setSlipHabit(habit);
      return;
    }
    commitToggle(habit);
  };

  // Bật/tắt chế độ đi nghỉ — optimistic, rollback khi server lỗi.
  const handleVacationToggle = (enabled: boolean) => {
    playTing();
    setVacationMode(enabled);
    startTransition(async () => {
      try {
        const res = await setVacationModeAction(enabled);
        if (res?.error) setVacationMode(!enabled);
      } catch {
        setVacationMode(!enabled);
      }
      router.refresh();
    });
  };

  const isEvolved = data.profile.petStage >= 1;
  const pendingHabitIds = new Set(
    Array.from(pendingIds)
      .filter((k) => k.endsWith(`:${data.currentDate}`))
      .map((k) => k.split(":")[0])
  );

  return (
    // App-shell: the shell is exactly one viewport tall (h-dvh) and never grows —
    // the habits section scrolls internally, so the bottom nav + FAB stay on
    // screen no matter how long the habit list gets.
    <main className={`flex h-dvh w-full max-w-md md:max-w-none flex-col md:flex-row bg-earth-bg text-earth-text shadow-xl md:shadow-none overflow-hidden relative theme-${theme}`}>
      <style>{`
        @keyframes floatDiorama {
          0% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
          100% { transform: translateY(0px); }
        }
        @keyframes scaleShadow {
          0% { transform: scale(1); opacity: 0.22; }
          50% { transform: scale(0.88); opacity: 0.12; }
          100% { transform: scale(1); opacity: 0.22; }
        }
        .float-diorama {
          animation: floatDiorama 4.5s infinite ease-in-out;
        }
        .scale-shadow {
          animation: scaleShadow 4.5s infinite ease-in-out;
        }
      `}</style>
      {/* Desktop Sidebar (Notion-style) */}
      <DesktopSidebar
        activeTab={activeTab}
        onHome={() => { playSwoosh(); selectTab("habits"); }}
        onTasks={() => { playSwoosh(); selectTab("tasks"); }}
        onMeditation={() => { playSwoosh(); router.push(`/${locale}/meditation`); }}
        onSos={() => { playSwoosh(); router.push(`/${locale}/sos`); }}
        onHealth={() => { playSwoosh(); router.push(`/${locale}/health`); }}
        onShop={() => { playSwoosh(); setIsShopOpen(true); }}
        onAnalytics={() => { playSwoosh(); router.push(`/${locale}/analytics`); }}
        onSettings={() => setIsSettingsOpen(true)}
        onNeighbor={() => setIsNeighborVisitOpen(true)}
      />

      {/* Main Workspace split panel. On mobile the room owns the whole screen —
          the habits/tasks panel below becomes a full-screen overlay (see
          isMobilePanelOpen) instead of being stacked underneath it. */}
      <div className="flex-1 flex flex-col md:flex-row min-w-0 h-full overflow-hidden relative">
        <section className={`relative flex-1 flex-col p-0 min-h-[420px] md:min-h-0 h-full overflow-hidden border-b md:border-b-0 md:border-r border-theme-border bg-[#FAF5ED] ${isPanelMaximized ? "flex md:hidden" : "flex"}`}>
          <MinimalCozyRoom bgImageUrl="/assets/user_room_vertical.png">

            {/* Top Bar 1: Happy Meter Progress Bar (Emerald Green Bar) */}
            <div
              role="progressbar"
              aria-label={tHome("affection")}
              aria-valuenow={data.profile.affection}
              aria-valuemin={0}
              aria-valuemax={100}
              title={`${tHome("affection")}: ${data.profile.affection}%`}
              className="w-full bg-stone-200/50 h-2.5 relative overflow-hidden z-30"
            >
              <div
                className="bg-emerald-500 h-full transition-all duration-500 rounded-r-full shadow-xs"
                style={{ width: `${data.profile.affection}%` }}
              />
            </div>

            {/* Invisible bounds badges can be dragged within — nearly the whole room. */}
            <div ref={roomCanvasRef} className="absolute inset-x-2 top-[8%] bottom-[4%] z-0 pointer-events-none" />

            {/* Purchased streak badges hanging in the room. */}
            {badges
              .filter((b) => b.visible)
              .map((b) => {
                const cfg = getBadge(b.key);
                if (!cfg) return null;
                return (
                  <RoomBadge
                    key={b.key}
                    badge={b}
                    emoji={cfg.emoji}
                    title={tHome("badgeHide", { count: cfg.requiredStreak })}
                    boundsRef={roomCanvasRef}
                    onMove={(x, y) => handleBadgeMove(b.key, x, y)}
                    onHide={() => handleBadgeHide(b.key)}
                  />
                );
              })}

            {/* Top Bar 2: Official Study Bunny HUD Bar (Glassmorphism card, clean & no overlapping) */}
            <div className="mx-3 mt-2 z-30 pointer-events-auto flex items-center justify-between px-3.5 py-2 bg-white/85 backdrop-blur-md rounded-2xl border border-white/60 shadow-sm">
              {/* Left Side: Currencies + Streak */}
              <div className="flex items-center gap-2 text-xs font-black text-stone-800">
                <button
                  onClick={() => setIsShopOpen(true)}
                  aria-label={tHome("coinsLabel", { count: coins })}
                  title={tHome("coinsLabel", { count: coins })}
                  className="relative flex items-center gap-1 bg-amber-100/80 px-2.5 py-1 rounded-full border border-amber-200/60 text-amber-900 shadow-xs hover:bg-amber-100 active:scale-95 transition-all"
                >
                  🪙 {coins} <span className="text-[10px] text-amber-600 font-normal">+</span>
                  {hasUnpurchasedBadge && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-white animate-pulse" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenGuide("streak")}
                  aria-label={tHome("streakLabel", { count: data.profile.currentStreak })}
                  title={tHome("streakLabel", { count: data.profile.currentStreak })}
                  className="flex items-center gap-1 bg-red-100/80 px-2.5 py-1 rounded-full border border-red-200/60 text-red-900 shadow-xs hover:bg-red-100 active:scale-95 transition-all"
                >
                  🔥 {data.profile.currentStreak}
                </button>
                <div className="relative">
                  <button
                    onClick={() => { setFreezeError(null); setIsFreezeOpen((v) => !v); }}
                    title={tHome("freezeTitle")}
                    className={`relative flex items-center gap-1 bg-sky-100/80 px-2.5 py-1 rounded-full border border-sky-200/60 text-sky-900 shadow-xs hover:bg-sky-100 active:scale-95 transition-all ${
                      data.profile.streakFreezesPending > 0 ? "ring-2 ring-sky-400" : ""
                    }`}
                  >
                    ❄️ {streakFreezes}
                  </button>
                  {isFreezeOpen && (
                    <div className="absolute left-0 top-full mt-2 z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-sky-200 bg-white/95 backdrop-blur-md p-3 shadow-lg text-left font-normal">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-sky-900">❄️ {tHome("freezeTitle")}</span>
                        <button
                          onClick={() => setIsFreezeOpen(false)}
                          aria-label={tHome("freezeClose")}
                          className="text-stone-400 hover:text-stone-600 text-sm leading-none"
                        >
                          ✕
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-600 leading-snug">
                        {tHome("freezeTooltip", { price: STREAK_FREEZE_COST })}
                      </p>
                      <p className="mt-2 text-xs font-bold text-stone-800">
                        {tHome("freezeOwned", { count: streakFreezes })}
                      </p>
                      {data.profile.streakFreezesPending > 0 && (
                        <p className="mt-1 text-[11px] font-semibold text-sky-700 leading-snug">
                          {tHome("freezePending", { count: data.profile.streakFreezesPending })}
                        </p>
                      )}
                      {data.streakRepair && (
                        <button
                          type="button"
                          onClick={() => { setIsFreezeOpen(false); setWelcomeBack("repair"); }}
                          className="mt-2 min-h-11 w-full rounded-xl bg-orange-100 px-3 text-xs font-bold text-orange-900 hover:bg-orange-200"
                        >
                          🔥 {tHome("repairOpen", { count: data.streakRepair.streak })}
                        </button>
                      )}
                      {freezeError && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600">{freezeError}</p>
                      )}
                      <button
                        onClick={handleBuyFreeze}
                        disabled={isBuyingFreeze}
                        className="mt-2 w-full rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold py-2 disabled:opacity-50 transition-colors"
                      >
                        {tHome("buyFreeze")} · 🪙 {STREAK_FREEZE_COST}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Center: Companion Name (user-renameable, see Settings) */}
              <div className="text-sm font-black text-amber-950 tracking-wide">
                {data.profile.characterName}
              </div>

              {/* Right Side: Menu Button (≡) */}
              <button
                onClick={() => { playSwoosh(); setIsMenuOpen(!isMenuOpen); }}
                aria-label={tHome(isMenuOpen ? "freezeClose" : "menu")}
                aria-expanded={isMenuOpen}
                className="w-11 h-11 rounded-full bg-white border border-stone-200 shadow-xs flex items-center justify-center text-stone-800 font-bold hover:bg-stone-100 active:scale-95 transition-all"
              >
                {isMenuOpen ? "✕" : "☰"}
              </button>
            </div>

            <TodayCard
              habits={habits}
              isToday={data.isToday}
              pendingIds={pendingHabitIds}
              onOpen={() => { playSwoosh(); selectTab("habits"); setIsMobilePanelOpen(true); }}
              onAdd={() => setIsAddOpen(true)}
              onDoIt={handleDoIt}
              onIncrement={handleIncrementCounter}
            />

            {/* Official Study Bunny Dropdown Icon Stack (When Menu (≡) is Tapped) */}
            {isMenuOpen && (
              <div className="absolute top-16 right-4 z-40 flex max-h-[calc(100dvh-10rem)] flex-col items-end gap-2 overflow-y-auto p-1 animate-in fade-in slide-in-from-top-4 duration-200 pointer-events-auto">
                {(
                  [
                    { key: "habits", emoji: "🌱", bg: "bg-lime-100", run: () => { selectTab("habits"); setIsMobilePanelOpen(true); } },
                    { key: "tasks", emoji: "📋", bg: "bg-emerald-100", run: () => { selectTab("tasks"); setIsMobilePanelOpen(true); } },
                    { key: "shop", emoji: "🛒", bg: "bg-amber-100", run: () => setIsShopOpen(true) },
                    { key: "analytics", emoji: "📊", bg: "bg-blue-100", run: () => router.push(`/${locale}/analytics`) },
                    { key: "meditation", emoji: "🪷", bg: "bg-teal-100", run: () => router.push(`/${locale}/meditation`) },
                    { key: "health", emoji: "⚖️", bg: "bg-emerald-100", run: () => router.push(`/${locale}/health`) },
                    { key: "sos", emoji: "🛟", bg: "bg-rose-100", run: () => router.push(`/${locale}/sos`) },
                    { key: "chibi", emoji: "🪄", bg: "bg-violet-100", run: () => router.push(`/${locale}/chibi`) },
                    { key: "neighbor", emoji: "🏡", bg: "bg-orange-100", run: () => setIsNeighborVisitOpen(true) },
                    { key: "settings", emoji: "⚙️", bg: "bg-stone-100", run: () => setIsSettingsOpen(true) },
                    { key: "guides", emoji: "❔", bg: "bg-sky-100", run: () => setOpenGuide("center") },
                  ] as const
                ).map(({ key, emoji, bg, run }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setIsMenuOpen(false); run(); }}
                    className="flex min-h-11 shrink-0 items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-stone-200 shadow-md text-xs font-bold text-stone-700 hover:bg-amber-50 active:scale-95 transition-all"
                  >
                    <span>{tHome(key)}</span>
                    <span aria-hidden className={`relative w-7 h-7 rounded-full ${bg} flex items-center justify-center text-sm`}>
                      {emoji}
                      {key === "shop" && hasUnpurchasedBadge && (
                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-white animate-pulse" />
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Center Area: Focus Timer Ring (Overlay when Timer Active) */}
            <div className="w-full flex-1 relative flex flex-col items-center justify-center">
              {timerHabit && (
                <div className="absolute top-4 z-20 flex flex-col items-center animate-fade-in">
                  <div className="w-28 h-28 rounded-full border-4 border-emerald-400 bg-white/95 backdrop-blur-md flex items-center justify-center shadow-lg">
                    <span className="text-2xl font-black text-emerald-800 font-mono">
                      {Math.floor((timerHabit.config.target_time ?? 900) / 60)}:00
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Invisible walkable region the companion can be dragged within — spans
                most of the floor, clear of the top HUD and the very bottom edge. */}
            <div ref={floorBoundsRef} className="absolute inset-x-3 top-[26%] bottom-[8%] z-0 pointer-events-none" />

            {/* Floor Space: Panda Girl Standing / Sitting ON THE FULL ROOM FLOOR CARPET */}
            <div className="absolute bottom-[16%] left-1/2 -translate-x-1/2 z-20 flex items-end justify-center gap-1 pointer-events-auto">
              {activeCoop && coopDuoReady ? (
                /* Co-op in progress: one duo sheet draws BOTH companions together. */
                <div className="relative flex flex-col items-center">
                  <div className="mb-1 px-3 py-0.5 bg-white/95 backdrop-blur-md rounded-full text-[10px] font-bold text-amber-900 shadow-xs border border-amber-200/80">
                    {COOP_KINDS[activeCoop].emoji} {data.profile.characterName}
                  </div>
                  <CharacterCompanion
                    characterId={data.profile.characterId}
                    action={COOP_KINDS[activeCoop].action}
                    worn={worn}
                  />
                </div>
              ) : (
                <>
                  {/* Drag-to-walk: this outer div owns the pointer gesture + offset
                      transform; the inner one keeps its own hover/tap styling so the
                      two transforms never fight each other. */}
                  <div
                    ref={companionDragElRef}
                    onPointerDown={handleCompanionPointerDown}
                    onPointerMove={handleCompanionPointerMove}
                    onPointerUp={handleCompanionPointerUp}
                    onPointerCancel={handleCompanionPointerUp}
                    style={{
                      transform: `translate(${companionOffset.x}px, ${companionOffset.y}px)`,
                      touchAction: "none",
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <div
                      className="relative flex flex-col items-center cursor-pointer group transition-transform hover:scale-105"
                      onClick={handleCompanionClick}
                    >
                      {/* Speech Bubble — shows the co-op emoji while one is playing. */}
                      {(() => {
                        const hasInProgressTask = (data.tasks || []).some((t) => t.status === "in_progress");
                        const isWorking = timerHabit || hasInProgressTask || currentAction === "working";
                        return (
                          <>
                            <div className="mb-1 px-3 py-0.5 bg-white/95 backdrop-blur-md rounded-full text-[10px] font-bold text-amber-900 shadow-xs border border-amber-200/80">
                              {activeCoop
                                ? `${COOP_KINDS[activeCoop].emoji} ${data.profile.characterName}`
                                : isWorking
                                ? `✍️ ${tHome("working")}`
                                : data.profile.characterName}
                            </div>
                            <CharacterCompanion
                              characterId={data.profile.characterId}
                              action={
                                myCoopAction ??
                                (isWorking ? "working" : "idle")
                              }
                              flipX={companionFacingLeft}
                              worn={worn}
                            />
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  {/* The other side of an active visit, standing in the same room. */}
                  {visit && (
                    <div className="relative flex flex-col items-center animate-in fade-in slide-in-from-right-4 duration-500">
                      <div className="mb-1 px-3 py-0.5 bg-white/95 backdrop-blur-md rounded-full text-[10px] font-bold text-sky-900 shadow-xs border border-sky-200/80">
                        {activeCoop
                          ? `${COOP_KINDS[activeCoop].emoji} ${visit.partner.characterName}`
                          : visit.partner.characterName}
                      </div>
                      <CharacterCompanion
                        characterId={visit.partner.characterId}
                        action={partnerCoopAction ?? "idle"}
                        worn={visit.partner.worn}
                        flipX
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Visit banner + co-op dock + unclaimed co-op rewards */}
            <VisitLayer
              visit={visit}
              pendingCoops={data.pendingCoops}
              coopUsedToday={data.coopUsedToday}
              affection={data.profile.affection}
              onCoopPlayed={setActiveCoop}
              onRefresh={() => router.refresh()}
            />
          </MinimalCozyRoom>
        </section>


      {/* Bottom half: Habits / Tasks panel. Desktop keeps it side-by-side with the
          room (md:static, always visible); mobile turns it into a full-screen
          overlay so the room gets the whole screen until this is opened. */}
      <div
        ref={mobileScrollRef}
        className={`${isMobilePanelOpen ? "flex" : "hidden"} md:flex fixed md:static inset-0 md:inset-auto z-40 md:z-auto flex-col overflow-y-auto md:overflow-visible md:flex-1 md:min-w-0 md:h-full bg-earth-bg md:bg-transparent`}
      >
        <button
          type="button"
          onClick={() => setIsMobilePanelOpen(false)}
          className="md:hidden sticky top-0 z-10 flex items-center gap-1.5 px-4 py-3 bg-earth-bg/95 backdrop-blur-md text-xs font-bold text-theme-text/70 active:scale-95 transition-transform"
        >
          <span aria-hidden>←</span>
          <span>{tHome("backToRoom")}</span>
        </button>
        <HabitsPanel
          scrollRef={habitsRef}
          data={data}
          habits={habits}
          activeTab={activeTab}
          isNavigating={isNavigating}
          completedCount={completedCount}
          totalCount={totalCount}
          pendingIds={pendingHabitIds}
          autoGuide={canAutoGuide}
          onAddHabit={() => setIsAddOpen(true)}
          onSelectDate={(dateStr) => startNavigation(() => router.push(`/${locale}?date=${dateStr}`))}
          onToday={() => startNavigation(() => router.push(`/${locale}`))}
          onRefresh={() => router.refresh()}
          onEditHabit={setEditingHabit}
          onToggle={commitToggle}
          onDoIt={handleDoIt}
          onIncrement={handleIncrementCounter}
          onFail={commitFail}
          isMaximized={isPanelMaximized}
          onToggleMaximized={togglePanelMaximized}
          preferences={preferences}
          onUpdatePreferences={handlePreferencesUpdate}
          onSelectTab={selectTab}
          onOpenPomodoro={(task) => {
            setPomodoroTaskId(task.id);
            setIsPomodoroOpen(true);
          }}
        />
      </div>
      </div> {/* Close Main Workspace split panel */}

      {/* Single bottom navigation — keeps the header clean (streak + coins only). */}
      <div className={`md:hidden fixed bottom-0 left-0 right-0 z-50 transition-transform duration-300 ${
        showToolbars ? "translate-y-0" : "translate-y-full"
      }`}>
        <BottomNav
          activeTab={activeTab}
          onHome={() => { playSwoosh(); selectTab("habits"); setIsMobilePanelOpen(false); }}
          onTasks={() => { playSwoosh(); selectTab("tasks"); setIsMobilePanelOpen(true); }}
          onShop={() => { playSwoosh(); setIsShopOpen(true); }}
          onAnalytics={() => { playSwoosh(); router.push(`/${locale}/analytics`); }}
          onSettings={() => setIsSettingsOpen(true)}
        />
      </div>

      {/* Add-habit FAB, floating just above the bottom nav. Mobile: only while the
          panel is open (no point floating over the empty room). Desktop: always,
          same as before. */}
      {activeTab === "habits" && (
        <div className={`${isMobilePanelOpen ? "block" : "hidden"} md:block absolute bottom-24 md:bottom-6 right-6 z-30 transition-all duration-300 ${
          showToolbars ? "translate-y-0 scale-100 opacity-100" : "translate-y-16 scale-0 opacity-0 pointer-events-none"
        }`}>
          <DuoButton
            variant="primary"
            size="lg"
            onClick={() => {
              playSwoosh();
              setIsAddOpen(true);
            }}
            className="rounded-full w-16 h-16 !p-0 text-3xl shadow-lg border-b-8 hover:brightness-110 active:border-b-0 active:translate-y-2"
          >
            +
          </DuoButton>
        </div>
      )}

      {/* Modals */}
      <HabitModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSaved={() => router.refresh()}
      />
      <HabitModal
        isOpen={editingHabit !== null}
        habit={editingHabit}
        onClose={() => setEditingHabit(null)}
        onSaved={() => router.refresh()}
      />
      {timerHabit && (
        <TimerModal
          title={timerHabit.title}
          durationSeconds={timerHabit.config.target_time ?? 15 * 60}
          reward
          defaultFocusMode={timerHabit.config.focus_mode}
          onClose={() => setTimerHabit(null)}
          onComplete={(seconds) => {
            commitToggle(timerHabit, seconds);
            setTimerHabit(null);
          }}
        />
      )}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        report={{
          streak: data.profile.currentStreak,
          coins: data.profile.coins,
          habitsCompleted: completedCount,
          totalHabits: totalCount,
          petStage: isEvolved ? "rabbit" : "egg",
        }}
        email={data.email}
        onOpenGuides={() => {
          setIsSettingsOpen(false);
          setOpenGuide("center");
        }}
        username={data.profile.username}
        currentTheme={theme}
        onThemeChange={handleThemeChange}
        vacationMode={vacationMode}
        onVacationChange={handleVacationToggle}
        characterId={data.profile.characterId}
        characterName={data.profile.characterName}
        hasCustomCharacterName={data.profile.hasCustomCharacterName}
        visitPrivacy={data.profile.visitPrivacy}
        preferences={preferences}
        onPreferencesChange={(updated) => {
          handlePreferencesUpdate(updated, false);
        }}
      />
      
      <ShopModal
        isOpen={isShopOpen}
        onClose={() => setIsShopOpen(false)}
        coins={coins}
        focusTokens={focusTokens}
        streakFreezes={streakFreezes}
        unlockedItems={unlockedItems}
        characterId={data.profile.characterId}
        worn={worn}
        onBuyWearableOptimistic={(item) => {
          setCoins((c) => Math.max(0, c - item.price));
          setUnlockedItems((prev) => [...prev, wearShopKey(item.id)]);
          setWorn((prev) => ({ ...prev, [item.slot]: item.id }));
        }}
        onWearOptimistic={(slot, id) => setWorn((prev) => ({ ...prev, [slot]: id ?? undefined }))}
        onWardrobeRollback={(previous, refund) => {
          setWorn(previous);
          if (!refund) return;
          setCoins((c) => c + refund.price);
          setUnlockedItems((prev) => prev.filter((id) => id !== wearShopKey(refund.id)));
        }}
        currentStreak={data.profile.currentStreak}
        ownedBadgeKeys={badges.map((b) => b.key)}
        onBuyFocusUnlockOptimistic={(shopKey, price) => {
          setFocusTokens((t) => Math.max(0, t - price));
          setUnlockedItems((prev) => (prev.includes(shopKey) ? prev : [...prev, shopKey]));
        }}
        onBuyFocusUnlockRollback={(shopKey, price) => {
          setFocusTokens((t) => t + price);
          setUnlockedItems((prev) => prev.filter((id) => id !== shopKey));
        }}
        onBuyFreezeOptimistic={(price) => {
          setCoins((c) => Math.max(0, c - price));
          setStreakFreezes((f) => f + 1);
        }}
        onBuyFreezeRollback={(price) => {
          setCoins((c) => c + price);
          setStreakFreezes((f) => Math.max(0, f - 1));
        }}
        onBuyBadgeOptimistic={(badgeKey, price) => {
          setCoins((c) => Math.max(0, c - price));
          setBadges((prev) => [...prev, { key: badgeKey, visible: true, x: 50, y: 40 }]);
        }}
        onBuyBadgeRollback={(badgeKey, price) => {
          setCoins((c) => c + price);
          setBadges((prev) => prev.filter((b) => b.key !== badgeKey));
        }}
        onApplyPomodoroTheme={(themeId) => {
          setPomodoroThemeOverride(themeId);
          setIsPomodoroOpen(true);
        }}
      />
      
      <CelebrationModal
        isOpen={celebration.isOpen}
        onClose={handleCloseCelebration}
        type={celebration.type}
        streakCount={data.profile.currentStreak}
        coinsAwarded={celebration.coinsAwarded}
        badgeEmoji={celebration.badgeEmoji}
        badgeDays={celebration.badgeDays}
      />

      <NeighborVisitModal
        isOpen={isNeighborVisitOpen}
        onClose={() => setIsNeighborVisitOpen(false)}
        myFriendCode={data.profile.id}
        myTasks={data.tasks}
        onVisitStarted={() => router.refresh()}
      />

      <WhatsNewModal isOpen={showWhatsNew} onClose={handleCloseWhatsNew} />

      {isOnboarding && (
        <Onboarding
          characterId={data.profile.characterId}
          characterName={data.profile.characterName}
          onFinish={handleFinishOnboarding}
        />
      )}
      {welcomeBack && (
        <WelcomeBack
          startWithRepair={welcomeBack === "repair"}
          habits={data.yesterdayOpen}
          daysAway={data.daysAway}
          repair={data.streakRepair}
          coins={coins}
          characterId={data.profile.characterId}
          onDone={() => {
            setWelcomeBack(null);
            router.refresh();
          }}
        />
      )}
      {openGuide === "center" && <GuideCenter onClose={() => setOpenGuide(null)} />}
      {openGuide && openGuide !== "center" && <GuideDialog id={openGuide} onClose={() => setOpenGuide(null)} />}
      {slipHabit && (
        <ConfirmDialog
          title={tHome("slipTitle", { title: slipHabit.title })}
          body={tHome("slipBody", { coins: COINS_PER_HABIT, streak: data.profile.currentStreak })}
          confirmLabel={tHome("slipConfirm")}
          cancelLabel={tHome("slipCancel")}
          onCancel={() => setSlipHabit(null)}
          onConfirm={() => {
            commitToggle(slipHabit);
            setSlipHabit(null);
          }}
        />
      )}
      <Toaster />

      {/* Floating Pomodoro + Hybrid Audio (YouTube + Ambient Mixer) */}
      {!isPomodoroOpen && (
        <button
          type="button"
          onClick={() => {
            playSwoosh();
            setIsPomodoroOpen(true);
          }}
          className="fixed z-40 bottom-20 left-1/2 -translate-x-1/2 md:translate-x-0 md:bottom-6 md:left-24 flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#fdfaf6]/95 hover:bg-white border-2 border-[#ebdcc5] text-[#5c4033] text-xs font-black shadow-lg active:scale-95 transition-all"
          title={tHome("focusMusic")}
        >
          <span>🍅</span>
          <span>{tHome("focusMusic")}</span>
          {(data.tasks || []).some((t) => t.status === "in_progress") && (
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
          )}
        </button>
      )}
      <FloatingPomodoro
        isOpen={isPomodoroOpen}
        inProgressTasks={(data.tasks || []).filter((t) => t.status === "in_progress")}
        activeTaskId={pomodoroTaskId}
        unlockedItems={unlockedItems}
        externalThemeId={pomodoroThemeOverride}
        onSelectTask={setPomodoroTaskId}
        onCompleteTask={async (taskId) => {
          await updateTaskStatusAction(taskId, "done");
          router.refresh();
        }}
        onOpenShop={() => setIsShopOpen(true)}
        onClose={() => setIsPomodoroOpen(false)}
      />

      {/* Feedback chat with the developer (admins see every thread here). */}
      <FeedbackChat userId={data.profile.id} />
    </main>
  );
}
