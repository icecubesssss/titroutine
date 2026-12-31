import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { pushAdmin, runReminders } from "@/lib/push_server";

export const maxDuration = 60;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Called every 15 minutes by pg_cron in Supabase (see `npm run push:keys`). */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = pushAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  try {
    return NextResponse.json(await runReminders(admin));
  } catch (error) {
    console.error("reminders failed", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
