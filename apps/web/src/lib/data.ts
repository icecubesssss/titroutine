import { wornFrom } from "./wardrobe";
import "server-only";

import { createClient } from "@/utils/supabase/server";
import { getTranslations } from "next-intl/server";
import { format, parseISO, startOfWeek, addDays } from "date-fns";
import {
  ratchetStage,
  effectiveStreak,
  todayInTimezone,
} from "./game";
import { WHATS_NEW_VERSION } from "./announcements";
import { characterDisplayName, getCharacter } from "./characters";
import { isCoopKind } from "./coop";
import { parseNavChoice } from "./nav";
import { countCoopsSentToday } from "./coop_server";
import { isScheduledDay, weeklyQuotaStreak, weeklyTarget } from "./habit_schedule";
import { loadStreak } from "./streak_server";
import { habitStrength } from "./habit_strength";
import { readMark, type HabitMark } from "./habit_mark";
import type {
  ActiveVisit,
  DashboardData,
  HabitConfig,
  HabitType,
  HabitWithLog,
  HabitFrequency,
  TimeOfDay,
  VisitParticipant,
} from "./types";

interface HabitRow {
  id: string;
  title: string;
  type: HabitType | null;
  config: HabitConfig | null;
  frequency: HabitFrequency | null;
  time_of_day: TimeOfDay | null;
  created_at: string | null;
}

interface LogRow {
  habit_id: string;
  is_completed: boolean | null;
  /** Added in migration 14 — absent until it is applied. */
  is_failed?: boolean | null;
  value: number | null;
  date: string;
}

/** YYYY-MM-DD of a timestamp as seen in the given IANA timezone. */
export function calendarDateIn(timezone: string, timestamp: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone || "UTC" }).format(new Date(timestamp));
  } catch {
    return timestamp.slice(0, 10);
  }
}

export function calculateStreak(completedDates: Set<string>, todayStr: string, frequency: HabitFrequency): number {
  // Weekly-quota habits streak in weeks, not days.
  const target = weeklyTarget(frequency);
  if (target > 0) return weeklyQuotaStreak(completedDates, todayStr, target);

  let streak = 0;
  let currentDateObj = parseISO(todayStr);
  
  for (let i = 0; i < 365; i++) {
    const dateStr = format(currentDateObj, "yyyy-MM-dd");
    const isToday = dateStr === todayStr;
    const completed = completedDates.has(dateStr);
    const scheduled = isScheduledDay(currentDateObj, frequency);
    
    if (isToday) {
      if (completed) {
        streak++;
      }
    } else {
      if (scheduled) {
        if (completed) {
          streak++;
        } else {
          break;
        }
      }
    }
    
    currentDateObj = addDays(currentDateObj, -1);
  }
  
  return streak;
}

/**
 * Loads everything the home screen needs for the signed-in user, scoped to
 * "today" in their own timezone. Returns null when there is no session.
 */
export async function getDashboard(targetDateStr?: string): Promise<DashboardData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  // Falls back to the default locale when called from an API route.
  const tHome = await getTranslations("Home");

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "username, timezone, coins, current_streak, pet_stage, last_checkin_date, streak_freezes, last_active_date, affection_level, focus_tokens, vacation_mode, character_id, character_name, visit_privacy, badge_milestone_seen"
    )
    .eq("id", user.id)
    .maybeSingle();

  const timezone = profile?.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const targetDate = targetDateStr || today;
  const isToday = targetDate === today;
  const vacationMode = Boolean(profile?.vacation_mode);
  const yesterday = format(addDays(parseISO(today), -1), "yyyy-MM-dd");

  const targetDateObj = parseISO(targetDate);
  const weekStart = startOfWeek(targetDateObj, { weekStartsOn: 1 });
  const weekDates = Array.from({ length: 7 }).map((_, i) => format(addDays(weekStart, i), "yyyy-MM-dd"));

  const [
    { data: habitRows },
    { data: logRows },
    { data: inventoryData },
    { data: vibeRows },
    { data: beanRows },
    { data: taskRows },
    { data: allCompletedLogs },
    { data: visitRow },
    { data: coopRows },
    { data: badgeRows },
    { data: whatsNewRow },
    { data: preferencesRow },
    coopUsedToday,
    streakSummary,
    { data: yesterdayRows }
  ] = await Promise.all([
    supabase
      .from("habits")
      .select("id, title, type, config, frequency, time_of_day, created_at")
      .eq("user_id", user.id)
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("habit_logs")
      // "*" rather than a column list so the dashboard keeps loading on a DB
      // where migration 14 (is_failed) hasn't been applied yet.
      .select("*")
      .eq("user_id", user.id)
      .gte("date", weekDates[0])
      .lte("date", weekDates[6]),
    supabase
      .from("inventory")
      .select("equipped_items, unlocked_items")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("social_vibes")
      .select("id, sender_id, vibe_type, profiles!social_vibes_sender_id_fkey(username)")
      .eq("receiver_id", user.id)
      .is("claimed_at", null),
    supabase
      .from("daily_bean_logs")
      .select("logged_date, mood, activities, note")
      .eq("user_id", user.id)
      .gte("logged_date", weekDates[0])
      .lte("logged_date", weekDates[6]),
    supabase
      .from("tasks")
      .select("*") // goal_id, parent_id and period do not exist before migration 24
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    // calculateStreak() only ever looks back 365 days, so there's no point
    // fetching completed logs further back than that — was previously
    // unbounded and grew forever as a user's history accumulated.
    supabase
      .from("habit_logs")
      .select("habit_id, date")
      .eq("user_id", user.id)
      .eq("is_completed", true)
      .gte("date", format(addDays(parseISO(today), -366), "yyyy-MM-dd"))
      .order("date", { ascending: false }),
    // The visit in progress on either side — the room shown is always the host's.
    // Limited to one: a stray second active row (two people inviting at the same
    // instant) should show the newest visit, not blow up the whole dashboard.
    supabase
      .from("visit_sessions")
      .select("id, visitor_id, host_id, initiated_by, started_at")
      .eq("status", "active")
      .or(`visitor_id.eq.${user.id},host_id.eq.${user.id}`)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Co-op rewards sent to us that are still waiting to be collected.
    supabase
      .from("coop_interactions")
      .select("id, kind, created_at, profiles!coop_interactions_actor_id_fkey(username, character_id, character_name)")
      .eq("target_id", user.id)
      .is("claimed_at", null)
      .order("created_at", { ascending: false }),
    // Streak-milestone badges the user has bought (see lib/badges.ts).
    supabase
      .from("badges")
      .select("badge_key, visible, pos_x, pos_y")
      .eq("user_id", user.id),
    // Own query (not in the profile select above) so the dashboard keeps loading
    // on a DB where migration 16 hasn't been applied yet.
    supabase
      .from("profiles")
      .select("whats_new_seen")
      .eq("id", user.id)
      .maybeSingle(),
    // Own query so dashboard keeps loading on DB where migration 17 hasn't been applied yet.
    supabase
      .from("profiles")
      .select("preferences")
      .eq("id", user.id)
      .maybeSingle(),
    countCoopsSentToday(supabase, user.id, timezone),
    loadStreak(supabase, user.id),
    // "*": see the weekly logs above.
    supabase.from("habit_logs").select("*").eq("user_id", user.id).eq("date", yesterday)
  ]);

  // Without history (e.g. migration 17 missing) fall back to the stored counter.
  const stored = effectiveStreak(
    profile?.current_streak ?? 0,
    vacationMode ? null : profile?.last_active_date ?? null,
    today,
    profile?.streak_freezes ?? 0
  );
  const currentStreak = streakSummary?.streak ?? stored.streak;
  const streakFreezesPending = streakSummary?.freezesPending ?? stored.freezesPending;

  // Both sides of the visit, fetched in one go. Kept as a separate round trip
  // rather than a triple self-join hint on visit_sessions (visitor/host/initiator
  // all point at profiles), which is far easier to get wrong.
  let activeVisit: ActiveVisit | null = null;
  if (visitRow) {
    const participantIds = [visitRow.visitor_id, visitRow.host_id];
    const [{ data: participantRows }, { data: clothesRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, character_id, character_name")
        .in("id", participantIds),
      supabase.from("inventory").select("user_id, equipped_items").in("user_id", participantIds),
    ]);

    const toParticipant = (id: string): VisitParticipant => {
      const row = (participantRows ?? []).find((p) => p.id === id);
      return {
        id,
        username: row?.username ?? null,
        characterId: getCharacter(row?.character_id).id,
        characterName: characterDisplayName(row?.character_id, row?.character_name),
        worn: wornFrom((clothesRows ?? []).find((c) => c.user_id === id)?.equipped_items),
      };
    };

    const host = toParticipant(visitRow.host_id);
    const visitor = toParticipant(visitRow.visitor_id);
    const isHost = visitRow.host_id === user.id;

    activeVisit = {
      id: visitRow.id,
      host,
      visitor,
      isHost,
      initiatedByMe: visitRow.initiated_by === user.id,
      startedAt: visitRow.started_at,
      partner: isHost ? visitor : host,
    };
  } else {
    // Check if an NPC visit session is active via cookie
    try {
      const { cookies } = await import("next/headers");
      const cookieStore = await cookies();
      const npcCookieRaw = cookieStore.get("npc_visit")?.value;
      if (npcCookieRaw) {
        const npcVisit = JSON.parse(npcCookieRaw);
        const npcId = npcVisit.neighborId;
        const mode = npcVisit.mode;

        const npcProfiles: Record<string, VisitParticipant> = {
          mochi: { id: "mochi", username: "Mochi 🍡", characterId: "pandagirl", characterName: "Mochi 🍡", worn: {} },
          biscuit: { id: "biscuit", username: "Biscuit 🍪", characterId: "tigerboy", characterName: "Biscuit 🍪", worn: {} },
          luna: { id: "luna", username: "Luna 🌙", characterId: "pandagirl", characterName: "Luna 🌙", worn: {} },
        };

        const npcParticipant = npcProfiles[npcId] || npcProfiles.mochi;
        const myParticipant: VisitParticipant = {
          id: user.id,
          username: profile?.username ?? tHome("me"),
          characterId: getCharacter(profile?.character_id).id,
          characterName: characterDisplayName(profile?.character_id, profile?.character_name),
          worn: wornFrom(inventoryData?.equipped_items),
        };

        const isHost = mode === "invite_over";
        const host = isHost ? myParticipant : npcParticipant;
        const visitor = isHost ? npcParticipant : myParticipant;

        activeVisit = {
          id: `npc_${npcId}`,
          host,
          visitor,
          isHost,
          initiatedByMe: true,
          startedAt: npcVisit.startedAt || new Date().toISOString(),
          partner: npcParticipant,
        };
      }
    } catch {
      // Ignore cookie read errors
    }
  }

  // The signup trigger creates this row; repair accounts that somehow lack it, so
  // purchases (which update it) have something to write to.
  if (!inventoryData) {
    await supabase
      .from("inventory")
      .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  }

  // Map mood logs by date
  const moodLogs: Record<string, { mood: string; activities: string[]; note: string | null }> = {};
  for (const row of (beanRows ?? []) as { logged_date: string; mood: string; activities: string[] | null; note: string | null }[]) {
    moodLogs[row.logged_date] = {
      mood: row.mood,
      activities: row.activities ?? [],
      note: row.note || null
    };
  }

  const logByHabit = new Map<string, LogRow>();
  const weeklyLogsByHabit = new Map<string, Record<string, boolean>>();
  const weeklyFailedByHabit = new Map<string, Record<string, boolean>>();

  for (const log of (logRows ?? []) as LogRow[]) {
    if (log.date === targetDate) {
      logByHabit.set(log.habit_id, log);
    }
    let weekly = weeklyLogsByHabit.get(log.habit_id);
    if (!weekly) {
      weekly = {};
      weeklyLogsByHabit.set(log.habit_id, weekly);
    }
    weekly[log.date] = Boolean(log.is_completed);
    if (log.is_failed && !log.is_completed) {
      let failed = weeklyFailedByHabit.get(log.habit_id);
      if (!failed) {
        failed = {};
        weeklyFailedByHabit.set(log.habit_id, failed);
      }
      failed[log.date] = true;
    }
  }

  // Group completed log dates by habit
  const completedDatesByHabit = new Map<string, Set<string>>();
  if (allCompletedLogs) {
    for (const log of allCompletedLogs as { habit_id: string; date: string }[]) {
      let dates = completedDatesByHabit.get(log.habit_id);
      if (!dates) {
        dates = new Set<string>();
        completedDatesByHabit.set(log.habit_id, dates);
      }
      dates.add(log.date);
    }
  }

  // Calculate day of week safely (0 = Sunday, 1 = Monday, etc.)
  // We append T00:00:00 to avoid timezone shift in new Date() parsing
  const dayOfWeek = new Date(`${targetDate}T00:00:00`).getDay();

  const habits: HabitWithLog[] = ((habitRows ?? []) as HabitRow[])
    .map((h) => {
      const log = logByHabit.get(h.id);
      const freq = h.frequency ?? { type: "daily" };
      const completedDates = completedDatesByHabit.get(h.id) || new Set<string>();
      const createdAt = h.created_at ? calendarDateIn(timezone, h.created_at) : undefined;
      return {
        id: h.id,
        title: h.title,
        type: h.type ?? "boolean",
        config: h.config ?? {},
        frequency: freq,
        timeOfDay: h.time_of_day ?? "anytime",
        // Calendar day in the user's timezone, so the month view never marks
        // days before the habit existed as missed.
        createdAt,
        isCompleted: Boolean(log?.is_completed),
        isFailed: Boolean(log?.is_failed) && !log?.is_completed,
        value: log?.value ?? null,
        weeklyLogs: weeklyLogsByHabit.get(h.id) || {},
        weeklyFailed: weeklyFailedByHabit.get(h.id) || {},
        weeklyMarks: Object.fromEntries(
          ((logRows ?? []) as LogRow[])
            .filter((l) => l.habit_id === h.id)
            .map((l): [string, HabitMark] => [l.date, readMark(h.type ?? "boolean", l)])
        ),
        streak: calculateStreak(completedDates, today, freq),
        strength: habitStrength(
          { completed: completedDates, frequency: freq, isNegative: h.type === "negative", createdAt },
          today
        ),
      };
    })
    .filter((h) => {
      // Filter out habits that are not due today based on specific_days frequency
      if (h.frequency.type === "specific_days" && Array.isArray(h.frequency.days)) {
        return h.frequency.days.includes(dayOfWeek);
      }
      return true; // daily and x_times_a_week show up every day
    });

  // Yesterday's habits with neither a tick nor a "couldn't do it": maybe forgotten.
  const settledYesterday = new Set(
    ((yesterdayRows ?? []) as LogRow[]).filter((l) => l.is_completed || l.is_failed).map((l) => l.habit_id)
  );
  const yesterdayOpen = vacationMode
    ? []
    : ((habitRows ?? []) as HabitRow[])
        .filter((h) => {
          const freq = h.frequency ?? { type: "daily" };
          return (
            h.type !== "negative" &&
            // A weekly quota is not tied to a day, so there is nothing to ask.
            weeklyTarget(freq) === 0 &&
            isScheduledDay(parseISO(yesterday), freq) &&
            h.created_at !== null &&
            calendarDateIn(timezone, h.created_at) <= yesterday &&
            !settledYesterday.has(h.id)
          );
        })
        .map((h) => ({ id: h.id, title: h.title }));

  const emailPrefix = user.email ? user.email.split("@")[0] : null;
  const username = profile?.username || emailPrefix;
  if (profile && !profile.username && emailPrefix) {
    supabase.from("profiles").update({ username: emailPrefix }).eq("id", user.id).then();
  }

  return {
    yesterdayOpen,
    streakRepair: streakSummary?.repair ?? null,
    daysAway: streakSummary?.daysAway ?? 0,
    profile: {
      id: user.id,
      coins: profile?.coins ?? 0,
      currentStreak,
      // Stage = highest reached. The streak sets a floor; the stored value can be
      // higher because evolution never reverses (see ratchetStage in game.ts).
      petStage: ratchetStage(profile?.pet_stage, currentStreak),
      timezone,
      username,
      lastCheckinDate: profile?.last_checkin_date ?? null,
      streakFreezes: profile?.streak_freezes ?? 0,
      streakFreezesPending,
      affection: profile?.affection_level ?? 0,
      focusTokens: profile?.focus_tokens ?? 0,
      vacationMode,
      characterId: getCharacter(profile?.character_id).id,
      characterName: characterDisplayName(profile?.character_id, profile?.character_name),
      hasCustomCharacterName: Boolean(profile?.character_name?.trim()),
      visitPrivacy: profile?.visit_privacy === "nobody" ? "nobody" : "friends",
      badgeMilestoneSeen: profile?.badge_milestone_seen ?? 0,
      // Column missing (migration 16 not applied) → treat as seen, never nag.
      whatsNewSeen: whatsNewRow ? whatsNewRow.whats_new_seen ?? null : WHATS_NEW_VERSION,
      preferences: preferencesRow?.preferences ? {
        activeTab: ((preferencesRow.preferences as Record<string, unknown>).active_tab === "tasks" ? "tasks" : "habits"),
        calendarView: (preferencesRow.preferences as Record<string, unknown>).calendar_view as "week" | "month" | "year" ?? "week",
        taskView: (preferencesRow.preferences as Record<string, unknown>).task_view as "kanban" | "list" | "calendar" | "week" | "month" ?? "kanban",
        claimedFreezeMilestones: ((preferencesRow.preferences as Record<string, unknown>).claimed_freeze_milestones as number[]) ?? [],
        nav: parseNavChoice((preferencesRow.preferences as Record<string, unknown>).nav),
      } : {
        activeTab: "habits",
        calendarView: "week",
        taskView: "kanban",
        claimedFreezeMilestones: [],
      },
    },
    inventory: {
      equippedItems: (inventoryData?.equipped_items as Record<string, string>) || {},
      unlockedItems: (inventoryData?.unlocked_items as string[]) || [],
    },
    habits,
    today,
    currentDate: targetDate,
    isToday,
    email: user.email ?? null,
    weekDates,
    moodLogs,
    pendingVibes: (vibeRows ?? []).map((v) => {
      const senderProfile = (v as unknown as { profiles: { username: string } | null }).profiles;
      return {
        id: v.id,
        senderId: v.sender_id,
        senderUsername: senderProfile?.username || tHome("aFriend"),
        vibeType: v.vibe_type,
      };
    }),
    tasks: (taskRows ?? []).map((t) => ({
      id: t.id,
      userId: t.user_id,
      title: t.title,
      notes: t.notes,
      status: t.status as "todo" | "in_progress" | "done",
      priority: t.priority as "low" | "medium" | "high",
      assigneeType: t.assignee_type as "self" | "pet",
      focusDuration: t.focus_duration,
      deadline: t.deadline,
      goalId: t.goal_id,
      parentId: t.parent_id,
      period: t.period,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
      startedAt: t.started_at,
      completedAt: t.completed_at,
    })),
    activeVisit,
    pendingCoops: (coopRows ?? []).flatMap((c) => {
      if (!isCoopKind(c.kind)) return [];
      const actor = (c as unknown as {
        profiles: { username: string | null; character_id: string | null; character_name: string | null } | null;
      }).profiles;
      return [
        {
          id: c.id,
          kind: c.kind,
          actorUsername: actor?.username ?? null,
          actorCharacterName: characterDisplayName(actor?.character_id, actor?.character_name),
          createdAt: c.created_at,
        },
      ];
    }),
    coopUsedToday,
    badges: ((badgeRows ?? []) as { badge_key: string; visible: boolean; pos_x: number; pos_y: number }[]).map(
      (b) => ({ key: b.badge_key, visible: b.visible, x: b.pos_x, y: b.pos_y })
    ),
  };
}
