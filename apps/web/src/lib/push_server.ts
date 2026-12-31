import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import * as webpush from "web-push";
import type { Supabase } from "@/app/[locale]/actions/_shared";
import { todayInTimezone } from "./game";
import { goalProgress } from "./goals";
import { loadGoals } from "./goals_server";
import {
  DEFAULT_PUSH_SETTINGS,
  habitReminder,
  hourIn,
  openHabits,
  taskReminder,
  type PushSettings,
  type ReminderKind,
} from "./reminders";
import { shiftDay } from "./streak";
import type { HabitFrequency } from "./types";

const LOCALES = ["vi", "en", "zh"];
const TITLES_SHOWN = 3;
/** A reminder that can't be delivered within this time is no longer useful. */
const TTL_SECONDS = 3 * 60 * 60;

interface PushMessage {
  title: string;
  body: string;
  /** Path to open, without the locale. */
  path: string;
  /** A new message replaces the one on screen with the same tag. */
  tag: string;
}
// Loose on purpose: keys are checked by the parity of the messages files.
type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Keys of `npm run push:keys`, or null while they are not set. */
export function pushConfig() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, APP_URL: subject, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env;
  return publicKey && privateKey && subject && serviceKey ? { publicKey, privateKey, subject, serviceKey } : null;
}

/** Bypasses row level security: never hand it a user id the caller has not verified. */
export function pushAdmin(): SupabaseClient | null {
  const config = pushConfig();
  return config && createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function toSettings(row: Record<string, unknown> | null | undefined): PushSettings {
  if (!row) return DEFAULT_PUSH_SETTINGS;
  return {
    habits: Boolean(row.habits),
    habitsHour: Number(row.habits_hour),
    tasks: Boolean(row.tasks),
    tasksHour: Number(row.tasks_hour),
    neighbours: Boolean(row.neighbours),
  };
}

/** Sends to every browser of the user (or only `endpoint`), each in its own language. Returns how many took it. */
export async function sendPush(admin: SupabaseClient, userId: string, build: (t: Translate) => PushMessage, endpoint?: string): Promise<number> {
  const config = pushConfig();
  if (!config) return 0;
  const query = admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, locale").eq("user_id", userId);
  const { data: subs } = await (endpoint ? query.eq("endpoint", endpoint) : query);
  const results = await Promise.all(
    (subs ?? []).map(async (sub) => {
      try {
        const locale = LOCALES.includes(sub.locale) ? sub.locale : "vi";
        const messages = (await import(`../../messages/${locale}.json`)).default;
        const t = createTranslator({ locale, messages, namespace: "Push" }) as unknown as Translate;
        const { path, ...message } = build(t);
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ ...message, url: `/${locale}${path}` }),
          { TTL: TTL_SECONDS, timeout: 10_000, vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey } }
        );
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // The browser withdrew it: forget the device.
        if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("id", sub.id);
        else console.error("push failed", status ?? error);
        return false;
      }
    })
  );
  return results.filter(Boolean).length;
}

/** Tells a neighbour what `actorId` just did. Never throws: it runs after the action. */
export async function notifyNeighbour(targetId: string, actorId: string, event: "vibe" | "visit" | "invite" | "coop"): Promise<void> {
  try {
    const admin = pushAdmin();
    if (!admin) return;
    const [{ data: settings }, { data: actor }] = await Promise.all([
      admin.from("push_settings").select("*").eq("user_id", targetId).maybeSingle(),
      admin.from("profiles").select("username").eq("id", actorId).maybeSingle(),
    ]);
    if (!toSettings(settings).neighbours) return;
    await sendPush(admin, targetId, (t) => ({
      title: t(`${event}Title`, { name: actor?.username || t("someone") }),
      body: t(`${event}Body`),
      path: "",
      tag: `titroutine-${event}`,
    }));
  } catch (error) {
    console.error("neighbour push failed", error);
  }
}

const listTitles = (items: { title: string }[]) =>
  items.slice(0, TITLES_SHOWN).map((i) => i.title).join(", ") + (items.length > TITLES_SHOWN ? "…" : "");

/** False when this reminder already went out today, also when two runs overlap. */
async function claim(admin: SupabaseClient, userId: string, kind: ReminderKind, today: string): Promise<boolean> {
  const { error } = await admin.from("push_sent").insert({ user_id: userId, kind, local_date: today });
  return !error;
}

async function remindUser(admin: SupabaseClient, userId: string, now: Date): Promise<number> {
  const [{ data: profile }, { data: row }] = await Promise.all([
    admin.from("profiles").select("timezone, current_streak, last_active_date, vacation_mode").eq("id", userId).maybeSingle(),
    admin.from("push_settings").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (!profile || profile.vacation_mode) return 0;
  const timezone = profile.timezone || "UTC";
  const settings = toSettings(row);
  const today = todayInTimezone(timezone);
  const hour = hourIn(timezone, now);
  let sent = 0;

  const [habits, logs, tasks] = await Promise.all([
    admin.from("habits").select("id, title, type, frequency").eq("user_id", userId).is("archived_at", null),
    admin.from("habit_logs").select("habit_id, date, is_completed, is_failed").eq("user_id", userId).gte("date", shiftDay(today, -6)),
    admin
      .from("tasks")
      .select("*") // goal_id and parent_id do not exist before migration 24
      .eq("user_id", userId)
      .neq("status", "done")
      .order("deadline", { ascending: true, nullsFirst: false }),
  ]);

  // Never remind on data that failed to load.
  if (!habits.error && !logs.error) {
    const open = openHabits(
      habits.data.map((h) => ({ id: h.id, title: h.title, type: h.type, frequency: (h.frequency as HabitFrequency | null) ?? { type: "daily" } })),
      logs.data.map((l) => ({ habitId: l.habit_id, date: l.date, isCompleted: Boolean(l.is_completed), isFailed: Boolean(l.is_failed) })),
      today
    );
    const due = habitReminder({
      hour,
      settings,
      onVacation: false,
      streak: profile.current_streak ?? 0,
      safeThrough: profile.last_active_date,
      today,
      open,
    });
    if (due && (await claim(admin, userId, due.kind, today))) {
      sent += await sendPush(admin, userId, (t) => ({
        title: due.streak > 0 ? t("streakTitle", { count: due.streak }) : t("habitsTitle", { count: open.length }),
        body: t("habitsBody", { titles: listTitles(open) }),
        path: "",
        tag: "titroutine-habits",
      }));
    }
  }

  if (!tasks.error && settings.tasks && hour >= settings.tasksHour && hour <= settings.tasksHour + 1) {
    const goals = await loadGoals(admin as unknown as Supabase, userId, Number(today.slice(0, 4)), timezone).catch(() => []);
    const due = taskReminder({
      hour,
      settings,
      onVacation: false,
      today,
      tasks: tasks.data.map((t) => ({
        id: t.id,
        title: t.title,
        due: t.deadline ? String(t.deadline).slice(0, 10) : null,
        isInProgress: t.status === "in_progress",
        isGoalStep: Boolean(t.goal_id),
        parentId: t.parent_id ?? null,
      })),
      goalsBehind: goals.filter((g) => goalProgress(g, today).status === "behind").length,
    });
    if (due && (await claim(admin, userId, "tasks", today))) {
      const hasDue = due.due.length > 0;
      const rest = [...due.late, ...due.others];
      sent += await sendPush(admin, userId, (t) => ({
        title: hasDue
          ? t("tasksTitle", { count: due.due.length })
          : rest.length > 0
            ? t("openTitle", { count: rest.length })
            : t("weekTitle"),
        body: [
          (hasDue || rest.length > 0) && listTitles(hasDue ? due.due : rest),
          due.late.length > 0 && t("lateTasks", { count: due.late.length }),
          hasDue && due.others.length > 0 && t("otherTasks", { count: due.others.length }),
          due.goalsBehind > 0 && t("goalsBehind", { count: due.goalsBehind }),
        ]
          .filter(Boolean)
          .join(". "),
        path: !hasDue && rest.length === 0 ? "/goals" : "?tab=tasks",
        tag: "titroutine-tasks",
      }));
    }
  }
  return sent;
}

/** One run of the schedule: everyone with a registered browser. */
export async function runReminders(admin: SupabaseClient, now = new Date()): Promise<{ users: number; sent: number }> {
  const { data, error } = await admin.from("push_subscriptions").select("user_id");
  if (error) throw new Error(error.message);
  const users = [...new Set(data.map((r) => r.user_id as string))];
  const counts = await Promise.all(
    users.map((id) =>
      remindUser(admin, id, now).catch((e) => {
        console.error("reminder failed", e);
        return 0;
      })
    )
  );
  await admin.from("push_sent").delete().lt("local_date", shiftDay(now.toISOString().slice(0, 10), -7));
  return { users: users.length, sent: counts.reduce((a, b) => a + b, 0) };
}
