"use server";

import { isPushEndpoint, isReminderHour, type PushSettings } from "@/lib/reminders";
import { pushAdmin, pushConfig, sendPush, toSettings } from "@/lib/push_server";
import { getUserId, type ActionResult } from "./_shared";

/** `publicKey` is null while the server has no push keys or migration 25 is missing. */
export async function getPushSettingsAction(): Promise<ActionResult & { publicKey?: string | null; settings?: PushSettings }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { data, error } = await supabase.from("push_settings").select("*").eq("user_id", userId).maybeSingle();
  return { publicKey: error ? null : pushConfig()?.publicKey ?? null, settings: toSettings(data) };
}

export async function savePushSettingsAction(settings: PushSettings): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isReminderHour(settings.habitsHour) || !isReminderHour(settings.tasksHour)) return { error: "invalid_hour" };
  const { error } = await supabase.from("push_settings").upsert({
    user_id: userId,
    habits: Boolean(settings.habits),
    habits_hour: settings.habitsHour,
    tasks: Boolean(settings.tasks),
    tasks_hour: settings.tasksHour,
    neighbours: Boolean(settings.neighbours),
  });
  return error ? { error: error.message } : {};
}

/** Remember this browser. One that belonged to another account moves to this one. */
export async function registerPushAction(input: { endpoint: string; p256dh: string; auth: string; locale: string }): Promise<ActionResult> {
  const { userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const isKey = (v: unknown) => typeof v === "string" && /^[\w+/=-]{16,200}$/.test(v);
  if (!isPushEndpoint(input.endpoint) || !isKey(input.p256dh) || !isKey(input.auth)) return { error: "invalid_subscription" };
  const admin = pushAdmin();
  if (!admin) return { error: "not_configured" };
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      locale: ["vi", "en", "zh"].includes(input.locale) ? input.locale : "vi",
    },
    { onConflict: "endpoint" }
  );
  return error ? { error: error.message } : {};
}

export async function removePushAction(endpoint: string): Promise<ActionResult> {
  const { userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { error } = (await pushAdmin()?.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", userId)) ?? { error: null };
  return error ? { error: error.message } : {};
}

/** Only to the browser that asks, so "sent" is about this device and not another one. */
export async function sendTestPushAction(endpoint: string): Promise<ActionResult> {
  const { userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isPushEndpoint(endpoint)) return { error: "invalid_subscription" };
  const admin = pushAdmin();
  if (!admin) return { error: "not_configured" };
  const sent = await sendPush(admin, userId, (t) => ({ title: t("testTitle"), body: t("testBody"), path: "", tag: "titroutine-test" }), endpoint);
  return sent > 0 ? {} : { error: "not_sent" };
}
