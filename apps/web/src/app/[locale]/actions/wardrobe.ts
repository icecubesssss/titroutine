"use server";

import { revalidatePath } from "next/cache";
import { WEAR_SLOTS, findWearable, wearShopKey, withWorn, wornFrom, type LookChange } from "@/lib/wardrobe";
import { getUserId, type ActionResult } from "./_shared";

/** Buy one or more wearables (one per slot) and put them on. Prices come from the catalogue, never the client. */
export async function buyWearablesAction(itemIds: string[]): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  if (!Array.isArray(itemIds) || itemIds.length === 0) return { error: "invalid_item" };
  const items = itemIds.flatMap((id) => findWearable(id) ?? []);
  if (items.length !== itemIds.length || new Set(items.map((i) => i.slot)).size !== items.length)
    return { error: "invalid_item" };
  const total = items.reduce((sum, i) => sum + i.price, 0);

  const [{ data: profile, error: profileError }, { data: inventory, error: invError }] = await Promise.all([
    supabase.from("profiles").select("coins").eq("id", userId).maybeSingle(),
    supabase.from("inventory").select("equipped_items, unlocked_items").eq("user_id", userId).maybeSingle(),
  ]);
  if (profileError) return { error: profileError.message };
  if (invError) return { error: invError.message };
  if (!profile) return { error: "profile_not_found" };

  const unlocked = (inventory?.unlocked_items as string[]) || [];
  const shopKeys = items.map((i) => wearShopKey(i.id));
  if (shopKeys.some((key) => unlocked.includes(key))) return { error: "already_owned" };

  const coins = profile.coins ?? 0;
  if (coins < total) return { error: "not_enough_coins" };

  // Only charge if the balance is still what we read, so a double tap can't pay twice.
  const { data: charged, error: chargeError } = await supabase
    .from("profiles")
    .update({ coins: coins - total })
    .eq("id", userId)
    .eq("coins", coins)
    .select("id");
  if (chargeError) return { error: chargeError.message };
  if (!charged?.length) return { error: "try_again" };

  const { error: saveError } = await supabase.from("inventory").upsert(
    {
      user_id: userId,
      unlocked_items: [...unlocked, ...shopKeys],
      equipped_items: withWorn(inventory?.equipped_items, {
        ...wornFrom(inventory?.equipped_items),
        ...Object.fromEntries(items.map((i) => [i.slot, i.id])),
      }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (saveError) {
    // Didn't get the items: give the coins back.
    await supabase.from("profiles").update({ coins }).eq("id", userId).eq("coins", coins - total);
    return { error: saveError.message };
  }

  revalidatePath("/", "layout");
  return {};
}

/** Put on owned wearables, or take a slot's item off with null. Slots left out keep what they have. */
export async function wearItemsAction(change: LookChange): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: inventory, error: invError } = await supabase
    .from("inventory")
    .select("equipped_items, unlocked_items")
    .eq("user_id", userId)
    .maybeSingle();
  if (invError) return { error: invError.message };

  const unlocked = (inventory?.unlocked_items as string[]) || [];
  const worn = wornFrom(inventory?.equipped_items);
  for (const slot of WEAR_SLOTS) {
    const id = change?.[slot];
    if (id === undefined) continue;
    if (id === null) {
      delete worn[slot];
      continue;
    }
    const item = findWearable(id);
    if (!item || item.slot !== slot) return { error: "invalid_item" };
    if (!unlocked.includes(wearShopKey(item.id))) return { error: "item_not_owned" };
    worn[slot] = item.id;
  }

  const { error } = await supabase
    .from("inventory")
    .update({ equipped_items: withWorn(inventory?.equipped_items, worn), updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}
