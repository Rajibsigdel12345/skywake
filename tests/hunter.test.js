// I41 Hunter pins: the stalker FSM (st0 APPROACH -> st1 ORBIT -> st2 TELEGRAPH
// (full stop) -> st3 DASH (committed lead line) -> st4 RECOVER -> st5 FIZZLE,
// maxCharges dashes), the sector-3 spawn gate, budget wiring, score/threat
// wiring, kill accounting, and 300-frame twin-run determinism.
//
// Test harness note: safePos nudges a fresh spawn any field entity within
// minU of, so paired-geometry tests pin the exact positions AFTER spawning
// (deterministic setup, no RNG dependence on obstacle layout).
//
// Dash-ram note (measured, trace41b.mjs): a PARKED ship at the dash target is
// rammed by the committed lead line (field.js lines 206-211: contact within
// combined radii marks the item dead) - the dash threat IS the ram. Tests 4/5
// therefore run a ship FLEEING +x at 40 u/s (faster than dashSpeed 24): the
// single-iteration lead structurally misses, the dash resolves to st4, and
// all three charges are spent before the fizzle. Test 6's twin run parks the
// ship (anchor gap = dashMin exactly): the dash rams the parked ship identically
// in both runs - determinism includes the ram.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const H = CONFIG.enemies.hunter;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkHunter(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "hunter", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }
// Pin the hunter on the anchor orbit: d = orbitR from the anchor axis at the
// given azimuth (rad), z exactly at the anchor z (the z-hold point), st1.
function pinOrbit(o, phi) {
  o.x = o.hu.ax + H.orbitR * Math.cos(phi);
  o.y = o.hu.ay + H.orbitR * Math.sin(phi);
  o.z = o.hu.az;
  o.vx = 0; o.vy = 0; o.vz = 0;
  o.hu.st = 1;
}

test("I41: budgetFor carries the hunter chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.hunter === "number", "hunter field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.hunter;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.15, ambush: 0.2 });
});

test("I41: no hunter below the sector-3 gate, some above", () => {
  // Fresh field per window (I40 pattern): one long from-seg-1 run fills
  // world.hardCap (96) and spawnEnemy silently returns null.
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no hunter
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "hunter") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 84; // win 28 (the sector-3 gate) starts at seg 84
    e2.materialize(6400, f2); // win 28-35, all sector 3 (I124 P5f: 5600 measured 0 hunters all 10 seeds; 6400 = wins 28-35 stays inside S3 [28-37])
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "hunter") above++;
  }
  assert.equal(below, 0, "no hunter before the sector-3 gate");
  assert.ok(above >= 1, "hunter present past the gate (got " + above + ")");
});

test("I41: approach -> orbit (z-hold + fixed-CCW tangential band-ctrl)", () => {
  const field = mkField(61); const enemies = mkEnemies(61);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked; gap = 46 > dashGap -> never dashes
  const o = mkHunter(field, enemies, 0, 0, 60, 61);
  o.x = o.hu.ax; o.y = o.hu.ay; o.z = o.hu.az + H.anchorGap; // (0,0,60) on the anchor axis
  const az = o.hu.az;
  assert.equal(o.hu.st, 0, "starts in st0 APPROACH");
  let i = 0;
  while (o.hu.st === 0 && i < 400) { step(field, enemies, ship); i++; }
  assert.equal(o.hu.st, 1, "enters st1 ORBIT (frame " + i + ")");
  assert.ok(o.z <= az + H.enterGap + 0.5, "orbit entry at the frozen gap (" + o.z.toFixed(1) + ")");
  for (let j = 0; j < 120; j++) {
    step(field, enemies, ship);
    const vxy = Math.hypot(o.vx, o.vy);
    assert.ok(vxy >= H.orbitSpeed - H.bandCap - 1e-6 && vxy <= H.orbitSpeed + H.bandCap + 1e-6,
      "orbit speed within orbitSpeed +/- bandCap (frame " + j + ": " + vxy.toFixed(2) + ")");
    assert.ok(o.vz >= -10 - 1e-6 && o.vz <= 10 + 1e-6, "z-hold bounded (frame " + j + ")");
  }
  assert.equal(o.hu.st, 1, "still orbiting (the ship is outside the dash band)");
});

test("I41: orbit -> telegraph (full stop) -> committed lead dash (charges 3->2, miss)", () => {
  const field = mkField(62); const enemies = mkEnemies(62);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x at 40 u/s (> dashSpeed 24): the single-iteration lead misses
  const o = mkHunter(field, enemies, 0, 0, 60, 62); // anchor (0,0,46)
  pinOrbit(o, -Math.PI / 2 - 0.5); // just outside the window; CCW sweep enters in ~52 frames
  let i = 0, sawTele = false;
  for (i = 0; i < 600; i++) {
    if (o.hu.st === 2) sawTele = true;
    if (o.hu.st === 3) break;
    step(field, enemies, ship);
  }
  assert.ok(i < 600, "reaches the committed dash");
  assert.equal(o.hu.st, 3, "st3 DASH");
  assert.ok(sawTele, "a telegraph full stop precedes the dash");
  const dashVel = Math.hypot(o.vx, o.vy, o.vz);
  assert.ok(Math.abs(dashVel - H.dashSpeed) < 1e-6, "dash speed is exactly dashSpeed (" + dashVel + ")");
  assert.equal(o.hu.charges, H.maxCharges - 1, "one charge spent");
  const dot = o.vx * (ship.x - o.x) + o.vy * (ship.y - o.y) + o.vz * (ship.z - o.z);
  assert.ok(dot > 0, "the committed line aims at the ship");
  let minDist = 1e9;
  for (let j = 0; j < 90 && o.hu.st === 3; j++) {
    const d = Math.hypot(o.x - ship.x, o.y - ship.y, o.z - ship.z);
    if (d < minDist) minDist = d;
    step(field, enemies, ship);
  }
  assert.ok(minDist > 2.0, "the fleeing ship out-dodges the lead (min " + minDist.toFixed(1) + " u > combined radius " + (1.0 + CONFIG.ship.radius) + ")");
  assert.equal(o.hu.st, 4, "st4 RECOVER after the dash");
});

test("I41: three dashes then fizzle (maxCharges) - all states, all charges", () => {
  const field = mkField(63); const enemies = mkEnemies(63);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x: every dash misses, all three charges spent, then fizzle
  const o = mkHunter(field, enemies, 0, 0, 60, 63);
  pinOrbit(o, -Math.PI / 2 - 0.5);
  const seen = new Set();
  let teleEntries = 0, prevSt = -1, i = 0;
  for (i = 0; i < 3000; i++) {
    step(field, enemies, ship);
    seen.add(o.hu.st);
    if (o.hu.st === 2 && prevSt !== 2) teleEntries++;
    prevSt = o.hu.st;
    if (o.hu.st === 5) break;
  }
  assert.ok(i < 3000, "reaches st5 FIZZLE (frame " + i + ")");
  assert.equal(o.hu.st, 5);
  assert.equal(o.hu.charges, 0, "all charges spent");
  for (const st of [1, 2, 3, 4, 5]) assert.ok(seen.has(st), "state " + st + " seen");
  assert.ok(teleEntries >= 3, "one telegraph per dash (got " + teleEntries + ")");
});

test("I41: score 100 / threat 1.3 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.hunter, 100);
  assert.equal(CONFIG.targeting.threat.hunter, 1.3);
  const field = mkField(47); const enemies = mkEnemies(47);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkHunter(field, enemies, 0, 0, 100, 47);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 100);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism: approach -> orbit -> telegraph -> dash (ship parked at
  // (0,0,0); anchor (0,0,6) -> gap 6 = dashMin: in band, not fizzled). The dash
  // rams the parked ship identically in both runs - determinism includes the ram.
  function run() {
    const f = mkField(53); const em = mkEnemies(53);
    f.enemies = em;
    const s = mkShip(0, 0, 0, 0, 0, 0);
    const o2 = mkHunter(f, em, 0, 0, 20, 53);
    o2.x = o2.hu.ax; o2.y = o2.hu.ay; o2.z = o2.hu.az + H.anchorGap;
    const frames = [];
    for (let i = 1; i <= 300; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.hu.st, o2.hu.charges, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "300-frame twin runs identical");
});
