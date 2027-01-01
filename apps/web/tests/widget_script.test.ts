import assert from "node:assert/strict";
import { test } from "node:test";
import { widgetScript } from "../src/lib/widget_script";

// Runs the script the way Scriptable does, with stand-ins for its globals.
const texts = { streak: "ngày \"liên tiếp\"", habits: "H", tasks: "T", allDone: "ok", failed: "lỗi", signIn: "mã", openApp: "mở", addTask: "+", taskName: "tên", add: "thêm", addToday: "hôm nay", cancel: "huỷ" };
const source = widgetScript({ origin: "https://app.test", key: "u.k", texts });

async function run(o: { family?: string; query?: Record<string, string>; status?: number; tap?: number; action?: string; isOld?: boolean; typed?: string; choice?: number; saved?: Map<string, string> }) {
  const calls: { body: unknown; auth: string }[] = [];
  const urls: string[] = [];
  const actions: string[] = [];
  const saved = o.saved ?? new Map<string, string>();
  const words: string[] = [];
  const alerts: string[] = [];
  const rows: { onSelect?: () => void }[] = [];
  class Stack {
    set url(v: string) { urls.push(v); }
    setAction? = o.isOld ? undefined : (_title: string, options: { id: string }) => { actions.push(options.id); };
    addStack() { return new Stack(); }
    addText(v: string) { words.push(v); return {}; }
    addImage() { return {}; }
    addSpacer() {} centerAlignContent() {} topAlignContent() {} layoutVertically() {} setPadding() {}
  }
  class Request {
    headers: Record<string, string> = {}; body?: string; response = { statusCode: o.status ?? 200 };
    async loadJSON() {
      calls.push({ body: this.body && JSON.parse(this.body), auth: this.headers.Authorization });
      return { streak: 5, habits: [{ id: "h1", title: "Chạy", isNegative: false, mark: "done" }, { id: "h2", title: "Khuya", isNegative: true, mark: "none" }],
        tasks: [{ id: "t1", title: "Để sau", status: "todo" }, { id: "t2", title: "Slide", status: "in_progress", isLate: true }] };
    }
  }
  class UITable { rows = rows; addRow(r: object) { rows.push(r); } removeAllRows() { rows.length = 0; } reload() {} async present() { if (o.tap !== undefined) { rows[o.tap].onSelect!(); await new Promise((r) => setTimeout(r, 5)); } } }
  class Alert { message = ""; addCancelAction() {} addAction() {} addTextField() {} textFieldValue() { return o.typed ?? ""; } async presentAlert() { return o.choice ?? -1; } async present() { alerts.push(this.message); } }
  const Color = Object.assign(class {}, { dynamic: () => ({}) });
  const font = () => ({});
  const globals = {
    Request, ListWidget: Stack, UITable, UITableRow: class { addText() { return {}; } }, Alert, Color, Size: class {},
    Font: { semiboldSystemFont: font, boldSystemFont: font, systemFont: font }, SFSymbol: { named: () => ({ image: {} }) },
    URLScheme: { forRunningScript: () => "scriptable:///run/x" }, Safari: {}, Script: { setWidget() {}, complete() {} },
    config: { runsInWidget: Boolean(o.family), widgetFamily: o.family }, args: { queryParameters: o.query ?? {}, widgetAction: o.action ? { id: o.action } : null },
    Keychain: {
      contains: (k: string) => saved.has(k), set: (k: string, v: string) => saved.set(k, v), remove: (k: string) => saved.delete(k),
      get: (k: string) => { if (!saved.has(k)) throw new Error("no key"); return saved.get(k); },
    },
  };
  const AsyncFunction = (async () => {}).constructor as FunctionConstructor;
  await AsyncFunction(...Object.keys(globals), source)(...Object.values(globals));
  return { calls, urls, words, alerts, actions, saved };
}

test("every widget size draws, with a link to tick each row", async () => {
  for (const family of ["small", "medium", "large", "extraLarge", "accessoryRectangular"]) {
    const { calls, urls, words } = await run({ family, isOld: true });
    assert.equal(calls[0].auth, "Bearer u.k");
    assert.ok(words.length > 0);
    if (family === "medium") {
      assert.ok(urls.includes("scriptable:///run/x?habit=h1&mark=failed"));
      assert.ok(urls.includes("scriptable:///run/x?task=t1"));
      assert.ok(words.indexOf("▶ Slide") < words.indexOf("Để sau"));
    }
  }
});

test("rows are ticked in place, without opening the app", async () => {
  const { actions, urls } = await run({ family: "small" });
  assert.deepEqual(actions, ["habit|h2|done", "habit|h1|failed"]);
  assert.ok(!urls.some((url) => url.includes("habit=")));
  const { calls } = await run({ family: "medium", action: "habit|h1|failed" });
  assert.deepEqual(calls.map((c) => c.body), [{ habitId: "h1", mark: "failed" }, undefined]);
});

test("a task finished on the widget can be taken back there", async () => {
  const { calls, saved } = await run({ family: "medium", action: "task|t9|done|A | B" });
  assert.deepEqual(calls[0].body, { taskId: "t9", status: "done" });
  const after = await run({ family: "medium", saved });
  assert.ok(after.words.includes("A | B"));
  assert.ok(after.actions.includes("task|t9|todo|"));
  const undone = await run({ family: "medium", saved, action: "task|t9|todo|" });
  assert.deepEqual(undone.calls[0].body, { taskId: "t9", status: "todo" });
  assert.equal(saved.size, 0);
});

test("a tap on the widget saves that mark", async () => {
  assert.deepEqual((await run({ query: { habit: "h1", mark: "done" } })).calls[0].body, { habitId: "h1", mark: "done" });
  assert.deepEqual((await run({ query: { task: "t1" } })).calls[0].body, { taskId: "t1", status: "done" });
});

test("the list ticks habits, and a don't-habit never becomes a slip", async () => {
  assert.deepEqual((await run({ tap: 2 })).calls[1].body, { habitId: "h2", mark: "done" });
});

test("a removed key is explained", async () => {
  assert.ok((await run({ family: "medium", status: 401 })).words.includes("mã"));
  assert.deepEqual((await run({ status: 401 })).alerts, ["mã"]);
});

test("the + asks for a task and adds it", async () => {
  assert.ok((await run({ family: "medium" })).urls.includes("scriptable:///run/x?add=1"));
  assert.ok(!(await run({ family: "small" })).urls.includes("scriptable:///run/x?add=1"));
  const query = { add: "1" };
  assert.deepEqual((await run({ query, typed: " Mua sữa ", choice: 0 })).calls[0].body, { action: "addTask", title: "Mua sữa", isToday: false });
  assert.deepEqual((await run({ query, typed: "Mua sữa", choice: 1 })).calls[0].body, { action: "addTask", title: "Mua sữa", isToday: true });
  assert.equal((await run({ query, typed: "Mua sữa", choice: -1 })).calls[0].body, undefined);
  assert.equal((await run({ query, typed: "  ", choice: 0 })).calls[0].body, undefined);
});
