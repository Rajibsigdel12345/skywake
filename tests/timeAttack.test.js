// I114: time-attack core tests (pure logic, no DOM).
import test from "node:test";
import assert from "node:assert/strict";
import { taRemaining, taIsOver, taUrgent, taFormat, taBestRecord } from "../src/core/timeAttack.js";

test("taRemaining: clamps to [0, duration]", () => {
  assert.equal(taRemaining(0, 60), 60);
  assert.equal(taRemaining(42.5, 60), 17.5);
  assert.equal(taRemaining(60, 60), 0);
  assert.equal(taRemaining(120, 60), 0);
  assert.equal(taRemaining(-3, 60), 63);
});
test("taRemaining: NaN/undefined -> 0", () => {
  assert.equal(taRemaining(NaN, 60), 0);
  assert.equal(taRemaining(5, NaN), 0);
  assert.equal(taRemaining(undefined, 60), 0);
});
test("taIsOver: boundary + junk", () => {
  assert.equal(taIsOver(59.9, 60), false);
  assert.equal(taIsOver(60, 60), true);
  assert.equal(taIsOver(61, 60), true);
  assert.equal(taIsOver(0, 0), true);
  assert.equal(taIsOver(NaN, 60), false);
  assert.equal(taIsOver(10, undefined), false);
});
test("taUrgent: warn threshold inclusive", () => {
  assert.equal(taUrgent(10, 10), true);
  assert.equal(taUrgent(9.9, 10), true);
  assert.equal(taUrgent(0, 10), true);
  assert.equal(taUrgent(10.1, 10), false);
  assert.equal(taUrgent(NaN, 10), false);
});
test("taFormat: one decimal, clamps junk", () => {
  assert.equal(taFormat(42.7), "42.7");
  assert.equal(taFormat(9.99), "10.0");
  assert.equal(taFormat(0), "0.0");
  assert.equal(taFormat(-5), "0.0");
  assert.equal(taFormat(NaN), "0.0");
  assert.equal(taFormat("59.9"), "59.9");
});
test("taBestRecord: record on strict improvement only", () => {
  assert.deepEqual(taBestRecord(0, 1500), { best: 1500, record: true });
  assert.deepEqual(taBestRecord(1500, 1500), { best: 1500, record: false });
  assert.deepEqual(taBestRecord(1500, 900), { best: 1500, record: false });
  assert.deepEqual(taBestRecord(null, 50), { best: 50, record: true });
  assert.deepEqual(taBestRecord(NaN, NaN), { best: 0, record: false });
});