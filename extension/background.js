import { appUrl, call, patternOf, remember, text } from "./api.js";
import { allowedSites, isOn, readFocus, stopFocus } from "./focus.js";

const BLOCKED = chrome.runtime.getURL("blocked.html");

const refresh = async () => remember(await call().catch(() => null));

/** Blocks or opens the sites, whichever fits the timer and the settings now. */
async function apply() {
  const { timer, isBlocking, sites, blockWhen } = await readFocus();
  // Without a timer a task in progress decides, and that is only known by asking the app.
  const period = blockWhen === "task" ? 1 : 15;
  if ((await chrome.alarms.get("refresh"))?.periodInMinutes !== period) await chrome.alarms.create("refresh", { periodInMinutes: period });
  if (timer) await chrome.alarms.create("focusEnd", { when: timer.endsAt });
  else await chrome.alarms.clear("focusEnd");

  const blocked = isBlocking ? await allowedSites(sites) : [];
  const old = await chrome.declarativeNetRequest.getSessionRules();
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: old.map((rule) => rule.id),
    addRules: blocked.map((site, i) => ({
      id: i + 1,
      // The page that was wanted goes along after the #.
      action: { type: "redirect", redirect: { regexSubstitution: `${BLOCKED}#\\0` } },
      condition: { regexFilter: `^https?://([^/]*\\.)?${site.replaceAll(".", "\\.")}([:/?#].*)?$`, resourceTypes: ["main_frame"] },
    })),
  });
  if (blocked.length === 0) return;
  // Rules only catch new visits. Addresses are visible only for sites we were allowed.
  for (const tab of await chrome.tabs.query({})) {
    if (!tab.url?.startsWith("http")) continue;
    const { hostname } = new URL(tab.url);
    if (blocked.some((site) => isOn(hostname, site))) await chrome.tabs.update(tab.id, { url: `${BLOCKED}#${tab.url}` }).catch(() => {});
  }
}

/** One at a time: two runs would add the same rules twice. */
let queue = Promise.resolve();
const applySoon = () => (queue = queue.then(apply).catch(console.error));

/** Puts bridge.js on the app's pages, also on those already open. */
async function connectApp() {
  await chrome.scripting.unregisterContentScripts({ ids: ["bridge"] }).catch(() => {});
  const origin = await appUrl();
  if (!origin) return;
  const matches = [patternOf(origin)];
  if (!(await chrome.permissions.contains({ origins: matches }))) return;
  await chrome.scripting.registerContentScripts([{ id: "bridge", matches, js: ["bridge.js"] }]);
  for (const tab of await chrome.tabs.query({ url: matches })) {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["bridge.js"] }).catch(() => {});
  }
}

async function start() {
  await applySoon();
  await connectApp();
  await refresh();
}

async function endFocus() {
  const { focus } = await chrome.storage.local.get("focus");
  if (focus && focus.endsAt <= Date.now() + 1000) {
    await stopFocus();
    await chrome.notifications.create("focusEnd", {
      type: "basic",
      iconUrl: "icon.png",
      title: text("focusEnded"),
      message: focus.title || text("focusEndedBody"),
    });
  }
  await applySoon();
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
  void start();
});
chrome.runtime.onStartup.addListener(() => void start());
chrome.alarms.onAlarm.addListener(({ name }) => void (name === "focusEnd" ? endFocus() : refresh()));
chrome.permissions.onAdded.addListener(() => void applySoon());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.appUrl) void connectApp();
  if (["focus", "appFocus", "activeTask", "blockWhen", "sites", "appUrl"].some((key) => key in changes)) void applySoon();
});
