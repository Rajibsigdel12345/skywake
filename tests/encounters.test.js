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
import { RNG } from "../src/core/rng.js";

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
  // measured WITH probe (I13 re-pin): 43/25/7/16/9 windows - the breather rule converts heavy-after-heavy windows into corridors
  assert.deepEqual(counts, { corridor: 129, formation: 75, rockfield: 21, ambush: 48, cometstorm: 27 });
  assert.equal(Object.keys(counts).length, 5);
});

test("I12: the director varies asteroid density - formation vs rockfield segments (exact counts)", () => {
  // seed 42: win 2 = formation (rocks x0.7 -> int(4,7)), win 3 = corridor (x1.0 - I13 breather forces it after the heavy forced-formation win 2)
  const f = new AsteroidField();
  f.reset(42);
  const counts = [];
  for (let k = 6; k <= 11; k++) {
    const before = f.items.length;
    f.spawnSegment(k);
    counts.push(f.items.length - before);
  }
  // measured WITH probe (I13 re-pin): 5,5,7 (formation x0.7) then 7,7,7 (corridor x1.0)
  assert.deepEqual(counts, [5, 5, 7, 7, 7, 7]);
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
  assert.equal(enemies.length, 9); // measured WITH probe (I13 re-pin: the win-2 V formations spawn 3 drones per successful roll)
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

// ---------------------------------------------------------------------------
// I13: formations + safe-spawn + breather transitions (doc 5.2 / 9 Phase 4 step 2)
// ---------------------------------------------------------------------------

test("I13: breather - a heavy window is never followed by another heavy window (12 seeds x 61 wins)", () => {
  const heavy = enc.breather.after;
  for (let seed = 1; seed <= 12; seed++) {
    let prev = null;
    for (let w = 0; w <= 60; w++) {
      const t = encounterFor(seed, enc, w).type;
      assert.ok(!(prev && heavy.includes(prev) && heavy.includes(t)),
        "breather violated: seed " + seed + " win " + w + " " + prev + " -> " + t);
      prev = t;
    }
  }
});

test("I13: V formation - leader first, wings behind at exact offsets (crafted RNG)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const r = new RNG(99);
  e.spawnV(f, r, 300);
  const es = f.items.filter((o) => o.kind === "enemy");
  assert.equal(es.length, 3);
  const [lead, wl, wr] = es;
  const f13 = CONFIG.enemies.formations;
  assert.equal(lead.type, "drone");
  assert.ok(lead.z < wl.z && lead.z < wr.z, "leader is closest to the ship");
  assert.equal(wl.z, lead.z + f13.vGap);
  assert.equal(wr.z, lead.z + f13.vGap);
  assert.equal(wl.x, lead.x - f13.vSpread);
  assert.equal(wr.x, lead.x + f13.vSpread);
  assert.equal(wl.y, lead.y + f13.vRise);
  assert.equal(wr.y, lead.y - f13.vRise);
});

test("I13: ambush flank pair - straddles the corridor at exact |x|, mirrored y, z-staggered (crafted RNG)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const r = new RNG(99);
  e.spawnFlankPair(f, r, 300);
  const es = f.items.filter((o) => o.kind === "enemy");
  assert.equal(es.length, 2);
  const f13 = CONFIG.enemies.formations;
  assert.ok(Math.abs(es[0].x) === f13.flank && Math.abs(es[1].x) === f13.flank, "edge positions");
  assert.ok(Math.sign(es[0].x) !== Math.sign(es[1].x), "opposite sides");
  assert.ok(Math.abs(es[0].y) === Math.abs(es[1].y), "mirrored y");
  assert.ok(Math.abs(Math.abs(es[1].z) - Math.abs(es[0].z)) === f13.flankDz, "z stagger");
});

test("I13: safePos - pushes to minU from the nearest intruder (direct + degenerate overlap)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const minU = CONFIG.enemies.safeSpawn.minU;
  f.items.push({ id: 1, kind: "rock", x: 0, y: 0, z: 100, radius: 1.5, dead: false });
  const p = e.safePos(f, 0, 0, 100, new RNG(5));
  const d = Math.sqrt(p.x * p.x + p.y * p.y);
  assert.ok(d >= minU, "nudged clear: " + d);
  const p2 = e.safePos(f, 1e-9, 0, 100, new RNG(7));
  const d2 = Math.sqrt(p2.x * p2.x + p2.y * p2.y);
  assert.ok(d2 >= minU, "degenerate exact overlap: " + d2);
});

test("I13: every spawned enemy is >= safeSpawn.minU from any entity at spawn time (seed 4242, 30 s)", () => {
  const minU = CONFIG.enemies.safeSpawn.minU;
  const field = new AsteroidField(); field.reset(4242);
  const enemies = new EnemySystem(); enemies.reset(4242);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
  let spawns = 0;
  for (let fr = 0; fr < 1800; fr++) {
    ship.z += CONFIG.flight.forwardSpeed * DT;
    const before = new Set(field.items.map((o) => o.id));
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    for (const o of field.items) {
      if (!before.has(o.id) && o.kind === "enemy") {
        spawns++;
        for (const p of field.items) {
          if (p.id === o.id) continue;
          const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z;
          assert.ok(dx * dx + dy * dy + dz * dz >= (minU - 0.5) * (minU - 0.5),
            "spawn crowding " + Math.sqrt(dx * dx + dy * dy + dz * dz).toFixed(2) + " vs " + p.kind);
        }
      }
    }
  }
  assert.ok(spawns >= 5, "spawned enough to make this meaningful: " + spawns);
});
