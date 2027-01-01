import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who a request acts for when it carries a phone widget's key instead of cookies.
 * `getUserId` looks here first. The client bypasses row level security, so only run
 * actions in it that filter by user id themselves (habit marks, task status and new tasks do).
 */
export const actingUser = new AsyncLocalStorage<{ supabase: SupabaseClient; userId: string }>();
