// Run: npm test (in apps/web)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkpoint, compact, initialState, repairOffer, resolveStreak, safeThrough, shiftDay,
  type StreakHabit, type StreakHistory, type StreakState,
} from "../src/lib/streak";
import type { HabitFrequency } from "../src/lib/types";

const TODAY = "2026-12-30"; // a Wednesday
const ago = (n: number) => shiftDay(TODAY, -n);
const daily: HabitFrequency = { type: "daily" };
const habit = (frequency = daily, over: Partial<StreakHabit> = {}): StreakHabit =>
  ({ id: "h", frequency, createdOn: "2026-01-01", archivedOn: null, ...over });
function hist(doneAgo: number[], over: { habits?: StreakHabit[]; state?: Partial<StreakState> } = {}): StreakHistory {
  const active = new Set(doneAgo.map(ago));
  return {
    active,
    doneByHabit: new Map([["h", active]]),
    habits: over.habits ?? [habit()],
    state: { base: null, covered: [], pauses: [], slips: [], ...over.state },
  };
}
const streak = (h: StreakHistory, freezes = 0) => resolveStreak(h, TODAY, freezes).streak;

test("counts days in a row and never treats an unfinished today as a miss", () => {
  assert.equal(streak(hist([0, 1, 2])), 3);
  assert.equal(streak(hist([1, 2])), 2);
  assert.equal(streak(hist([2, 3])), 0);
});
test("undoing today's tick takes the day back", () => {
  assert.equal(streak(hist([0, 1, 2])) - streak(hist([1, 2])), 1);
});
test("days off in the schedule do not break the streak, missed days do", () => {
  const mwf = [habit({ type: "specific_days", days: [1, 3, 5] })];
  assert.equal(streak(hist([2, 5, 7], { habits: mwf })), 3); // Mon, Fri, Wed
  assert.equal(streak(hist([5, 7], { habits: mwf })), 0); // Monday missed
});
test("weekly quota: fine while the week can still be met", () => {
  const quota = [habit({ type: "x_times_a_week", timesPerWeek: 3 })];
  // Last week Mon/Wed/Fri; this week nothing yet, Wed-Sun left.
  assert.equal(streak(hist([5, 7, 9], { habits: quota })), 3);
  assert.equal(streak(hist([7, 9], { habits: quota })), 0); // only 2 last week
});
test("filling in yesterday first still lets today count", () => {
  assert.equal(streak(hist([1, 2, 3])), 3);
  assert.equal(streak(hist([0, 1, 2, 3])), 4);
});
test("freezes bridge the latest gap only, and only if they cover all of it", () => {
  assert.deepEqual(resolveStreak(hist([2, 3]), TODAY, 1), { streak: 2, spent: [ago(1)] });
  assert.equal(streak(hist([3, 4]), 1), 0);
  assert.deepEqual(resolveStreak(hist([0, 1, 3, 4]), TODAY, 5), { streak: 2, spent: [] });
});
test("vacation, covered days and slips", () => {
  assert.equal(streak(hist([10, 11], { state: { pauses: [{ from: ago(9), to: null }] } })), 2);
  assert.equal(streak(hist([0, 2, 3], { state: { covered: [ago(1)] } })), 3);
  assert.equal(streak(hist([0, 1, 2], { state: { slips: [TODAY] } })), 0);
  assert.equal(streak(hist([0, 1, 2, 3], { state: { slips: [ago(2)] } })), 2);
});
test("an existing counter is kept when moving to history", () => {
  const active = new Set([0, 1].map(ago));
  const h = hist([0, 1], { state: initialState({ streak: 40, lastActive: TODAY, onVacation: false }, active, TODAY) });
  assert.equal(streak(h), 40);
  // Old backfill bug: today was used up without being done. Doing it now counts.
  const s = initialState({ streak: 5, lastActive: TODAY, onVacation: false }, new Set([ago(1)]), TODAY);
  assert.equal(streak(hist([1], { state: s })), 5);
  assert.equal(streak(hist([0, 1], { state: s })), 6);
  const v = initialState({ streak: 9, lastActive: ago(6), onVacation: true }, new Set(), TODAY);
  assert.equal(streak(hist([], { state: v })), 9);
});
test("a fresh break can be repaired, an old or tiny one is not offered", () => {
  const base = { base: { date: ago(3), streak: 40 } };
  assert.deepEqual(repairOffer(hist([], { state: base }), TODAY, 0), { streak: 40, missedDays: 2, freezesToBuy: 2 });
  assert.equal(repairOffer(hist([], { state: base }), TODAY, 2), null); // freezes already cover it
  assert.equal(repairOffer(hist([6, 7, 8, 9]), TODAY, 0), null);
  assert.equal(repairOffer(hist([2, 3]), TODAY, 0), null);
  assert.equal(repairOffer(hist([0, 2, 3, 4, 5]), TODAY, 0)?.streak, 5); // also after ticking today
});
test("changing the schedule keeps the past as it was", () => {
  const h = hist([2, 5, 7], { habits: [habit({ type: "specific_days", days: [1, 3, 5] })] });
  assert.equal(streak(h), 3);
  assert.equal(streak({ ...h, habits: [habit()], state: checkpoint(h, TODAY) }), 3);
  // A pending miss is not forgiven by editing.
  const missed = hist([2, 3, 4]);
  assert.equal(streak({ ...missed, state: checkpoint(missed, TODAY) }), 0);
});
test("a long streak survives compaction with only recent history loaded", () => {
  const all = Array.from({ length: 46 }, (_, i) => i);
  const h = hist(all, { state: { base: { date: ago(44), streak: 100 } } });
  const before = streak(h);
  const state = compact(h, TODAY);
  assert.equal(state.base?.date, ago(30));
  assert.equal(streak({ ...h, state }), before);
});
test("cached date covers upcoming days off", () => {
  const mwf = hist([0, 2], { habits: [habit({ type: "specific_days", days: [1, 3, 5] })] });
  assert.equal(safeThrough(mwf, TODAY, []), shiftDay(TODAY, 1));
  assert.equal(safeThrough(hist([0]), TODAY, []), TODAY);
});
