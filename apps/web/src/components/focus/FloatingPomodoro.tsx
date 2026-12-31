"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Minimize2,
  Maximize2,
  X,
  Volume2,
  VolumeX,
  Music,
  CloudRain,
  CheckCircle2,
  Headphones,
  Link2,
  Lock,
  BookmarkPlus,
  Repeat,
} from "lucide-react";
import { FocusIntro } from "@/components/focus/FocusIntro";
import { VinylPlayer } from "@/components/focus/VinylPlayer";
import { GuideButton } from "@/components/guide/GuideButton";
import type { Task } from "@/lib/types";
import {
  AMBIENT_CHANNELS,
  AmbientAudioEngine,
  isAmbientChannelUnlocked,
  type AmbientChannelId,
} from "@/lib/ambientAudio";
import {
  DEMO_YOUTUBE_PRESET,
  YOUTUBE_PRESETS,
  buildYouTubeEmbedUrl,
  defaultLabelForSource,
  fetchYouTubeTitle,
  isSameYouTubeSource,
  parseYouTubeInput,
  type ParsedYouTubeSource,
  type SavedYouTubeItem,
} from "@/lib/youtube";
import {
  POMODORO_THEMES,
  getPomodoroTheme,
  isPomodoroThemeUnlocked,
  type PomodoroThemeId,
} from "@/lib/pomodoroThemes";
import { useTranslations } from "next-intl";
import { notifyFocusEnd } from "@/lib/push_client";
import { readFocusSession, saveFocusSession, type FocusMode } from "@/lib/focus_session";

type PomodoroMode = FocusMode;
type AudioTab = "youtube" | "ambient";

const THEME_STORAGE_KEY = "titroutine:pomodoroTheme";
const SAVED_YT_STORAGE_KEY = "titroutine:savedYouTubeLists";
const PREFERRED_YT_STORAGE_KEY = "titroutine:preferredYouTube";

/** Default names from lib/youtube are stored as they are and only translated when shown. */
const DEFAULT_YT_LABEL_KEYS: Record<string, string> = {
  [defaultLabelForSource({ playlistId: "x" })]: "defaultPlaylist",
  [defaultLabelForSource({ videoId: "x" })]: "defaultVideo",
};

interface StoredYouTubeSelection {
  source: ParsedYouTubeSource;
  label: string;
}

function loadSavedYouTubeLists(): SavedYouTubeItem[] {
  try {
    const raw = window.localStorage.getItem(SAVED_YT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedYouTubeItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as SavedYouTubeItem).id === "string" &&
        typeof (item as SavedYouTubeItem).label === "string" &&
        (typeof (item as SavedYouTubeItem).videoId === "string" ||
          typeof (item as SavedYouTubeItem).playlistId === "string")
    );
  } catch {
    return [];
  }
}

function loadPreferredYouTube(): StoredYouTubeSelection {
  const fallback: StoredYouTubeSelection = {
    source: {
      videoId: DEMO_YOUTUBE_PRESET.videoId,
      playlistId: DEMO_YOUTUBE_PRESET.playlistId,
    },
    label: DEMO_YOUTUBE_PRESET.label,
  };
  try {
    const raw = window.localStorage.getItem(PREFERRED_YT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredYouTubeSelection> | null;
    if (
      parsed?.source &&
      (typeof parsed.source.videoId === "string" || typeof parsed.source.playlistId === "string")
    ) {
      return {
        source: {
          videoId: parsed.source.videoId,
          playlistId: parsed.source.playlistId,
        },
        label:
          typeof parsed.label === "string" && parsed.label.trim()
            ? parsed.label
            : defaultLabelForSource(parsed.source),
      };
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}
const DEFAULT_DURATIONS: Record<PomodoroMode, number> = {
  focus: 25 * 60,
  short_break: 5 * 60,
  long_break: 15 * 60,
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export interface FloatingPomodoroProps {
  /** Whether the floating Pomodoro widget is mounted/visible. */
  isOpen: boolean;
  /** Goes up with every request to open it: a minimized timer comes back to full screen. */
  openCount?: number;
  /** Opened by itself: music waits until the user starts the timer or picks a song. */
  isQuiet?: boolean;
  /** All tasks currently in `in_progress` (supports 2+ parallel tasks). */
  inProgressTasks: Task[];
  /** Currently focused task ID (optional — can also run standalone). */
  activeTaskId: string | null;
  /** Unlocked item keys from `inventory.unlocked_items` (themes & ambient packs). */
  unlockedItems?: string[];
  /** Optional external theme selection (e.g. clicking "Apply" in ShopModal). */
  externalThemeId?: PomodoroThemeId | null;
  onSelectTask: (taskId: string | null) => void;
  onCompleteTask?: (taskId: string) => void;
  onOpenShop?: () => void;
  onClose: () => void;
}

const EMPTY_AMBIENT_VOLUMES: Record<AmbientChannelId, number> = {
  rain: 0,
  brown: 0,
  fireplace: 0,
  wind: 0,
  ocean: 0,
  cafe: 0,
  night_forest: 0,
  train: 0,
};

export const FloatingPomodoro: React.FC<FloatingPomodoroProps> = ({
  isOpen,
  openCount = 0,
  isQuiet = false,
  inProgressTasks,
  activeTaskId,
  unlockedItems = [],
  externalThemeId = null,
  onSelectTask,
  onCompleteTask,
  onOpenShop: openShop,
  onClose,
}) => {
  const activeTask = useMemo(
    () => inProgressTasks.find((t) => t.id === activeTaskId) ?? inProgressTasks[0] ?? null,
    [inProgressTasks, activeTaskId]
  );

  const t = useTranslations("Focus");
  const tPush = useTranslations("Push");
  const [isMinimized, setIsMinimized] = useState(false);
  // The shop would open underneath the full screen.
  const onOpenShop = openShop && (() => {
    setIsMinimized(true);
    openShop();
  });
  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [themeId, setThemeId] = useState<PomodoroThemeId>("cozy_cream");
  const [sessionsDone, setSessionsDone] = useState(0);

  // Duration for the current mode (uses task.focusDuration in focus mode when a task is linked)
  const modeDuration = useMemo(() => {
    if (mode === "focus" && activeTask?.focusDuration) {
      return Math.max(1, activeTask.focusDuration) * 60;
    }
    return DEFAULT_DURATIONS[mode];
  }, [mode, activeTask?.focusDuration]);

  const [remaining, setRemaining] = useState(modeDuration);
  const [isRunning, setIsRunning] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const endTimeRef = useRef<number | null>(null);
  const lastTaskIdRef = useRef<string | null>(activeTask?.id ?? null);

  // Hybrid Audio state
  const [audioTab, setAudioTab] = useState<AudioTab>("youtube");
  const [showAudioPanel, setShowAudioPanel] = useState(true);
  const [isAmbientMuted, setIsAmbientMuted] = useState(false);
  const [ambientVolumes, setAmbientVolumes] = useState<Record<AmbientChannelId, number>>({
    ...EMPTY_AMBIENT_VOLUMES,
  });

  // YouTube state (kept mounted even while minimized so playback never drops)
  const [ytSource, setYtSource] = useState<ParsedYouTubeSource | null>(null);
  const [ytLabel, setYtLabel] = useState<string>("");
  const [ytInput, setYtInput] = useState("");
  const [ytNameInput, setYtNameInput] = useState("");
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytLoop, setYtLoop] = useState(true);
  const [isMusicAllowed, setIsMusicAllowed] = useState(true);
  const [savedYtLists, setSavedYtLists] = useState<SavedYouTubeItem[]>([]);

  const engineRef = useRef<AmbientAudioEngine | null>(null);

  // Restore saved theme & YouTube playlists on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as PomodoroThemeId | null;
      const matched = POMODORO_THEMES.find((t) => t.id === saved);
      if (matched && isPomodoroThemeUnlocked(matched, unlockedItems)) {
        setThemeId(matched.id);
      }
    } catch {
      // ignore storage errors
    }
    setSavedYtLists(loadSavedYouTubeLists());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external theme override (e.g. "Apply" button inside ShopModal)
  useEffect(() => {
    if (!externalThemeId) return;
    const matched = POMODORO_THEMES.find((t) => t.id === externalThemeId);
    if (matched && isPomodoroThemeUnlocked(matched, unlockedItems)) {
      setThemeId(matched.id);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, matched.id);
      } catch {
        // ignore
      }
    }
  }, [externalThemeId, unlockedItems]);

  const handleSelectTheme = (id: PomodoroThemeId) => {
    const matched = POMODORO_THEMES.find((t) => t.id === id);
    if (!matched) return;
    if (!isPomodoroThemeUnlocked(matched, unlockedItems)) {
      onOpenShop?.();
      return;
    }
    setThemeId(id);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  };

  // Load preferred/demo playlist when opened; dispose audio cleanly when closed
  useEffect(() => {
    if (isOpen) {
      const preferred = loadPreferredYouTube();
      setYtSource(preferred.source);
      setYtLabel(preferred.label);
      setYtError(null);
      setIsMusicAllowed(!isQuiet);
      setShowAudioPanel(false);

      // Go on with the timer that was running before a reload or another page.
      const session = readFocusSession();
      if (session && session.taskId === (activeTask?.id ?? null)) {
        lastTaskIdRef.current = session.taskId;
        endTimeRef.current = session.endsAt;
        setMode(session.mode);
        setSessionsDone(session.sessionsDone);
        setRemaining(session.endsAt ? Math.ceil((session.endsAt - Date.now()) / 1000) : session.remaining);
        setIsRunning(session.endsAt !== null);
      }
    } else {
      engineRef.current?.dispose();
      engineRef.current = null;
      setIsRunning(false);
      endTimeRef.current = null;
      setYtSource(null);
      setYtLabel("");
      setAmbientVolumes({ ...EMPTY_AMBIENT_VOLUMES });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens or closes
  }, [isOpen]);

  useEffect(() => setIsMinimized(false), [isOpen, openCount]);

  // Escape steps out of the full screen; a dialog on top of it gets the key first.
  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || document.querySelector('[aria-modal="true"]')) return;
      setIsMinimized(true);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isMinimized]);

  // Remember the timer. While it runs the end time says it all, so ticks are not saved.
  const pausedAt = isRunning ? null : remaining;
  useEffect(() => {
    if (!isOpen) return;
    saveFocusSession({
      taskId: activeTask?.id ?? null,
      mode,
      endsAt: isRunning ? endTimeRef.current : null,
      remaining,
      sessionsDone,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see pausedAt
  }, [isOpen, isRunning, pausedAt, mode, sessionsDone, activeTask?.id]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // When switching to a different task while paused, sync the focus duration
  useEffect(() => {
    const nextId = activeTask?.id ?? null;
    if (nextId !== lastTaskIdRef.current) {
      lastTaskIdRef.current = nextId;
      if (mode === "focus" && !isRunning) {
        const nextDur = activeTask?.focusDuration ? activeTask.focusDuration * 60 : DEFAULT_DURATIONS.focus;
        setRemaining(nextDur);
      }
    }
  }, [activeTask, mode, isRunning]);

  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new AmbientAudioEngine();
    }
    return engineRef.current;
  }, []);

  const handleAmbientChange = (id: AmbientChannelId, volume: number) => {
    const engine = ensureEngine();
    engine.setMuted(isAmbientMuted);
    engine.setChannel(id, volume);
    setAmbientVolumes((prev) => ({ ...prev, [id]: volume }));
  };

  const toggleAmbientMute = () => {
    const next = !isAmbientMuted;
    setIsAmbientMuted(next);
    engineRef.current?.setMuted(next);
  };

  const switchMode = useCallback(
    (nextMode: PomodoroMode, autoStart = false) => {
      const nextDur =
        nextMode === "focus" && activeTask?.focusDuration
          ? Math.max(1, activeTask.focusDuration) * 60
          : DEFAULT_DURATIONS[nextMode];
      setMode(nextMode);
      setRemaining(nextDur);
      if (autoStart) {
        endTimeRef.current = Date.now() + nextDur * 1000;
        setIsRunning(true);
      } else {
        endTimeRef.current = null;
        setIsRunning(false);
      }
    },
    [activeTask?.focusDuration]
  );

  // Wall-clock accurate countdown (never drifts when user switches tabs to work with AI)
  useEffect(() => {
    if (!isRunning) return;
    if (!endTimeRef.current) {
      endTimeRef.current = Date.now() + remaining * 1000;
    }

    const tick = () => {
      if (!endTimeRef.current) return;
      const left = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setIsRunning(false);
        endTimeRef.current = null;
        ensureEngine().playChime();
        void notifyFocusEnd(
          tPush(mode === "focus" ? "focusEndTitle" : "breakEndTitle"),
          tPush(mode === "focus" ? "focusEndBody" : "breakEndBody")
        ).catch(() => {});
        if (mode === "focus") {
          setSessionsDone((prev) => {
            const next = prev + 1;
            const nextMode: PomodoroMode = next % 4 === 0 ? "long_break" : "short_break";
            setTimeout(() => switchMode(nextMode, false), 0);
            return next;
          });
        } else {
          setTimeout(() => switchMode("focus", false), 0);
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [isRunning, mode, ensureEngine, switchMode, remaining, tPush]);

  const startRun = () => {
    const secs = remaining > 0 ? remaining : modeDuration;
    setRemaining(secs);
    endTimeRef.current = Date.now() + secs * 1000;
    setIsRunning(true);
    setIsMusicAllowed(true);
  };

  const toggleRun = () => {
    if (isRunning) {
      endTimeRef.current = null;
      setIsRunning(false);
    } else if (mode === "focus" && !isMinimized && remaining === modeDuration) {
      // A fresh focus session opens with the intro; the clock starts when it ends.
      setShowIntro(true);
    } else {
      startRun();
    }
  };

  const resetTimer = () => {
    endTimeRef.current = null;
    setIsRunning(false);
    setRemaining(modeDuration);
  };

  const skipInterval = () => {
    if (mode === "focus") {
      switchMode(sessionsDone > 0 && (sessionsDone + 1) % 4 === 0 ? "long_break" : "short_break", false);
    } else {
      switchMode("focus", false);
    }
  };

  const persistSavedYouTubeLists = useCallback((next: SavedYouTubeItem[]) => {
    setSavedYtLists(next);
    try {
      window.localStorage.setItem(SAVED_YT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistPreferredYouTube = useCallback((source: ParsedYouTubeSource, label: string) => {
    try {
      const payload: StoredYouTubeSelection = { source, label };
      window.localStorage.setItem(PREFERRED_YT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, []);

  const selectYouTubeSource = useCallback(
    (source: ParsedYouTubeSource, label: string) => {
      setYtError(null);
      setYtSource(source);
      setYtLabel(label);
      setIsMusicAllowed(true);
      persistPreferredYouTube(source, label);
    },
    [persistPreferredYouTube]
  );

  const saveYouTubeItem = useCallback(
    (source: ParsedYouTubeSource, customLabel?: string) => {
      const trimmedLabel = customLabel?.trim() ?? "";
      const existing = savedYtLists.find((item) => isSameYouTubeSource(item, source));
      if (existing) {
        const nextLabel = trimmedLabel || existing.label;
        if (nextLabel !== existing.label) {
          const updated = savedYtLists.map((item) =>
            item.id === existing.id ? { ...item, label: nextLabel } : item
          );
          persistSavedYouTubeLists(updated);
        }
        selectYouTubeSource(source, nextLabel);
        return;
      }

      const initialLabel = trimmedLabel || defaultLabelForSource(source);
      const newItem: SavedYouTubeItem = {
        id: `yt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        label: initialLabel,
        videoId: source.videoId,
        playlistId: source.playlistId,
        createdAt: Date.now(),
      };
      const nextList = [newItem, ...savedYtLists].slice(0, 20);
      persistSavedYouTubeLists(nextList);
      selectYouTubeSource(source, initialLabel);

      if (!trimmedLabel) {
        void fetchYouTubeTitle(source).then((fetchedTitle) => {
          if (!fetchedTitle) return;
          setSavedYtLists((prev) => {
            const renamed = prev.map((item) =>
              item.id === newItem.id ? { ...item, label: fetchedTitle } : item
            );
            try {
              window.localStorage.setItem(SAVED_YT_STORAGE_KEY, JSON.stringify(renamed));
            } catch {
              // ignore
            }
            return renamed;
          });
          setYtSource((curr) => {
            if (isSameYouTubeSource(curr, source)) {
              setYtLabel(fetchedTitle);
              persistPreferredYouTube(source, fetchedTitle);
            }
            return curr;
          });
        });
      }
    },
    [savedYtLists, persistSavedYouTubeLists, selectYouTubeSource, persistPreferredYouTube]
  );

  const removeSavedYouTubeItem = useCallback(
    (id: string) => {
      const next = savedYtLists.filter((item) => item.id !== id);
      persistSavedYouTubeLists(next);
    },
    [savedYtLists, persistSavedYouTubeLists]
  );

  const applyYouTubeInput = (shouldSave: boolean) => {
    const parsed = parseYouTubeInput(ytInput);
    if (!parsed) {
      setYtError(t("invalidLink"));
      return;
    }
    const customLabel = ytNameInput.trim();
    if (shouldSave) {
      saveYouTubeItem(parsed, customLabel);
    } else {
      const initialLabel = customLabel || defaultLabelForSource(parsed);
      selectYouTubeSource(parsed, initialLabel);
      if (!customLabel) {
        void fetchYouTubeTitle(parsed).then((fetchedTitle) => {
          if (!fetchedTitle) return;
          setYtSource((curr) => {
            if (isSameYouTubeSource(curr, parsed)) {
              setYtLabel(fetchedTitle);
              persistPreferredYouTube(parsed, fetchedTitle);
            }
            return curr;
          });
        });
      }
    }
    setYtInput("");
    setYtNameInput("");
  };

  const handleApplyYouTubeUrl = (e: React.FormEvent) => {
    e.preventDefault();
    applyYouTubeInput(false);
  };

  const activeAmbientCount = Object.values(ambientVolumes).filter((v) => v > 0.01).length;
  const hasAnyAudio = Boolean(ytSource) || (activeAmbientCount > 0 && !isAmbientMuted);
  const theme = getPomodoroTheme(themeId);

  if (!isOpen) return null;

  const progress = modeDuration > 0 ? Math.min(1, Math.max(0, (modeDuration - remaining) / modeDuration)) : 0;
  const ringColor = mode === "focus" ? theme.ringFocus : theme.ringBreak;

  const modeLabel = t(`modes.${mode}`);
  const showYtLabel = (label: string) => {
    const key = DEFAULT_YT_LABEL_KEYS[label];
    return key ? t(key) : label;
  };

  // Ring of the minimized pill
  const miniRadius = 13;
  const miniCircumference = 2 * Math.PI * miniRadius;
  const miniDashOffset = miniCircumference * (1 - progress);

  const ytEmbedUrl = ytSource ? buildYouTubeEmbedUrl(ytSource, isMusicAllowed, ytLoop) : null;
  const isCurrentYtSaved = Boolean(
    ytSource && savedYtLists.some((item) => isSameYouTubeSource(item, ytSource))
  );

  return (
    <div
      className={`fixed select-none ${
        !isMinimized
          ? `inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] ${theme.cardBg}`
          : "z-40 bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 md:translate-x-0 md:bottom-[calc(1.5rem+env(safe-area-inset-bottom))] md:left-24"
      }`}
    >
      {showIntro && (
        <FocusIntro
          taskTitle={activeTask?.title ?? null}
          minutes={Math.round(modeDuration / 60)}
          accent={ringColor}
          onDone={() => {
            setShowIntro(false);
            startRun();
          }}
        />
      )}
      {/* Minimized Floating Pill */}
      {isMinimized && (
        <div
          className={`flex items-center gap-2.5 px-3 py-2 rounded-full border-2 shadow-xl backdrop-blur-md transition-all ${theme.pillBg} ${theme.pillBorder} ${theme.textPrimary}`}
        >
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="relative w-8 h-8 flex items-center justify-center shrink-0"
            title={t("expandPomodoro")}
            aria-label={t("expandPomodoro")}
          >
            <svg className="w-8 h-8 -rotate-90" viewBox="0 0 32 32">
              <circle cx="16" cy="16" r={miniRadius} fill="none" stroke={theme.ringTrack} strokeWidth="3" />
              <circle
                cx="16"
                cy="16"
                r={miniRadius}
                fill="none"
                stroke={ringColor}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={miniCircumference}
                strokeDashoffset={miniDashOffset}
              />
            </svg>
            <span className="absolute text-[9px] font-black">
              {mode === "focus" ? "🍅" : "☕"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="text-left min-w-0 max-w-[140px]"
          >
            <div className="text-sm font-black tabular-nums leading-none">
              {formatClock(remaining)}
            </div>
            <div className={`text-[10px] font-bold truncate mt-0.5 ${theme.textMuted}`}>
              {activeTask ? activeTask.title : mode === "focus" ? t("freeFocus") : t("onBreak")}
            </div>
          </button>

          <button
            type="button"
            onClick={toggleRun}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform active:scale-95 ${theme.accentBg} ${theme.accentText}`}
            title={isRunning ? t("pause") : t("run")}
            aria-label={isRunning ? t("pause") : t("run")}
          >
            {isRunning ? <Pause size={13} /> : <Play size={13} className="ml-0.5" />}
          </button>

          {hasAnyAudio && (
            <span
              className="flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600"
              title={t("musicPlaying")}
            >
              <Headphones size={11} />
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className={`p-1 rounded-full hover:bg-black/5 ${theme.textMuted}`}
            title={t("expand")}
            aria-label={t("expand")}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      )}

      {/* Full screen on every device, so nothing else asks for attention */}
      <div
        className={`${
          isMinimized ? "hidden" : "flex"
        } mx-auto w-full max-w-2xl flex-1 shrink-0 flex-col transition-colors ${theme.textPrimary}`}
      >
        {/* Top bar: Mode selector + Theme dots + Window controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-2">
          <div className={`flex items-center p-0.5 rounded-full font-black text-xs ${theme.surfaceBg}`}>
            {(
              [
                { id: "focus", label: t("tabFocus") },
                { id: "short_break", label: t("tabBreak", { minutes: 5 }) },
                { id: "long_break", label: t("tabBreak", { minutes: 15 }) },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id, false)}
                className={`px-2.5 rounded-full transition-all min-h-10 ${
                  mode === tab.id
                    ? `${theme.accentBg} ${theme.accentText} shadow-xs`
                    : `${theme.textMuted} hover:opacity-80`
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Theme swatches: a row of their own, gone while the timer runs */}
          <div className={`order-last w-full justify-center gap-3 pt-2 ${isRunning ? "hidden" : "flex"}`}>
            {POMODORO_THEMES.map((item) => {
              const unlocked = isPomodoroThemeUnlocked(item, unlockedItems);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  className={`relative h-7 w-7 rounded-full transition-transform flex items-center justify-center ${
                    themeId === item.id
                      ? "scale-125 ring-2 ring-offset-1 ring-current"
                      : unlocked
                      ? "opacity-75 hover:opacity-100"
                      : "opacity-35 hover:opacity-75 ring-1 ring-dashed ring-current"
                  }`}
                  style={{ backgroundColor: item.swatch }}
                  title={
                    unlocked
                      ? t("theme", { name: item.name })
                      : t("themeLocked", { name: item.name, price: item.price })
                  }
                  aria-label={t("theme", { name: item.name })}
                >
                  {!unlocked && <Lock size={7} className="text-white drop-shadow" />}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <GuideButton id="pomodoro" auto={!isQuiet} />
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className={`flex items-center justify-center rounded-full hover:bg-black/5 h-11 w-11 ${theme.textMuted}`}
              title={t("minimizeHint")}
              aria-label={t("minimize")}
            >
              <Minimize2 size={20} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`flex items-center justify-center rounded-full hover:bg-black/5 h-11 w-11 ${theme.textMuted}`}
              title={t("closeHint")}
              aria-label={t("close")}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Parallel Task Switcher (supports 2+ concurrent in_progress tasks) */}
        <div className="px-4 pb-2">
          {inProgressTasks.length > 0 ? (
            <div className={`rounded-2xl p-2 ${theme.surfaceBg}`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className={`text-[10px] font-black uppercase tracking-wider ${theme.textMuted}`}>
                  {t("parallel", { count: inProgressTasks.length })}
                </span>
                {activeTask && onCompleteTask && (
                  <button
                    type="button"
                    onClick={() => {
                      onCompleteTask(activeTask.id);
                      // Nothing left to focus on: give the screen back.
                      if (inProgressTasks.length === 1) onClose();
                    }}
                    className="flex items-center gap-1 min-h-11 text-sm font-black text-emerald-600 hover:text-emerald-700 px-1.5 py-0.5 rounded-lg hover:bg-emerald-500/10 transition-colors"
                    title={t("finishTaskHint")}
                  >
                    <CheckCircle2 size={16} /> {t("finishTask")}
                  </button>
                )}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {inProgressTasks.map((t) => {
                  const selected = activeTask?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTask(t.id)}
                      className={`px-2.5 rounded-xl font-bold whitespace-nowrap min-h-11 max-w-[240px] text-sm truncate transition-all ${
                        selected
                          ? `${theme.accentBg} ${theme.accentText} shadow-xs`
                          : `bg-white/60 text-stone-700 hover:bg-white`
                      }`}
                      title={t.title}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={`text-center text-[11px] font-semibold py-1.5 rounded-xl ${theme.surfaceBg} ${theme.textMuted}`}>
              {t("freeFocusHint")}
            </div>
          )}
        </div>

        {/* The session as a record: it spins while the timer runs, the arm moves in with the progress */}
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2 px-4">
          <VinylPlayer
            isSpinning={isRunning}
            progress={progress}
            label={formatClock(remaining)}
            title={mode === "focus" ? activeTask?.title || showYtLabel(ytLabel) : modeLabel}
            accent={ringColor}
            size={220}
            className={theme.textPrimary}
          />
          <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
            {modeLabel}
          </span>

          {/* Controls */}
          <div className="flex items-center gap-3 mt-2">
            <button
              type="button"
              onClick={resetTimer}
              className={`p-3.5 rounded-full transition-colors hover:bg-black/5 ${theme.textMuted}`}
              title={t("reset")}
              aria-label={t("reset")}
            >
              <RotateCcw size={16} />
            </button>

            <button
              type="button"
              onClick={toggleRun}
              className={`px-8 py-4 text-sm rounded-full font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md active:scale-95 transition-all ${theme.accentBg} ${theme.accentText}`}
            >
              {isRunning ? <Pause size={15} /> : <Play size={15} />}
              <span>{isRunning ? t("pause") : t("start")}</span>
            </button>

            <button
              type="button"
              onClick={skipInterval}
              className={`p-3.5 rounded-full transition-colors hover:bg-black/5 ${theme.textMuted}`}
              title={t("skip")}
              aria-label={t("skip")}
            >
              <SkipForward size={16} />
            </button>
          </div>

          {/* Session dots */}
          <div className="flex items-center gap-1.5 mt-2">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className="w-2 h-2 rounded-full transition-colors"
                style={{
                  backgroundColor: idx < sessionsDone % 4 ? ringColor : theme.ringTrack,
                }}
              />
            ))}
            <span className={`text-[10px] font-bold ml-1 ${theme.textMuted}`}>
              {t("sessions", { count: sessionsDone })}
            </span>
          </div>
        </div>

        {/* Hybrid Audio Section Header */}
        <div className={`border-t px-4 py-2.5 ${theme.cardBorder}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setAudioTab("youtube");
                  setShowAudioPanel(true);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1 transition-all ${
                  showAudioPanel && audioTab === "youtube"
                    ? `${theme.accentBg} ${theme.accentText}`
                    : `${theme.surfaceBg} ${theme.textMuted}`
                }`}
              >
                <Music size={12} /> YouTube
                {ytSource && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAudioTab("ambient");
                  setShowAudioPanel(true);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1 transition-all ${
                  showAudioPanel && audioTab === "ambient"
                    ? `${theme.accentBg} ${theme.accentText}`
                    : `${theme.surfaceBg} ${theme.textMuted}`
                }`}
              >
                <CloudRain size={12} /> {t("ambientTab")}
                {activeAmbientCount > 0 && (
                  <span className="text-[9px] px-1 rounded-full bg-black/15">
                    {activeAmbientCount}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {activeAmbientCount > 0 && (
                <button
                  type="button"
                  onClick={toggleAmbientMute}
                  className={`p-1 rounded-full hover:bg-black/5 ${theme.textMuted}`}
                  title={isAmbientMuted ? t("unmuteAmbient") : t("muteAmbient")}
                >
                  {isAmbientMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAudioPanel((v) => !v)}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${theme.surfaceBg} ${theme.textMuted}`}
              >
                {showAudioPanel ? t("hideMusic") : t("showMusic")}
              </button>
            </div>
          </div>

          {/* YouTube Controls (visible when audioTab === "youtube" & panel open) */}
          {showAudioPanel && audioTab === "youtube" && (
            <div className="mt-2.5 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {YOUTUBE_PRESETS.map((preset) => {
                  const presetSource: ParsedYouTubeSource = {
                    videoId: preset.videoId,
                    playlistId: preset.playlistId,
                  };
                  const isActive = isSameYouTubeSource(ytSource, presetSource);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setYtError(null);
                          setYtSource(null);
                          setYtLabel("");
                        } else {
                          selectYouTubeSource(presetSource, preset.label);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 ${
                        isActive
                          ? `${theme.accentBg} ${theme.accentText}`
                          : `${theme.surfaceBg} ${theme.textPrimary} hover:opacity-85`
                      }`}
                    >
                      <span>{preset.emoji} {preset.label}</span>
                      {preset.isDemo && (
                        <span className="text-[9px] font-black uppercase px-1 py-0.2 rounded bg-black/15">
                          {t("demo")}
                        </span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setYtLoop((v) => !v)}
                  className={`px-2 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all ${
                    ytLoop
                      ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25"
                      : `${theme.surfaceBg} ${theme.textMuted} opacity-75 hover:opacity-100`
                  }`}
                  title={ytLoop ? t("loopOnHint") : t("loopOffHint")}
                >
                  <Repeat size={11} /> {ytLoop ? t("loopOn") : t("loopOff")}
                </button>
                {ytSource && (
                  <button
                    type="button"
                    onClick={() => {
                      setYtSource(null);
                      setYtLabel("");
                    }}
                    className="px-2 py-1 rounded-xl text-[11px] font-bold bg-red-500/15 text-red-600 hover:bg-red-500/25"
                  >
                    {t("stopYt")}
                  </button>
                )}
              </div>

              {savedYtLists.length > 0 && (
                <div className="space-y-1">
                  <div className={`text-[10px] font-black uppercase tracking-wider ${theme.textMuted}`}>
                    {t("savedLists", { count: savedYtLists.length })}
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-0.5">
                    {savedYtLists.map((item) => {
                      const itemSource: ParsedYouTubeSource = {
                        videoId: item.videoId,
                        playlistId: item.playlistId,
                      };
                      const isActive = isSameYouTubeSource(ytSource, itemSource);
                      return (
                        <div
                          key={item.id}
                          className={`inline-flex items-center rounded-xl text-[11px] font-bold transition-all max-w-full ${
                            isActive
                              ? `${theme.accentBg} ${theme.accentText}`
                              : `${theme.surfaceBg} ${theme.textPrimary}`
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isActive) {
                                setYtSource(null);
                                setYtLabel("");
                              } else {
                                selectYouTubeSource(itemSource, item.label);
                              }
                            }}
                            className="pl-2.5 pr-1.5 py-1 truncate max-w-[180px]"
                            title={showYtLabel(item.label)}
                          >
                            📌 {showYtLabel(item.label)}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSavedYouTubeItem(item.id)}
                            className="pr-2 pl-0.5 py-1 opacity-60 hover:opacity-100"
                            title={t("removeListHint")}
                            aria-label={t("removeList", { name: showYtLabel(item.label) })}
                          >
                            <X size={11} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <form onSubmit={handleApplyYouTubeUrl} className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <div className={`flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl ${theme.surfaceBg}`}>
                    <Link2 size={12} className={theme.textMuted} />
                    <input
                      type="text"
                      value={ytInput}
                      onChange={(e) => setYtInput(e.target.value)}
                      placeholder={t("linkPlaceholder")}
                      className="w-full bg-transparent text-[11px] font-semibold focus:outline-none placeholder:opacity-60"
                    />
                  </div>
                  <button
                    type="submit"
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black shrink-0 ${theme.accentBg} ${theme.accentText}`}
                  >
                    {t("play")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyYouTubeInput(true)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black shrink-0 flex items-center gap-1 ${theme.surfaceBg} ${theme.textPrimary} hover:opacity-85`}
                    title={t("saveHint")}
                  >
                    <BookmarkPlus size={12} /> {t("save")}
                  </button>
                </div>
                {ytInput.trim().length > 0 && (
                  <input
                    type="text"
                    value={ytNameInput}
                    onChange={(e) => setYtNameInput(e.target.value)}
                    placeholder={t("namePlaceholder")}
                    className={`w-full px-2.5 py-1 rounded-xl text-[11px] font-semibold focus:outline-none placeholder:opacity-60 ${theme.surfaceBg}`}
                  />
                )}
              </form>
              {ytError && <p className="text-[10px] font-bold text-red-500">{ytError}</p>}
            </div>
          )}

          {/* Ambient Mixer (Moodist-style multi-layer sliders) */}
          {showAudioPanel && audioTab === "ambient" && (
            <div className="mt-2.5 space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {AMBIENT_CHANNELS.map((ch) => {
                const unlocked = isAmbientChannelUnlocked(ch, unlockedItems);
                if (!unlocked) {
                  return (
                    <div
                      key={ch.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl opacity-75 ${theme.surfaceBg}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm w-6 h-6 rounded-lg flex items-center justify-center opacity-60">
                          {ch.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold leading-tight truncate flex items-center gap-1">
                            <span>{t(`ambient.${ch.id}.label`)}</span>
                            <Lock size={10} className={theme.textMuted} />
                          </div>
                          <div className={`text-[9px] truncate ${theme.textMuted}`}>
                            {t(`ambient.${ch.id}.description`)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenShop?.()}
                        className="px-2 py-1 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 text-orange-600 text-[10px] font-black shrink-0 transition-colors"
                        title={t("openShop")}
                      >
                        🎯 {ch.price}
                      </button>
                    </div>
                  );
                }

                const vol = ambientVolumes[ch.id];
                const isOn = vol > 0.01;
                return (
                  <div
                    key={ch.id}
                    className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl ${theme.surfaceBg}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleAmbientChange(ch.id, isOn ? 0 : 0.6)}
                      className={`text-sm w-6 h-6 rounded-lg flex items-center justify-center transition-transform active:scale-95 ${
                        isOn ? "bg-emerald-500/20 scale-105" : "opacity-60"
                      }`}
                      title={t(`ambient.${ch.id}.description`)}
                    >
                      {ch.emoji}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] font-bold leading-tight">
                        <span>{t(`ambient.${ch.id}.label`)}</span>
                        <span className={`text-[10px] tabular-nums ${theme.textMuted}`}>
                          {Math.round(vol * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={vol}
                        onChange={(e) => handleAmbientChange(ch.id, parseFloat(e.target.value))}
                        aria-label={t("volume", { name: t(`ambient.${ch.id}.label`) })}
                        className="w-full h-1.5 accent-orange-500 cursor-pointer mt-1"
                      />
                    </div>
                  </div>
                );
              })}
              <p className={`text-[10px] font-medium ${theme.textMuted}`}>
                {t("mixHint")}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Persistent YouTube IFrame container — stays mounted even while minimized or on Ambient tab
          so background music NEVER stops when you collapse the Pomodoro or switch tasks. */}
      {ytEmbedUrl && (
        <div
          className={
            !isMinimized && showAudioPanel && audioTab === "youtube"
              ? `mt-2 shrink-0 mx-auto w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl overflow-hidden border-2 shadow-lg ${theme.cardBorder} ${theme.cardBg}`
              : "w-px h-px overflow-hidden opacity-0 pointer-events-none fixed -bottom-10 -left-10"
          }
        >
          {!isMinimized && showAudioPanel && audioTab === "youtube" && (
            <div className={`px-3 py-1 text-[10px] font-bold flex items-center justify-between gap-2 ${theme.surfaceBg} ${theme.textMuted}`}>
              <span className="truncate">▶ {showYtLabel(ytLabel) || "YouTube"}</span>
              <div className="flex items-center gap-2 shrink-0">
                {ytSource && !isCurrentYtSaved && (
                  <button
                    type="button"
                    onClick={() => saveYouTubeItem(ytSource, ytLabel)}
                    className="flex items-center gap-0.5 text-[10px] font-black text-orange-600 hover:text-orange-700"
                    title={t("saveCurrentHint")}
                  >
                    <BookmarkPlus size={11} /> {t("saveCurrent")}
                  </button>
                )}
                <span>{ytLoop ? t("looping") : t("background")}</span>
              </div>
            </div>
          )}
          <iframe
            key={ytEmbedUrl}
            src={ytEmbedUrl}
            title={t("playerTitle")}
            className="w-full h-[140px]"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </div>
  );
};
