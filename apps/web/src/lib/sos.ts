import type { CharacterId } from "@/lib/characters";

export interface SosProfile {
  onboardedAt: string | null;
  xp: number;
  cleanSince: string; // ISO timestamp
  pledgeCount: number;
  brokenPledgeCount: number;
  lastPledgeDate: string | null; // YYYY-MM-DD
}

export interface SosIncident {
  id: string;
  occurredAt: string; // ISO timestamp
  localDate: string; // YYYY-MM-DD
  localHour: number; // 0..23
  moodBefore: string;
  moodAfter: string;
  triggerReason: string;
  note: string | null;
  wasResisted: boolean;
  createdAt: string;
}

export interface SosCourseCompletion {
  id: string;
  courseId: string;
  xpAwarded: number;
  completedAt: string;
}

export interface SosPageData {
  today: string; // YYYY-MM-DD
  timezone: string;
  userProfile: {
    coins: number;
    currentStreak: number;
    characterId: CharacterId;
    characterName: string;
  };
  sosProfile: SosProfile;
  incidents: SosIncident[];
  courseCompletions: SosCourseCompletion[];
  /** Days confirmed clean; null when migration 23 hasn't been applied yet. */
  cleanDates: string[] | null;
}

/** How far back missed days can be declared (and are nagged about). */
export const SOS_BACKFILL_WINDOW_DAYS = 30;

export interface SosBackfillEntry {
  date: string; // YYYY-MM-DD
  status: "clean" | "relapse";
  /** Required for a relapse: the approximate moment, resolved in the client's timezone. */
  occurredAtIso?: string;
  localHour?: number;
}

// All display text lives in messages under "Sos", looked up by the ids below.

export interface SosRank {
  /** Title: Sos.ranks.<level> */
  level: number;
  minXp: number;
  /** Shown as "legend" instead of its XP threshold. */
  legendary?: boolean;
}

export const SOS_RANKS: SosRank[] = [
  { level: 1, minXp: 0 },
  { level: 2, minXp: 150 },
  { level: 3, minXp: 350 },
  { level: 4, minXp: 650 },
  { level: 5, minXp: 1000 },
  { level: 6, minXp: 1500 },
  { level: 7, minXp: 2500 },
  { level: 8, minXp: 4000 },
  { level: 9, minXp: 6000 },
  { level: 10, minXp: 10000 },
  { level: 11, minXp: 15000 },
  { level: 12, minXp: 25000, legendary: true },
];

export interface SosCourse {
  /** Text: Sos.courses.<id> */
  id: string;
  xp: number;
  badgeTone: "emerald" | "purple" | "rose";
  redirectToMeditation?: boolean;
  /** Steps are Sos.courses.<id>.step1 … step<stepCount> */
  stepCount: number;
}

export const SOS_COURSES: SosCourse[] = [
  { id: "course_01", xp: 150, badgeTone: "emerald", stepCount: 3 },
  {
    id: "course_02",
    xp: 100,
    badgeTone: "purple",
    redirectToMeditation: true,
    stepCount: 3,
  },
  { id: "course_03", xp: 200, badgeTone: "rose", stepCount: 3 },
];

/** Sos.truths.<n>, n = 1 … ONBOARDING_TRUTH_COUNT */
export const ONBOARDING_TRUTH_COUNT = 4;

// Moods and reasons are SAVED in the database as these Vietnamese strings and grouped
// for statistics. Never change the values; translate on display with their id
// (Sos.options.<id>).
const MOOD_BEFORE_IDS = {
  "Cô đơn có tổ chức": "lonely",
  "Rảnh rỗi sinh nông nổi": "idle",
  "Căng thẳng / Stress": "stressed",
  "Chán đời nhẹ": "bored",
  "Mất ngủ lúc khuya": "sleepless",
  "Tò mò vô hại": "curious",
} as const;

const MOOD_AFTER_IDS = {
  "Trống rỗng toàn tập": "empty",
  "Hối hận sâu sắc": "regret",
  "Buồn ngủ ngang": "sleepy",
  "Tự vấn nhân sinh": "existential",
  "Bình thường nhưng mệt": "tired",
} as const;

const TRIGGER_REASON_IDS = {
  "Rảnh quá sinh nông nổi.": "triggerIdle",
  "Thuật toán TikTok / Reels hãm hại": "triggerFeed",
  "Thức khuya sau 23h một mình": "triggerLate",
  "Áp lực công việc / học tập": "triggerPressure",
  "Thói quen cũ tự động kích hoạt": "triggerHabit",
  "Mất ngủ không biết làm gì": "triggerSleepless",
} as const;

export const MOOD_BEFORE_OPTIONS = Object.keys(MOOD_BEFORE_IDS);
export const MOOD_AFTER_OPTIONS = Object.keys(MOOD_AFTER_IDS);
export const TRIGGER_REASON_OPTIONS = Object.keys(TRIGGER_REASON_IDS);

/** Stored as mood_after when an urge was resisted. */
export const SOS_RESISTED_MOOD = "Tự hào giữ được lý trí";
/** Stored when a mood or reason is missing. */
export const SOS_UNKNOWN = "Không rõ";
/** Stored as the reason of a relapse declared afterwards. */
export const SOS_BACKFILL_REASON = "Khai báo bù";

const OPTION_IDS = new Map<string, string>([
  ...Object.entries(MOOD_BEFORE_IDS),
  ...Object.entries(MOOD_AFTER_IDS),
  ...Object.entries(TRIGGER_REASON_IDS),
  [SOS_RESISTED_MOOD, "proud"],
  [SOS_UNKNOWN, "unknown"],
  [SOS_BACKFILL_REASON, "backfilled"],
]);

/** Message id of a stored mood or reason; null for anything else. */
export function sosOptionId(stored: string): string | null {
  return OPTION_IDS.get(stored) ?? null;
}

/** The stored mood or reason behind a message id; null for an unknown id. */
export function sosStoredOption(id: unknown): string | null {
  for (const [stored, optionId] of OPTION_IDS) if (optionId === id) return stored;
  return null;
}

/** Labels: Sos.checklist.<id> */
export const SOS_DISTRACTION_CHECKLIST = [
  { id: "water", emoji: "💧" },
  { id: "leave", emoji: "🚪" },
  { id: "pushup", emoji: "💪" },
  { id: "wifi", emoji: "📵" },
] as const;

export interface SosBadge {
  /** Text: Sos.badges.<id> */
  id: string;
  emoji: string;
  unlocked: boolean;
}

export function shiftDateStr(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function dateInTimezone(iso: string, timezone: string): string {
  const date = new Date(iso);
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(date);
  }
}

/**
 * Past days (newest first, today excluded) since onboarding that have neither an
 * incident nor a clean confirmation.
 */
export function undeclaredPastDays(
  onboardedDate: string,
  today: string,
  declared: ReadonlySet<string>
): string[] {
  const days: string[] = [];
  for (let i = 1; i <= SOS_BACKFILL_WINDOW_DAYS; i++) {
    const d = shiftDateStr(today, -i);
    if (d < onboardedDate) break;
    if (!declared.has(d)) days.push(d);
  }
  return days;
}

export function getRankForXp(xp: number): {
  current: SosRank;
  next: SosRank | null;
  progressPct: number;
  xpToNext: number;
} {
  let current = SOS_RANKS[0];
  let next: SosRank | null = SOS_RANKS[1] ?? null;

  for (let i = 0; i < SOS_RANKS.length; i++) {
    if (xp >= SOS_RANKS[i].minXp) {
      current = SOS_RANKS[i];
      next = SOS_RANKS[i + 1] ?? null;
    }
  }

  if (!next) {
    return { current, next: null, progressPct: 100, xpToNext: 0 };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const gained = Math.max(0, xp - current.minXp);
  const progressPct = Math.min(100, Math.round((gained / span) * 100));
  return {
    current,
    next,
    progressPct,
    xpToNext: Math.max(0, next.minXp - xp),
  };
}

export interface SosComputedStats {
  cleanDays: number;
  totalRelapses: number;
  totalResisted: number;
  willpowerPct: number;
  kpiHumanPct: number;
  lonelinessPct: number;
  handStatus: "resting" | "warning";
  peakHourLabel: string;
  peakHour: number | null;
  willpowerSeries: { date: string; value: number }[];
  willpowerDeltaPct: number;
  heatmapDays: {
    date: string;
    status: "clean" | "relapse" | "today" | "resisted" | "unknown";
  }[];
  /** `hour`: two digits, the hour the bucket is named after. */
  hourBuckets: { hour: string; count: number; isPeak: boolean }[];
  badges: SosBadge[];
  unlockedBadgeCount: number;
}

export function computeSosStats(
  sosProfile: SosProfile,
  incidents: SosIncident[],
  courseCompletions: SosCourseCompletion[],
  today: string,
  cleanDates: string[] | null
): SosComputedStats {
  const relapses = incidents.filter((i) => !i.wasResisted);
  const resisted = incidents.filter((i) => i.wasResisted);

  const cleanSinceMs = Date.parse(sosProfile.cleanSince);
  const nowMs = Date.now();
  const cleanDays = Number.isFinite(cleanSinceMs)
    ? Math.max(0, Math.floor((nowMs - cleanSinceMs) / 86_400_000))
    : 0;

  // Relapse dates map
  const relapseDates = new Set(relapses.map((r) => r.localDate));
  const resistedDates = new Set(resisted.map((r) => r.localDate));
  const relapsedToday = relapseDates.has(today);
  // Without the clean-days table we can't tell undeclared from clean, so keep the
  // old assumption that every day without a relapse was clean.
  const confirmedClean = cleanDates ? new Set(cleanDates) : null;
  const isUndeclared = (d: string) =>
    confirmedClean !== null &&
    d !== today &&
    !confirmedClean.has(d) &&
    !relapseDates.has(d) &&
    !resistedDates.has(d);

  // 12-week heatmap (84 days, oldest -> newest)
  const heatmapDays: SosComputedStats["heatmapDays"] = [];
  let cleanInWindow = 0;
  let knownInWindow = 0;
  for (let i = 83; i >= 0; i--) {
    const d = shiftDateStr(today, -i);
    if (isUndeclared(d)) {
      heatmapDays.push({ date: d, status: "unknown" });
      continue;
    }
    knownInWindow += 1;
    if (relapseDates.has(d)) {
      heatmapDays.push({ date: d, status: "relapse" });
    } else if (d === today) {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "today" });
    } else if (resistedDates.has(d)) {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "resisted" });
    } else {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "clean" });
    }
  }

  const kpiHumanPct =
    Math.round((cleanInWindow / Math.max(1, knownInWindow)) * 1000) / 10;

  // Willpower % (starts at 50, +4 per clean day, +5 per resisted, -12 per relapse in last 14d, clamped 5..100)
  const fourteenDaysAgo = shiftDateStr(today, -13);
  const recentRelapses = relapses.filter((r) => r.localDate >= fourteenDaysAgo).length;
  const recentResisted = resisted.filter((r) => r.localDate >= fourteenDaysAgo).length;
  const willpowerPct = Math.max(
    5,
    Math.min(100, Math.round(45 + cleanDays * 4 + recentResisted * 6 - recentRelapses * 14))
  );

  // Humorous "Độ ế toàn phần" derived gently from clean streak
  const lonelinessPct = Math.max(
    50,
    Math.round((99.9 - Math.min(cleanDays, 30) * 0.4) * 10) / 10
  );

  // 10-point willpower stock series over last 10 days
  const willpowerSeries: { date: string; value: number }[] = [];
  let running = 52;
  for (let i = 9; i >= 0; i--) {
    const d = shiftDateStr(today, -i);
    if (relapseDates.has(d)) {
      running = Math.max(10, running - 18);
    } else if (resistedDates.has(d)) {
      running = Math.min(100, running + 9);
    } else if (!isUndeclared(d)) {
      running = Math.min(100, running + 5);
    }
    willpowerSeries.push({ date: d, value: running });
  }
  const firstVal = willpowerSeries[0]?.value ?? 50;
  const lastVal = willpowerSeries[willpowerSeries.length - 1]?.value ?? 50;
  const willpowerDeltaPct =
    firstVal > 0 ? Math.round(((lastVal - firstVal) / firstVal) * 100) : 0;

  // Golden hour buckets: 08h (6-10), 12h (11-14), 17h (15-18), 21h (19-21), 23h (22-23), 01h (0-5)
  const bucketDefs = [
    { hour: "08", test: (h: number) => h >= 6 && h <= 10 },
    { hour: "12", test: (h: number) => h >= 11 && h <= 14 },
    { hour: "17", test: (h: number) => h >= 15 && h <= 18 },
    { hour: "21", test: (h: number) => h >= 19 && h <= 21 },
    { hour: "23", test: (h: number) => h >= 22 && h <= 23 },
    { hour: "01", test: (h: number) => h >= 0 && h <= 5 },
  ];
  const rawCounts = bucketDefs.map((b) => ({
    hour: b.hour,
    count: relapses.filter((r) => b.test(r.localHour)).length,
  }));
  const maxCount = Math.max(0, ...rawCounts.map((b) => b.count));
  const hourBuckets = rawCounts.map((b) => ({
    ...b,
    isPeak: maxCount > 0 && b.count === maxCount,
  }));

  // Most frequent exact hour
  let peakHour: number | null = null;
  if (relapses.length > 0) {
    const hourFreq = new Map<number, number>();
    for (const r of relapses) {
      hourFreq.set(r.localHour, (hourFreq.get(r.localHour) ?? 0) + 1);
    }
    let bestCount = -1;
    for (const [h, c] of hourFreq.entries()) {
      if (c > bestCount) {
        bestCount = c;
        peakHour = h;
      }
    }
  }
  const peakHourLabel =
    peakHour !== null ? `${String(peakHour).padStart(2, "0")}:00` : "23:00";

  // 10 Achievements / Badges
  const uniqueCourses = new Set(courseCompletions.map((c) => c.courseId)).size;
  const badges: SosBadge[] = [
    {
      id: "onboard",
      emoji: "🪪",
      unlocked: Boolean(sosProfile.onboardedAt),
    },
    {
      id: "day_1",
      emoji: "🌱",
      unlocked: cleanDays >= 1,
    },
    {
      id: "day_3",
      emoji: "🛡️",
      unlocked: cleanDays >= 3,
    },
    {
      id: "day_7",
      emoji: "🏅",
      unlocked: cleanDays >= 7,
    },
    {
      id: "day_14",
      emoji: "🏆",
      unlocked: cleanDays >= 14,
    },
    {
      id: "day_30",
      emoji: "👑",
      unlocked: cleanDays >= 30,
    },
    {
      id: "first_pledge",
      emoji: "🤝",
      unlocked: sosProfile.pledgeCount >= 1,
    },
    {
      id: "first_resist",
      emoji: "⚡",
      unlocked: resisted.length >= 1,
    },
    {
      id: "student",
      emoji: "🎓",
      unlocked: uniqueCourses >= 1,
    },
    {
      id: "xp_1000",
      emoji: "💎",
      unlocked: sosProfile.xp >= 1000,
    },
  ];

  return {
    cleanDays,
    totalRelapses: relapses.length,
    totalResisted: resisted.length,
    willpowerPct,
    kpiHumanPct,
    lonelinessPct,
    handStatus: relapsedToday ? "warning" : "resting",
    peakHourLabel,
    peakHour,
    willpowerSeries,
    willpowerDeltaPct,
    heatmapDays,
    hourBuckets,
    badges,
    unlockedBadgeCount: badges.filter((b) => b.unlocked).length,
  };
}
