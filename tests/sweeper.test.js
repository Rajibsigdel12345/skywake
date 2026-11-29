// I47 Sweeper pins: the arc-triangle FSM (st0 APPROACH (straight, inherited
// vz) -> on gap <= 46: LOCK hoverA + st1 STATION (keep the ring point
// ship + (cos h, sin h * 0.6) * hoverDist 12 with lateral cap hoverSpeed + 2,
// z-band proportional hold center 36 gain 1.5 cap 8, stationT 0.6 s, NO
// fire) -> st2 SWEEP (facing = bearing(sweeper -> ship) - sweepDir * arcSpan
// / 2, slews at 0.9 rad/s; a FAN of EXACTLY 4 bolts every 0.6 s over a 0.4
// rad sub-arc centered on the CURRENT facing - bolts fly LATERALLY
// (cos f, sin f, 0) * 8, vz EXACTLY 0, NO aim/lead; one pass = arcSpan /
// sweepSpeed = 2.327 s) -> st3 REAIM (0.7 s, keep ring, NO fire, re-acquire)
// -> st2 loop; maxAge 45 s self-destruct, exit vz = -(spd + 6)), the
// sector-4 spawn gate, budget wiring, score/threat wiring, kill accounting,
// and 450-frame twin-run determinism.
//
// Ring note (measured): the ring point keeps a FIXED bearing (hoverA locked
// at the st0/st1 handoff) around the moving ship, so the lateral pull stays
// within +/- (hoverSpeed + 2) 6 u/s by construction (proportional 3.0,
// clamped); the z-band pull is bounded by holdCap 8.
//
// Determinism note: a FLEEING ship (vx 40, static position) is a ghost - the
// lateral bolts (vz = 0) fly at the sweeper's z (band 26-46) while the ship
// sits at z = 24, so no bolt can hit (dz >= 2).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const W = CONFIG.enemies.sweeper;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkSweeper(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "sweeper", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I47: budgetFor carries the sweeper chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.sweeper === "number", "sweeper field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.sweeper;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.08, ambush: 0.08 });
});

test("I47: no sweeper below the sector-4 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6600, f1); // target floor((6600+140)/60) = 112: seg 1-111, wins 0-37, sector <= 3: no sweeper
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "sweeper") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(12000, f2); // target floor((12000+140)/60) = 202: seg 114-201, wins 38-67, sector 4 (clamped)
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "sweeper") above++;
  }
  assert.equal(below, 0, "no sweeper before the sector-4 gate");
  assert.ok(above >= 1, "sweeper present past the gate (got " + above + ")");
});

test("I47: approach -> station (ring keep, z-standoff hold, no fire) -> sweep seed", () => {
  const field = mkField(85); const enemies = mkEnemies(85);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const o = mkSweeper(field, enemies, 0, 0, 60, 85);
  assert.equal(o.sw.st, 0, "starts in st0 APPROACH");
  assert.ok(o.vz < 0, "inherited approach vz is negative (" + o.vz.toFixed(2) + ")");
  assert.ok(Math.abs(o.vz) >= W.speed[0] - 1e-6 && Math.abs(o.vz) <= W.speed[1] + 1e-6, "approach speed in band");
  let i = 0;
  while (o.sw.st === 0 && i < 600) { step(field, enemies, ship); i++; }
  assert.equal(o.sw.st, 1, "enters st1 STATION (frame " + i + ")");
  assert.ok(i > 40 && i < 400, "approach took a believable number of frames (" + i + ")");
  assert.equal(o.sw.t, W.stationT, "dwell timer armed at the station handoff");
  assert.equal(o.sw.hoverA, Math.atan2(o.y - ship.y, o.x - ship.x), "hoverA locked to the bearing at the handoff frame");
  let flipErr = null;
  for (let j = 0; j < 80 && o.sw.st === 1; j++) {
    const gap = o.z - ship.z;
    assert.ok(gap >= W.hold.min - 1.5 && gap <= W.hold.max + 1.5, "z standoff in band (frame " + j + ": " + gap.toFixed(2) + ")");
    assert.ok(Math.abs(o.vx) <= W.hoverSpeed + 2 + 1e-9, "lateral x bounded (frame " + j + ": " + o.vx.toFixed(2) + ")");
    assert.ok(Math.abs(o.vy) <= W.hoverSpeed + 2 + 1e-9, "lateral y bounded (frame " + j + ": " + o.vy.toFixed(2) + ")");
    assert.ok(Math.abs(o.vz) <= W.holdCap + 1e-6, "z-band pull bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
    assert.equal(enemies.bullets.length, 0, "no fire while stationed (frame " + j + ")");
    step(field, enemies, ship);
    if (o.sw.st === 2) { // the flip frame: facing was seeded from these exact positions
      flipErr = Math.abs(o.sw.facing - (Math.atan2(ship.y - o.y, ship.x - o.x) - o.sw.sweepDir * W.arcSpan / 2));
    }
  }
  assert.equal(o.sw.st, 2, "the 0.6 s dwell expired into st2 SWEEP");
  assert.ok(flipErr !== null && flipErr < 1e-9, "facing seeded EXACTLY behind the ship bearing (err " + flipErr + ")");
});

test("I47: sweep fan EXACT (batches of exactly 4, lateral bolts at boltSpeed, >= 3 fans per pass)", () => {
  const field = mkField(86); const enemies = mkEnemies(86);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const o = mkSweeper(field, enemies, 0, 0, 60, 86);
  let i = 0;
  while (o.sw.st !== 2 && i < 800) { step(field, enemies, ship); i++; }
  assert.equal(o.sw.st, 2, "reached st2 SWEEP (frame " + i + ")");
  let prevLen = enemies.bullets.length;
  let batches = 0;
  const fansAtPassStart = o.sw.fans;
  for (let j = 1; j <= 200 && o.sw.st !== 3; j++) {
    step(field, enemies, ship);
    const added = enemies.bullets.length - prevLen;
    if (added > 0) {
      assert.equal(added, W.fanBolts, "the fan adds exactly fanBolts bolts (frame " + j + ": +" + added + ")");
      batches++;
      for (const bl of enemies.bullets.slice(prevLen)) {
        assert.ok(Math.abs(Math.hypot(bl.vx, bl.vy) - W.boltSpeed) < 1e-9, "bolt speed is exactly boltSpeed (frame " + j + ": " + Math.hypot(bl.vx, bl.vy).toPrecision(6) + ")");
        assert.equal(bl.vz, 0, "bolt flies LATERALLY (vz = 0, frame " + j + ")");
      }
    }
    prevLen = enemies.bullets.length;
  }
  assert.equal(o.sw.st, 3, "one full sweep pass completed into st3 REAIM");
  const inPassFans = o.sw.fans - fansAtPassStart;
  assert.ok(inPassFans >= 3, "at least 3 fans in one 2.33 s pass (got " + inPassFans + ")");
  assert.ok(inPassFans <= 5, "fan count bounded by the pass length / cadence (got " + inPassFans + ")");
  assert.ok(batches === inPassFans, "one bullet batch per fan");
});

test("I47: sweep -> reaim (no fire) -> sweep (facing re-seeded from the fresh bearing)", () => {
  const field = mkField(87); const enemies = mkEnemies(87);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const o = mkSweeper(field, enemies, 0, 0, 60, 87);
  const seen = new Set();
  let i = 0;
  while (o.sw.st !== 2 && i < 800) { step(field, enemies, ship); seen.add(o.sw.st); i++; }
  let reaimSeen = false, reaimLen = -1, reaimFired = false;
  let reseedErr = null;
  for (let j = 1; j <= 200 && reseedErr === null; j++) {
    seen.add(o.sw.st);
    step(field, enemies, ship);
    seen.add(o.sw.st);
    if (o.sw.st === 3) {
      if (!reaimSeen) { reaimSeen = true; reaimLen = enemies.bullets.length; }
      if (enemies.bullets.length > reaimLen) reaimFired = true; // growth means a new fire (expiry only shrinks)
    } else if (o.sw.st === 2 && reaimSeen) {
      // fresh re-entry into st2 after the reaim: facing was just re-seeded
      reseedErr = Math.abs(o.sw.facing - (Math.atan2(ship.y - o.y, ship.x - o.x) - o.sw.sweepDir * W.arcSpan / 2));
    }
  }
  assert.ok(seen.has(0) && seen.has(1) && seen.has(2) && seen.has(3), "all four states observed (got " + Array.from(seen).join(",") + ")");
  assert.ok(reaimSeen, "entered st3 REAIM");
  assert.ok(!reaimFired, "no fire during st3 REAIM");
  assert.ok(reseedErr !== null, "re-entered st2 after the reaim");
  assert.ok(reseedErr < 1e-9, "facing re-seeded from the fresh bearing at the reaim exit (err " + reseedErr + ")");
});

test("I47: score 225 / threat 1.45 wiring + kill accounting", () => {
  assert.equal(CONFIG.combat.score.sweeper, 225);
  assert.equal(CONFIG.targeting.threat.sweeper, 1.45);
  const field = mkField(88); const enemies = mkEnemies(88);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkSweeper(field, enemies, 0, 0, 100, 88);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 225);
  assert.equal(ev.destroyed[0].kind, "enemy");
});

test("I47: 450-frame twin-run determinism (fleeing ship, off-axis sweeper)", () => {
  function run() {
    const f = mkField(89); const em = mkEnemies(89);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position): the lateral bolts (z band 26-46) can never hit z = 24
    const o2 = em.spawnEnemy(f, "sweeper", 10, 0, 60, new RNG(89), 1); // off-axis: the ring point stays away from the ship
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.sw.st, o2.sw.fans, o2.sw.exit ? 1 : 0, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});
