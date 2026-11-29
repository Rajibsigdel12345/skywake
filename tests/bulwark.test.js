// I40 Bulwark pins: the enforcer/heavy tank (straight armored cruise + one
// SLOW HEAVY led bolt per 0.4 s telegraph, per-bolt heavy radius 0.5), the
// sector-4 spawn gate, budget wiring, score/threat wiring, and twin-run
// determinism of the cruise + heavy-bolt sequence.
//
// Fire-arc note: the doc-6 trailing arc (dz = ship.z - o.z in (4, 95)) - an
// enemy fires while the ship is 4-95 u AHEAD of it. The cadence test keeps
// the gap constant by tracking the ship at the bulwark's own vz so the full
// tele -> bolt -> rearm -> bolt cadence is observable.
//
// Test harness note: safePos nudges a fresh spawn any field entity within
// minU (14) of, so paired-geometry tests pin the exact positions AFTER
// spawning (deterministic setup, no RNG dependence on obstacle layout).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const bw = CONFIG.enemies.bulwark;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkBulwark(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "bulwark", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I40: budgetFor carries the bulwark chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.bulwark === "number", "bulwark field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.bulwark;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.2, ambush: 0.25 });
});

test("I40: no bulwark below the sector-4 gate, some above", () => {
  // Each window gets a FRESH field: one long from-seg-1 run fills world.hardCap
  // (96 items) and spawnEnemy silently returns null - the old single-field window
  // counted spawns that were dropped before they could exist (I40 test fix).
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6700, f1); // winIdx <= 37 (sector <= 3): no bulwark
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "bulwark") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(8000, f2); // win 38-44, all sector 4: bulwark from here
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "bulwark") above++;
  }
  assert.equal(below, 0, "no bulwark before the sector-4 gate");
  assert.ok(above >= 1, "bulwark present past the gate (got " + above + ")");
});

test("I40: straight armored cruise (vx=vy=0, vz from spawn)", () => {
  const field = mkField(61); const enemies = mkEnemies(61);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const o = mkBulwark(field, enemies, 4, 0, 100, 61);
  o.x = 4; o.y = 0; o.z = 100;
  const vz0 = o.vz;
  step(field, enemies, ship);
  assert.equal(o.vx, 0, "cruise: vx 0");
  assert.equal(o.vy, 0, "cruise: vy 0");
  assert.equal(o.vz, vz0, "cruise: vz unchanged");
});

test("I40: heavy bolt cadence - tele -> SLOW WIDE led bolt -> rearm -> repeat", () => {
  // A ship tracking at the bulwark's own vz keeps the trailing-arc gap
  // constant (10 u ahead) so both bolts land inside the 9 s window.
  const field = mkField(63); const enemies = mkEnemies(63);
  const ship = mkShip(4, 0, 10, 0, 0, 0);
  const o = mkBulwark(field, enemies, 4, 0, 0, 63); // 10 u BEHIND the ship: inside the fire arc
  o.x = 4; o.y = 0; o.z = 0;
  ship.vz = o.vz; // track: constant gap (deterministic cadence observation)
  let prevLen = 0, fired = 0, sawTele = false, heavyOk = true, rearmOk = true, prevTele = 0;
  for (let i = 1; i <= 540; i++) { // 9 s: bolts at ~3.9 s and ~7.4 s
    ship.x += ship.vx * DT; ship.y += ship.vy * DT; ship.z += ship.vz * DT; // the harness does not auto-advance the ship - a parked ship lets the bulwark pull out of the fire arc and get culled (I40 test fix)
    step(field, enemies, ship);
    if (o.bw.tele > 0) {
      sawTele = true;
      if (prevTele <= 0) assert.ok(Math.abs(o.fireCd - bw.fireEvery) < 1e-9, "fireCd re-arms to fireEvery on the arm frame (frame " + i + ")");
    }
    prevTele = o.bw.tele;
    if (enemies.bullets.length > prevLen) fired += enemies.bullets.length - prevLen; // count each bolt as it APPEARS - a hit bolt is removed, so a max-watermark counter misses the second (I40 test fix)
    prevLen = enemies.bullets.length;
    for (const bl of enemies.bullets) if (bl.r !== bw.boltRadius) heavyOk = false;
  }
  assert.ok(sawTele, "a telegraph pulse precedes the bolts (readable pause)");
  assert.ok(rearmOk, "rearm on every arm frame");
  assert.ok(fired >= 2, "two heavy bolts by 9 s (got " + fired + ")");
  assert.ok(heavyOk, "every bulwark bolt carries the heavy per-bolt radius " + bw.boltRadius);
  assert.ok(bw.boltSpeed < CONFIG.enemies.bullet.speed, "the heavy bolt is SLOW (dodgeable): " + bw.boltSpeed + " < " + CONFIG.enemies.bullet.speed);
});

test("I40: score 150 / threat 1.4 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.bulwark, 150);
  assert.equal(CONFIG.targeting.threat.bulwark, 1.4);
  assert.equal(bw.hp, 10, "the enforcer does not die fast (hp 10 at scale 1)");
  const field = mkField(67); const enemies = mkEnemies(67);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0); // parked
  const o = mkBulwark(field, enemies, 0, 0, 100, 67);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 150);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism of the cruise + heavy-bolt cadence (tracking ship)
  function run() {
    const f = mkField(71); const em = mkEnemies(71);
    f.enemies = em;
    const s = mkShip(4, 0, 10, 0, 0, 0);
    const o2 = mkBulwark(f, em, 4, 0, 0, 71);
    o2.x = 4; o2.y = 0; o2.z = 0;
    s.vz = o2.vz;
    const frames = [];
    for (let i = 1; i <= 540; i++) {
      s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT; // move the tracking ship (same I40 test fix)
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vz.toPrecision(7), o2.bw.tele > 0 ? 1 : 0, o2.fireCd.toPrecision(7),
        em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "540-frame twin runs identical");
});
