﻿// I45 Wasp pins: the popcorn swarm-darter FSM (st0 APPROACH -> st1 CORKSCREW
// (tight fast spiral around the ship's CURRENT x/y at R 3.5, z-standoff band
// hold at 22, nose-glow tele in the last 0.3 s) -> st2 DASH (ONE committed
// lead-aimed dash at exactly dashSpeed, NO bullets - the ram is the threat)
// -> st3 EXIT (one lunge each, no re-engage; fly behind, field culls)), the
// sector-3 spawn gate, budget wiring, score/threat wiring, the tight V-pack
// structure, kill accounting, and 450-frame twin-run determinism.
//
// Corkscrew band note (measured, env45.mjs): the wasp enters st1 ON the ship's
// x/y axis (ang = atan2(0,0) = 0), so the xy distance to the ship starts at 0
// and the (gain 3.0, cap 9) spring lags the omega-4.0 target - it never
// reaches the full R 3.5, staying in [0, ~2.2]. The invariant is therefore an
// UPPER bound (stays tight around the axis), NOT a band. |vz| is clamped to
// corkscrewHoldCap (8) by the z-band pull (the 22 dash-velocity frame is the
// st1->st2 handoff, excluded by asserting st===1 before each measure).
//
// Dash-miss note (measured, probe45c.mjs): a FLEEING ship (vx 40 > dashSpeed
// 22) is a ghost - its position is static but its velocity feeds the
// single-iteration lead, so the committed line aims at ship.x + ship.vx*t
// (far +x) while the ship sits still at x=0: the dash structurally misses
// (minDist ~20 u > combined radius 2.4), st2 resolves to st3 + exit, no ram.
//
// Pack note (measured): safeSpawn.minU = 14 > the pack's z-stagger (6), so
// safePos nudges each wing's x/y away from its neighbours (offsets are NOT
// exactly +-spread/+-rise). safePos never touches z, so the z-stagger (leader
// 100 / wings 106) IS exact, and the push is radially AWAY from the leader, so
// the V-sign structure (one wing x<,y> ; the other x>,y<) is preserved.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const W = CONFIG.enemies.wasp;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkWasp(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "wasp", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I45: budgetFor carries the wasp chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.wasp === "number", "wasp field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.wasp;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.12, ambush: 0.10 });
});

test("I45: no wasp below the sector-3 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no wasp
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "wasp") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 84; // win 28 (the sector-3 gate) starts at seg 84
    e2.materialize(7300, f2); // target floor((7300+140)/60) = 124: seg 84-123, wins 28-41, sector 3-4
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "wasp") above++;
  }
  assert.equal(below, 0, "no wasp before the sector-3 gate");
  assert.ok(above >= 1, "wasp present past the gate (got " + above + ")");
});

test("I45: approach -> corkscrew (tight spiral, z-standoff hold, no bullets) -> dash", () => {
  const field = mkField(75); const enemies = mkEnemies(75);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked; the wasp corkscrews around its (0,0) axis
  const o = mkWasp(field, enemies, 0, 0, 60, 75);
  assert.equal(o.wp.st, 0, "starts in st0 APPROACH");
  let i = 0;
  while (o.wp.st === 0 && i < 600) { step(field, enemies, ship); i++; }
  assert.equal(o.wp.st, 1, "enters st1 CORKSCREW (frame " + i + ")");
  // first 50 frames of the 72-frame corkscrew (dash hands off at frame 72, excluded)
  for (let j = 0; j < 50; j++) {
    assert.equal(o.wp.st, 1, "still in the corkscrew at frame " + j);
    step(field, enemies, ship);
    const dxy = Math.hypot(o.x - ship.x, o.y - ship.y);
    const gap = o.z - ship.z;
    assert.ok(dxy <= W.corkscrewR + 0.5, "stays tight around the ship axis (frame " + j + ": dxy " + dxy.toFixed(2) + ")");
    assert.ok(Math.abs(o.vx) <= W.corkscrewSpeed + 1e-6 && Math.abs(o.vy) <= W.corkscrewSpeed + 1e-6, "lateral speed bounded (frame " + j + ")");
    assert.ok(Math.abs(o.vz) <= W.corkscrewHoldCap + 1e-6, "z-band pull bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
    assert.ok(gap >= W.corkscrewZ - 8 && gap <= W.corkscrewEnter + 2, "z standoff in band (frame " + j + ": " + gap.toFixed(1) + ")");
    assert.equal(enemies.bullets.length, 0, "the wasp fires no bullets (frame " + j + ")");
  }
  let k = 0;
  while (o.wp.st === 1 && k < 120) { step(field, enemies, ship); k++; }
  assert.equal(o.wp.st, 2, "corkscrew times out into st2 DASH (frame " + k + " after the window)");
});

test("I45: corkscrew -> committed lead dash (exactly dashSpeed, fleeing ship out-dodges, one lunge, no bullets)", () => {
  const field = mkField(76); const enemies = mkEnemies(76);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x at 40 u/s (> dashSpeed 22): the single-iteration lead misses
  const o = mkWasp(field, enemies, 0, 0, 60, 76);
  let i = 0, sawTele = false;
  for (i = 0; i < 600; i++) {
    if (o.wp.st === 2) break;
    if (o.wp.st === 1 && o.wp.t <= W.tele) sawTele = true;
    step(field, enemies, ship);
  }
  assert.ok(i < 600, "reaches the committed dash (frame " + i + ")");
  assert.equal(o.wp.st, 2, "st2 DASH");
  assert.ok(sawTele, "a nose-glow telegraph precedes the dash");
  const dashVel = Math.hypot(o.vx, o.vy, o.vz);
  assert.ok(Math.abs(dashVel - W.dashSpeed) < 1e-6, "dash speed is exactly dashSpeed (" + dashVel + ")");
  const dot = o.vx * (ship.x - o.x) + o.vy * (ship.y - o.y) + o.vz * (ship.z - o.z);
  assert.ok(dot > 0, "the committed line aims at the ship (dot " + dot.toFixed(1) + ")");
  let minDist = 1e9;
  for (let j = 0; j < 90 && o.wp.st === 2; j++) {
    const d = Math.hypot(o.x - ship.x, o.y - ship.y, o.z - ship.z);
    if (d < minDist) minDist = d;
    step(field, enemies, ship);
  }
  assert.ok(minDist > 2.0, "the fleeing ship out-dodges the dash (min " + minDist.toFixed(1) + " u > combined radius " + (W.radius + CONFIG.ship.radius) + ")");
  assert.equal(o.wp.st, 3, "st3 EXIT after the one lunge");
  assert.equal(o.wp.exit, true, "exit flag set (no re-engage - that is the hunter)");
  assert.equal(enemies.bullets.length, 0, "the wasp fires no bullets (the ram is the threat)");
});

test("I45: spawnWaspPack - tight V-pack of 3, z-staggered, V-sign structure", () => {
  const field = mkField(77); const enemies = mkEnemies(77); // empty field
  field.enemies = enemies;
  enemies.spawnWaspPack(field, new RNG(77), 100, 1);
  const wasps = field.items.filter((o) => o.kind === "enemy" && o.type === "wasp");
  assert.equal(wasps.length, 3, "exactly three wasps");
  assert.ok(!wasps.some((o) => o.dead), "none dead on spawn");
  const lead = wasps.find((o) => Math.abs(o.z - 100) < 1e-6);
  const wings = wasps.filter((o) => Math.abs(o.z - 106) < 1e-6);
  assert.ok(lead, "a leader at z = 100");
  assert.equal(wings.length, 2, "two wings at z = 106 (the pack.gap stagger)");
  const left = wings.find((o) => o.x - lead.x < 0);
  const right = wings.find((o) => o.x - lead.x > 0);
  assert.ok(left && right, "the wings straddle the leader in x");
  assert.equal(left.y, 0, "left wing decked exactly y=0 (I124: safePos has no y-jitter draw on the 2.5D deck)");
  assert.equal(right.y, 0, "right wing decked exactly y=0 (I124: safePos has no y-jitter draw on the 2.5D deck)");
});

test("I45: score 50 / threat 1.3 wiring + kill accounting", () => {
  assert.equal(CONFIG.combat.score.wasp, 50);
  assert.equal(CONFIG.targeting.threat.wasp, 1.3);
  const field = mkField(78); const enemies = mkEnemies(78);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkWasp(field, enemies, 0, 0, 100, 78);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 50);
  assert.equal(ev.destroyed[0].kind, "enemy");
});

test("I45: 450-frame twin-run determinism (fleeing ship, no ram side effects)", () => {
  function run() {
    const f = mkField(79); const em = mkEnemies(79);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x: the lead misses, no ram, the run stays deterministic
    const o2 = em.spawnEnemy(f, "wasp", 0, 0, 60, new RNG(79), 1);
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.wp.st, o2.wp.exit ? 1 : 0, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});
