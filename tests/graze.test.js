// Skywake I118 - graze pure-core tests
import test from "node:test";
import assert from "node:assert";
import { classifyGraze, grazeRadius } from "../src/core/graze.js";

test("hit: inclusive at rs", () => {
  assert.strictEqual(classifyGraze(1.4 * 1.4, 1.4, 2.0), "hit");
  assert.strictEqual(classifyGraze(0, 1.4, 2.0), "hit");
  assert.strictEqual(classifyGraze(1.0, 1.4, 2.0), "hit");
});

test("graze: just outside hit, inside band edge", () => {
  assert.strictEqual(classifyGraze(1.41 * 1.41, 1.4, 2.0), "graze");
  assert.strictEqual(classifyGraze((1.4 + 1.0) ** 2, 1.4, 2.0), "graze");
});

test("graze: inclusive at the band edge", () => {
  assert.strictEqual(classifyGraze((1.4 + 2.0) ** 2, 1.4, 2.0), "graze");
});

test("none: just beyond the band edge", () => {
  assert.strictEqual(classifyGraze((1.4 + 2.0 + 0.001) ** 2, 1.4, 2.0), "none");
  assert.strictEqual(classifyGraze(100, 1.4, 2.0), "none");
});

test("band 0 disables graze (hit test still works)", () => {
  assert.strictEqual(classifyGraze(1.4 * 1.4, 1.4, 0), "hit");
  assert.strictEqual(classifyGraze(2.0, 1.4, 0), "none");
});

test("negative / NaN band disables graze", () => {
  assert.strictEqual(classifyGraze(2.0, 1.4, -1), "none");
  assert.strictEqual(classifyGraze(2.0, 1.4, NaN), "none");
  assert.strictEqual(classifyGraze(1.4 * 1.4, 1.4, NaN), "hit");
});

test("NaN / negative dist2 -> none", () => {
  assert.strictEqual(classifyGraze(NaN, 1.4, 2.0), "none");
  assert.strictEqual(classifyGraze(-1, 1.4, 2.0), "none");
});

test("rs 0 edge: hit only at exactly 0", () => {
  assert.strictEqual(classifyGraze(0, 0, 2.0), "hit");
  assert.strictEqual(classifyGraze(1e-9, 0, 2.0), "graze");
  assert.strictEqual(classifyGraze(4.0001, 0, 2.0), "none");
});

test("grazeRadius: band passthrough and disable", () => {
  assert.strictEqual(grazeRadius(1.4, 2.0), 3.4);
  assert.strictEqual(grazeRadius(1.4, 0), 1.4);
  assert.strictEqual(grazeRadius(1.4, NaN), 1.4);
});

test("large values stay stable (no overflow flip)", () => {
  assert.strictEqual(classifyGraze(1.5e12, 1e6, 1e6), "graze");
  assert.strictEqual(classifyGraze(1e18, 1e6, 1e6), "none");
});
