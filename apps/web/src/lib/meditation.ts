import { createClient } from "@/utils/supabase/server";
import { todayInTimezone } from "@/lib/game";
import {
  characterDisplayName,
  getCharacter,
  type CharacterId,
} from "@/lib/characters";

function shiftDateString(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export interface MeditationSession {
  id: string;
  date: string; // YYYY-MM-DD in user's timezone
  durationSeconds: number;
  mode: "timed" | "open";
  bellSound: string;
  moodAfter: string | null;
  note: string | null;
  coinsAwarded: number;
  createdAt: string;
}

export interface MeditationDayStatus {
  date: string; // YYYY-MM-DD
  totalMinutes: number;
  sessionCount: number;
}

export interface MeditationPageData {
  today: string;
  profile: {
    coins: number;
    currentStreak: number;
    characterId: CharacterId;
    characterName: string;
    unlockedItems: string[];
  };
  sessions: MeditationSession[];
  todayMinutes: number;
  todaySessions: number;
  meditationStreak: number;
  totalMinutesAllTime: number;
  totalSessionsAllTime: number;
  last14Days: MeditationDayStatus[];
}

/**
 * Pure helper to compute meditation streak, today's totals, and 14-day strip
 * from a user's sessions list (in their IANA timezone).
 */
export function computeMeditationStats(
  sessions: MeditationSession[],
  today: string
) {
  const byDate = new Map<string, { seconds: number; count: number }>();
  let totalSecondsAllTime = 0;

  for (const s of sessions) {
    totalSecondsAllTime += s.durationSeconds;
    const prev = byDate.get(s.date) ?? { seconds: 0, count: 0 };
    byDate.set(s.date, {
      seconds: prev.seconds + s.durationSeconds,
      count: prev.count + 1,
    });
  }

  const todayEntry = byDate.get(today) ?? { seconds: 0, count: 0 };

  // Consecutive days with >= 1 session ending today (or yesterday if not done yet today)
  let streak = 0;
  let cursor = byDate.has(today) ? today : shiftDateString(today, -1);
  while (byDate.has(cursor)) {
    streak += 1;
    cursor = shiftDateString(cursor, -1);
  }

  const last14Days: MeditationDayStatus[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = shiftDateString(today, -i);
    const entry = byDate.get(d);
    last14Days.push({
      date: d,
      totalMinutes: entry ? Math.round(entry.seconds / 60) : 0,
      sessionCount: entry?.count ?? 0,
    });
  }

  return {
    todayMinutes: Math.round(todayEntry.seconds / 60),
    todaySessions: todayEntry.count,
    meditationStreak: streak,
    totalMinutesAllTime: Math.round(totalSecondsAllTime / 60),
    totalSessionsAllTime: sessions.length,
    last14Days,
  };
}

export async function getMeditationData(): Promise<MeditationPageData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: inventory }, { data: sessionRows }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(
          "timezone, coins, current_streak, character_id, character_name"
        )
        .eq("id", user.id)
        .single(),
      supabase
        .from("inventory")
        .select("unlocked_items")
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("meditation_sessions")
        .select(
          "id, date, duration_seconds, mode, bell_sound, mood_after, note, coins_awarded, created_at"
        )
        .eq("user_id", user.id)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(365),
    ]);

  const timezone = profile?.timezone || "Asia/Ho_Chi_Minh";
  const today = todayInTimezone(timezone);

  const sessions: MeditationSession[] = (sessionRows ?? []).map((row) => ({
    id: row.id as string,
    date: row.date as string,
    durationSeconds: Number(row.duration_seconds) || 0,
    mode: row.mode === "open" ? "open" : "timed",
    bellSound: (row.bell_sound as string) || "singing_bowl",
    moodAfter: (row.mood_after as string | null) ?? null,
    note: (row.note as string | null) ?? null,
    coinsAwarded: Number(row.coins_awarded) || 0,
    createdAt: row.created_at as string,
  }));

  const stats = computeMeditationStats(sessions, today);
  const character = getCharacter(profile?.character_id);

  return {
    today,
    profile: {
      coins: profile?.coins ?? 0,
      currentStreak: profile?.current_streak ?? 0,
      characterId: character.id,
      characterName: characterDisplayName(
        character.id,
        profile?.character_name
      ),
      unlockedItems: Array.isArray(inventory?.unlocked_items)
        ? (inventory.unlocked_items as string[])
        : [],
    },
    sessions,
    ...stats,
  };
}
