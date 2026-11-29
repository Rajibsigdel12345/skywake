// Void Runner Flight - Phase 2 tests: segmentSeed determinism + injectivity.
import test from "node:test";
import assert from "node:assert/strict";
import { segmentSeed } from "../src/core/segmentSeed.js";

test("segmentSeed is stable and returns unsigned 32-bit ints", () => {
  for (let i = 0; i < 50; i++) {
    const a = segmentSeed(i, i * 7);
    const b = segmentSeed(i, i * 7);
    assert.equal(a, b, "same inputs -> same output");
    assert.ok(Number.isInteger(a), "integer");
    assert.ok(a >= 0 && a < 0x100000000, "unsigned 32-bit");
  }
});

test("distinct indices, fixed master -> 1024 distinct seeds", () => {
  const s = new Set();
  for (let i = 0; i < 1024; i++) s.add(segmentSeed(12345, i));
  assert.equal(s.size, 1024, "injective over the index range");
});

test("distinct masters, fixed index -> 1024 distinct seeds", () => {
  const s = new Set();
  for (let m = 0; m < 1024; m++) s.add(segmentSeed(m, 5));
  assert.equal(s.size, 1024, "injective over the master range");
});