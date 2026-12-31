import { call, showCount } from "./api.js";

const refresh = async () => showCount(await call().catch(() => null));

const start = async () => {
  await chrome.alarms.create("refresh", { periodInMinutes: 15 });
  await refresh();
};

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
  void start();
});
chrome.runtime.onStartup.addListener(() => void start());
chrome.alarms.onAlarm.addListener(() => void refresh());
