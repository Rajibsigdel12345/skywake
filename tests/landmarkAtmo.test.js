// Skywake I117 - landmarkAtmo pure-core tests
import test from "node:test";
import assert from "node:assert";
import { boostWeight, nearestAhead, landmarkAtmo } from "../src/core/landmarkAtmo.js";

const CFG = { landmarks: { atmoRange: 260, atmo: [{ fog: [1, 40, 236] }, { fog: [2, 44, 250] }, { fog: [3, 40, 230] }, { fog: [4, 44, 250] }, { fog: [5, 40, 235] }] } };

test("boostWeight: 1 at dz=0", () => {
  assert.strictEqual(boostWeight(0, 260), 1);
});

test("boostWeight: linear midpoint", () => {
  assert.ok(Math.abs(boostWeight(130, 260) - 0.5) < 1e-12);
  assert.ok(Math.abs(boostWeight(208, 260) - 0.2) < 1e-12);
});

test("boostWeight: zero at the range boundary and beyond", () => {
  assert.strictEqual(boostWeight(260, 260), 0);
  assert.strictEqual(boostWeight(300, 260), 0);
});

test("boostWeight: zero behind the ship", () => {
  assert.strictEqual(boostWeight(-0.001, 260), 0);
  assert.strictEqual(boostWeight(-50, 260), 0);
});

test("boostWeight: invalid range / dz -> 0", () => {
  assert.strictEqual(boostWeight(10, 0), 0);
  assert.strictEqual(boostWeight(10, -5), 0);
  assert.strictEqual(boostWeight(10, NaN), 0);
  assert.strictEqual(boostWeight(10, undefined), 0);
  assert.strictEqual(boostWeight(NaN, 260), 0);
});

test("nearestAhead: first at-or-ahead in a sorted list", () => {
  const items = [{ id: 1, z: 100 }, { id: 2, z: 200 }, { id: 3, z: 300 }];
  assert.strictEqual(nearestAhead(items, 150).id, 2);
  assert.strictEqual(nearestAhead(items, 100).id, 1); // exactly at shipZ counts (dz=0)
  assert.strictEqual(nearestAhead(items, 300).id, 3);
  assert.strictEqual(nearestAhead(items, 301), null);
  assert.strictEqual(nearestAhead(items, 10000), null);
});

test("nearestAhead: skips items already behind", () => {
  const items = [{ id: 1, z: 50 }, { id: 2, z: 400 }];
  assert.strictEqual(nearestAhead(items, 100).id, 2);
  assert.strictEqual(nearestAhead([], 0), null);
  assert.strictEqual(nearestAhead(null, 0), null);
  assert.strictEqual(nearestAhead([{ id: 1, z: NaN }], 0), null);
});

test("landmarkAtmo: idx from cycle id + weight + dz", () => {
  const items = [{ id: 2 * 10000 + 3, z: 600 }]; // cycle 2, base idx 3
  const r = landmarkAtmo(items, 500, CFG);
  assert.deepStrictEqual(r, { idx: 3, weight: 1 - 100 / 260, dz: 100 });
});

test("landmarkAtmo: null when nothing ahead / too far / behind", () => {
  const far = [{ id: 0, z: 900 }]; // dz 900 > 260
  assert.strictEqual(landmarkAtmo(far, 0, CFG), null);
  assert.strictEqual(landmarkAtmo([], 0, CFG), null);
  const behind = [{ id: 0, z: -10 }];
  assert.strictEqual(landmarkAtmo(behind, 0, CFG), null);
  const atRange = [{ id: 0, z: 260 }]; // dz exactly == range -> 0
  assert.strictEqual(landmarkAtmo(atRange, 0, CFG), null);
});

test("landmarkAtmo: null on missing cfg / NaN shipZ / idx overflow", () => {
  const items = [{ id: 7, z: 100 }];
  assert.strictEqual(landmarkAtmo(items, 50, null), null);
  assert.strictEqual(landmarkAtmo(items, 50, {}), null);
  assert.strictEqual(landmarkAtmo(items, 50, { landmarks: {} }), null);
  assert.strictEqual(landmarkAtmo(items, 50, { landmarks: { atmoRange: 260, atmo: [] } }), null);
  assert.strictEqual(landmarkAtmo(items, NaN, CFG), null);
  assert.strictEqual(landmarkAtmo([{ id: 1234, z: 100 }], 50, CFG), null); // id%1000=234 out of table
});

test("landmarkAtmo: deterministic across repeated calls", () => {
  const items = [{ id: 10000 + 0, z: 600 }, { id: 10000 + 1, z: 700 }]; // sorted ascending by z (contract)
  const a = landmarkAtmo(items, 500, CFG);
  const b = landmarkAtmo(items, 500, CFG);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.idx, 0); // nearest ahead is z=600 (base idx 0)
  assert.ok(Math.abs(a.weight - (1 - 100 / 260)) < 1e-12);
});
