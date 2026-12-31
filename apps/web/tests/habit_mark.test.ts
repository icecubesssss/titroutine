// Run: npm test (in apps/web)
import assert from "node:assert/strict";
import { test } from "node:test";
import { logForMark, markCoins, nextMark, readMark, type HabitMark } from "../src/lib/habit_mark";
import type { HabitType } from "../src/lib/types";

const TYPES: HabitType[] = ["boolean", "timer", "counter", "negative"];
const MARKS: HabitMark[] = ["none", "done", "failed"];

test("taps go ✓, ✗, empty", () => {
  assert.deepEqual([nextMark("none"), nextMark("done"), nextMark("failed")], ["done", "failed", "none"]);
});

test("every mark survives being stored, for every type", () => {
  for (const type of TYPES)
    for (const mark of MARKS) assert.equal(readMark(type, logForMark(type, mark, null, 6)), mark, `${type} ${mark}`);
});

test("a day is never both done and failed", () => {
  for (const type of TYPES)
    for (const mark of MARKS) {
      const log = logForMark(type, mark, null);
      assert.ok(!(log.is_completed && log.is_failed));
    }
});

test("is_completed still means slipped for a negative habit", () => {
  assert.equal(logForMark("negative", "failed", null).is_completed, true);
  assert.equal(logForMark("negative", "done", null).is_completed, false);
});

test("going round to empty keeps a partial count and clears a full one", () => {
  const round = (value: number) =>
    MARKS.slice(1).concat("none").reduce<number | null>((v, m) => logForMark("counter", m, v, 6).value, value);
  assert.equal(round(3), 3);
  assert.equal(round(6), null);
});

test("a full round of taps is worth no coins", () => {
  for (const type of TYPES) {
    let mark: HabitMark = "none";
    let coins = 0;
    for (let i = 0; i < 3; i++) {
      const next = nextMark(mark);
      coins += markCoins(type, next) - markCoins(type, mark);
      mark = next;
    }
    assert.equal(coins, 0);
  }
  assert.equal(markCoins("boolean", "done"), 10);
  assert.equal(markCoins("negative", "failed"), -10);
});
