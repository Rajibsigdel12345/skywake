// I12 encounter director pins (tests/encounters.test.js): pure budget
// determinism + seed sensitivity, the enemy-free intro windows, exact
// sector boundaries, budget field validity, the measured per-seed type
// distribution (seed 42, 300 segments, exact counts), director-driven
// density variation in the asteroid field, the enemy intro boundary +
// spawn fairness through the director, and a twin-run determinism check
// with the director wired into the field.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { budgetFor, sectorOf, encounterFor } from "../src/core/encounters.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";

const enc = CONFIG.encounters;
const TYPES = Object.keys(enc.budget);
const DT = 1 / 60;

test("I12: budgetFor is a pure function of (seed, segment) and seed-sensitive", () => {
  const a = Array.from({ length: 60 }, (_, k) => budgetFor(42, enc, k));
  const b = Array.from({ length: 60 }, (_, k) => budgetFor(42, enc, k));
  assert.deepEqual(a, b);
  let differs = false;
  for (let k = 0; k < 200 && !differs; k++) {
    if (budgetFor(42, enc, k).type !== budgetFor(7, enc, k).type) differs = true;
  }
  assert.equal(differs, true);
});

test("I12: the opening windows are plain corridors (enemy-free intro)", () => {
  for (let k = 0; k < enc.firstWins * enc.winSegs; k++) {
    const b = budgetFor(123, enc, k);
    assert.equal(b.type, "corridor");
    assert.equal(b.drone, 0);
    assert.equal(b.stinger, 0);
  }
});

test("I12: sector boundaries are exact (cumulative wins, clamped at last)", () => {
  const wins = enc.sectors.map((s) => s.wins);
  const edges = [0];
  for (let i = 0; i < wins.length - 1; i++) edges.push(edges[i] + wins[i]);
  for (let w = 0; w < edges.length + 12; w++) {
    let want = 0;
    for (let i = 0; i < edges.length; i++) if (w >= edges[i]) want = i;
    assert.equal(sectorOf(enc, w), want);
  }
  assert.equal(sectorOf(enc, 9999), enc.sectors.length - 1);
});

test("I12: every budget field is valid (window math + table membership + ranges)", () => {
  for (let k = 0; k < 300; k++) {
    const b = budgetFor(777, enc, k);
    assert.ok(TYPES.includes(b.type));
    assert.equal(b.winIdx, Math.floor(k / enc.winSegs));
    assert.equal(b.winSeg, k % enc.winSegs);
    assert.ok(b.rocks > 0 && b.comets > 0);
    assert.ok(b.drone >= 0 && b.drone <= 1 && b.stinger >= 0 && b.stinger <= 1);
    assert.equal(budgetFor(777, enc, k).type, encounterFor(777, enc, b.winIdx).type);
  }
});

test("I12: measured distribution - seed 42 over 300 segments hits all 5 templates (exact counts)", () => {
  const counts = {};
  for (let k = 0; k < 300; k++) {
    const t = budgetFor(42, enc, k).type;
    counts[t] = (counts[t] || 0) + 1;
  }
  // measured WITH probe: 7/39/9/31/14 windows
  assert.deepEqual(counts, { corridor: 21, formation: 117, rockfield: 27, ambush: 93, cometstorm: 42 });
  assert.equal(Object.keys(counts).length, 5);
});

test("I12: the director varies asteroid density - formation vs rockfield segments (exact counts)", () => {
  // seed 42: win 2 = formation (rocks x0.7 -> int(4,7)), win 3 = rockfield (x1.6 -> int(9,16))
  const f = new AsteroidField();
  f.reset(42);
  const counts = [];
  for (let k = 6; k <= 11; k++) {
    const before = f.items.length;
    f.spawnSegment(k);
    counts.push(f.items.length - before);
  }
  // measured WITH probe: 5,5,7 (formation) then 11,12,8 (rockfield)
  assert.deepEqual(counts, [5, 5, 7, 11, 12, 8]);
});

test("I12: enemy intro boundary + director spawns stay telegraphed and in the table", () => {
  // materialize(200): target seg floor((200+140)/60) = 5 -> intro windows only
  const e1 = new EnemySystem(); e1.reset(42);
  const f1 = new AsteroidField(); f1.reset(42);
  e1.materialize(200, f1);
  assert.equal(f1.items.filter((o) => o.kind === "enemy").length, 0);
  // materialize(400): target seg 9 -> segments 6-8 (win 2, formation)
  const e2 = new EnemySystem(); e2.reset(42);
  const f2 = new AsteroidField(); f2.reset(42);
  e2.materialize(400, f2);
  const enemies = f2.items.filter((o) => o.kind === "enemy");
  assert.equal(enemies.length, 6); // measured WITH probe
  for (const o of enemies) {
    assert.ok(["drone", "stinger"].includes(o.type));
    assert.ok(o.z >= 368, "spawn z inside segment 6 with segPad: " + o.z); // >= 6*60 + 8
  }
});

test("I12: twin-run field determinism with the director wired (600 frames)", () => {
  function run(seed) {
    const f = new AsteroidField();
    f.reset(seed);
    const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
    const last = [];
    for (let i = 0; i < 600; i++) {
      ship.z += ship.vz * DT;
      f.step(DT, ship);
      if (i === 599) last.push(f.items.map((o) => [o.id, o.kind, o.size, o.x.toPrecision(7), o.y.toPrecision(7), o.z.toPrecision(7)]));
    }
    return last;
  }
  assert.deepEqual(run(9), run(9));
  assert.notDeepEqual(run(9), run(10));
});
