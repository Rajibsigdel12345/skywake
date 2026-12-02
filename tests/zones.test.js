// I138 campaign zone pins (tests/zones.test.js): zone table boundaries,
// zoneAt mapping, zoneBudget exact multipliers + identity passthrough
// (same reference for neutral / no-zone sectors, original never mutated),
// zoneHaze pulse shape (0 at both window edges, 1 at center, periodic,
// negative-t fold, no-haze sectors all-zero), and determinism.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { budgetFor } from "../src/core/encounters.js";
import { zoneTable, zoneAt, zoneBudget, zoneHaze } from "../src/core/zones.js";

test("zone table: 2 zones with exact sector boundaries", () => {
  const T = zoneTable(CONFIG);
  assert.equal(T.length, 2);
  assert.equal(T[0].name, "DEBRIS FRONTIER");
  assert.equal(T[0].secStart, 0);
  assert.equal(T[0].secEnd, 2);
  assert.equal(T[1].name, "SHATTERED NEBULA");
  assert.equal(T[1].secStart, 2);
  assert.equal(T[1].secEnd, 4);
});

test("zoneAt: sector -> zone index, -1 outside", () => {
  assert.equal(zoneAt(0), 0);
  assert.equal(zoneAt(1), 0);
  assert.equal(zoneAt(2), 1);
  assert.equal(zoneAt(3), 1);
  assert.equal(zoneAt(4), -1);
  assert.equal(zoneAt(-1), -1);
});

test("zoneBudget: Z01 density multipliers EXACT, new reference, original unmutated", () => {
  const b0 = budgetFor(777, CONFIG.encounters, 0); // sector 0 (Z01)
  assert.equal(b0.sector, 0);
  const rocks0 = b0.rocks, comets0 = b0.comets;
  const z = zoneBudget(b0, 0, CONFIG);
  assert.notEqual(z, b0);
  assert.ok(Math.abs(z.rocks - rocks0 * 1.35) < 1e-12);
  assert.ok(Math.abs(z.comets - comets0 * 1.5) < 1e-12);
  assert.equal(z.type, b0.type);
  assert.equal(z.winIdx, b0.winIdx);
  assert.equal(z.diff, b0.diff);
  assert.equal(b0.rocks, rocks0);
  assert.equal(b0.comets, comets0);
});

test("zoneBudget: neutral (Z02) and no-zone (sector 4) return the SAME reference", () => {
  const b54 = budgetFor(777, CONFIG.encounters, 54); // win 18 -> sector 2 (Z02, neutral density)
  assert.equal(b54.sector, 2);
  assert.equal(zoneBudget(b54, 2, CONFIG), b54);
  const b120 = budgetFor(777, CONFIG.encounters, 120); // win 40 -> sector 4 (no zone)
  assert.equal(b120.sector, 4);
  assert.equal(zoneBudget(b120, 4, CONFIG), b120);
});

test("zoneHaze: pulse shape - 0 at edges, 1 at center, scaled dips", () => {
  const hz = zoneHaze(1.2, 2, CONFIG); // period 9.0, width 2.4 -> center at 1.2
  assert.ok(Math.abs(hz.p - 1) < 1e-12);
  assert.ok(Math.abs(hz.fogDip - 0.38) < 1e-12);
  assert.ok(Math.abs(hz.starDim - 0.25) < 1e-12);
  assert.equal(zoneHaze(0, 2, CONFIG).p, 0);
  assert.equal(zoneHaze(2.4, 2, CONFIG).p, 0);
  const mid = zoneHaze(0.6, 2, CONFIG).p;
  assert.ok(mid > 0 && mid < 1);
});

test("zoneHaze: periodic + negative-t fold", () => {
  assert.ok(Math.abs(zoneHaze(10.2, 2, CONFIG).p - 1) < 1e-12); // 9 + 1.2
  assert.ok(Math.abs(zoneHaze(28.2, 2, CONFIG).p - 1) < 1e-12); // 27 + 1.2
  assert.deepEqual(zoneHaze(-1, 2, CONFIG), zoneHaze(8, 2, CONFIG));
});

test("zoneHaze: no-haze sectors are all-zero", () => {
  assert.deepEqual(zoneHaze(1.2, 0, CONFIG), { p: 0, fogDip: 0, starDim: 0 });
  assert.deepEqual(zoneHaze(1.2, 4, CONFIG), { p: 0, fogDip: 0, starDim: 0 });
  assert.deepEqual(zoneHaze(23, 2, CONFIG), { p: 0, fogDip: 0, starDim: 0 }); // I138 fix: 23 mod 9.0 = 5.0 is outside the width-2.4 window (100 mod 9 = 1.0 was INSIDE, module was right)
});

test("zoneHaze: deterministic (deepEqual across calls)", () => {
  assert.deepEqual(zoneHaze(3.7, 3, CONFIG), zoneHaze(3.7, 3, CONFIG));
});
