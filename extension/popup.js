import { appUrl, call, remember, text } from "./api.js";
import { allowedSites, clock, progress, readFocus, startFocus, stopFocus } from "./focus.js";
import { burst, followTheme, mountScene, nextTheme } from "./scene.js";

const $ = (id) => document.getElementById(id);
const NEXT = { none: "done", done: "failed", failed: "none" };
const SIGN = { none: "", done: "✓", failed: "✕" };
const LENGTHS = [15, 25, 50];
/** Tasks to do that are listed before "Show all". */
const SHOWN = 6;
const isPinned = new URLSearchParams(location.search).has("pinned");

const scene = mountScene($("scene"));
void followTheme();

let data = null;
let focus = null;
let showAll = false;
/** One save at a time, in the order of the taps. */
let queue = Promise.resolve();
let waiting = 0;

document.documentElement.lang = chrome.i18n.getUILanguage();
const PLANT = ["🌱", "🌿", "🌷", "🌸"];
for (const [id, sign, label] of [["theme", "🎨", "changeColors"], ["pin", "📌", "pinHint"], ["open", "🏡", "open"]]) {
  $(id).textContent = sign;
  $(id).title = text(label);
  $(id).setAttribute("aria-label", text(label));
}
$("theme").onclick = () => void nextTheme();
$("pin").hidden = isPinned;
document.body.classList.toggle("pinned", isPinned);

async function openApp(path = "") {
  const origin = await appUrl();
  if (origin) await chrome.tabs.create({ url: `${origin}/${path}` });
  else await chrome.runtime.openOptionsPage();
}
$("open").onclick = () => void openApp();
$("pin").onclick = async () => {
  await chrome.windows.create({ url: "popup.html?pinned=1", type: "popup", width: 360, height: 760 });
  window.close();
};
$("more").onclick = () => {
  showAll = true;
  render();
};
$("stop").textContent = text("stop");
$("stop").onclick = () => void stopFocus();
$("blocking").onclick = () => void chrome.runtime.openOptionsPage();

function say(message, isError = false) {
  $("note").textContent = message;
  $("note").hidden = !message;
  $("note").classList.toggle("error", isError);
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  if (tag === "button") node.type = "button";
  return node;
}

/** A box to tick with its title, and small buttons after it: [sign, label, onClick]. */
function row({ title, mark, detail, isLate }, onClick, actions = []) {
  const li = document.createElement("li");
  const button = element("button", "row", "");
  button.dataset.mark = mark;
  button.setAttribute("aria-label", [title, detail, text(mark)].filter(Boolean).join(", "));
  const name = element("span", "title", title);
  if (detail) name.append(element("span", isLate ? "detail late" : "detail", detail));
  button.append(element("span", "box", SIGN[mark]), name);
  button.onclick = onClick;
  li.append(button);
  for (const [sign, label, act] of actions) {
    const small = element("button", "small", sign);
    small.title = label;
    small.setAttribute("aria-label", `${label}: ${title}`);
    small.onclick = act;
    li.append(small);
  }
  return li;
}

function fill(id, title, rows) {
  const section = $(id);
  const list = section.querySelector("ul");
  // Redrawing must not throw the keyboard user back to the top.
  const focused = [...list.querySelectorAll("button")].indexOf(document.activeElement);
  section.hidden = rows.length === 0;
  section.querySelector("h2").textContent = title;
  list.replaceChildren(...rows);
  if (focused >= 0) list.querySelectorAll("button")[focused]?.focus();
}

function deadlineText(task) {
  if (!task.deadline) return "";
  const day = new Date(`${task.deadline}T00:00:00`).toLocaleDateString(chrome.i18n.getUILanguage(), { day: "numeric", month: "numeric" });
  return task.isLate ? `${text("late")} · ${day}` : task.isDue ? text("today") : text("due", day);
}

function taskRow(task) {
  const actions = {
    todo: [["▶", text("start"), () => setStatus(task, "in_progress")]],
    in_progress: [
      [`⏱ ${task.minutes}′`, text("focusOn"), () => void startFocus({ taskId: task.id, title: task.title, minutes: task.minutes })],
      ["↩", text("putBack"), () => setStatus(task, "todo")],
    ],
    done: [],
  }[task.status];
  const isDone = task.status === "done";
  return row({ title: task.title, mark: isDone ? "done" : "none", detail: deadlineText(task), isLate: task.isLate }, (e) => {
    if (!isDone) celebrate(e.currentTarget);
    setStatus(task, !isDone ? "done" : task.wasDoing ? "in_progress" : "todo");
  }, actions);
}

function render() {
  if (!data) return;
  $("streak").textContent = text("streak", data.streak);
  fill("habits", text("habits"), data.habits.map((h) => row(h, (e) => tapHabit(h, e.currentTarget))));
  // A finished task stays where it was, so that it can be undone.
  const isDoing = (t) => t.status === "in_progress" || (t.status === "done" && t.wasDoing);
  const todo = data.tasks.filter((t) => !isDoing(t));
  fill("doing", text("doing"), data.tasks.filter(isDoing).map(taskRow));
  fill("todo", text("todo"), (showAll ? todo : todo.slice(0, SHOWN)).map(taskRow));
  $("more").hidden = showAll || todo.length <= SHOWN;
  $("more").textContent = text("showAll", todo.length);
  say(data.habits.length + data.tasks.length === 0 ? text("empty") : "");
  renderScene();
  void remember(data);
}

function renderScene() {
  const marks = data?.habits.map((h) => h.mark) ?? [];
  scene.setFlowers(marks.slice(0, 12));
  if (data?.companion) scene.setCompanion(data.companion, focus ? "working" : "idle");
  scene.setVerse(focus ? "focus" : marks.length > 0 && marks.every((m) => m === "done") ? "bloom" : undefined);
}

function renderClock() {
  const done = progress(focus);
  $("clock").textContent = clock(focus.endsAt);
  $("ring").style.setProperty("--done", `${done * 100}%`);
  $("plant").textContent = PLANT[Math.min(3, Math.floor(done * 4))];
}

async function renderFocus() {
  const state = await readFocus();
  focus = state.timer;
  $("focus").hidden = false;
  $("focusTitle").textContent = focus ? focus.title || text("focusing") : text("focus");
  $("ring").hidden = !focus;
  $("lengths").hidden = Boolean(focus);
  // A timer of the app is stopped in the app.
  $("stop").hidden = !state.own;
  if (focus) renderClock();
  renderScene();
  const allowed = await allowedSites(state.sites);
  $("blocking").textContent =
    state.blockWhen === "off" || allowed.length === 0 ? text("blockOff") : text(state.isBlocking ? "blockingNow" : "blockReady", allowed.length);
}

$("lengths").append(
  ...LENGTHS.map((minutes) => {
    const button = element("button", "soft", text("minutes", minutes));
    button.onclick = () => void startFocus({ minutes });
    return button;
  })
);

function save(body) {
  waiting++;
  queue = queue.then(async () => {
    let failure = null;
    try {
      await call(body);
    } catch (error) {
      failure = error;
    }
    waiting--;
    // After an error, or once the taps have settled, show what the server has.
    if (failure || waiting === 0) await load(failure);
  });
}

function celebrate(button) {
  burst(button.querySelector(".box"));
  scene.cheer();
}

function tapHabit(habit, button) {
  // A slip ends the streak, so it can only be recorded in the app, which asks first.
  habit.mark = habit.isNegative ? (habit.mark === "none" ? "done" : "none") : NEXT[habit.mark];
  if (habit.mark === "done") celebrate(button);
  render();
  save({ habitId: habit.id, mark: habit.mark });
}

function setStatus(task, status) {
  if (status === "done") task.wasDoing = task.status === "in_progress";
  task.status = status;
  if (status !== "in_progress" && focus?.taskId === task.id) void stopFocus();
  render();
  save({ taskId: task.id, status });
}

async function load(failure = null) {
  try {
    const fresh = await call();
    if (waiting > 0) return; // newer taps are on their way
    // A task ticked here stays in the list, so that it can be undone.
    const ticked = (data?.today === fresh.today ? data.tasks : []).filter((t) => t.status === "done" && !fresh.tasks.some((f) => f.id === t.id));
    data = { ...fresh, tasks: [...fresh.tasks, ...(failure ? [] : ticked)] };
    $("fix").hidden = true;
    render();
    if (failure) say(text("saveFailed"), true);
  } catch (error) {
    if (data && error.message === "failed") return say(text("saveFailed"), true);
    const isSignedOut = error.message === "unauthorized";
    data = null;
    for (const id of ["doing", "habits", "todo"]) $(id).hidden = true;
    void remember(null);
    say(text(isSignedOut ? "signedOut" : error.message === "no_address" ? "noAddress" : "unreachable"), !isSignedOut);
    $("fix").textContent = text(isSignedOut ? "signIn" : "setUp");
    $("fix").hidden = false;
    $("fix").onclick = () => void (isSignedOut ? openApp("login") : chrome.runtime.openOptionsPage());
  }
}

say(text("loading"));
void load();
void renderFocus();
chrome.storage.onChanged.addListener(() => void renderFocus());
setInterval(() => {
  if (!focus) return;
  if (focus.endsAt > Date.now()) renderClock();
  else void renderFocus();
}, 1000);

// A pinned window stays open for hours: catch up with what was ticked in the app.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && waiting === 0) void load();
});
window.addEventListener("focus", () => {
  if (data && waiting === 0) void load();
});
setInterval(() => {
  if (document.visibilityState === "visible" && waiting === 0) void load();
}, 5 * 60_000);
