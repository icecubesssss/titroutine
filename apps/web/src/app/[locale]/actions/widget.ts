"use server";

import { newWidgetKey } from "@/lib/widget_server";
import { pushConfig } from "@/lib/push_server";
import { getUserId, type ActionResult, type Supabase } from "./_shared";

async function saveKey(supabase: Supabase, userId: string, hash: string | null): Promise<ActionResult> {
  const { data, error } = await supabase.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (error || !data) return { error: error?.message ?? "profile_not_found" };
  const preferences = { ...(data.preferences as Record<string, unknown> | null), widget_key: hash };
  const { error: saveError } = await supabase.from("profiles").update({ preferences }).eq("id", userId);
  return saveError ? { error: saveError.message } : {};
}

/** A new key for the phone widget. The one before it stops working. */
export async function createWidgetKeyAction(): Promise<ActionResult & { key?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!pushConfig()) return { error: "not_configured" };
  const { key, hash } = newWidgetKey(userId);
  const result = await saveKey(supabase, userId, hash);
  return result.error ? result : { key };
}

export async function removeWidgetKeyAction(): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  return userId ? saveKey(supabase, userId, null) : { error: "unauthorized" };
}
