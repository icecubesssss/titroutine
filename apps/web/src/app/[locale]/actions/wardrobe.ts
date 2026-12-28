"use server";

import { revalidatePath } from "next/cache";
import { findWearable, isWearSlot, wearShopKey, wearSlotKey, type WearSlot } from "@/lib/wardrobe";
import { getUserId, type ActionResult } from "./_shared";

/** Buy a wearable with coins and put it on. The price comes from the catalogue, never the client. */
export async function buyWearableAction(itemId: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const item = findWearable(itemId);
  if (!item) return { error: "invalid_item" };

  const [{ data: profile, error: profileError }, { data: inventory, error: invError }] = await Promise.all([
    supabase.from("profiles").select("coins").eq("id", userId).maybeSingle(),
    supabase.from("inventory").select("equipped_items, unlocked_items").eq("user_id", userId).maybeSingle(),
  ]);
  if (profileError) return { error: profileError.message };
  if (invError) return { error: invError.message };
  if (!profile) return { error: "profile_not_found" };

  const unlocked = (inventory?.unlocked_items as string[]) || [];
  const shopKey = wearShopKey(item.id);
  if (unlocked.includes(shopKey)) return { error: "already_owned" };

  const coins = profile.coins ?? 0;
  if (coins < item.price) return { error: "not_enough_coins" };

  // Only charge if the balance is still what we read, so a double tap can't pay twice.
  const { data: charged, error: chargeError } = await supabase
    .from("profiles")
    .update({ coins: coins - item.price })
    .eq("id", userId)
    .eq("coins", coins)
    .select("id");
  if (chargeError) return { error: chargeError.message };
  if (!charged?.length) return { error: "try_again" };

  const { error: saveError } = await supabase.from("inventory").upsert(
    {
      user_id: userId,
      unlocked_items: [...unlocked, shopKey],
      equipped_items: {
        ...((inventory?.equipped_items as Record<string, string>) || {}),
        [wearSlotKey(item.slot)]: item.id,
      },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (saveError) {
    // Didn't get the item: give the coins back.
    await supabase.from("profiles").update({ coins }).eq("id", userId).eq("coins", coins - item.price);
    return { error: saveError.message };
  }

  revalidatePath("/", "layout");
  return {};
}

/** Put on an owned wearable, or pass null to take off whatever is in the slot. */
export async function wearItemAction(slot: WearSlot, itemId: string | null): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isWearSlot(slot)) return { error: "invalid_slot" };

  const { data: inventory, error: invError } = await supabase
    .from("inventory")
    .select("equipped_items, unlocked_items")
    .eq("user_id", userId)
    .maybeSingle();
  if (invError) return { error: invError.message };

  const equipped = { ...((inventory?.equipped_items as Record<string, string>) || {}) };
  if (itemId === null) {
    delete equipped[wearSlotKey(slot)];
  } else {
    const item = findWearable(itemId);
    if (!item || item.slot !== slot) return { error: "invalid_item" };
    if (!((inventory?.unlocked_items as string[]) || []).includes(wearShopKey(item.id)))
      return { error: "item_not_owned" };
    equipped[wearSlotKey(slot)] = item.id;
  }

  const { error } = await supabase
    .from("inventory")
    .update({ equipped_items: equipped, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}
