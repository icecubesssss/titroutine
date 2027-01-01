import { appUrl, call, remember, text, unfinished } from "./api.js";
import { allowedSites, clock, clockText, elapsed, progress, readFocus, startFocus, stopFocus } from "./focus.js";
import { endsAt, readSitting, startSitting } from "./sitting.js";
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
let sitting = null;
/** Keeps the "checked in" answer in sight until the popup closes. */
let hasCheckedIn = false;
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

/** An answer to a click: stays readable while the lists reload behind it. */
let answerUntil = 0;
function reply(message, isError = false) {
  answerUntil = Date.now() + 8000;
  say(message, isError);
  $("note").scrollIntoView({ block: "center" });
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  if (tag === "button") node.type = "button";
  return node;
}

/** A box to tick with its title, and small buttons after it: [sign, label, onClick]. */
function row({ title, mark, detail, isLate, timer }, onClick, actions = []) {
  const li = document.createElement("li");
  const button = element("button", "row", "");
  button.dataset.mark = mark;
  button.setAttribute("aria-label", [title, detail, text(mark)].filter(Boolean).join(", "));
  const name = element("span", "title", title);
  if (detail) name.append(element("span", isLate ? "detail late" : "detail", detail));
  if (timer) {
    const node = element("span", "detail timer", "");
    node.dataset.since = timer.since;
    node.dataset.minutes = timer.minutes;
    tickTimer(node);
    name.append(node);
  }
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

/** How long a task has been in progress, out of its planned time. */
function tickTimer(node) {
  node.textContent = `⏱ ${elapsed(Number(node.dataset.since))} / ${clockText(node.dataset.minutes * 60)}`;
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
  // An app from before 1.3 does not say when a task was started.
  const timer = task.status === "in_progress" && task.startedAt ? { since: Date.parse(task.startedAt), minutes: task.minutes } : null;
  return row({ title: task.title, mark: isDone ? "done" : "none", detail: deadlineText(task), isLate: task.isLate, timer }, (e) => {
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
  if (Date.now() > answerUntil) say(data.habits.length + data.tasks.length === 0 ? text("empty") : "");
  $("addTask").hidden = false;
  renderBell();
  renderCheckin();
  renderSitting();
  renderSos();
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
    const button = element("button", "soft", `${minutes}′`);
    button.setAttribute("aria-label", text("minutes", minutes));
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
  // Ticked by mistake and taken back: the clock goes on, as it does in the app.
  if (status === "in_progress" && !(task.status === "done" && task.startedAt)) task.startedAt = new Date().toISOString();
  if (status === "todo") task.startedAt = null;
  task.status = status;
  if (status !== "in_progress" && focus?.taskId === task.id) void stopFocus();
  render();
  save({ taskId: task.id, status });
}

// The bell: how much is left today

function renderBell() {
  const left = unfinished(data);
  const count = left.habits + left.tasks;
  $("bellCount").hidden = count === 0;
  $("bellCount").textContent = count > 99 ? "99+" : count;
  $("bell").title = count === 0 ? text("bellNone") : text("bellLeft", left.tasks, left.habits);
  $("bell").setAttribute("aria-label", $("bell").title);
}
$("bell").onclick = () => {
  const next = ["doing", "todo", "habits"].find((id) => !$(id).hidden && $(id).querySelector('[data-mark="none"]'));
  if (next) $(next).scrollIntoView({ behavior: "smooth" });
  else reply($("bell").title);
};

// New task

$("taskTitle").placeholder = text("addTask");
$("taskTitle").setAttribute("aria-label", text("addTask"));
$("addButton").setAttribute("aria-label", text("addTask"));
$("taskTodayLabel").textContent = text("dueToday");
$("addTask").onsubmit = async (event) => {
  event.preventDefault();
  const title = $("taskTitle").value.trim();
  if (!title || $("addButton").disabled) return;
  $("addButton").disabled = true;
  try {
    await call({ action: "addTask", title, isToday: $("taskToday").checked });
    $("taskTitle").value = "";
    // One without a deadline comes last: don't hide it behind "Show all".
    showAll = true;
    await load();
  } catch {
    reply(text("taskNotAdded"), true);
  } finally {
    $("addButton").disabled = false;
    $("taskTitle").focus();
  }
};

// Daily check-in

$("checkin").onclick = (e) => {
  if (data.checkin.needsApp) return void openApp();
  data.checkin.isDone = hasCheckedIn = true;
  burst(e.currentTarget);
  scene.cheer();
  render();
  save({ action: "checkin" });
};

function renderCheckin() {
  const { checkin } = data;
  $("checkin").hidden = !checkin || (checkin.isDone && !hasCheckedIn);
  $("checkin").disabled = Boolean(checkin?.isDone);
  $("checkin").textContent = text(checkin?.isDone ? "checkedIn" : checkin?.needsApp ? "checkinInApp" : "checkin");
}

// Meditation

$("sitTitle").textContent = text("sit");
$("sitOpen").textContent = text("sitOpen");
$("sitKeep").textContent = text("sitKeep");
$("sitDrop").textContent = text("sitDrop");
$("sitLengths").append(
  ...[5, 10, 15, 20].map((minutes) => {
    const button = element("button", "soft", `${minutes}′`);
    button.setAttribute("aria-label", text("minutes", minutes));
    button.onclick = () => void startSitting(minutes);
    return button;
  })
);
$("sitOpen").onclick = () => void startSitting(null);
for (const [id, isKept] of [["sitKeep", true], ["sitDrop", false]]) {
  $(id).onclick = async () => {
    try {
      const result = await chrome.runtime.sendMessage({ type: "endSitting", isKept });
      if (isKept) reply(text(!result ? "sitTooShort" : result.isSaved ? "sitSaved" : "sitSaveLater"));
    } catch {
      reply(text("sitNotSaved"), true);
    }
  };
}

async function followSitting() {
  sitting = await readSitting();
  renderSitting();
}

function renderSitClock() {
  const end = endsAt(sitting);
  $("sitClock").textContent = end ? clock(end) : elapsed(sitting.startedAt);
}

function renderSitting() {
  // A sit that runs stays in reach even when the app can't be.
  $("sit").hidden = !sitting && !data?.meditation;
  const minutes = Math.ceil((data?.meditation?.secondsToday ?? 0) / 60);
  $("sitTitle").textContent = minutes > 0 && !sitting ? `${text("sit")} · ${text("sitToday", minutes)}` : text("sit");
  for (const id of ["sitLengths", "sitOpen"]) $(id).hidden = Boolean(sitting);
  for (const id of ["sitClock", "sitActions"]) $(id).hidden = !sitting;
  if (sitting) renderSitClock();
}

// SOS log. The app translates the ids back to what it stores.

const OPTIONS = {
  sosBefore: ["lonely", "idle", "stressed", "bored", "sleepless", "curious"],
  sosAfter: ["empty", "regret", "sleepy", "existential", "tired"],
  sosTrigger: ["triggerIdle", "triggerFeed", "triggerLate", "triggerPressure", "triggerHabit", "triggerSleepless"],
};
for (const [id, options] of Object.entries(OPTIONS)) $(id).append(...options.map((option) => new Option(text(`sos_${option}`), option)));
for (const id of ["sosWhen", "sosBefore", "sosAfter", "sosTrigger", "sosNote"]) $(id).previousElementSibling.textContent = text(id);
$("sosTitle").textContent = text("sos");
$("sosCancel").textContent = text("cancel");
let wasResisted = false;

/** "2027-01-01T21:30", the time here. */
function localTime(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function openSosForm(resisted) {
  wasResisted = resisted;
  $("sosForm").hidden = false;
  $("sosAfterLabel").hidden = resisted;
  $("sosError").hidden = true;
  $("sosSave").textContent = `${text("sosSave")}: ${text(resisted ? "sosResisted" : "sosSlip")}`;
  $("sosWhen").max = $("sosWhen").value = localTime(new Date());
  $("sosWhen").focus();
}
function closeSosForm() {
  $("sosForm").reset();
  $("sosForm").hidden = true;
}
$("sosCancel").onclick = closeSosForm;

$("sosForm").onsubmit = async (event) => {
  event.preventDefault();
  const at = new Date($("sosWhen").value);
  $("sosSave").disabled = true;
  try {
    await call({
      action: "sosLog",
      occurredAt: at.toISOString(),
      localDate: $("sosWhen").value.slice(0, 10),
      localHour: at.getHours(),
      moodBefore: $("sosBefore").value,
      moodAfter: $("sosAfter").value,
      trigger: $("sosTrigger").value,
      note: $("sosNote").value,
      wasResisted,
    });
    closeSosForm();
    if (wasResisted) scene.cheer();
    await load();
    reply(text("sosSaved"));
  } catch {
    // What was written stays there for another try.
    $("sosError").textContent = text("sosFailed");
    $("sosError").hidden = false;
  } finally {
    $("sosSave").disabled = false;
  }
};

function renderSos() {
  const { sos } = data;
  $("sos").hidden = !sos;
  if (!sos) return;
  $("sosDay").hidden = !sos.day;
  if (sos.day) $("sosDay").textContent = text(`sosDay_${sos.day}`);
  const actions = sos.needsApp
    ? [["sosStart", () => void openApp("sos")]]
    : [
        ...(sos.day ? [] : [["sosClean", (e) => {
          sos.day = "clean";
          burst(e.currentTarget);
          scene.cheer();
          render();
          save({ action: "sosClean" });
        }]]),
        ["sosResisted", () => openSosForm(true)],
        ["sosSlip", () => openSosForm(false)],
      ];
  $("sosButtons").style.gridTemplateColumns = `repeat(${actions.length}, 1fr)`;
  $("sosButtons").replaceChildren(
    ...actions.map(([key, act]) => {
      const button = element("button", "soft", text(key));
      button.onclick = act;
      return button;
    })
  );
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
    for (const id of ["checkin", "addTask", "doing", "habits", "sos", "todo"]) $(id).hidden = true;
    renderSitting();
    void remember(null);
    say(text(isSignedOut ? "signedOut" : error.message === "no_address" ? "noAddress" : "unreachable"), !isSignedOut);
    $("fix").textContent = text(isSignedOut ? "signIn" : "setUp");
    $("bellCount").hidden = true;
    $("fix").hidden = false;
    $("fix").onclick = () => void (isSignedOut ? openApp("login") : chrome.runtime.openOptionsPage());
  }
}

say(text("loading"));
void load();
void renderFocus();
void followSitting();
chrome.storage.onChanged.addListener((changes) => {
  void renderFocus();
  if (changes.sitting) void followSitting();
  if (changes.sittingSavedAt && waiting === 0) void load();
});
setInterval(() => {
  for (const node of document.querySelectorAll("[data-since]")) tickTimer(node);
  if (sitting) renderSitClock();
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
