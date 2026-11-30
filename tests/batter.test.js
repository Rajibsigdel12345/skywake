// I49 Batter pins: the artillery-kiter FSM (st0 APPROACH: straight, inherited
// closing vz, no fire; gap <= hold.max 46 -> st1 KIT) -> st1 KIT: strafe ring
// (band [15,26], home [17,22] pull, kite-out 4 u/s below r 15, re-approach 6 u/s
// beyond r 24), proportional z standoff at 36 (gain 1.5, cap 8), sustained
// lead-aimed bolts every 2.8 s at EXACT 7.0 u/s r 0.45 with the 1.1 s charge
// tele (the RM-safe cue); maxAge 40 s -> exit flag -> vz = -(0 + 6) = -6 applied
// one step later; maxConcurrent 1), the sector-4 spawn gate, budget wiring,
// score/threat wiring, kill accounting, and 450-frame twin-run determinism.
//
// Determinism note: a FLEEING ship (vx 40, static position) is a ghost - the
// lead-aimed bolts structurally miss, so the ship never dies and the sim
// never freezes on this.over.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const B = CONFIG.enemies.batter;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function step(field, enemies, ship) { field.step(DT, ship); return enemies.step(DT, ship, field); }

test("I49: budgetFor carries the batter chance per template + the sector gate is 4", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.batter === "number", "batter field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.batter;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.04, ambush: 0.04 });
  assert.equal(CONFIG.enemies.batterSector, 4, "batter debuts in sector 4");
});

test("I49: no batter below the sector-4 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6600, f1); // target floor((6600+140)/60) = 112: seg 1-111, wins 0-37, sector <= 3: no batter
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "batter") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(12000, f2); // target floor((12000+140)/60) = 202: seg 114-201, wins 38-67, sector 4 (clamped)
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "batter") above++;
  }
  assert.equal(below, 0, "no batter before the sector-4 gate");
  assert.ok(above >= 1, "batter present past the gate (got " + above + ")");
});

test("I49: maxConcurrent cap BEFORE any draws (second spawn null, nextId + field untouched)", () => {
  const field = mkField(90); const enemies = mkEnemies(90);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  enemies.lastShip = ship;
  const o1 = enemies.spawnBatter(field, new RNG(85), 120, 1);
  assert.ok(o1, "first batter spawns");
  assert.ok(o1.bt, "bt FSM initialized at spawn");
  assert.equal(o1.bt.st, 0, "starts in st0 APPROACH");
  const idAfter1 = enemies.nextId;
  const before2 = JSON.stringify(field.items);
  assert.equal(enemies.spawnBatter(field, new RNG(86), 130, 1), null, "second batter refused (maxConcurrent 1)");
  assert.equal(enemies.nextId, idAfter1, "cap check happens BEFORE any per-id draws");
  assert.equal(JSON.stringify(field.items), before2, "field untouched on the cap no-op");
});

test("I49: approach -> KIT at gap 46 (hold.max) + z standoff converges to 36 + ring band holds", () => {
  const field = mkField(91); const enemies = mkEnemies(91);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked at origin
  enemies.lastShip = ship;
  const o = enemies.spawnBatter(field, new RNG(86), 46, 1);
  assert.ok(o, "batter spawns");
  o.x = 20; o.y = 0; o.z = 46; // crafted: pin the exact approach geometry (safePos may have nudged)
  assert.equal(o.bt.st, 0, "starts in st0 APPROACH");
  step(field, enemies, ship);
  assert.equal(o.bt.st, 1, "gap <= hold.max after one approach step -> st1 KIT");
  for (let j = 0; j < 300; j++) {
    step(field, enemies, ship);
    assert.ok(o.bt.ring >= 15 - 1e-9 && o.bt.ring <= 26 + 1e-9, "ring in band (frame " + j + ": " + o.bt.ring.toPrecision(6) + ")");
    if (j >= 150) assert.ok(Math.abs((o.z - ship.z) - 36) < 2, "z standoff near 36 (frame " + j + ": " + (o.z - ship.z).toPrecision(6) + ")");
  }
});

test("I49: sustained fire (st0 silent -> st1 lead-aimed bolts every 2.8 s, speed EXACT 7.0, r 0.45)", () => {
  const field = mkField(92); const enemies = mkEnemies(92);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position) ghost
  enemies.lastShip = ship;
  const o = enemies.spawnBatter(field, new RNG(86), 76, 1);
  assert.ok(o, "batter spawns at gap 52 (> hold.max 46)");
  let st1At = -1, sawCharged = false, fires = [], prevB = 0, first = null;
  for (let j = 1; j <= 700; j++) {
    step(field, enemies, ship);
    if (o.bt.st === 0) assert.equal(enemies.bullets.length, 0, "no fire while approaching (frame " + j + ")");
    else {
      if (st1At < 0) st1At = j;
      if (o.bt.charged) sawCharged = true;
      if (enemies.bullets.length > prevB) { fires.push(j); if (!first) first = enemies.bullets[enemies.bullets.length - 1]; }
    }
    prevB = enemies.bullets.length;
  }
  assert.ok(st1At >= 45 && st1At <= 72, "KIT entered at the gap crossing (frame " + st1At + ")");
  assert.ok(sawCharged, "charge tele seen (fireT <= chargeTime)");
  assert.ok(fires.length >= 2, "at least two sustained bolts (fires at " + fires.join(",") + ")");
  const gapFrames = fires[1] - fires[0];
  assert.ok(Math.abs(gapFrames - 168) <= 2, "fire cadence ~2.8 s (frames " + gapFrames + ")");
  assert.ok(Math.abs(Math.hypot(first.vx, first.vy, first.vz) - 7.0) < 1e-6, "bolt speed is exactly 7.0");
  assert.equal(first.r, 0.45, "bolt radius is 0.45");
});

test("I49: ring banding (r < 15 -> kite-out above home; band [15,26] always holds)", () => {
  const field = mkField(93); const enemies = mkEnemies(93);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position) ghost
  enemies.lastShip = ship;
  const o = enemies.spawnBatter(field, new RNG(87), 30, 1);
  assert.ok(o, "batter spawns");
  o.x = 10; o.y = 0; o.z = 30; o.vz = 0; // crafted: r 10 < backoffAt 15; gap 6 -> st1 on the first step
  step(field, enemies, ship);
  assert.equal(o.bt.st, 1, "st1 KIT after one step (gap 6 <= hold.max)");
  const ring0 = o.bt.ring;
  let maxRing = ring0;
  for (let j = 0; j < 600; j++) {
    step(field, enemies, ship);
    assert.ok(o.bt.ring >= 15 - 1e-9 && o.bt.ring <= 26 + 1e-9, "ring in band (frame " + j + ": " + o.bt.ring.toPrecision(6) + ")");
    maxRing = Math.max(maxRing, o.bt.ring);
  }
  assert.ok(maxRing > ring0 + 2, "kite-out pushed the ring above home (max " + maxRing.toPrecision(4) + " vs home " + ring0.toPrecision(4) + ")");
});

test("I49: score 450 / threat 1.5 + kill accounting + 450-frame twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.batter, 450);
  assert.equal(CONFIG.targeting.threat.batter, 1.5);
  const field = mkField(95); const enemies = mkEnemies(95);
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = enemies.spawnEnemy(field, "batter", 0, 0, 100, new RNG(87), 1);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 450);
  assert.equal(ev.destroyed[0].kind, "enemy");
  function run() {
    const f = mkField(96); const em = mkEnemies(96);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position) ghost
    em.lastShip = s;
    const o2 = em.spawnBatter(f, new RNG(95), 60, 1);
    assert.ok(o2, "determinism run: batter spawned");
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.bt.st, o2.bt.charged ? 1 : 0, o2.dead ? 1 : 0, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});

test("I49: maxAge 40 -> exit flag at branch end -> exit velocity one step later (vz = -6)", () => {
  const field = mkField(97); const enemies = mkEnemies(97);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  enemies.lastShip = ship;
  const o = enemies.spawnBatter(field, new RNG(88), 30, 1);
  assert.ok(o, "batter spawns");
  o.x = 20; o.y = 0; o.z = 30; o.vz = 0; // crafted: gap 30 <= hold.max -> st1 on the first step
  step(field, enemies, ship);
  assert.equal(o.bt.st, 1, "st1 KIT after one step");
  o.bt.age = B.maxAge - DT / 2;
  step(field, enemies, ship);
  assert.equal(o.bt.exit, true, "exit flag set at branch end when age >= maxAge");
  step(field, enemies, ship);
  assert.equal(o.vz, -6, "exit velocity applied one step later (spd 0 + 6 receding)");
});
