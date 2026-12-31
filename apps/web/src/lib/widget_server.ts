import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Supabase } from "@/app/[locale]/actions/_shared";
import { getCharacter } from "./characters";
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
