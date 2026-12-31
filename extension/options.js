import { appUrl, call, patternOf, remember, text } from "./api.js";
import { followTheme } from "./scene.js";
import { allowedSites, readFocus, siteOrigin, toSite } from "./focus.js";

void followTheme();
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
    await remember(await call());
    say(text("connected"), false);
  } catch (error) {
    say(text(error.message === "unauthorized" ? "signedOut" : "unreachable"), true);
  }
};

// Blocked sites

let sites = [];
for (const [id, key] of [["blockTitle", "blockTitle"], ["whenLabel", "blockWhen"], ["sitesTitle", "blockSites"], ["siteLabel", "addSite"], ["add", "add"], ["allow", "allowBlocking"]]) {
  $(id).textContent = text(key);
}
for (const when of ["timer", "task", "off"]) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "when";
  input.value = when;
  input.onchange = () => void chrome.storage.local.set({ blockWhen: when });
  label.append(input, text(`when_${when}`));
  $("when").append(label);
}

async function renderBlocking() {
  const state = await readFocus();
  sites = state.sites;
  document.querySelector(`[name=when][value=${state.blockWhen}]`).checked = true;
  const allowed = await allowedSites(sites);
  $("allow").hidden = state.blockWhen === "off" || allowed.length === sites.length;
  $("sites").replaceChildren(
    ...sites.map((site) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.className = "title";
      name.textContent = site;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small";
      remove.textContent = "✕";
      remove.setAttribute("aria-label", text("removeSite", site));
      remove.onclick = () => void chrome.storage.local.set({ sites: sites.filter((s) => s !== site) });
      li.append(name, remove);
      return li;
    })
  );
}

/** Straight from the click, or the browser refuses to ask. */
const allow = (list) => chrome.permissions.request({ origins: list.map(siteOrigin) }).catch(() => false);
$("allow").onclick = async () => {
  $("siteNote").textContent = (await allow(sites)) ? "" : text("notAllowedSites");
  await renderBlocking();
};
$("addForm").onsubmit = async (event) => {
  event.preventDefault();
  const site = toSite($("site").value);
  if (!site) return void ($("siteNote").textContent = text("badSite"));
  const isAllowed = await allow([site]);
  $("siteNote").textContent = isAllowed ? "" : text("notAllowedSites");
  $("site").value = "";
  if (!sites.includes(site)) await chrome.storage.local.set({ sites: [...sites, site] });
};
chrome.storage.onChanged.addListener(() => void renderBlocking());
await renderBlocking();
