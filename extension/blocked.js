import { appUrl, text } from "./api.js";
import { clock, isOn, readFocus } from "./focus.js";

const $ = (id) => document.getElementById(id);
document.documentElement.lang = chrome.i18n.getUILanguage();
const wanted = /^https?:\/\//.test(location.hash.slice(1)) ? location.hash.slice(1) : null;
const host = wanted ? new URL(wanted).hostname : "";

$("open").textContent = text("open");
$("open").onclick = async () => {
  const origin = await appUrl();
  if (origin) location.href = origin;
  else await chrome.runtime.openOptionsPage();
};
$("back").textContent = text("goOn", host);
$("back").onclick = () => location.replace(wanted);

async function render() {
  const { timer, activeTask, isBlocking, sites } = await readFocus();
  const isBlocked = isBlocking && (!host || sites.some((site) => isOn(host, site)));
  $("title").textContent = text(isBlocked ? "blockedTitle" : "openAgain");
  $("clock").hidden = !isBlocked || !timer;
  if (timer) $("clock").textContent = clock(timer.endsAt);
  $("note").textContent = isBlocked ? timer?.title || (!timer && activeTask) || text("blockedNote", host) : "";
  $("back").hidden = isBlocked || !wanted;
}
void render();
setInterval(() => void render(), 1000);
