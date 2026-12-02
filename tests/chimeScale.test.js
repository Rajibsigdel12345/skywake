// I113: per-sector chime motif (pure core).
import test from "node:test";
import assert from "node:assert/strict";
import { chimeTones, CHIME_FIFTH } from "../src/core/chimeScale.js";

const ROOTS = [523.25, 587.33, 659.25, 783.99, 880.0]; // C D E G A (mirrors CONFIG.chime.roots)

test("chimeTones: sector 0 is the classic I110 bell (C5 + its fifth)", () => {
  const t0 = chimeTones(0, ROOTS);
  assert.equal(t0.root, 0);
  assert.equal(t0.f1, 523.25);
  assert.equal(t0.f2, 523.25 * CHIME_FIFTH);
});

test("chimeTones: every sector rings its own root + perfect fifth", () => {
  for (let i = 0; i < 5; i++) {
    const t = chimeTones(i, ROOTS);
    assert.equal(t.root, i);
    assert.equal(t.f1, ROOTS[i]);
    assert.ok(Math.abs(t.f2 - ROOTS[i] * 1.5) < 1e-9);
  }
});

test("chimeTones: NG+ wrap (5 -> 0, 7 -> 2, 100 -> 0)", () => {
  assert.equal(chimeTones(5, ROOTS).root, 0);
  assert.equal(chimeTones(7, ROOTS).root, 2);
  assert.equal(chimeTones(100, ROOTS).root, 0);
});

test("chimeTones: negative-safe wrap (-1 -> 4, -5 -> 0, -6 -> 4)", () => {
  assert.equal(chimeTones(-1, ROOTS).root, 4);
  assert.equal(chimeTones(-5, ROOTS).root, 0);
  assert.equal(chimeTones(-6, ROOTS).root, 4);
});

test("chimeTones: fractional truncates, undefined/NaN fall back to sector 0", () => {
  assert.equal(chimeTones(2.9, ROOTS).root, 2);
  assert.equal(chimeTones(undefined, ROOTS).root, 0);
  assert.equal(chimeTones(NaN, ROOTS).root, 0);
});

test("chimeTones: works with any root table (2 entries wrap at 2)", () => {
  const r2 = [440, 550];
  assert.equal(chimeTones(0, r2).f1, 440);
  assert.equal(chimeTones(1, r2).f1, 550);
  assert.equal(chimeTones(3, r2).f1, 550); // 3 % 2 = 1
  assert.equal(chimeTones(4, r2).f1, 440); // 4 % 2 = 0
});
