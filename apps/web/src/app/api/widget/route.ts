import { NextResponse } from "next/server";
import {
  backfillSosDaysAction,
  claimDailyCheckinAction,
  completeMeditationSessionAction,
  createTaskAction,
  logSosIncidentAction,
  setHabitMarkAction,
  updateTaskStatusAction,
} from "@/app/[locale]/actions";
import { getUserId } from "@/app/[locale]/actions/_shared";
import { actingUser } from "@/lib/acting_user";
import { todayInTimezone } from "@/lib/game";
import { SOS_RESISTED_MOOD, SOS_UNKNOWN, sosStoredOption } from "@/lib/sos";
import { loadExtensionExtras, loadWidget, userOfWidgetKey } from "@/lib/widget_server";

// Data of the browser extension (extension/), which signs in with the app's own cookies,
// and of the iPhone/iPad widget (lib/widget_script.ts), which sends its key.

const headers = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

/** Runs `work` as the owner of the widget key, or as the signed-in user when there is none. */
async function asUser(request: Request, work: (hasKey: boolean) => Promise<NextResponse>): Promise<NextResponse> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return work(false);
  const user = await userOfWidgetKey(authorization.replace(/^Bearer /, ""));
  return user ? actingUser.run(user, () => work(true)) : fail("unauthorized", 401);
}

/** The user's day, where they live. */
async function today(): Promise<string | null> {
  const { supabase, userId } = await getUserId();
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  return todayInTimezone(data?.timezone || "Asia/Ho_Chi_Minh");
}

/** { action: "addTask", title, isToday }. */
async function addTask(body: Record<string, unknown>): Promise<{ error?: string }> {
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  if (!title) return { error: "title_required" };
  const day = await today();
  if (!day) return { error: "unauthorized" };
  return createTaskAction({
    title,
    priority: "medium",
    assigneeType: "self",
    focusDuration: 25,
    deadline: body.isToday === true ? `${day}T12:00:00.000Z` : null,
  });
}

/** What the extension saves besides habits and tasks: { action, ... }. */
async function extensionAction(body: Record<string, unknown>): Promise<{ error?: string }> {
  switch (body.action) {
    case "checkin": {
      const { error } = await claimDailyCheckinAction();
      return error === "already_checked_in" ? {} : { error };
    }
    case "meditation":
      if (typeof body.seconds !== "number" || !Number.isFinite(body.seconds) || body.seconds < 10) break;
      return completeMeditationSessionAction({
        durationSeconds: body.seconds,
        mode: body.mode === "open" ? "open" : "timed",
        bellSound: "none",
      });
    case "sosClean": {
      const date = await today();
      return date ? backfillSosDaysAction([{ date, status: "clean" }]) : { error: "unauthorized" };
    }
    case "sosLog": {
      const { occurredAt, localDate, localHour, wasResisted, note } = body;
      if (typeof occurredAt !== "string" || typeof localDate !== "string" || typeof localHour !== "number" || typeof wasResisted !== "boolean") break;
      return logSosIncidentAction({
        occurredAtIso: occurredAt,
        localDate,
        localHour,
        moodBefore: sosStoredOption(body.moodBefore) ?? SOS_UNKNOWN,
        moodAfter: wasResisted ? SOS_RESISTED_MOOD : sosStoredOption(body.moodAfter) ?? SOS_UNKNOWN,
        triggerReason: sosStoredOption(body.trigger) ?? SOS_UNKNOWN,
        note: typeof note === "string" ? note : null,
        wasResisted,
      });
    }
  }
  return { error: "invalid_input" };
}

export async function GET(request: Request) {
  return asUser(request, async (hasKey) => {
    const { supabase, userId } = await getUserId();
    if (!userId) return fail("unauthorized", 401);
    const [data, extras] = await Promise.all([loadWidget(supabase, userId), hasKey ? {} : loadExtensionExtras(supabase, userId)]);
    if (!data) return fail("unavailable", 503);
    const response = NextResponse.json({ ...data, ...extras }, { headers });
    // Lets the settings show that the extension is installed. It asks at least every 15 minutes.
    if (!hasKey) response.cookies.set("titroutine_extension", "1", { maxAge: 3 * 24 * 60 * 60, sameSite: "lax", path: "/" });
    return response;
  });
}

export async function POST(request: Request) {
  // Only JSON: a form on another site can't send that without being asked first (CORS).
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("invalid_type", 415);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return asUser(request, async (hasKey) => {
    let result: { error?: string } = { error: "invalid_input" };
    // `isDone` comes from extensions installed before 1.1.
    const status = typeof body?.isDone === "boolean" ? (body.isDone ? "done" : "todo") : body?.status;
    if (typeof body?.habitId === "string" && (body.mark === "none" || body.mark === "done" || body.mark === "failed")) {
      result = await setHabitMarkAction({ habitId: body.habitId, mark: body.mark });
    } else if (typeof body?.taskId === "string" && (status === "todo" || status === "in_progress" || status === "done")) {
      result = await updateTaskStatusAction(body.taskId, status);
    } else if (body?.action === "addTask") {
      result = await addTask(body);
    } else if (body && !hasKey) {
      result = await extensionAction(body);
    }
    return result.error ? fail(result.error, result.error === "unauthorized" ? 401 : 400) : NextResponse.json({}, { headers });
  });
}
