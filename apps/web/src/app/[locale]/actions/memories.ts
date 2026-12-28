"use server";

import { revalidatePath } from "next/cache";
import { getUserId, type ActionResult } from "./_shared";

export async function claimKeepsakeAction(keepsakeId: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  // Get current inventory
  const { data: inventory, error: fetchErr } = await supabase
    .from("inventory")
    .select("unlocked_items")
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) return { error: fetchErr.message };

  const unlocked = inventory?.unlocked_items || [];
  if (unlocked.includes(keepsakeId)) {
    return {}; // already unlocked
  }

  const { error: updateErr } = await supabase
    .from("inventory")
    .update({
      unlocked_items: [...unlocked, keepsakeId]
    })
    .eq("user_id", userId);

  if (updateErr) return { error: updateErr.message };

  revalidatePath("/", "layout");
  return {};
}
