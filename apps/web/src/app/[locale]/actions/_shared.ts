import { createClient } from "@/utils/supabase/server";

export type ActionResult = { error?: string };

export async function getUserId() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, userId: user?.id ?? null };
}

export type Supabase = Awaited<ReturnType<typeof getUserId>>["supabase"];
