// The focus timer and the list of blocked sites. All of it lives in chrome.storage.local:
//   focus      timer started in the popup: { taskId, title, minutes, endsAt }
//   appFocus   timer running in the app itself, reported by bridge.js: { endsAt }
//   activeTask title of a task in progress (api.js)
//   blockWhen  "timer" | "task" | "off"
//   sites      domains to block

export const DEFAULT_SITES = ["facebook.com", "youtube.com", "tiktok.com", "instagram.com", "threads.net", "x.com", "reddit.com", "netflix.com"];

export async function readFocus() {
  const saved = await chrome.storage.local.get(["focus", "appFocus", "activeTask", "blockWhen", "sites", "appUrl"]);
  const isRunning = (timer) => (timer && timer.endsAt > Date.now() ? timer : null);
  const own = isRunning(saved.focus);
  const app = isRunning(saved.appFocus);
  const blockWhen = saved.blockWhen ?? "timer";
  const timer = own ?? app;
  const isBlocking = blockWhen !== "off" && Boolean(timer || (blockWhen === "task" && saved.activeTask));
  const appHost = saved.appUrl ? new URL(saved.appUrl).hostname : "";
  return {
    own,
    timer,
    activeTask: saved.activeTask ?? null,
    blockWhen,
    isBlocking,
    /** Never the app itself, or there would be no way back. */
    sites: (saved.sites ?? DEFAULT_SITES).filter((site) => !isOn(appHost, site)),
  };
}

export const startFocus = ({ taskId = null, title = "", minutes }) =>
  chrome.storage.local.set({ focus: { taskId, title, minutes, endsAt: Date.now() + minutes * 60_000 } });
export const stopFocus = () => chrome.storage.local.remove("focus");

export const siteOrigin = (site) => `*://*.${site}/*`;
export const isOn = (host, site) => host === site || host.endsWith(`.${site}`);

/** Sites the browser lets us redirect. The others need a click on "Allow" in the options. */
export async function allowedSites(sites) {
  const allowed = await Promise.all(sites.map((site) => chrome.permissions.contains({ origins: [siteOrigin(site)] })));
  return sites.filter((_, i) => allowed[i]);
}

/** "https://www.YouTube.com/watch" becomes "youtube.com"; "" when it is not a site. */
export function toSite(input) {
  const value = input.trim().toLowerCase();
  try {
    const host = new URL(/^[a-z]+:\/\//.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !/^[\d.]+$/.test(host) ? host : "";
  } catch {
    return "";
  }
}

/** Share of the timer that is over, 0 to 1. The app's own timer does not say how long it is. */
export const progress = ({ endsAt, minutes }) => (minutes ? Math.min(1, Math.max(0, 1 - (endsAt - Date.now()) / (minutes * 60_000))) : 1);

/** Seconds as 05:09, or 1:05:09 from an hour on. */
export function clockText(seconds) {
  const pad = (n) => String(n).padStart(2, "0");
  const minutes = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${minutes}` : minutes;
}
export const clock = (endsAt) => clockText(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
/** Counts up. */
export const elapsed = (since) => clockText(Math.max(0, Math.floor((Date.now() - since) / 1000)));
