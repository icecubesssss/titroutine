import { NextResponse } from "next/server";
import { todayInTimezone } from "@/lib/game";
import {
  SOS_BACKFILL_WINDOW_DAYS,
  dateInTimezone,
  shiftDateStr,
  undeclaredPastDays,
} from "@/lib/sos";
import { createClient } from "@/utils/supabase/server";

// Polled by SosReminder: only counts, never any detail of what was logged.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const inactive = { active: false, today: "", missedDays: 0, todayDeclared: true };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json(inactive, { status: 401, headers });

  const [{ data: profile }, { data: sosProfile }] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase
      .from("sos_profiles")
      .select("onboarded_at")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  // Never nag people who haven't opted into the module.
  if (!sosProfile?.onboarded_at) return NextResponse.json(inactive, { headers });

  const timezone = profile?.timezone || "Asia/Ho_Chi_Minh";
  const today = todayInTimezone(timezone);
  const since = shiftDateStr(today, -SOS_BACKFILL_WINDOW_DAYS);
  const [incidents, cleanDays] = await Promise.all([
    supabase
      .from("sos_incidents")
      .select("local_date")
      .eq("user_id", user.id)
      .gte("local_date", since),
    supabase
      .from("sos_clean_days")
      .select("local_date")
      .eq("user_id", user.id)
      .gte("local_date", since),
  ]);
  // Before migration 23 a clean day can't be confirmed, so reminding is pointless.
  if (incidents.error || cleanDays.error) return NextResponse.json(inactive, { headers });

  const declared = new Set(
    [...incidents.data, ...cleanDays.data].map((row) => row.local_date as string)
  );
  return NextResponse.json(
    {
      active: true,
      today,
      missedDays: undeclaredPastDays(
        dateInTimezone(sosProfile.onboarded_at as string, timezone),
        today,
        declared
      ).length,
      todayDeclared: declared.has(today),
    },
    { headers }
  );
}
