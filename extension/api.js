// Talks to the app with the cookies of the signed-in browser. No password or key is kept here.

export const text = (key, ...values) => chrome.i18n.getMessage(key, values.map(String));

export async function appUrl() {
  const { appUrl } = await chrome.storage.local.get("appUrl");
  return appUrl ?? null;
}

/** Permission pattern for the app's own address, any port. */
export const patternOf = (origin) => {
  const { protocol, hostname } = new URL(origin);
  return `${protocol}//${hostname}/*`;
};

/** Throws Error("no_address" | "unauthorized" | "failed"). */
export async function call(body) {
  const origin = await appUrl();
  if (!origin) throw new Error("no_address");
  const response = await fetch(`${origin}/api/widget`, {
    method: body ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 401) throw new Error("unauthorized");
  if (!response.ok) throw new Error("failed");
  return response.json();
}

/** What is left: habits still empty and tasks not done. */
export const unfinished = (data) => ({
  habits: (data?.habits ?? []).filter((h) => !h.isNegative && h.mark === "none").length,
  tasks: (data?.tasks ?? []).filter((t) => t.status !== "done").length,
});

/** Number on the icon, the same as on the bell. Also remembers the task in progress, for blocking. */
export async function remember(data) {
  const tasks = data?.tasks ?? [];
  const left = unfinished(data);
  const count = left.habits + left.tasks;
  await chrome.storage.local.set({ activeTask: tasks.find((t) => t.status === "in_progress")?.title ?? null, ...(data?.companion && { companion: data.companion }) });
  await chrome.action.setBadgeBackgroundColor({ color: "#ea580c" });
  await chrome.action.setBadgeText({ text: count > 0 ? String(count) : "" });
}
