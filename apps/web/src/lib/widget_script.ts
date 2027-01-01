// The iPhone/iPad widget: a script for the free app Scriptable, which the user copies from
// Settings. A web app can't make home screen widgets itself. Pure: builds the text only.

export interface WidgetTexts {
  streak: string;
  habits: string;
  tasks: string;
  allDone: string;
  failed: string;
  signIn: string;
  openApp: string;
  addTask: string;
  taskName: string;
  add: string;
  addToday: string;
  cancel: string;
}

export function widgetScript(config: { origin: string; key: string; texts: WidgetTexts }): string {
  // JSON is valid JavaScript, so quotes in the texts can't break out.
  return `// Titroutine\nconst CONFIG = ${JSON.stringify(config, null, 2)};\n${BODY}`;
}

const BODY = String.raw`
const T = CONFIG.texts;
const NEXT = { none: "done", done: "failed", failed: "none" };
const color = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const BACK = color("#fdfbf7", "#2b2320");
const INK = color("#5c4033", "#f5ede0");
const GREEN = color("#047857", "#34d399");
const RED = color("#b91c1c", "#f87171");
const ORANGE = color("#c2410c", "#fb923c");

async function call(body) {
  const request = new Request(CONFIG.origin + "/api/widget");
  request.headers = { Authorization: "Bearer " + CONFIG.key, "Content-Type": "application/json" };
  request.timeoutInterval = 20;
  if (body) {
    request.method = "POST";
    request.body = JSON.stringify(body);
  }
  const data = await request.loadJSON();
  if (request.response.statusCode === 401) throw new Error(T.signIn);
  if (request.response.statusCode !== 200) throw new Error(T.failed);
  return data;
}

// A slip ends the streak, so it can only be recorded in the app, which asks first.
const nextMark = (h) => (h.isNegative ? (h.mark === "none" ? "done" : "none") : NEXT[h.mark]);
const symbolOf = (mark) => (mark === "done" ? "checkmark.square.fill" : mark === "failed" ? "xmark.square.fill" : "square");
const colorOf = (mark) => (mark === "done" ? GREEN : mark === "failed" ? RED : INK);
const doing = (t) => t.status === "in_progress";
const tasksOf = (data) => [...data.tasks.filter(doing), ...data.tasks.filter((t) => !doing(t))];
// A tick on the widget is saved at once, with no question asked, so the last finished task
// stays there for a while: a second tap takes it back.
const UNDO_KEY = "titroutine_last_done";
const UNDO_MS = 10 * 60 * 1000;
function lastDone() {
  try {
    const saved = JSON.parse(Keychain.get(UNDO_KEY));
    return Date.now() - saved.at < UNDO_MS ? saved : null;
  } catch (error) {
    return null;
  }
}

// Actions of the rows: "habit|<id>|<mark>" and "task|<id>|<status>|<title>".
async function runAction(id) {
  const [kind, item, value, ...title] = id.split("|");
  if (kind === "habit") return call({ habitId: item, mark: value });
  await call({ taskId: item, status: value });
  if (value === "done") Keychain.set(UNDO_KEY, JSON.stringify({ id: item, title: title.join("|"), at: Date.now() }));
  else if (Keychain.contains(UNDO_KEY)) Keychain.remove(UNDO_KEY);
}

const linkTo = (query) => URLScheme.forRunningScript() + "?" + query;

function addRow(parent, mark, title, tint, url, action) {
  const row = parent.addStack();
  row.centerAlignContent();
  row.spacing = 6;
  // Scriptable 1.8 saves the tick without opening. Older versions open the script instead.
  if (typeof row.setAction === "function") row.setAction(title, { id: action });
  else row.url = url;
  const icon = row.addImage(SFSymbol.named(symbolOf(mark)).image);
  icon.imageSize = new Size(17, 17);
  icon.tintColor = colorOf(mark);
  const text = row.addText(title);
  text.font = Font.semiboldSystemFont(13);
  text.textColor = tint;
  text.textOpacity = mark === "none" ? 1 : 0.6;
  text.lineLimit = 1;
  row.addSpacer();
}

function addColumn(parent, heading, rows) {
  const column = parent.addStack();
  column.layoutVertically();
  column.spacing = 6;
  const title = column.addText(heading);
  title.font = Font.boldSystemFont(11);
  title.textColor = ORANGE;
  for (const row of rows) addRow(column, ...row);
  if (rows.length === 0) {
    const empty = column.addText(T.allDone);
    empty.font = Font.systemFont(12);
    empty.textColor = INK;
  }
}

function buildWidget(data, error) {
  const widget = new ListWidget();
  widget.backgroundColor = BACK;
  widget.setPadding(12, 14, 12, 14);
  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  widget.url = linkTo("open=list");
  if (error) {
    const text = widget.addText(error);
    text.font = Font.systemFont(13);
    text.textColor = INK;
    return widget;
  }
  const family = config.widgetFamily || "medium";
  const isDone = data.habits.filter((h) => h.mark === "done").length;
  if (family.startsWith("accessory")) {
    const text = widget.addText("🔥 " + data.streak + "  ✓ " + isDone + "/" + data.habits.length);
    text.font = Font.semiboldSystemFont(13);
    return widget;
  }
  const head = widget.addStack();
  const streak = head.addText("🔥 " + data.streak + (family === "small" ? "" : " " + T.streak));
  streak.font = Font.boldSystemFont(14);
  streak.textColor = INK;
  head.addSpacer();
  const count = head.addText(isDone + "/" + data.habits.length);
  count.font = Font.boldSystemFont(14);
  count.textColor = GREEN;
  // Typing needs the script itself: a widget can't take text. A small one has a single link.
  if (family !== "small") {
    head.addSpacer(10);
    const add = head.addStack();
    add.url = linkTo("add=1");
    const plus = add.addImage(SFSymbol.named("plus.circle.fill").image);
    plus.imageSize = new Size(20, 20);
    plus.tintColor = ORANGE;
  }
  widget.addSpacer(8);

  // What is still empty comes first: there may not be room for everything.
  const habits = [...data.habits.filter((h) => h.mark === "none"), ...data.habits.filter((h) => h.mark !== "none")];
  const habitRows = (max) => habits.slice(0, max).map((h) => [h.mark, h.title, INK, linkTo("habit=" + h.id + "&mark=" + nextMark(h)), "habit|" + h.id + "|" + nextMark(h)]);
  const undo = lastDone();
  const undoRows = undo && !data.tasks.some((t) => t.id === undo.id) ? [["done", undo.title, INK, linkTo("open=list"), "task|" + undo.id + "|todo|"]] : [];
  const taskRows = (max) => [
    ...undoRows,
    ...tasksOf(data).slice(0, max - undoRows.length).map((t) =>
      ["none", (doing(t) ? "▶ " : "") + t.title, t.isLate ? RED : INK, linkTo("task=" + t.id), "task|" + t.id + "|done|" + t.title]),
  ];
  if (family === "small") {
    addColumn(widget, T.habits, habitRows(4));
  } else if (family === "large") {
    addColumn(widget, T.habits, habitRows(6));
    widget.addSpacer(10);
    addColumn(widget, T.tasks, taskRows(5));
  } else {
    const rows = family === "extraLarge" ? 11 : 4;
    const columns = widget.addStack();
    columns.spacing = 12;
    columns.topAlignContent();
    addColumn(columns, T.habits, habitRows(rows));
    addColumn(columns, T.tasks, taskRows(rows));
  }
  widget.addSpacer();
  return widget;
}

async function showList(data) {
  const table = new UITable();
  table.showSeparators = true;
  const save = async (item, key, value, body) => {
    const before = item[key];
    item[key] = value;
    draw();
    try {
      await call(body);
    } catch (error) {
      item[key] = before;
      draw();
      await say(error.message);
    }
  };
  const addItem = (mark, title, tint, onTap) => {
    const row = new UITableRow();
    row.dismissOnSelect = false;
    row.height = 52;
    const icon = row.addText(mark === "done" ? "✅" : mark === "failed" ? "❌" : "⬜️");
    icon.widthWeight = 12;
    const text = row.addText(title);
    text.widthWeight = 88;
    text.titleColor = tint;
    row.onSelect = onTap;
    table.addRow(row);
  };
  const addHeading = (title) => {
    const row = new UITableRow();
    row.isHeader = true;
    row.addText(title);
    table.addRow(row);
  };
  const draw = () => {
    table.removeAllRows();
    addHeading("🔥 " + data.streak + " " + T.streak + " · " + T.habits);
    for (const h of data.habits) {
      addItem(h.mark, h.title, INK, () => {
        const mark = nextMark(h);
        save(h, "mark", mark, { habitId: h.id, mark });
      });
    }
    addHeading(T.tasks);
    const adding = new UITableRow();
    adding.dismissOnSelect = false;
    adding.addText("➕ " + T.addTask);
    adding.onSelect = async () => {
      try {
        if (!(await askTask())) return;
        data.tasks = (await call()).tasks;
        draw();
      } catch (error) {
        await say(error.message);
      }
    };
    table.addRow(adding);
    for (const t of tasksOf(data)) {
      const isDone = t.status === "done";
      addItem(isDone ? "done" : "none", (doing(t) ? "▶ " : "") + t.title, t.isLate ? RED : INK, () => {
        const status = isDone ? "todo" : "done";
        save(t, "status", status, { taskId: t.id, status });
      });
    }
    const row = new UITableRow();
    row.addText("🏡 " + T.openApp);
    row.onSelect = () => Safari.open(CONFIG.origin);
    table.addRow(row);
    table.reload();
  };
  draw();
  await table.present();
}

// Asks for a new task and saves it. False when nothing was entered.
async function askTask() {
  const alert = new Alert();
  alert.title = T.addTask;
  alert.addTextField(T.taskName, "");
  alert.addAction(T.add);
  alert.addAction(T.addToday);
  alert.addCancelAction(T.cancel);
  const choice = await alert.presentAlert();
  const title = alert.textFieldValue(0).trim();
  if (choice === -1 || !title) return false;
  await call({ action: "addTask", title, isToday: choice === 1 });
  return true;
}

async function say(message) {
  const alert = new Alert();
  alert.title = "Titroutine";
  alert.message = message;
  alert.addCancelAction("OK");
  await alert.present();
}

if (config.runsInWidget || args.widgetAction) {
  let widget;
  try {
    if (args.widgetAction) await runAction(args.widgetAction.id);
    widget = buildWidget(await call());
  } catch (error) {
    widget = buildWidget(null, error.message);
  }
  Script.setWidget(widget);
} else {
  try {
    // A tap on a row of the widget lands here. The mark is in the link, so an old widget
    // can't tick something twice.
    const { habit, mark, task, add } = args.queryParameters;
    if (habit) await call({ habitId: habit, mark });
    if (task) await call({ taskId: task, status: "done" });
    if (add) await askTask();
    const data = await call();
    await showList(data);
    Script.setWidget(buildWidget(await call()));
  } catch (error) {
    await say(error.message);
  }
}
Script.complete();
`;
