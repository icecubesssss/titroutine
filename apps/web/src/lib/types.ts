import type { NavChoice } from "./nav";
import type { Worn } from "./wardrobe";
import type { CharacterId } from "./characters";
import type { CoopKind } from "./coop";
import type { HabitMark } from "./habit_mark";

export type FrequencyType = "daily" | "specific_days" | "x_times_a_week";

export type HabitType = "boolean" | "timer" | "counter" | "negative";
export type TimeOfDay = "morning" | "afternoon" | "evening" | "anytime";

export interface HabitFrequency {
  type: FrequencyType;
  days?: number[]; // 0=Sun, 1=Mon... Used for specific_days
  timesPerWeek?: number; // 1..6, used for x_times_a_week
}

export interface HabitConfig {
  target_time?: number; // seconds, for timer habits
  target_count?: number; // for counter habits
  focus_mode?: "strict" | "normal"; // focus mode for timer habits
}

export interface HabitWithLog {
  id: string;
  title: string;
  type: HabitType;
  config: HabitConfig;
  frequency: HabitFrequency;
  timeOfDay: TimeOfDay;
  /** YYYY-MM-DD (user's timezone) the habit was created; days before it are never "missed". */
  createdAt?: string;
  isCompleted: boolean;
  /** Explicitly marked as failed for the selected day (never also completed). */
  isFailed?: boolean;
  value: number | null;
  isPrivate?: boolean;
  weeklyLogs?: Record<string, boolean>; // map of date YYYY-MM-DD to completion status
  weeklyFailed?: Record<string, boolean>; // map of date YYYY-MM-DD to failed status
  /** Box (empty, ✓, ✗) of each logged day of the week. For a negative habit ✗ = slipped. */
  weeklyMarks?: Record<string, HabitMark>;
  /** Days in a row — or weeks in a row for an x_times_a_week habit. */
  streak?: number;
  /** Habit strength 0..100 (Loop-style moving average, see lib/habit_strength.ts). */
  strength?: number;
}

export interface ProfileSummary {
  id: string;
  coins: number;
  currentStreak: number;
  /** Streak-driven appearance stage (egg → … → woman). Unchanged by feeding. */
  petStage: number;
  timezone: string;
  username: string | null;
  lastCheckinDate: string | null;
  streakFreezes: number;
  /** Freezes that will be spent on the next completion to cover missed days. */
  streakFreezesPending: number;
  // ── Nurture axis (feeding) ──────────────────────────────────────────────
  /** Bond points with the companion (0..100), raised by co-op, meditation, … */
  affection: number;
  focusTokens: number;
  /** Vacation mode: keeps the streak from breaking. */
  vacationMode: boolean;
  // ── Companion character ─────────────────────────────────────────────────
  /** Which sprite set renders the companion (see lib/characters.ts). */
  characterId: CharacterId;
  /** Resolved display name: the user's custom name, else the character default. */
  characterName: string;
  /** True when the user has set a custom name (so the form can show/clear it). */
  hasCustomCharacterName: boolean;
  /** Who may drop by. */
  visitPrivacy: VisitPrivacy;
  /** Highest streak milestone the badge-unlock celebration has already shown for. */
  badgeMilestoneSeen: number;
  /** Last "what's new" version the user dismissed (see lib/announcements.ts). */
  whatsNewSeen: string | null;
  /** Custom user UI preferences (calendar view, task view, claimed freeze milestones). */
  preferences?: UserPreferences;
}

export interface UserPreferences {
  activeTab?: "habits" | "tasks";
  calendarView?: "week" | "month" | "year";
  taskView?: "kanban" | "list" | "calendar" | "week" | "month";
  claimedFreezeMilestones?: number[];
  /** Features shown in the navigation (lib/nav.ts). */
  nav?: NavChoice;
}

export type VisitPrivacy = "friends" | "nobody";

// ── Neighbour visits & co-op (migration 11) ───────────────────────────────────

/** One side of a visit, with everything needed to draw their companion. */
export interface VisitParticipant {
  id: string;
  username: string | null;
  characterId: CharacterId;
  characterName: string;
  /** Clothes the companion has on. */
  worn: Worn;
}

/**
 * The visit the current user is currently part of, on either side. The room being
 * rendered is ALWAYS the host's room, so `isHost` decides whether the user is
 * looking at their own place with a guest in it, or at someone else's.
 */
export interface ActiveVisit {
  id: string;
  host: VisitParticipant;
  visitor: VisitParticipant;
  /** True when the current user is the host. */
  isHost: boolean;
  /** True when the current user opened the session ("I went over" / "I invited"). */
  initiatedByMe: boolean;
  startedAt: string;
  /** The other person — whichever side the current user is not. */
  partner: VisitParticipant;
}

/** A co-op interaction someone sent us whose reward is still waiting. */
export interface PendingCoop {
  id: string;
  kind: CoopKind;
  actorUsername: string | null;
  actorCharacterName: string;
  createdAt: string;
}

// ── Feedback chat (migration 15) ──────────────────────────────────────────────

export interface FeedbackMessage {
  id: string;
  /** True for a reply from the developer/admin. */
  fromAdmin: boolean;
  body: string;
  createdAt: string;
}

/** One row in the admin inbox: a user's conversation. */
export interface FeedbackThreadSummary {
  userId: string;
  username: string | null;
  lastBody: string;
  lastAt: string;
  /** User messages the admin hasn't read yet. */
  unread: number;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  notes: string | null;
  status: "todo" | "in_progress" | "done";
  priority: "low" | "medium" | "high";
  assigneeType: "self" | "pet";
  focusDuration: number; // in minutes
  isPrivate?: boolean;
  deadline: string | null;
  /** The yearly goal this is a step of. Undefined until migration 24 has been run. */
  goalId?: string | null;
  /** The bigger step (a month, say) this one is part of. */
  parentId?: string | null;
  /** A step for a whole week or month, whose last day is then the deadline. Null for a plain day. */
  period?: "week" | "month" | null;
  createdAt: string;
  updatedAt: string;
  /** When it was last moved to "in progress". Undefined until migration 26 has been run. */
  startedAt?: string | null;
  /** Undefined until migration 24 has been run, and right after an optimistic change. */
  completedAt?: string | null;
}

export interface InventorySummary {
  equippedItems: Record<string, string>;
  unlockedItems: string[];
}

/** A purchased streak-milestone badge hanging in the room (see lib/badges.ts). */
export interface OwnedBadge {
  key: string;
  visible: boolean;
  x: number;
  y: number;
}

export interface SocialVibe {
  id: string;
  senderId: string;
  senderUsername: string;
  vibeType: string;
}

/** A streak that just broke and can still be bought back today. */
export interface StreakRepair {
  streak: number;
  missedDays: number;
  freezesToBuy: number;
  cost: number;
}

export interface DashboardData {
  /** Habits due yesterday that were neither ticked nor marked as missed. */
  yesterdayOpen: { id: string; title: string }[];
  streakRepair: StreakRepair | null;
  /** Full days without any activity before today. */
  daysAway: number;
  profile: ProfileSummary;
  habits: HabitWithLog[];
  inventory: InventorySummary;
  today: string; // YYYY-MM-DD in the user's timezone
  email: string | null;
  currentDate: string;
  isToday: boolean;
  weekDates?: string[]; // Array of YYYY-MM-DD for the current week (Mon-Sun)
  pendingVibes: SocialVibe[];
  moodLogs?: Record<string, { mood: string; activities: string[]; note: string | null }>;
  tasks: Task[];
  /** The visit in progress on either side, or null when nobody is over. */
  activeVisit: ActiveVisit | null;
  /** Co-op rewards sent to us while we were away, waiting to be claimed. */
  pendingCoops: PendingCoop[];
  /** How many times we already sent each co-op kind today (drives the daily cap). */
  coopUsedToday: Partial<Record<CoopKind, number>>;
  /** Streak-milestone badges the user has purchased. */
  badges: OwnedBadge[];
}

export interface NeighborSummary {
  id: string;
  username: string | null;
  petStage: number;
  currentStreak: number;
  /** Their chosen character, so their companion renders correctly in our room. */
  characterId: CharacterId;
  characterName: string;
}

export interface NeighborData {
  profile: {
    id: string;
    username: string | null;
    petStage: number;
    currentStreak: number;
    affection: number;
    characterId: CharacterId;
    characterName: string;
  };
  equippedItems: Record<string, string>;
  publicTasks: Task[];
  publicHabits: HabitWithLog[];
}

