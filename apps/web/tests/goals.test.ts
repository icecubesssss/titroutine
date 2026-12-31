// Run: npm test (in apps/web)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  achievedOn, defaultGoalYear, goalProgress, goalSlices, periodsBetween, spreadDue, yearProgress,
  type Goal, type GoalStep,
} from "../src/lib/goals";

const step = (id: string, over: Partial<GoalStep> = {}): GoalStep =>
  ({ id, parentId: null, title: id, isDone: false, period: null, due: null, completedOn: null, ...over });
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g", year: 2027, title: "g", why: null, area: "growth", kind: "steps", target: null, unit: null,
  startsOn: "2027-01-01", dueOn: "2027-12-31", steps: [], logs: [], habits: [], ...over,
});
const books = (...logs: [string, number][]) =>
  goal({ kind: "number", target: 24, logs: logs.map(([date, amount], i) => ({ id: String(i), date, amount })) });

test("a split step counts through its parts only", () => {
  const g = goal({ steps: [step("jan"), step("w1", { parentId: "jan", isDone: true }), step("w2", { parentId: "jan" }), step("feb")] });
  const p = goalProgress(g, "2027-01-10");
  assert.deepEqual([p.done, p.total, p.percent], [1, 3, 33]);
});

test("steps are behind only once something due is still open", () => {
  const g = goal({ steps: [step("a", { due: "2027-01-31" }), step("b", { due: "2027-02-28" })] });
  assert.equal(goalProgress(g, "2027-01-31").status, "on_track");
  assert.equal(goalProgress(g, "2027-02-01").status, "behind");
});

test("number goals compare with the time gone by", () => {
  assert.equal(goalProgress(books(), "2027-01-01").status, "on_track");
  assert.equal(goalProgress(books(["2027-02-01", 12]), "2027-07-01").status, "on_track");
  assert.equal(goalProgress(books(["2027-02-01", 6]), "2027-07-01").status, "behind");
  assert.equal(goalProgress(books(["2027-02-01", 24]), "2027-07-01").status, "done");
  assert.equal(goalProgress(books(), "2026-12-31").status, "upcoming");
});

test("almost done is not shown as 100%", () => {
  const g = goal({ kind: "number", target: 1000, logs: [{ id: "1", date: "2027-05-01", amount: 999 }] });
  assert.equal(goalProgress(g, "2027-05-02").percent, 99);
});

test("a whole target splits into whole months that add up", () => {
  const slices = goalSlices(books(["2027-01-05", 3]), "month", "2027-01-10");
  assert.equal(slices.length, 12);
  assert.ok(slices.every((s) => s.target === 2));
  assert.deepEqual([slices[0].done, slices[0].state, slices[1].state], [3, "current", "future"]);
  const odd = goalSlices(goal({ kind: "number", target: 7 }), "week", "2027-01-10");
  assert.equal(odd.reduce((a, s) => a + s.target, 0), 7);
});

test("slices lose nothing that falls outside the goal's dates", () => {
  const g = goal({ startsOn: "2027-03-01", steps: [step("early", { due: "2027-01-31", isDone: true }), step("late", { due: "2028-01-05" })] });
  const slices = goalSlices(g, "month", "2027-04-01");
  assert.equal(slices.reduce((a, s) => a + s.target, 0), 2);
});

test("weeks start on Monday and are trimmed to the range", () => {
  assert.deepEqual(periodsBetween("2027-01-01", "2027-01-12", "week"), [
    { start: "2027-01-01", end: "2027-01-03" }, { start: "2027-01-04", end: "2027-01-10" }, { start: "2027-01-11", end: "2027-01-12" },
  ]);
});

test("steps spread evenly, also when there are more steps than months", () => {
  assert.deepEqual(spreadDue(2, "2027-01-01", "2027-04-30", "month"), ["2027-01-31", "2027-03-31"]);
  assert.deepEqual(spreadDue(3, "2027-01-15", "2027-01-31", "month"), ["2027-01-31", "2027-01-31", "2027-01-31"]);
});

test("the day a goal was reached", () => {
  assert.equal(achievedOn(books(["2027-06-01", 20], ["2027-03-01", 4])), "2027-06-01");
  assert.equal(achievedOn(books(["2027-06-01", 20])), null);
  assert.equal(achievedOn(books(["2027-06-01", 24], ["2027-06-02", -1])), null);
  assert.equal(achievedOn(goal({ steps: [step("a", { isDone: true, completedOn: "2027-02-02" })] })), "2027-02-02");
});

test("the year averages its goals, and December plans ahead", () => {
  assert.deepEqual(yearProgress([books(["2027-01-02", 24]), books()], "2027-01-03"), { total: 2, achieved: 1, behind: 0, percent: 50 });
  assert.equal(defaultGoalYear("2026-12-31", false), 2027);
  assert.equal(defaultGoalYear("2026-12-31", true), 2026);
  assert.equal(defaultGoalYear("2027-01-01", false), 2027);
});
