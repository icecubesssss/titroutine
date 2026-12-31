"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyNeighbour } from "@/lib/push_server";
import { getUserId, type ActionResult } from "./_shared";

export async function sendVibeAction(friendId: string, vibeType: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("social_vibes")
    .insert({
      sender_id: userId,
      receiver_id: friendId,
      vibe_type: vibeType,
    });

  if (error) return { error: error.message };
  after(() => notifyNeighbour(friendId, userId, "vibe"));
  return {};
}

export async function claimVibeAction(vibeId: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: vibe, error: vibeError } = await supabase
    .from("social_vibes")
    .select("sender_id, claimed_at")
    .eq("id", vibeId)
    .eq("receiver_id", userId)
    .maybeSingle();

  if (vibeError || !vibe) return { error: "vibe_not_found" };
  if (vibe.claimed_at) return { error: "already_claimed" };

  const { error: updateVibeError } = await supabase
    .from("social_vibes")
    .update({ claimed_at: new Date().toISOString() })
    .eq("id", vibeId);

  if (updateVibeError) return { error: updateVibeError.message };

  const { data: profile } = await supabase
    .from("profiles")
    .select("affection_level")
    .eq("id", userId)
    .maybeSingle();

  const newAffection = Math.min(100, (profile?.affection_level ?? 0) + 5);
  await supabase
    .from("profiles")
    .update({ affection_level: newAffection })
    .eq("id", userId);

  revalidatePath("/", "layout");
  return {};
}
