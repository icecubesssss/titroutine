"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import {
  Flower2,
  Bell,
  CheckCircle2,
  CloudRain,
  Flame,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Lock,
} from "lucide-react";
import { GuideButton } from "@/components/guide/GuideButton";
import { Page, PageHeader } from "@/components/shell/Page";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import {
  AMBIENT_CHANNELS,
  AmbientAudioEngine,
  isAmbientChannelUnlocked,
  type AmbientChannelId,
} from "@/lib/ambientAudio";
import {
  BELL_SOUNDS,
  acquireWakeLock,
  playMeditationBell,
  type BellSoundId,
} from "@/lib/meditationBell";
import {
  completeMeditationSessionAction,
  deleteMeditationSessionAction,
} from "@/app/[locale]/actions";
import type { MeditationPageData, MeditationSession } from "@/lib/meditation";

type MeditationMode = "timed" | "open";
type SessionPhase = "setup" | "warmup" | "meditating" | "checkin";
type IntervalBellOption = "none" | "halfway" | "every_5m";

const DURATION_PRESETS = [3, 5, 10, 15, 20, 30];

const MOOD_OPTIONS = [
  { id: "an_yen", emoji: "🪷" },
  { id: "nhe_nhang", emoji: "🍃" },
  { id: "tap_trung", emoji: "✨" },
  { id: "thu_gian", emoji: "🌙" },
  { id: "buon_ngu", emoji: "😴" },
] as const;

const EMPTY_VOLUMES: Record<AmbientChannelId, number> = {
  rain: 0,
  brown: 0,
  fireplace: 0,
  wind: 0,
  ocean: 0,
  cafe: 0,
  night_forest: 0,
  train: 0,
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function MeditationView({ data }: { data: MeditationPageData }) {
  const t = useTranslations("Meditation");
  const tFocus = useTranslations("Focus");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Mirror server state locally for crisp feedback
  const [coins, setCoins] = useState(data.profile.coins);
  const [sessions, setSessions] = useState<MeditationSession[]>(data.sessions);

  useEffect(() => {
    setCoins(data.profile.coins);
    setSessions(data.sessions);
  }, [data]);

  // Timer configuration
  const [mode, setMode] = useState<MeditationMode>("timed");
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [bellSound, setBellSound] = useState<BellSoundId>("singing_bowl");
  const [intervalBell, setIntervalBell] = useState<IntervalBellOption>("none");
  const [useWarmup, setUseWarmup] = useState(true);

  // Active session runtime
  const [phase, setPhase] = useState<SessionPhase>("setup");
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [warmupStep, setWarmupStep] = useState<"inhale" | "hold" | "exhale">("inhale");
  const [warmupBreathIndex, setWarmupBreathIndex] = useState(1);

  // Drift-free timekeeping refs
  const startedAtRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const firedIntervalsRef = useRef<Set<number>>(new Set());
  const wakeLockReleaseRef = useRef<(() => void) | null>(null);

  // Post-session check-in
  const [completedDuration, setCompletedDuration] = useState(0);
  const [moodAfter, setMoodAfter] = useState<string>("an_yen");
  const [note, setNote] = useState("");
  const [saveFeedback, setSaveFeedback] = useState<{
    coinsAwarded: number;
    durationSeconds: number;
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Ambient audio mixer (reuses Titroutine's Moodist-inspired Web Audio engine)
  const engineRef = useRef<AmbientAudioEngine | null>(null);
  const [ambientVolumes, setAmbientVolumes] =
    useState<Record<AmbientChannelId, number>>(EMPTY_VOLUMES);
  const [isMuted, setIsMuted] = useState(false);
  const [showAmbientDrawer, setShowAmbientDrawer] = useState(false);

  const activeAmbientCount = useMemo(
    () => Object.values(ambientVolumes).filter((v) => v > 0.01).length,
    [ambientVolumes]
  );

  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new AmbientAudioEngine();
    }
    return engineRef.current;
  }, []);

  const handleAmbientVolume = useCallback(
    (id: AmbientChannelId, volume: number) => {
      const engine = ensureEngine();
      engine.setChannel(id, volume);
      setAmbientVolumes((prev) => ({ ...prev, [id]: volume }));
    },
    [ensureEngine]
  );

  const toggleMute = useCallback(() => {
    const next = !isMuted;
    setIsMuted(next);
    engineRef.current?.setMuted(next);
  }, [isMuted]);

  const stopAllAmbient = useCallback(() => {
    if (engineRef.current) {
      for (const ch of AMBIENT_CHANNELS) {
        engineRef.current.setChannel(ch.id, 0);
      }
    }
    setAmbientVolumes(EMPTY_VOLUMES);
  }, []);

  // Cleanup audio & wake lock on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      wakeLockReleaseRef.current?.();
      wakeLockReleaseRef.current = null;
    };
  }, []);

  const targetSeconds = durationMinutes * 60;

  const beginMeditating = useCallback(() => {
    accumulatedMsRef.current = 0;
    startedAtRef.current = Date.now();
    firedIntervalsRef.current = new Set();
    setElapsedSeconds(0);
    setIsPaused(false);
    setPhase("meditating");
    playMeditationBell(bellSound, { strikes: 1 });
    acquireWakeLock().then((release) => {
      wakeLockReleaseRef.current?.();
      wakeLockReleaseRef.current = release;
    });
  }, [bellSound]);

  const handleStart = () => {
    setSaveFeedback(null);
    setSaveError(null);
    if (useWarmup) {
      setWarmupBreathIndex(1);
      setWarmupStep("inhale");
      setPhase("warmup");
    } else {
      beginMeditating();
    }
  };

  // Warm-up breathing cycle: 3 calm breaths (4s inhale · 2s hold · 4s exhale)
  useEffect(() => {
    if (phase !== "warmup") return;
    const stepMs = warmupStep === "hold" ? 2000 : 4000;
    const id = window.setTimeout(() => {
      if (warmupStep === "inhale") {
        setWarmupStep("hold");
      } else if (warmupStep === "hold") {
        setWarmupStep("exhale");
      } else if (warmupBreathIndex < 3) {
        setWarmupBreathIndex((n) => n + 1);
        setWarmupStep("inhale");
      } else {
        beginMeditating();
      }
    }, stepMs);
    return () => window.clearTimeout(id);
  }, [phase, warmupStep, warmupBreathIndex, beginMeditating]);

  const finishSession = useCallback(
    (finalSeconds: number) => {
      wakeLockReleaseRef.current?.();
      wakeLockReleaseRef.current = null;
      startedAtRef.current = null;
      setIsPaused(false);
      setCompletedDuration(Math.max(10, Math.round(finalSeconds)));
      setMoodAfter("an_yen");
      setNote("");
      setPhase("checkin");
      playMeditationBell(bellSound, { strikes: 2 });
    },
    [bellSound]
  );

  // Main drift-free timer loop
  useEffect(() => {
    if (phase !== "meditating" || isPaused) return;
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }

    const tick = () => {
      if (startedAtRef.current === null) return;
      const totalMs = accumulatedMsRef.current + (Date.now() - startedAtRef.current);
      const sec = Math.floor(totalMs / 1000);
      setElapsedSeconds(sec);

      // Interval bells
      if (bellSound !== "none" && intervalBell !== "none" && sec > 0) {
        if (
          intervalBell === "halfway" &&
          mode === "timed" &&
          targetSeconds >= 120
        ) {
          const half = Math.floor(targetSeconds / 2);
          if (sec >= half && !firedIntervalsRef.current.has(half)) {
            firedIntervalsRef.current.add(half);
            playMeditationBell(bellSound, { strikes: 1, volume: 0.35 });
          }
        } else if (intervalBell === "every_5m") {
          const bucket = Math.floor(sec / 300);
          if (
            bucket >= 1 &&
            (mode === "open" || bucket * 300 < targetSeconds - 15) &&
            !firedIntervalsRef.current.has(bucket)
          ) {
            firedIntervalsRef.current.add(bucket);
            playMeditationBell(bellSound, { strikes: 1, volume: 0.35 });
          }
        }
      }

      if (mode === "timed" && sec >= targetSeconds) {
        finishSession(targetSeconds);
      }
    };

    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [phase, isPaused, mode, targetSeconds, bellSound, intervalBell, finishSession]);

  const handleTogglePause = () => {
    if (phase !== "meditating") return;
    if (isPaused) {
      startedAtRef.current = Date.now();
      setIsPaused(false);
    } else {
      if (startedAtRef.current !== null) {
        accumulatedMsRef.current += Date.now() - startedAtRef.current;
        startedAtRef.current = null;
      }
      setIsPaused(true);
    }
  };

  const handleStopEarly = () => {
    const totalSec =
      startedAtRef.current !== null
        ? Math.floor((accumulatedMsRef.current + (Date.now() - startedAtRef.current)) / 1000)
        : Math.floor(accumulatedMsRef.current / 1000);

    if (totalSec >= 30) {
      finishSession(totalSec);
    } else {
      wakeLockReleaseRef.current?.();
      wakeLockReleaseRef.current = null;
      startedAtRef.current = null;
      accumulatedMsRef.current = 0;
      setElapsedSeconds(0);
      setIsPaused(false);
      setPhase("setup");
    }
  };

  const handleSaveSession = () => {
    setSaveError(null);
    startTransition(async () => {
      const res = await completeMeditationSessionAction({
        durationSeconds: completedDuration,
        mode,
        bellSound,
        moodAfter,
        note: note.trim() || null,
      });
      if (res.error) {
        setSaveError(res.error);
        return;
      }
      const awarded = res.coinsAwarded ?? 0;
      if (awarded > 0) {
        setCoins((c) => c + awarded);
        confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.65 },
        });
      }
      setSaveFeedback({
        coinsAwarded: awarded,
        durationSeconds: completedDuration,
      });
      setPhase("setup");
      router.refresh();
    });
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    startTransition(async () => {
      await deleteMeditationSessionAction(id);
      router.refresh();
    });
  };

  const formatDurationLabel = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return t("seconds", { count: secs });
    if (secs === 0) return t("minutes", { count: mins });
    return t("minutesSeconds", { mins, secs });
  };

  const displaySeconds =
    mode === "timed" ? Math.max(0, targetSeconds - elapsedSeconds) : elapsedSeconds;
  const progressRatio =
    mode === "timed" && targetSeconds > 0
      ? Math.min(1, elapsedSeconds / targetSeconds)
      : (elapsedSeconds % 60) / 60;

  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  return (
    <Page>
        <PageHeader Icon={Flower2} title={t("title")} subtitle={t("subtitle", { name: data.profile.characterName })}>
            <GuideButton id="meditation" auto />
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-xs font-black text-amber-800">
              <span>🪙</span>
              <span>{coins}</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 border border-orange-200/80 text-xs font-black text-orange-700">
              <Flame className="w-3.5 h-3.5" />
              <span>{t("days", { count: data.meditationStreak })}</span>
            </div>
        </PageHeader>

          {/* Save Success Toast Banner */}
          {saveFeedback && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold animate-fade-in">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  {saveFeedback.coinsAwarded > 0
                    ? t("savedWithCoins", {
                        duration: formatDurationLabel(saveFeedback.durationSeconds),
                        coins: saveFeedback.coinsAwarded,
                      })
                    : t("savedNoCoins", {
                        duration: formatDurationLabel(saveFeedback.durationSeconds),
                      })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSaveFeedback(null)}
                className="text-emerald-700/60 hover:text-emerald-900 text-xs font-black"
              >
                ✕
              </button>
            </div>
          )}

          {/* Core Meditation Sanctuary Card */}
          <section className="relative rounded-[32px] bg-gradient-to-b from-[#fbf7ef] via-[#f7f0e3] to-[#f1e7d4] border border-amber-200/70 shadow-sm p-6 md:p-8 overflow-hidden">
            {/* Soft ambient glow */}
            <div
              aria-hidden
              className={`pointer-events-none absolute left-1/2 top-28 -translate-x-1/2 w-72 h-72 rounded-full blur-3xl transition-all duration-1000 ${
                phase === "meditating"
                  ? "bg-emerald-300/25 scale-110"
                  : phase === "warmup"
                  ? "bg-sky-300/25 scale-105"
                  : "bg-amber-300/20 scale-100"
              }`}
            />

            {/* Companion sitting peacefully */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="mb-1 px-3 py-0.5 rounded-full bg-white/85 border border-amber-200/70 text-[11px] font-bold text-amber-900 shadow-xs">
                {phase === "warmup"
                  ? t("statusWarmup", { name: data.profile.characterName })
                  : phase === "meditating"
                  ? isPaused
                    ? t("statusPaused")
                    : t("statusMeditating", { name: data.profile.characterName })
                  : phase === "checkin"
                  ? t("statusDone")
                  : t("statusReady", { name: data.profile.characterName })}
              </div>
              <div className="scale-90 -my-3">
                <CharacterCompanion
                  characterId={data.profile.characterId}
                  action={phase === "meditating" ? "sit" : "idle"}
                />
              </div>
            </div>

            {/* PHASE 1: SETUP */}
            {phase === "setup" && (
              <div className="relative z-10 mt-4 space-y-6 max-w-xl mx-auto">
                {/* Mode switcher */}
                <div className="flex justify-center">
                  <div className="inline-flex p-1 rounded-2xl bg-white/80 border border-amber-200/70 shadow-xs">
                    <button
                      type="button"
                      onClick={() => setMode("timed")}
                      className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all ${
                        mode === "timed"
                          ? "bg-theme-accent text-white shadow-xs"
                          : "text-theme-text/65 hover:text-theme-text"
                      }`}
                    >
                      {t("modeTimed")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("open")}
                      className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all ${
                        mode === "open"
                          ? "bg-theme-accent text-white shadow-xs"
                          : "text-theme-text/65 hover:text-theme-text"
                      }`}
                    >
                      {t("modeOpen")}
                    </button>
                  </div>
                </div>

                {/* Duration Presets (when timed) */}
                {mode === "timed" && (
                  <div className="space-y-3">
                    <div className="text-center">
                      {t.rich("durationBig", {
                        count: durationMinutes,
                        num: (chunks) => (
                          <span className="text-4xl font-black font-mono text-amber-950">
                            {chunks}
                          </span>
                        ),
                        unit: (chunks) => (
                          <span className="ml-1.5 text-sm font-bold text-amber-900/60">
                            {chunks}
                          </span>
                        ),
                      })}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {DURATION_PRESETS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setDurationMinutes(mins)}
                          className={`px-3.5 py-2 rounded-2xl text-xs font-black border transition-all ${
                            durationMinutes === mins
                              ? "bg-amber-900 text-white border-amber-900 shadow-xs"
                              : "bg-white/85 text-amber-950/75 border-amber-200/80 hover:bg-white"
                          }`}
                        >
                          {t("minutesShort", { count: mins })}
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={60}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      aria-label={t("durationAria")}
                      className="w-full accent-amber-700 cursor-pointer"
                    />
                  </div>
                )}

                {mode === "open" && (
                  <p className="text-center text-xs font-semibold text-amber-900/70 bg-white/60 rounded-2xl py-3 px-4 border border-amber-200/50">
                    {t("openHint")}
                  </p>
                )}

                {/* Bell & Interval Settings */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/75 border border-amber-200/60 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-900/60 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5" />
                        {t("bellTitle")}
                      </span>
                      {bellSound !== "none" && (
                        <button
                          type="button"
                          onClick={() => playMeditationBell(bellSound, { strikes: 1 })}
                          className="text-[11px] font-bold text-amber-700 hover:underline"
                        >
                          {t("preview")}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BELL_SOUNDS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setBellSound(b.id);
                            if (b.id !== "none") {
                              playMeditationBell(b.id, { strikes: 1, volume: 0.4 });
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border text-left transition-all flex items-center gap-1.5 ${
                            bellSound === b.id
                              ? "bg-amber-100 border-amber-400 text-amber-950"
                              : "bg-white/80 border-stone-200/80 text-stone-600 hover:bg-white"
                          }`}
                        >
                          <span>{b.emoji}</span>
                          <span className="truncate">{t(`bells.${b.id}`)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/75 border border-amber-200/60 p-3.5 space-y-2.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-900/60 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      {t("sessionOptions")}
                    </span>
                    <div className="space-y-2">
                      <label className="flex items-center justify-between text-xs font-bold text-stone-700">
                        <span>{t("intervalBell")}</span>
                        <select
                          value={intervalBell}
                          onChange={(e) =>
                            setIntervalBell(e.target.value as IntervalBellOption)
                          }
                          className="rounded-xl bg-white border border-stone-200 px-2 py-1 text-xs font-bold text-stone-700"
                        >
                          <option value="none">{t("intervalNone")}</option>
                          <option value="halfway">{t("intervalHalfway")}</option>
                          <option value="every_5m">{t("intervalEvery5")}</option>
                        </select>
                      </label>
                      <label className="flex items-center justify-between text-xs font-bold text-stone-700 cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Wind className="w-3.5 h-3.5 text-sky-600" />
                          {t("warmupOption")}
                        </span>
                        <input
                          type="checkbox"
                          checked={useWarmup}
                          onChange={(e) => setUseWarmup(e.target.checked)}
                          className="w-4 h-4 accent-amber-700 rounded"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Ambient Sound Toggle Bar */}
                <div className="rounded-2xl bg-white/75 border border-amber-200/60 p-3.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowAmbientDrawer((v) => !v)}
                      className="flex items-center gap-2 text-xs font-black text-amber-950"
                    >
                      <CloudRain className="w-4 h-4 text-sky-600" />
                      <span>
                        {activeAmbientCount > 0
                          ? t("ambientActive", { count: activeAmbientCount })
                          : t("ambientTitle")}
                      </span>
                    </button>
                    <div className="flex items-center gap-2">
                      {activeAmbientCount > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={toggleMute}
                            className="p-1.5 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200"
                            aria-label={isMuted ? t("unmute") : t("mute")}
                          >
                            {isMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={stopAllAmbient}
                            className="text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            {t("ambientStopAll")}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAmbientDrawer((v) => !v)}
                        className="text-[11px] font-bold text-amber-800 hover:underline"
                      >
                        {showAmbientDrawer ? t("ambientCollapse") : t("ambientMix")}
                      </button>
                    </div>
                  </div>

                  {showAmbientDrawer && (
                    <div className="mt-3 pt-3 border-t border-amber-200/50 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {AMBIENT_CHANNELS.map((ch) => {
                        const unlocked = isAmbientChannelUnlocked(
                          ch,
                          data.profile.unlockedItems
                        );
                        const vol = ambientVolumes[ch.id] ?? 0;
                        return (
                          <div
                            key={ch.id}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${
                              vol > 0.01
                                ? "bg-sky-50/80 border-sky-200"
                                : "bg-white/80 border-stone-200/70"
                            } ${!unlocked ? "opacity-55" : ""}`}
                          >
                            <span className="text-base">{ch.emoji}</span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                                <span className="truncate">{tFocus(`ambient.${ch.id}.label`)}</span>
                                {!unlocked && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-stone-500">
                                    <Lock className="w-3 h-3" />
                                    {t("shopLocked")}
                                  </span>
                                )}
                              </div>
                              {unlocked && (
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={vol}
                                  onChange={(e) =>
                                    handleAmbientVolume(ch.id, Number(e.target.value))
                                  }
                                  aria-label={tFocus("volume", {
                                    name: tFocus(`ambient.${ch.id}.label`),
                                  })}
                                  className="w-full h-1.5 accent-sky-600 cursor-pointer mt-1"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Primary Start CTA */}
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-amber-900 hover:bg-amber-950 text-white font-black text-sm shadow-md active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{t("start")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* PHASE 2: WARM-UP BREATHING */}
            {phase === "warmup" && (
              <div className="relative z-10 mt-6 flex flex-col items-center gap-5 py-4">
                <div
                  className={`w-44 h-44 rounded-full flex flex-col items-center justify-center border-4 transition-all duration-[3500ms] ease-in-out ${
                    warmupStep === "inhale"
                      ? "scale-110 bg-sky-100/90 border-sky-400"
                      : warmupStep === "hold"
                      ? "scale-110 bg-indigo-100/90 border-indigo-400"
                      : "scale-90 bg-emerald-100/90 border-emerald-400"
                  }`}
                >
                  <span className="text-lg font-black text-stone-800">
                    {warmupStep === "inhale"
                      ? t("inhale")
                      : warmupStep === "hold"
                      ? t("hold")
                      : t("exhale")}
                  </span>
                  <span className="text-xs font-bold text-stone-500 mt-1">
                    {t("breathCount", { current: warmupBreathIndex, total: 3 })}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={beginMeditating}
                  className="text-xs font-bold text-amber-900/70 hover:text-amber-950 underline"
                >
                  {t("skipWarmup")}
                </button>
              </div>
            )}

            {/* PHASE 3: MEDITATING */}
            {phase === "meditating" && (
              <div className="relative z-10 mt-4 flex flex-col items-center gap-5">
                {/* Circular Progress Ring */}
                <div className="relative w-60 h-60 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
                    <circle
                      cx="120"
                      cy="120"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(180, 145, 95, 0.2)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="120"
                      cy="120"
                      r={ringRadius}
                      fill="none"
                      stroke="#78350f"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-black font-mono tracking-tight text-amber-950">
                      {formatClock(displaySeconds)}
                    </span>
                    <span className="text-[11px] font-bold text-amber-900/60 mt-1">
                      {mode === "timed"
                        ? t("elapsed", { time: formatClock(elapsedSeconds) })
                        : t("openMode")}
                    </span>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-amber-200 text-amber-950 text-xs font-black shadow-xs hover:bg-amber-50 active:scale-95 transition-all"
                  >
                    {isPaused ? (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>{t("resume")}</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>{t("pause")}</span>
                      </>
                    )}
                  </button>

                  {activeAmbientCount > 0 && (
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="p-2.5 rounded-full bg-white border border-amber-200 text-amber-950 hover:bg-amber-50"
                      aria-label={isMuted ? t("ambientUnmute") : t("ambientMute")}
                    >
                      {isMuted ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleStopEarly}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-900 text-white text-xs font-black shadow-xs hover:bg-amber-950 active:scale-95 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{elapsedSeconds >= 30 ? t("finish") : t("cancel")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* PHASE 4: POST-SESSION CHECK-IN */}
            {phase === "checkin" && (
              <div className="relative z-10 mt-4 max-w-md mx-auto bg-white/90 border border-amber-200 rounded-3xl p-5 space-y-4 shadow-sm">
                <div className="text-center">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-800/60">
                    {t("sessionLength")}
                  </div>
                  <div className="text-2xl font-black text-amber-950 mt-0.5">
                    {formatDurationLabel(completedDuration)}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-black text-stone-700">
                    {t("moodQuestion")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MOOD_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMoodAfter(m.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all flex items-center gap-1 ${
                          moodAfter === m.id
                            ? "bg-amber-900 text-white border-amber-900"
                            : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                        }`}
                      >
                        <span>{m.emoji}</span>
                        <span>{t(`moods.${m.id}`)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-stone-700 mb-1">
                    {t("noteLabel")}
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={280}
                    placeholder={t("notePlaceholder")}
                    className="w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {saveError && (
                  <p className="text-xs font-bold text-rose-600">{saveError}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPhase("setup")}
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-100"
                  >
                    {t("skip")}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSession}
                    disabled={isPending}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs disabled:opacity-50 transition-all"
                  >
                    {isPending ? t("saving") : t("save")}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Stats Summary Cards */}
          <section className="grid grid-cols-3 gap-3 md:gap-4">
            <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-stone-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                {t("today")}
              </div>
              <div className="text-xl md:text-2xl font-black text-stone-800 mt-1">
                {t("minutes", { count: data.todayMinutes })}
              </div>
              <div className="text-[11px] font-semibold text-stone-500">
                {t("sessions", { count: data.todaySessions })}
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-stone-400 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-orange-500" />
                {t("streakTitle")}
              </div>
              <div className="text-xl md:text-2xl font-black text-orange-600 mt-1">
                {t("days", { count: data.meditationStreak })}
              </div>
              <div className="text-[11px] font-semibold text-stone-500">
                {t("consecutive")}
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-stone-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                {t("total")}
              </div>
              <div className="text-xl md:text-2xl font-black text-emerald-700 mt-1">
                {t("minutes", { count: data.totalMinutesAllTime })}
              </div>
              <div className="text-[11px] font-semibold text-stone-500">
                {t("sessions", { count: data.totalSessionsAllTime })}
              </div>
            </div>
          </section>

          {/* 14-day Rhythm Strip */}
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-stone-800">{t("rhythmTitle")}</h2>
              <span className="text-[11px] font-bold text-stone-400">
                {t("rhythmHint")}
              </span>
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
              {data.last14Days.map((day) => {
                const done = day.sessionCount > 0;
                const isToday = day.date === data.today;
                const shortDay = day.date.slice(8, 10);
                return (
                  <div
                    key={day.date}
                    title={t("dayTooltip", {
                      date: day.date,
                      minutes: day.totalMinutes,
                      sessions: day.sessionCount,
                    })}
                    className={`flex flex-col items-center justify-center py-2 rounded-2xl border text-xs font-black transition-all ${
                      done
                        ? "bg-emerald-100 border-emerald-300 text-emerald-900"
                        : isToday
                        ? "bg-amber-50 border-amber-300 text-amber-800"
                        : "bg-stone-50 border-stone-200/70 text-stone-400"
                    }`}
                  >
                    <span className="text-[10px]">{shortDay}</span>
                    <span className="text-xs mt-0.5">{done ? "🪷" : "·"}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Sessions History */}
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-black text-stone-800">{t("historyTitle")}</h2>
            {sessions.length === 0 ? (
              <p className="text-xs font-semibold text-stone-400 py-4 text-center">
                {t("historyEmpty")}
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {sessions.slice(0, 15).map((s) => {
                  const moodMeta = MOOD_OPTIONS.find((m) => m.id === s.moodAfter);
                  return (
                    <div
                      key={s.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-black text-stone-800">
                          <span>{s.date}</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            {formatDurationLabel(s.durationSeconds)}
                          </span>
                          {moodMeta && (
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-bold">
                              {moodMeta.emoji} {t(`moods.${moodMeta.id}`)}
                            </span>
                          )}
                          {s.coinsAwarded > 0 && (
                            <span className="text-amber-700 font-bold">
                              +{s.coinsAwarded} 🪙
                            </span>
                          )}
                        </div>
                        {s.note && (
                          <p className="text-xs text-stone-500 mt-1 truncate">
                            {s.note}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                        aria-label={t("deleteSession")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
    </Page>
  );
}
