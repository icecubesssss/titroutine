import { actingUser } from "@/lib/acting_user";
import { createClient } from "@/utils/supabase/server";

export type ActionResult = { error?: string };

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getUserId(): Promise<{ supabase: ServerClient; userId: string | null }> {
  const acting = actingUser.getStore();
  if (acting) return { supabase: acting.supabase as unknown as ServerClient, userId: acting.userId };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, userId: user?.id ?? null };
}

export type Supabase = Awaited<ReturnType<typeof getUserId>>["supabase"];
