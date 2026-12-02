// I115 loadout pins (tests/loadout.test.js): parse fallbacks, weapon table,
// mul guards, bolt offsets, and the table-missing fallback.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { parseLoadout, weaponDef, fireMulFor, dmgMulFor, boltOffsets } from "../src/core/loadout.js";

test("parseLoadout: valid ids round-trip", () => {
  assert.equal(parseLoadout("standard"), "standard");
  assert.equal(parseLoadout("heavy"), "heavy");
  assert.equal(parseLoadout("rail"), "rail");
});

test("parseLoadout: null / empty / garbage -> standard", () => {
  assert.equal(parseLoadout(null), "standard");
  assert.equal(parseLoadout(undefined), "standard");
  assert.equal(parseLoadout(""), "standard");
  assert.equal(parseLoadout("garbage"), "standard");
  assert.equal(parseLoadout(123), "standard");
});

test("parseLoadout: case-sensitive exact match (HEAVY -> standard)", () => {
  assert.equal(parseLoadout("HEAVY"), "standard");
  assert.equal(parseLoadout("Heavy"), "standard");
  assert.equal(parseLoadout(" Rail "), "standard");
});

test("weaponDef: returns the matching table entry", () => {
  assert.equal(weaponDef("heavy").id, "heavy");
  assert.equal(weaponDef("heavy").fireMul, 0.55);
  assert.equal(weaponDef("heavy").dmgMul, 2.0);
  assert.deepEqual(weaponDef("heavy").bolts, [0]);
});

test("weaponDef: unknown id -> standard fallback", () => {
  assert.equal(weaponDef("nope").id, "standard");
  assert.equal(weaponDef(undefined).id, "standard");
});

test("mul guards: finite > 0 else 1", () => {
  assert.equal(fireMulFor({ fireMul: 2 }), 2);
  assert.equal(fireMulFor({ fireMul: 0.55 }), 0.55);
  assert.equal(fireMulFor({ fireMul: NaN }), 1);
  assert.equal(fireMulFor({ fireMul: 0 }), 1);
  assert.equal(fireMulFor({ fireMul: -1 }), 1);
  assert.equal(fireMulFor({}), 1);
  assert.equal(fireMulFor(null), 1);
  assert.equal(dmgMulFor({ dmgMul: 1.5 }), 1.5);
  assert.equal(dmgMulFor({ dmgMul: NaN }), 1);
  assert.equal(dmgMulFor(null), 1);
});

test("boltOffsets: per weapon + guards", () => {
  assert.deepEqual(boltOffsets(weaponDef("standard")), [-1, 1]);
  assert.deepEqual(boltOffsets(weaponDef("heavy")), [0]);
  assert.deepEqual(boltOffsets(weaponDef("rail")), [-1, 1]);
  assert.deepEqual(boltOffsets({ bolts: [] }), [-1, 1]);
  assert.deepEqual(boltOffsets({}), [-1, 1]);
  assert.deepEqual(boltOffsets(null), [-1, 1]);
});

test("table fallback: cfg without loadout -> standard, bit-identical twin", () => {
  const w = weaponDef("heavy", {}); // no loadout table at all
  assert.equal(w.id, "standard");
  assert.equal(fireMulFor(w), 1);
  assert.equal(dmgMulFor(w), 1);
  assert.deepEqual(boltOffsets(w), [-1, 1]);
});
