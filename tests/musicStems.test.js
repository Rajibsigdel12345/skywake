// I116: dynamic music stems - pure intensity mapping.
import { test } from "node:test";
import assert from "node:assert/strict";
import { intensityFor, clampIntensity } from "../src/core/musicStems.js";
import { CONFIG } from "../src/core/config.js";

const B = CONFIG.musicStems;

test("bands: per-level base intensity L1..L5", () => {
  for (let i = 0; i < 5; i++) assert.equal(intensityFor({ levelIdx: i }), B.bands[i]);
});

test("musicStems table frozen: bands [0,1,2,2,3], boss 3, ta 1, max 3", () => {
  assert.deepEqual(B.bands, [0, 1, 2, 2, 3]);
  assert.equal(B.boss, 3);
  assert.equal(B.ta, 1);
  assert.equal(B.max, 3);
});

test("boss ahead forces tier 3 from L1", () => {
  assert.equal(intensityFor({ levelIdx: 0, bossAhead: true }), 3);
});

test("boss active forces tier 3 over band 1 (L2)", () => {
  assert.equal(intensityFor({ levelIdx: 1, bossActive: true }), 3);
});

test("boss at L5 stays 3 (no double-bump)", () => {
  assert.equal(intensityFor({ levelIdx: 4, bossActive: true }), 3);
});

test("TA bumps +1 and clamps at max", () => {
  assert.equal(intensityFor({ levelIdx: 0, taOn: true }), 1);
  assert.equal(intensityFor({ levelIdx: 2, taOn: true }), 3);
  assert.equal(intensityFor({ levelIdx: 4, taOn: true }), 3);
});

test("boss + TA clamps at max", () => {
  assert.equal(intensityFor({ levelIdx: 4, bossActive: true, taOn: true }), 3);
});

test("levelIdx out of range clamps to table ends", () => {
  assert.equal(intensityFor({ levelIdx: -3 }), 0);
  assert.equal(intensityFor({ levelIdx: 99 }), 3);
});

test("levelIdx fractional floors; junk coerces to 0", () => {
  assert.equal(intensityFor({ levelIdx: 2.7 }), 2);
  assert.equal(intensityFor({ levelIdx: "abc" }), 0);
  assert.equal(intensityFor({}), 0);
});

test("deterministic: same state twice, same tier", () => {
  const a = intensityFor({ levelIdx: 2, bossAhead: true });
  assert.equal(a, intensityFor({ levelIdx: 2, bossAhead: true }));
});

test("clampIntensity floors and clamps for the render setIntensity", () => {
  assert.equal(clampIntensity(9), 3);
  assert.equal(clampIntensity(-4), 0);
  assert.equal(clampIntensity(1.9), 1);
});
