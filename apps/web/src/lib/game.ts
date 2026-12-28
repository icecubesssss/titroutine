// Pure, framework-agnostic game rules. Safe to import from server or client so
// the UI and the server actions always agree on derived state.

export const COINS_PER_HABIT = 10;
/**
 * Minimum streak (≈ days together) required to *unlock* each pet stage
 * (index === stage, 0..6). Mirrors the age-based evolution in the design bible.
 *
 * Pacing ("vừa phải", ~4 months): the egg hatches on day 7 — long enough that a
 * 3-day fluke no longer pops a rabbit — and the final form lands around day 120.
 */
export const STAGE_STREAK_THRESHOLDS = [0, 7, 21, 42, 70, 105, 120] as const;

/**
 * Highest stage a given streak alone unlocks. This is the *floor* for the real
 * pet stage; the stored stage may be higher because evolution never reverses
 * (see {@link ratchetStage}).
 */
export function stageFromStreak(streak: number): number {
  let stage = 0;
  for (let i = 0; i < STAGE_STREAK_THRESHOLDS.length; i++) {
    if (streak >= STAGE_STREAK_THRESHOLDS[i]) stage = i;
  }
  return stage;
}

/**
 * The pet's real stage. Evolution is a permanent milestone, not a fragile mirror
 * of the current streak: once a stage is reached it is kept even if the streak
 * later breaks. Reaching the *next* stage still requires building the streak back
 * up to its threshold. This is the single source of truth for `pet_stage`.
 */
export function ratchetStage(storedStage: number | null | undefined, streak: number): number {
  return Math.max(storedStage ?? 0, stageFromStreak(streak));
}

/** Current date as YYYY-MM-DD in the given IANA timezone. */
export function todayInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone || "UTC" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(new Date());
  }
}

/** Whole-day difference between two YYYY-MM-DD strings (to - from). */
export function daysBetween(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.POSITIVE_INFINITY;
  return Math.round((to - from) / 86_400_000);
}

/**
 * Given the previous streak + last active date, compute the streak after the
 * user is active again on `today`. Activity on a day already counted is a no-op.
 */
export function nextStreak(
  previousStreak: number,
  lastActiveDate: string | null,
  today: string,
  availableFreezes: number = 0
): { newStreak: number; freezesUsed: number } {
  if (!lastActiveDate) return { newStreak: 1, freezesUsed: 0 };
  const diff = daysBetween(lastActiveDate, today);
  if (diff <= 0) return { newStreak: previousStreak, freezesUsed: 0 }; // same day (or clock skew) — already counted
  if (diff === 1) return { newStreak: previousStreak + 1, freezesUsed: 0 }; // consecutive day
  
  // A gap broke the streak. Check if we have enough freezes to cover the gap.
  // E.g., if lastActive is Monday and today is Wednesday, diff is 2. The missed day is Tuesday (gap = 1).
  const gap = diff - 1;
  if (availableFreezes >= gap) {
    // Used freezes to keep the streak alive. The completion today increments the streak.
    return { newStreak: previousStreak + 1, freezesUsed: gap };
  }
  
  return { newStreak: 1, freezesUsed: 0 }; // Not enough freezes, streak resets
}

/** Coins for one streak freeze (buyFreezeAction). */
export const STREAK_FREEZE_COST = 50;

/**
 * Streak milestones that award +1 streak freeze when reached (e.g. 3, 7, 14, 30, 60, 100, 150, 200, 365 days).
 */
export const STREAK_FREEZE_MILESTONES = [3, 7, 14, 30, 60, 100, 150, 200, 365] as const;

/**
 * Check if the new streak reaches any unclaimed milestones.
 * Returns the list of newly achieved milestones and the total freezes to grant.
 */
export function evaluateFreezeMilestones(
  newStreak: number,
  claimedMilestones: number[] = []
): { newlyClaimed: number[]; freezesGranted: number } {
  const newlyClaimed: number[] = [];
  for (const milestone of STREAK_FREEZE_MILESTONES) {
    if (newStreak >= milestone && !claimedMilestones.includes(milestone)) {
      newlyClaimed.push(milestone);
    }
  }
  return {
    newlyClaimed,
    freezesGranted: newlyClaimed.length,
  };
}

/**
 * The stored streak only changes when a habit is completed, so after missed days
 * it would keep showing a number that no longer exists. This is what the streak
 * really is right now: still alive while the missed days are covered by freezes
 * (they get spent on the next completion, see nextStreak), otherwise broken (0).
 */
export function effectiveStreak(
  storedStreak: number,
  lastActiveDate: string | null,
  today: string,
  availableFreezes: number = 0
): { streak: number; freezesPending: number } {
  if (!lastActiveDate) return { streak: storedStreak, freezesPending: 0 };
  const missedDays = Math.max(0, daysBetween(lastActiveDate, today) - 1);
  if (missedDays === 0) return { streak: storedStreak, freezesPending: 0 };
  if (availableFreezes >= missedDays) return { streak: storedStreak, freezesPending: missedDays };
  return { streak: 0, freezesPending: 0 };
}

// ── Bond (affection_level) ───────────────────────────────────────────────────
export const AFFECTION_MAX = 100;
