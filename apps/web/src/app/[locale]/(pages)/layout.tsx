import React from "react";
import { AppShell } from "@/components/shell/AppShell";
import { parseNavChoice } from "@/lib/nav";
import { createClient } from "@/utils/supabase/server";

/** Every feature page gets the left bar (computer) or the bottom bar (phone). */
export default async function PagesLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = user ? await supabase.from("profiles").select("preferences").eq("id", user.id).maybeSingle() : { data: null };
  return <AppShell nav={parseNavChoice((data?.preferences as Record<string, unknown> | null)?.nav)}>{children}</AppShell>;
}
