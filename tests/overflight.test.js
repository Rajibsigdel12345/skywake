// Skywake I125 - overflight pure-core tests
import test from "node:test";
import assert from "node:assert";
import { overflightCheck } from "../src/core/overflight.js";

const CFG = { sizes: ["L"], clear: 0.5, lateral: 1.2, score: 40 };
const shipAt = (x, y, z) => ({ x, y, z });
const rockAt = (x, y, z, radius, size) => ({ x, y, z, radius: radius === undefined ? 2.6 : radius, size: size || "L" });

test("trigger: a close pass over an L crown", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, true);
  assert.strictEqual(r.reason, "ok");
  assert.strictEqual(r.score, 40);
  assert.strictEqual(st.done, true);
});

test("no trigger on the first frame (prevDz null), even with perfect geometry", () => {
  const st = { prevDz: null, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "no-cross");
  assert.strictEqual(st.prevDz, -1); // recorded for the next frame
});

test("no trigger: rock never ahead (no crossing possible)", () => {
  const st = { prevDz: -5, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 98), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "no-cross");
});

test("no trigger: deck-level pass (ship at the deck, y ~ 0)", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(0, 0.05, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "below");
  assert.strictEqual(st.done, false);
});

test("no trigger: ram-height pass (ship level with the rock center)", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(0, 1.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "below");
});

test("no trigger: lateral fly-by (not over the crown)", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(6.0, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "lateral");
  assert.strictEqual(st.done, false);
});

test("no trigger: M size is out of scope (L only)", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99, 1.5, "M"), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "size");
});

test("once per rock: a second pass reports done", () => {
  const st = { prevDz: 2.0, done: false };
  const r1 = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r1.triggered, true);
  const r2 = overflightCheck(shipAt(0, 4.0, 101), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r2.triggered, false);
  assert.strictEqual(r2.reason, "done");
});

test("edge: exactly at the clear margin triggers (>=)", () => {
  const st = { prevDz: 1.0, done: false };
  const r = overflightCheck(shipAt(0, 2.6 + 0.5, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, true);
});

test("edge: just under the clear margin does not trigger", () => {
  const st = { prevDz: 1.0, done: false };
  const r = overflightCheck(shipAt(0, 2.6 + 0.5 - 0.01, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "below");
});

test("edge: exactly at the lateral edge triggers (<=)", () => {
  const st = { prevDz: 1.0, done: false };
  const r = overflightCheck(shipAt(2.6 + 1.2, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r.triggered, true);
});

test("edge: the crossing at dz exactly 0 triggers", () => {
  const st = { prevDz: 1.0, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 100), st, CFG);
  assert.strictEqual(r.triggered, true);
});

test("NaN safety: no trigger, prevDz untouched, crossing still fires after", () => {
  const st = { prevDz: 2.0, done: false };
  const r1 = overflightCheck(shipAt(NaN, 4.0, 100), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r1.triggered, false);
  assert.strictEqual(r1.reason, "nan");
  assert.strictEqual(st.prevDz, 2.0);
  assert.strictEqual(overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, NaN), st, CFG).reason, "nan");
  assert.strictEqual(st.prevDz, 2.0);
  assert.strictEqual(overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99, NaN), st, CFG).reason, "nan");
  const r2 = overflightCheck(shipAt(0, 4.0, 101), rockAt(0, 0, 99), st, CFG);
  assert.strictEqual(r2.triggered, true);
});

test("NaN cfg: invalid clear/lateral -> nan, no trigger", () => {
  const st = { prevDz: 2.0, done: false };
  const r = overflightCheck(shipAt(0, 4.0, 100), rockAt(0, 0, 99), st, { sizes: ["L"], clear: NaN, lateral: 1.2, score: 40 });
  assert.strictEqual(r.triggered, false);
  assert.strictEqual(r.reason, "nan");
});

test("deterministic: identical inputs -> identical outputs, twice", () => {
  const run = () => {
    const st = { prevDz: null, done: false };
    const r1 = overflightCheck(shipAt(1.5, 3.2, 49.5), rockAt(0.4, 0, 50), st, CFG); // rock ahead
    const r2 = overflightCheck(shipAt(1.5, 3.2, 50.5), rockAt(0.4, 0, 50), st, CFG); // the crossing
    return [r1.triggered, r1.reason, r2.triggered, r2.reason, r2.score];
  };
  assert.deepStrictEqual(run(), run());
});
