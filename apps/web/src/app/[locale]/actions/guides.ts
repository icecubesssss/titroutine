"use server";

import { isGuideId } from "@/lib/guides";
import { getUserId } from "./_shared";

/**
 * Marks guides as seen and tells whether any of them was new, so a client can
 * decide to open one by itself exactly once per account (not per device).
 * Deliberately no revalidatePath: nothing on screen depends on this.
 */
export async function markGuidesSeenAction(
  ids: string[]
): Promise<{ error?: string; firstTime?: boolean }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const valid = Array.isArray(ids) ? ids.filter(isGuideId) : [];
  if (valid.length === 0) return { error: "invalid_guide" };

  const { data: profile, error: readError } = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", userId)
    .maybeSingle();
  if (readError) return { error: readError.message };

  const prefs = (profile?.preferences as Record<string, unknown>) || {};
  const seen = Array.isArray(prefs.seen_guides) ? (prefs.seen_guides as string[]) : [];
  const fresh = valid.filter((id) => !seen.includes(id));
  if (fresh.length === 0) return { firstTime: false };

  const { error } = await supabase
    .from("profiles")
    .update({ preferences: { ...prefs, seen_guides: [...seen, ...fresh] } })
    .eq("id", userId);
  if (error) return { error: error.message };
  return { firstTime: true };
}
