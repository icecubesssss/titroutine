"use server";

import { revalidatePath } from "next/cache";
import { MAX_VISION_IMAGES, toGoalArea } from "@/lib/goals";
import { getUserId, type ActionResult } from "./_shared";

const isYear = (y: unknown): y is number => Number.isInteger(y) && (y as number) >= 2000 && (y as number) <= 2200;

export async function saveVisionBoardAction(input: { year: number; theme?: string; letter?: string }): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isYear(input.year)) return { error: "invalid_year" };
  const { error } = await supabase.from("vision_boards").upsert(
    {
      user_id: userId,
      year: input.year,
      ...(input.theme !== undefined && { theme: input.theme.trim().slice(0, 120) || null }),
      ...(input.letter !== undefined && { letter: input.letter.trim().slice(0, 5000) || null }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,year" }
  );
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Register a photo the browser has just uploaded to the `vision` bucket. */
export async function addVisionImageAction(input: { year: number; path: string }): Promise<ActionResult & { id?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  if (!isYear(input.year)) return { error: "invalid_year" };
  if (!new RegExp(`^${userId}/[0-9a-f-]{36}\\.(webp|jpg)$`).test(input.path)) return { error: "invalid_path" };

  const { data: existing, error: readError } = await supabase
    .from("vision_images")
    .select("position")
    .eq("user_id", userId)
    .eq("year", input.year);
  const isFull = (existing?.length ?? 0) >= MAX_VISION_IMAGES;
  if (readError || isFull) {
    await supabase.storage.from("vision").remove([input.path]);
    return { error: readError?.message ?? "board_full" };
  }
  const position = Math.max(-1, ...(existing ?? []).map((r) => r.position as number)) + 1;
  const { data, error } = await supabase
    .from("vision_images")
    .insert({ user_id: userId, year: input.year, path: input.path, position })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from("vision").remove([input.path]);
    return { error: error.message };
  }
  revalidatePath("/", "layout");
  return { id: data.id };
}

export async function updateVisionImageAction(input: { id: string; caption?: string; area?: string | null }): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { error } = await supabase
    .from("vision_images")
    .update({
      ...(input.caption !== undefined && { caption: input.caption.trim().slice(0, 140) || null }),
      ...(input.area !== undefined && { area: input.area === null ? null : toGoalArea(input.area) }),
    })
    .eq("id", input.id)
    .eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

export async function reorderVisionImagesAction(ids: string[]): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const results = await Promise.all(
    ids
      .slice(0, MAX_VISION_IMAGES)
      .map((id, position) => supabase.from("vision_images").update({ position }).eq("id", id).eq("user_id", userId))
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) return { error: failed.error.message };
  revalidatePath("/", "layout");
  return {};
}

export async function deleteVisionImageAction(id: string): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const { data, error } = await supabase
    .from("vision_images")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("path")
    .maybeSingle();
  if (error) return { error: error.message };
  if (data) await supabase.storage.from("vision").remove([data.path]);
  revalidatePath("/", "layout");
  return {};
}
