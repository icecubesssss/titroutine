import { NextResponse } from "next/server";
import { setHabitMarkAction, updateTaskStatusAction } from "@/app/[locale]/actions";
import { getUserId } from "@/app/[locale]/actions/_shared";
import { actingUser } from "@/lib/acting_user";
import { loadWidget, userOfWidgetKey } from "@/lib/widget_server";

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

export async function GET(request: Request) {
  return asUser(request, async (hasKey) => {
    const { supabase, userId } = await getUserId();
    if (!userId) return fail("unauthorized", 401);
    const data = await loadWidget(supabase, userId);
    if (!data) return fail("unavailable", 503);
    const response = NextResponse.json(data, { headers });
    // Lets the settings show that the extension is installed. It asks at least every 15 minutes.
    if (!hasKey) response.cookies.set("titroutine_extension", "1", { maxAge: 3 * 24 * 60 * 60, sameSite: "lax", path: "/" });
    return response;
  });
}

export async function POST(request: Request) {
  // Only JSON: a form on another site can't send that without being asked first (CORS).
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("invalid_type", 415);
  const body = (await request.json().catch(() => null)) as Record<"habitId" | "mark" | "taskId" | "status" | "isDone", unknown> | null;
  return asUser(request, async () => {
    let result: { error?: string } = { error: "invalid_input" };
    // `isDone` comes from extensions installed before 1.1.
    const status = typeof body?.isDone === "boolean" ? (body.isDone ? "done" : "todo") : body?.status;
    if (typeof body?.habitId === "string" && (body.mark === "none" || body.mark === "done" || body.mark === "failed")) {
      result = await setHabitMarkAction({ habitId: body.habitId, mark: body.mark });
    } else if (typeof body?.taskId === "string" && (status === "todo" || status === "in_progress" || status === "done")) {
      result = await updateTaskStatusAction(body.taskId, status);
    }
    return result.error ? fail(result.error, result.error === "unauthorized" ? 401 : 400) : NextResponse.json({}, { headers });
  });
}
