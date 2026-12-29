import "server-only";

import type { Supabase } from "@/app/[locale]/actions/_shared";
import { dateInTimezone } from "./coop";
import { evaluateFreezeMilestones, ratchetStage, STREAK_FREEZE_COST, todayInTimezone } from "./game";
import {
  checkpoint,
  compact,
  initialState,
  parseState,
  repairOffer,
  resolveStreak,
  safeThrough,
  shiftDay,
  STREAK_WINDOW_DAYS,
  type RepairOffer,
  type StreakHistory,
  type StreakState,
} from "./streak";
import type { HabitFrequency } from "./types";

// `profiles.current_streak` and `last_active_date` are a cache of what lib/streak
// derives from history, for readers that only see the profile row (neighbours,
// badges, the feature pages). `last_active_date` holds the last day the streak is
// safe through. The state itself is in `preferences.streak_state`.

interface StreakContext {
  userId: string;
  today: string;
  isNew: boolean;
  history: StreakHistory;
  profile: {
    coins: number;
    streak: number;
    lastActive: string | null;
    freezes: number;
    petStage: number;
    onVacation: boolean;
    preferences: Record<string, unknown>;
  };
}

/** Null when the profile can't be read (e.g. `preferences` not migrated yet). */
export async function readStreak(supabase: Supabase, userId: string): Promise<StreakContext | null> {
  const { data: p, error } = await supabase
    .from("profiles")
    .select("timezone, coins, current_streak, last_active_date, streak_freezes, pet_stage, vacation_mode, preferences")
    .eq("id", userId)
    .maybeSingle();
  if (error || !p) return null;

  const timezone = p.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const preferences = (p.preferences as Record<string, unknown>) || {};
  const saved = parseState(preferences.streak_state);
  const windowStart = shiftDay(today, -STREAK_WINDOW_DAYS);
  const since = saved?.base && saved.base.date < windowStart ? saved.base.date : windowStart;

  const [habits, logs, sits, weights] = await Promise.all([
    supabase.from("habits").select("id, type, frequency, created_at, archived_at").eq("user_id", userId),
    supabase
      .from("habit_logs")
      .select("habit_id, date")
      .eq("user_id", userId)
      .eq("is_completed", true)
      .gte("date", since)
      .order("date", { ascending: false }),
    // Only rewarded ones: too short a sit, or a back-dated weight, never counted.
    supabase.from("meditation_sessions").select("date").eq("user_id", userId).gt("coins_awarded", 0).gte("date", since),
    supabase.from("weight_logs").select("date").eq("user_id", userId).gt("coins_awarded", 0).gte("date", since),
  ]);
  // Never judge a streak on history that failed to load.
  if (habits.error || logs.error) return null;

  const todo = (habits.data ?? []).filter((h) => h.type !== "negative");
  const todoIds = new Set(todo.map((h) => h.id as string));
  const active = new Set<string>();
  const doneByHabit = new Map<string, Set<string>>();
  for (const log of (logs.data ?? []) as { habit_id: string; date: string }[]) {
    // For a "don't do this" habit, completed means slipped.
    if (!todoIds.has(log.habit_id)) continue;
    active.add(log.date);
    const dates = doneByHabit.get(log.habit_id) ?? new Set<string>();
    doneByHabit.set(log.habit_id, dates.add(log.date));
  }
  for (const row of [...(sits.data ?? []), ...(weights.data ?? [])]) active.add(row.date as string);

  const stored = {
    streak: p.current_streak ?? 0,
    lastActive: (p.last_active_date as string | null) ?? null,
    onVacation: Boolean(p.vacation_mode),
  };
  return {
    userId,
    today,
    isNew: !saved,
    history: {
      state: saved ?? initialState(stored, active, today),
      active,
      doneByHabit,
      habits: todo.map((h) => ({
        id: h.id as string,
        frequency: (h.frequency as HabitFrequency | null) ?? { type: "daily" },
        createdOn: h.created_at ? dateInTimezone(new Date(h.created_at), timezone) : "0000-01-01",
        archivedOn: h.archived_at ? dateInTimezone(new Date(h.archived_at), timezone) : null,
      })),
    },
    profile: {
      coins: p.coins ?? 0,
      ...stored,
      freezes: p.streak_freezes ?? 0,
      petStage: p.pet_stage ?? 0,
      preferences,
    },
  };
}

async function save(
  supabase: Supabase,
  ctx: StreakContext,
  state: StreakState,
  changes: { freezes?: number; coins?: number; preferences?: Record<string, unknown>; vacation_mode?: boolean } = {}
): Promise<{ streak: number; error?: string }> {
  const history = { ...ctx.history, state };
  const freezes = changes.freezes ?? ctx.profile.freezes;
  const { streak, spent } = resolveStreak(history, ctx.today, freezes);
  const { error } = await supabase
    .from("profiles")
    .update({
      current_streak: streak,
      last_active_date: safeThrough(history, ctx.today, spent),
      pet_stage: ratchetStage(ctx.profile.petStage, streak),
      preferences: { ...ctx.profile.preferences, ...changes.preferences, streak_state: state },
      ...(changes.freezes !== undefined && { streak_freezes: changes.freezes }),
      ...(changes.coins !== undefined && { coins: changes.coins }),
      ...(changes.vacation_mode !== undefined && { vacation_mode: changes.vacation_mode }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", ctx.userId);
  return { streak, error: error?.message };
}

/**
 * Brings the streak in line with history. Call after anything that adds or removes
 * activity. Spends freezes once something is done today, and grants milestone ones.
 */
export async function settleStreak(
  supabase: Supabase,
  userId: string,
  opts: { slippedToday?: boolean } = {}
): Promise<{ streak?: number; error?: string }> {
  const ctx = await readStreak(supabase, userId);
  if (!ctx) return { error: "streak_unavailable" };
  const { today, history, profile } = ctx;

  if (opts.slippedToday !== undefined) {
    const others = history.state.slips.filter((d) => d !== today);
    history.state = { ...history.state, slips: opts.slippedToday ? [...others, today] : others };
  }

  let freezes = profile.freezes;
  const { streak, spent } = resolveStreak(history, today, freezes);
  if (spent.length > 0 && history.active.has(today)) {
    freezes -= spent.length;
    history.state = { ...history.state, covered: [...history.state.covered, ...spent] };
  }

  const claimed = (profile.preferences.claimed_freeze_milestones as number[]) || [];
  // Only on a day something was done, so opening the app never hands out rewards.
  const reward = history.active.has(today)
    ? evaluateFreezeMilestones(streak, claimed)
    : { freezesGranted: 0, newlyClaimed: [] };
  freezes += reward.freezesGranted;

  return save(supabase, ctx, compact(history, today), {
    freezes,
    preferences: reward.freezesGranted
      ? { claimed_freeze_milestones: [...claimed, ...reward.newlyClaimed] }
      : undefined,
  });
}

export interface StreakSummary {
  streak: number;
  freezesPending: number;
  petStage: number;
  repair: (RepairOffer & { cost: number }) | null;
  /** Full days without any activity before today. 0 when active yesterday or never. */
  daysAway: number;
}

const withCost = (offer: RepairOffer | null) =>
  offer && { ...offer, cost: offer.freezesToBuy * STREAK_FREEZE_COST };

/** For the dashboard. Also refreshes the cached columns when they have gone stale. */
export async function loadStreak(supabase: Supabase, userId: string): Promise<StreakSummary | null> {
  const ctx = await readStreak(supabase, userId);
  if (!ctx) return null;
  const { today, history, profile } = ctx;
  const { streak, spent } = resolveStreak(history, today, profile.freezes);
  if (ctx.isNew || streak !== profile.streak || safeThrough(history, today, spent) !== profile.lastActive) {
    if (ctx.isNew) await save(supabase, ctx, history.state);
    // Rendering must not write back `preferences`: an action may be changing them.
    else
      await supabase
        .from("profiles")
        .update({
          current_streak: streak,
          last_active_date: safeThrough(history, today, spent),
          pet_stage: ratchetStage(profile.petStage, streak),
        })
        .eq("id", userId);
  }
  const { base } = history.state;
  const last = [...history.active, ...(base && base.streak > 0 ? [base.date] : [])]
    .filter((d) => d < today)
    .sort()
    .pop();
  let daysAway = 0;
  if (last && !profile.onVacation) while (daysAway < 365 && shiftDay(last, daysAway + 1) < today) daysAway++;
  return {
    streak,
    freezesPending: history.active.has(today) ? 0 : spent.length,
    petStage: ratchetStage(profile.petStage, streak),
    repair: profile.onVacation ? null : withCost(repairOffer(history, today, profile.freezes)),
    daysAway,
  };
}

export async function currentRepair(supabase: Supabase, userId: string): Promise<StreakSummary["repair"]> {
  const ctx = await readStreak(supabase, userId);
  return ctx ? withCost(repairOffer(ctx.history, ctx.today, ctx.profile.freezes)) : null;
}

/** Uses the freezes at hand, buys the missing ones, and closes the latest gap. */
export async function repairStreak(supabase: Supabase, userId: string): Promise<{ streak?: number; error?: string }> {
  const ctx = await readStreak(supabase, userId);
  if (!ctx) return { error: "streak_unavailable" };
  const { today, history, profile } = ctx;
  const offer = withCost(repairOffer(history, today, profile.freezes));
  if (!offer) return { error: "nothing_to_repair" };
  if (profile.coins < offer.cost) return { error: "not_enough_coins" };
  const { spent } = resolveStreak(history, today, offer.missedDays);
  return save(
    supabase,
    ctx,
    { ...history.state, covered: [...history.state.covered, ...spent] },
    { freezes: 0, coins: profile.coins - offer.cost }
  );
}

/** Call before changing a habit's schedule or type. */
export async function checkpointStreak(supabase: Supabase, userId: string): Promise<void> {
  const ctx = await readStreak(supabase, userId);
  if (ctx) await save(supabase, ctx, checkpoint(ctx.history, ctx.today));
}

/**
 * Starts or ends a vacation. Starting one also excuses the days just missed, so
 * switching it on late still works.
 */
export async function setStreakPause(supabase: Supabase, userId: string, on: boolean): Promise<{ error?: string }> {
  const ctx = await readStreak(supabase, userId);
  if (!ctx) return { error: "streak_unavailable" };
  const { today, history } = ctx;
  const { state } = history;
  const open = state.pauses.some((p) => !p.to);
  let pauses = state.pauses;
  if (on && !open) {
    const { spent } = resolveStreak(history, today, STREAK_WINDOW_DAYS);
    pauses = [...pauses, { from: [today, ...spent].sort()[0], to: null }];
  } else if (!on) {
    const yesterday = shiftDay(today, -1);
    pauses = pauses.map((p) => (p.to ? p : { ...p, to: yesterday })).filter((p) => !p.to || p.from <= p.to);
  }
  return save(supabase, ctx, { ...state, pauses }, { vacation_mode: on });
}
