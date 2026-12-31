import assert from "node:assert/strict";
import test from "node:test";
import { parseFocusSession } from "../src/lib/focus_session";
import { DEFAULT_PUSH_SETTINGS as S, habitReminder, hourIn, isPushEndpoint, openHabits, taskReminder, type ReminderHabit } from "../src/lib/reminders";

const daily = (id: string, type = "boolean"): ReminderHabit => ({ id, title: id, type, frequency: { type: "daily" } });
const log = (habitId: string, date: string, isCompleted = true, isFailed = false) => ({ habitId, date, isCompleted, isFailed });
const THU = "2026-12-31";

test("open habits: ticked, failed, unscheduled and avoided ones are left out", () => {
  const habits = [
    daily("a"), daily("b"), daily("c"), daily("bad", "negative"),
    { ...daily("mon"), frequency: { type: "specific_days", days: [1] } } as ReminderHabit,
  ];
  assert.deepEqual(openHabits(habits, [log("a", THU), log("b", THU, false, true), log("c", "2026-12-30")], THU).map((h) => h.id), ["c"]);
});

test("a weekly quota that is met is not open, last week does not count", () => {
  const h = { ...daily("q"), frequency: { type: "x_times_a_week", timesPerWeek: 2 } } as ReminderHabit;
  assert.equal(openHabits([h], [log("q", "2026-12-28"), log("q", "2026-12-30")], THU).length, 0);
  assert.equal(openHabits([h], [log("q", "2026-12-27"), log("q", "2026-12-30")], THU).length, 1);
});

test("habit reminder: at its hour, then once more at 21h when the streak is at risk", () => {
  const base = { settings: S, onVacation: false, streak: 5, safeThrough: "2026-12-30", today: THU, open: [daily("a")] };
  assert.equal(habitReminder({ ...base, hour: 19 }), null);
  assert.deepEqual(habitReminder({ ...base, hour: 20 }), { kind: "habits", streak: 5 });
  assert.deepEqual(habitReminder({ ...base, hour: 21 }), { kind: "streak", streak: 5 });
  assert.deepEqual(habitReminder({ ...base, hour: 20, safeThrough: THU }), { kind: "habits", streak: 0 });
  assert.deepEqual(habitReminder({ ...base, hour: 21, settings: { ...S, habitsHour: 21 } }), { kind: "habits", streak: 5 });
  assert.equal(habitReminder({ ...base, hour: 20, open: [] }), null);
  assert.equal(habitReminder({ ...base, hour: 20, onVacation: true }), null);
  assert.equal(habitReminder({ ...base, hour: 20, settings: { ...S, habits: false } }), null);
});

test("task reminder: everything not done yet, goals behind on the 1st of the month", () => {
  const base = { hour: 8, settings: S, onVacation: false, goalsBehind: 1 };
  const late = { id: "l", title: "l", due: "2026-12-20" };
  const due = { id: "d", title: "d", due: THU };
  const undated = { id: "u", title: "u", due: null };
  const later = { id: "f", title: "f", due: "2027-02-01" };
  const started = { id: "s", title: "s", due: null, isInProgress: true };
  const step = { id: "g", title: "g", due: "2027-02-01", isGoalStep: true };
  assert.deepEqual(taskReminder({ ...base, today: THU, tasks: [late, due] }), { due: [due], late: [late], others: [], goalsBehind: 0 });
  assert.deepEqual(taskReminder({ ...base, today: THU, tasks: [undated, later, started, step] }), { due: [], late: [], others: [started, later, undated], goalsBehind: 0 });
  assert.equal(taskReminder({ ...base, today: THU, tasks: [step] }), null);
  assert.equal(taskReminder({ ...base, today: THU, tasks: [] }), null);
  assert.equal(taskReminder({ ...base, today: "2027-02-01", tasks: [] })?.goalsBehind, 1);
  assert.equal(taskReminder({ ...base, today: "2027-01-04", tasks: [] }), null);
  assert.equal(taskReminder({ ...base, hour: 12, today: THU, tasks: [due] }), null);
});

test("a split step counts through its parts", () => {
  const res = taskReminder({ hour: 8, settings: S, onVacation: false, goalsBehind: 0, today: THU, tasks: [{ id: "p", title: "p", due: THU }, { id: "c", title: "c", due: THU, parentId: "p" }] });
  assert.deepEqual(res?.due.map((t) => t.id), ["c"]);
});

test("local hour, also at midnight and for a broken timezone", () => {
  assert.equal(hourIn("Asia/Ho_Chi_Minh", new Date("2026-12-31T13:05:00Z")), 20);
  assert.equal(hourIn("Asia/Ho_Chi_Minh", new Date("2026-12-31T17:05:00Z")), 0);
  assert.equal(hourIn("Nowhere/X", new Date("2026-12-31T13:05:00Z")), 13);
});

test("only real push services are accepted", () => {
  assert.ok(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(isPushEndpoint("https://web.push.apple.com/abc"));
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.com/fcm.googleapis.com", "https://xpush.apple.com.evil.com/", "https://fcm.googleapis.com:8443/x", "http://localhost/x", null])
    assert.ok(!isPushEndpoint(bad), String(bad));
});

test("a focus session goes on unless it ran out or was paused for long", () => {
  const now = 1_000_000_000;
  const session = { taskId: "a", mode: "focus", endsAt: now + 1000, remaining: 60, sessionsDone: 1, savedAt: now };
  const read = (patch: object) => parseFocusSession(JSON.stringify({ ...session, ...patch }), now);
  assert.equal(read({})?.taskId, "a");
  assert.equal(read({ endsAt: now }), null);
  assert.equal(read({ endsAt: null })?.remaining, 60);
  assert.equal(read({ endsAt: null, savedAt: now - 13 * 3600_000 }), null);
  assert.equal(read({ mode: "x" }), null);
  assert.equal(parseFocusSession("{", now), null);
  assert.equal(parseFocusSession(null, now), null);
});
