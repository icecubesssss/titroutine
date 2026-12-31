import { appUrl, call, patternOf, showCount, text } from "./api.js";

const $ = (id) => document.getElementById(id);
document.documentElement.lang = chrome.i18n.getUILanguage();
$("title").textContent = text("setUpTitle");
$("label").textContent = text("address");
$("save").textContent = text("connect");
$("url").value = (await appUrl()) ?? "";

const say = (message, isError) => {
  $("note").textContent = message;
  $("note").classList.toggle("error", isError);
};

$("form").onsubmit = async (event) => {
  event.preventDefault();
  let origin;
  try {
    const url = new URL($("url").value.trim());
    if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error();
    origin = url.origin;
  } catch {
    return say(text("badAddress"), true);
  }
  // First thing after the click, or the browser refuses to ask.
  const isAllowed = await chrome.permissions.request({ origins: [patternOf(origin)] }).catch(() => false);
  if (!isAllowed) return say(text("notAllowed"), true);
  await chrome.storage.local.set({ appUrl: origin });
  $("url").value = origin;
  try {
    await showCount(await call());
    say(text("connected"), false);
  } catch (error) {
    say(text(error.message === "unauthorized" ? "signedOut" : "unreachable"), true);
  }
};
