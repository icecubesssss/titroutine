import { appUrl, call, showCount, text } from "./api.js";

const $ = (id) => document.getElementById(id);
const NEXT = { none: "done", done: "failed", failed: "none" };
const SIGN = { none: "", done: "✓", failed: "✕" };
const isPinned = new URLSearchParams(location.search).has("pinned");

let data = null;
/** One save at a time, in the order of the taps. */
let queue = Promise.resolve();
let waiting = 0;

document.documentElement.lang = chrome.i18n.getUILanguage();
$("open").textContent = text("open");
$("pin").textContent = text("pin");
$("pin").title = text("pinHint");
$("pin").hidden = isPinned;
document.body.classList.toggle("pinned", isPinned);

async function openApp(path = "") {
  const origin = await appUrl();
  if (origin) await chrome.tabs.create({ url: `${origin}/${path}` });
  else await chrome.runtime.openOptionsPage();
}
$("open").onclick = () => void openApp();
$("pin").onclick = async () => {
  await chrome.windows.create({ url: "popup.html?pinned=1", type: "popup", width: 360, height: 560 });
  window.close();
};

function say(message, isError = false) {
  $("note").textContent = message;
  $("note").hidden = !message;
  $("note").classList.toggle("error", isError);
}

function row({ title, mark, isLate }, stateLabel, onClick) {
  const li = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "row";
  button.dataset.mark = mark;
  button.setAttribute("aria-label", `${title}: ${stateLabel}`);
  const box = document.createElement("span");
  box.className = "box";
  box.textContent = SIGN[mark];
  const name = document.createElement("span");
  name.className = "title";
  name.textContent = title;
  button.append(box, name);
  if (isLate) {
    const late = document.createElement("span");
    late.className = "late";
    late.textContent = text("late");
    button.append(late);
  }
  button.onclick = onClick;
  li.append(button);
  return li;
}

function fill(id, title, rows) {
  const section = $(id);
  // Redrawing must not throw the keyboard user back to the top.
  const focused = [...section.querySelectorAll(".row")].indexOf(document.activeElement);
  section.hidden = rows.length === 0;
  section.querySelector("h2").textContent = title;
  section.querySelector("ul").replaceChildren(...rows);
  if (focused >= 0) section.querySelectorAll(".row")[focused]?.focus();
}

function render() {
  $("streak").textContent = text("streak", data.streak);
  fill("habits", text("habits"), data.habits.map((h) => row(h, text(h.mark), () => tapHabit(h))));
  fill("tasks", text("tasks"), data.tasks.map((t) => row({ ...t, mark: t.isDone ? "done" : "none" }, text(t.isDone ? "done" : "none"), () => tapTask(t))));
  say(data.habits.length + data.tasks.length === 0 ? text("empty") : "");
  void showCount(data);
}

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

function tapHabit(habit) {
  // A slip ends the streak, so it can only be recorded in the app, which asks first.
  habit.mark = habit.isNegative ? (habit.mark === "none" ? "done" : "none") : NEXT[habit.mark];
  render();
  save({ habitId: habit.id, mark: habit.mark });
}

function tapTask(task) {
  task.isDone = !task.isDone;
  render();
  save({ taskId: task.id, isDone: task.isDone });
}

async function load(failure = null) {
  try {
    const fresh = await call();
    if (waiting > 0) return; // newer taps are on their way
    // A task ticked here stays in the list, so that it can be undone.
    const ticked = (data?.today === fresh.today ? data.tasks : []).filter((t) => t.isDone && !fresh.tasks.some((f) => f.id === t.id));
    data = { ...fresh, tasks: [...fresh.tasks, ...(failure ? [] : ticked)] };
    $("fix").hidden = true;
    render();
    if (failure) say(text("saveFailed"), true);
  } catch (error) {
    if (data && error.message === "failed") return say(text("saveFailed"), true);
    const isSignedOut = error.message === "unauthorized";
    data = null;
    $("habits").hidden = $("tasks").hidden = true;
    void showCount(null);
    say(text(isSignedOut ? "signedOut" : error.message === "no_address" ? "noAddress" : "unreachable"), !isSignedOut);
    $("fix").textContent = text(isSignedOut ? "signIn" : "setUp");
    $("fix").hidden = false;
    $("fix").onclick = () => void (isSignedOut ? openApp("login") : chrome.runtime.openOptionsPage());
  }
}

say(text("loading"));
void load();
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
