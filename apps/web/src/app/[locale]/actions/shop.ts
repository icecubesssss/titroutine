"use server";

import { revalidatePath } from "next/cache";
import { getUserId, type ActionResult } from "./_shared";
import { SHOP_POMODORO_THEMES, pomodoroThemeShopKey } from "@/lib/pomodoroThemes";
import { SHOP_AMBIENT_CHANNELS, ambientSoundShopKey } from "@/lib/ambientAudio";

/**
 * Unlocks a Focus Shop item (Pomodoro theme or Ambient sound pack) using Focus Tokens.
 * Price is looked up authoritatively on the server from the catalog — never trusted from client.
 */
export async function buyFocusUnlockAction(shopKey: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const theme = SHOP_POMODORO_THEMES.find((t) => pomodoroThemeShopKey(t.id) === shopKey);
  const sound = SHOP_AMBIENT_CHANNELS.find((c) => ambientSoundShopKey(c.id) === shopKey);
  const price = theme?.price ?? sound?.price ?? 0;

  if (price <= 0) {
    return { error: "invalid_item" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("focus_tokens")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) return { error: profileError.message };
  if (!profile) return { error: "profile_not_found" };

  const currentTokens = profile.focus_tokens ?? 0;
  if (currentTokens < price) {
    return { error: "not_enough_tokens" };
  }

  const { data: inventory, error: invError } = await supabase
    .from("inventory")
    .select("unlocked_items")
    .eq("user_id", userId)
    .maybeSingle();

  if (invError && invError.code !== "PGRST116") return { error: invError.message };

  const unlocked = new Set((inventory?.unlocked_items as string[]) || []);
  if (unlocked.has(shopKey)) {
    return { error: "already_owned" };
  }

  unlocked.add(shopKey);

  const { error: updateProfileError } = await supabase
    .from("profiles")
    .update({ focus_tokens: currentTokens - price })
    .eq("id", userId);

  if (updateProfileError) return { error: updateProfileError.message };

  const { error: updateInvError } = await supabase
    .from("inventory")
    .upsert(
      {
        user_id: userId,
        unlocked_items: Array.from(unlocked),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (updateInvError) return { error: updateInvError.message };

  revalidatePath("/", "layout");
  return {};
}
