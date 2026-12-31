import assert from "node:assert/strict";
import test from "node:test";
import { isNavShown, parseNavChoice } from "../src/lib/nav";

test("health, SOS and chibi are hidden until chosen; the rest shows until hidden", () => {
  for (const key of ["health", "sos", "chibi"]) {
    assert.equal(isNavShown(key, undefined), false);
    assert.equal(isNavShown(key, { [key]: true }), true);
  }
  assert.equal(isNavShown("shop", {}), true);
  assert.equal(isNavShown("shop", { shop: false }), false);
  assert.equal(isNavShown("settings", {}), true);
});

test("a stored choice keeps only known features with a boolean", () => {
  assert.deepEqual(parseNavChoice({ sos: true, shop: "no", settings: false }), { sos: true });
  assert.deepEqual(parseNavChoice(null), {});
});
