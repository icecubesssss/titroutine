import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Supabase } from "@/app/[locale]/actions/_shared";
import { parseISO } from "date-fns";
import { getCharacter } from "./characters";
import { calendarDateIn } from "./data";
import { isScheduledDay, weeklyTarget } from "./habit_schedule";
import { isNavShown, parseNavChoice } from "./nav";
import { shiftDateStr } from "./sos";
import { todayInTimezone } from "./game";
import { readMark } from "./habit_mark";
import { pushAdmin } from "./push_server";
import { loadStreak } from "./streak_server";
import type { HabitFrequency, HabitType } from "./types";
import { spriteLayers, wornFrom } from "./wardrobe";

// What the browser extension and the phone widget show, and the key a phone widget
// signs in with. Only the key's hash is kept (`preferences.widget_key`): other users
// can read profiles, and a hash of 32 random bytes tells them nothing.

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

export function newWidgetKey(userId: string): { key: string; hash: string } {
  const secret = randomBytes(32).toString("base64url");
  return { key: `${userId}.${secret}`, hash: hash(secret) };
}

/** The user a key belongs to, with a client that bypasses row level security. */
export async function userOfWidgetKey(key: string) {
  const [userId, secret] = key.split(".");
  if (!/^[0-9a-f-]{36}$/.test(userId) || !/^[\w-]{43}$/.test(secret ?? "")) return null;
  const supabase = pushAdmin();
  if (!supabase) return null;
  const { data } = await supabase.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  const saved = (data?.preferences as { widget_key?: unknown } | null)?.widget_key;
  if (typeof saved !== "string" || saved.length !== 64) return null;
  return timingSafeEqual(Buffer.from(saved), Buffer.from(hash(secret))) ? { supabase, userId } : null;
}

/** Every query filters by user id: `supabase` may bypass row level security. */
export async function loadWidget(supabase: Supabase, userId: string) {
  const { data: profile, error } = await supabase.from("profiles").select("timezone, current_streak, character_id").eq("id", userId).maybeSingle();
  if (error || !profile) return null;
  const today = todayInTimezone(profile.timezone || "UTC");
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const [habits, logs, tasks, streak, inventory] = await Promise.all([
    supabase.from("habits").select("id, title, type, frequency").eq("user_id", userId).is("archived_at", null).order("created_at"),
    supabase.from("habit_logs").select("habit_id, is_completed, is_failed, value").eq("user_id", userId).eq("date", today),
    supabase.from("tasks").select("*").eq("user_id", userId).neq("status", "done").order("created_at"),
    loadStreak(supabase, userId),
    supabase.from("inventory").select("equipped_items").eq("user_id", userId).maybeSingle(),
  ]);
  if (habits.error || logs.error || tasks.error) return null;

  const open = tasks.data ?? [];
  const parents = new Set(open.map((t) => t.parent_id).filter(Boolean));
  return {
    today,
    streak: streak?.streak ?? profile.current_streak ?? 0,
    /** Drawn by extension/scene.js from `/assets/characters/<id>/wear/<action>_<layer>.webp`. */
    companion: { id: getCharacter(profile.character_id).id, layers: spriteLayers(profile.character_id, wornFrom(inventory.data?.equipped_items)) },
    habits: (habits.data ?? [])
      .filter((h) => {
        const frequency = h.frequency as HabitFrequency | null;
        return frequency?.type !== "specific_days" || !Array.isArray(frequency.days) || frequency.days.includes(weekday);
      })
      .map((h) => {
        const type = (h.type ?? "boolean") as HabitType;
        return { id: h.id as string, title: h.title as string, isNegative: type === "negative", mark: readMark(type, logs.data?.find((l) => l.habit_id === h.id)) };
      }),
    tasks: open
      .filter((t) => !parents.has(t.id))
      .map((t) => {
        const deadline = (t.deadline as string | null)?.slice(0, 10) ?? null;
        return {
          id: t.id as string,
          title: t.title as string,
          status: t.status as "todo" | "in_progress",
          /** Until migration 26 has been run: its last change. */
          startedAt: t.status === "in_progress" ? ((t.started_at ?? t.updated_at) as string) : null,
          minutes: (t.focus_duration as number | null) ?? 25,
          deadline,
          isDue: deadline !== null && deadline <= today,
          isLate: deadline !== null && deadline < today,
        };
      })
      // Nearest deadline first, then oldest.
      .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")),
  };
}

/**
 * What only the browser extension shows: the daily check-in, sitting and the SOS log, the
 * last two when the user keeps them in the menu (Settings).
 */
export async function loadExtensionExtras(supabase: Supabase, userId: string) {
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile) return {};
  const timezone = profile.timezone || "UTC";
  const today = todayInTimezone(timezone);
  const nav = parseNavChoice((profile.preferences as { nav?: unknown } | null)?.nav);
  const [checkin, meditation, sos] = await Promise.all([
    profile.last_checkin_date === today ? { isDone: true, needsApp: false } : needsApp().then((v) => ({ isDone: false, needsApp: v })),
    isNavShown("meditation", nav) ? sitting() : null,
    isNavShown("sos", nav) ? sosToday() : null,
  ]);
  return { checkin, meditation, sos };

  /**
   * The first visit of the day asks about yesterday's forgotten habits and offers to repair
   * a broken streak. Checking in here would skip that, so then it is done in the app.
   */
  async function needsApp(): Promise<boolean> {
    if (!profile!.last_checkin_date) return true;
    const yesterday = shiftDateStr(today, -1);
    const [habits, logs, streak] = await Promise.all([
      supabase.from("habits").select("id, type, frequency, created_at").eq("user_id", userId).is("archived_at", null),
      supabase.from("habit_logs").select("habit_id, is_completed, is_failed").eq("user_id", userId).eq("date", yesterday),
      loadStreak(supabase, userId),
    ]);
    if (habits.error || logs.error || streak?.repair) return true;
    if (profile!.vacation_mode) return false;
    const settled = new Set(logs.data.filter((l) => l.is_completed || l.is_failed).map((l) => l.habit_id));
    return habits.data.some((h) => {
      const frequency = (h.frequency ?? { type: "daily" }) as HabitFrequency;
      return (
        h.type !== "negative" &&
        weeklyTarget(frequency) === 0 &&
        isScheduledDay(parseISO(yesterday), frequency) &&
        h.created_at !== null &&
        calendarDateIn(timezone, h.created_at) <= yesterday &&
        !settled.has(h.id)
      );
    });
  }

  async function sitting() {
    const { data, error } = await supabase.from("meditation_sessions").select("duration_seconds").eq("user_id", userId).eq("date", today);
    return error ? null : { secondsToday: data.reduce((sum, s) => sum + (Number(s.duration_seconds) || 0), 0) };
  }

  async function sosToday() {
    const [own, slips, clean] = await Promise.all([
      supabase.from("sos_profiles").select("onboarded_at, clean_since").eq("user_id", userId).maybeSingle(),
      supabase.from("sos_incidents").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("local_date", today).eq("was_resisted", false),
      supabase.from("sos_clean_days").select("local_date").eq("user_id", userId).eq("local_date", today),
    ]);
    if (own.error || slips.error || clean.error) return null;
    return {
      /** The introduction comes first, in the app. */
      needsApp: !own.data?.onboarded_at,
      cleanSince: (own.data?.clean_since as string | undefined) ?? null,
      day: slips.count ? "slipped" : clean.data.length > 0 ? "clean" : null,
    };
  }
}
