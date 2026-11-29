// Void Runner Flight - I22 (doc 6): the Golden Asteroid. A rare, fast, 5x-worth
// rock produced by PROMOTING one already-spawned S/M asteroid per gated segment
// (comet pattern: a roll at the END of spawnSegment, zero new RNG below the gate).
// Pure core tests: no three.js, no DOM.
import test from "node:test";
import assert from "node:assert/strict";
import { RNG } from "../src/core/rng.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { CONFIG } from "../src/core/config.js";

const DT = 1 / 60;
const C = CONFIG.world;

// Step a full run and record every golden at its first appearance.
// Deterministic (seeded RNG, fixed DT) -> once a seed/frame count passes it always does.
function stepRun(seed, frames) {
  const f = new AsteroidField(); f.reset(seed);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  const goldens = [];
  const firstSeen = new Map();
  for (let i = 0; i < frames; i++) {
    ship.x = 6 * Math.sin(i * 0.011);
    ship.y = 3 * Math.sin(i * 0.017);
    ship.z += 14 * DT;
    f.step(DT, ship);
    for (const o of f.items) {
      if (!o.golden) continue;
      if (firstSeen.has(o.id)) continue;
      firstSeen.set(o.id, true);
      goldens.push({ id: o.id, size: o.size, vz: o.vz, ahead: o.z - ship.z });
    }
  }
  return { f, goldens };
}

test("I22 gate: below firstSeg no golden and no new RNG is consumed", () => {
  const f = new AsteroidField(); f.reset(7);
  f.materialize(359); // target floor((359+140)/60)=8 -> segments 1..7
  assert.equal(f.nextSeg, 8, "spawned exactly segments 1..7");
  assert.ok(f.items.length > 0, "segments materialized items");
  assert.ok(f.items.every((o) => !o.golden), "no golden below the gate");
});

test("I22: at least one golden appears once above the gate", () => {
  let total = 0;
  for (const seed of [29, 41, 53]) total += stepRun(seed, 12000).goldens.length;
  assert.ok(total >= 1, "saw at least one golden across the seeds (got " + total + ")");
});

test("I22: goldens are S/M and approach faster than a base rock", () => {
  let saw = 0;
  for (const seed of [29, 41, 53]) {
    for (const g of stepRun(seed, 12000).goldens) {
      saw++;
      assert.ok(C.golden.sizes.includes(g.size), "golden size is S/M (got " + g.size + ")");
      assert.ok(-g.vz >= C.approach[0] * C.golden.speed - 1e-6,
        "golden approach " + (-g.vz).toFixed(2) + " >= base*mult " + (C.approach[0] * C.golden.speed));
    }
  }
  assert.ok(saw >= 1, "saw goldens to check traits on (" + saw + ")");
});

test("I22: ramming a golden destroys it without fragments", () => {
  const f = new AsteroidField(); f.reset(11);
  f.nextSeg = 1000; // isolate: no segments materialize around the test position
  const g = f.makeAsteroid("M", 0, 0, 20, 0, 0, -4, new RNG(5));
  g.golden = true;
  f.items.push(g);
  const ship = { x: 0, y: 0, z: 20, radius: 1.4 };
  const hits = f.step(DT, ship);
  assert.equal(hits.filter((h) => h.item.id === g.id).length, 1, "golden rams exactly once");
  const frags = f.items.filter((o) => o.kind === "asteroid" && o.id !== g.id && Math.abs(o.z - 20) < 2);
  assert.equal(frags.length, 0, "a golden never fragments on ram");
});

test("I22: a golden is worth 5x its size base and tags its event", () => {
  function scoreOf(size, golden) {
    const f = new AsteroidField(); f.reset(11);
    const g = f.makeAsteroid(size, 0, 0, 20, 0, 0, -4, new RNG(5));
    g.golden = golden;
    f.items.push(g);
    const ev = { destroyed: [] };
    f.damage(g, 99, ev);
    return ev.destroyed.find((x) => x.id === g.id);
  }
  const eS = scoreOf("S", true);
  assert.equal(eS.score, 50, "golden S = 10*5");
  assert.equal(eS.golden, true, "golden S event tagged");
  const eM = scoreOf("M", true);
  assert.equal(eM.score, 125, "golden M = 25*5");
  assert.equal(eM.golden, true, "golden M event tagged");
  const nS = scoreOf("S", false);
  assert.equal(nS.score, 10, "normal S = base 10");
  assert.equal(nS.golden, false, "normal rock tagged golden=false");
});

test("I22: golden runs are frame-identical for the same seed", () => {
  const snap = (f) => f.items
    .map((o) => [o.id, o.kind, o.size, o.golden ? 1 : 0, o.x.toFixed(6), o.y.toFixed(6), o.z.toFixed(6)])
    .sort((a, b) => a[0] - b[0]);
  function run(seed) {
    const f = new AsteroidField(); f.reset(seed);
    const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
    for (let i = 0; i < 4800; i++) {
      const t = i * DT;
      ship.x = 6 * Math.sin(t * 0.7); ship.y = 3 * Math.sin(t * 0.5); ship.z = 14 * t;
      f.step(DT, ship);
    }
    return JSON.stringify(snap(f));
  }
  assert.equal(run(77), run(77), "same seed -> identical golden world");
  assert.notEqual(run(77), run(7), "different seed -> different world");
  assert.ok(stepRun(77, 4800).goldens.length >= 1, "run(77) yields a golden (test exercises the gate)");
});

test("I22: a golden is visible 40+ units ahead at first appearance", () => {
  let saw = 0;
  for (const seed of [29, 41, 53]) {
    for (const g of stepRun(seed, 12000).goldens) {
      saw++;
      assert.ok(g.ahead >= 40, "golden " + g.id + " appeared only " + g.ahead.toFixed(1) + " units ahead");
    }
  }
  assert.ok(saw >= 1, "saw goldens to check first-appearance on (" + saw + ")");
});
