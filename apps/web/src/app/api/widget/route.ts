import { NextResponse } from "next/server";
import { setHabitMarkAction, updateTaskStatusAction } from "@/app/[locale]/actions";
import { getDashboard } from "@/lib/data";
import { currentMark } from "@/lib/habit_mark";

// Data of the browser extension (extension/). It signs in with the app's own cookies.

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const data = await getDashboard();
  if (!data) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  const open = data.tasks.filter((t) => t.status !== "done");
  const parents = new Set(open.map((t) => t.parentId).filter(Boolean));
  const response = NextResponse.json(
    {
      today: data.today,
      streak: data.profile.currentStreak,
      habits: data.habits.map((h) => ({ id: h.id, title: h.title, isNegative: h.type === "negative", mark: currentMark(h) })),
      tasks: open
        .filter((t) => t.deadline && t.deadline.slice(0, 10) <= data.today && !parents.has(t.id))
        .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
        .map((t) => ({ id: t.id, title: t.title, isLate: t.deadline!.slice(0, 10) < data.today })),
    },
    { headers }
  );
  // Lets the settings show that the extension is installed. It asks every 15 minutes.
  response.cookies.set("titroutine_extension", "1", { maxAge: 3 * 24 * 60 * 60, sameSite: "lax", path: "/" });
  return response;
}

export async function POST(request: Request) {
  // Only JSON: a form on another site can't send that without being asked first (CORS).
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "invalid_type" }, { status: 415, headers });
  }
  const body = (await request.json().catch(() => null)) as { habitId?: unknown; mark?: unknown; taskId?: unknown; isDone?: unknown } | null;
  let result: { error?: string } = { error: "invalid_input" };
  if (typeof body?.habitId === "string" && (body.mark === "none" || body.mark === "done" || body.mark === "failed")) {
    result = await setHabitMarkAction({ habitId: body.habitId, mark: body.mark });
  } else if (typeof body?.taskId === "string" && typeof body.isDone === "boolean") {
    result = await updateTaskStatusAction(body.taskId, body.isDone ? "done" : "todo");
  }
  const status = !result.error ? 200 : result.error === "unauthorized" ? 401 : 400;
  return NextResponse.json(result.error ? { error: result.error } : {}, { status, headers });
}
