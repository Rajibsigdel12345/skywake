// I46 Beacon pins: the signal island FSM (st0 APPROACH (straight, inherited
// vz) -> st1 STATION (planted x/y, z-standoff band hold [26,46] centered 36,
// gain 1.2 / cap 5) -> st2 CHARGE (1.5 s lamp telegraph, o.bc.charge ramps
// 0->1) -> release (rim-spawn escortCount 2 drones tagged beaconEscort at
// z >= ship.z + 6) -> back to st1; after releaseCap 3 releases SPENT (fly
// behind at spd+6, field culls); maxAge 40 s self-destruct), the sector-4
// spawn gate, budget wiring, score/threat wiring, kill accounting, and
// 450-frame twin-run determinism.
//
// Station note (measured, env46.mjs): the beacon enters st1 at gap <= 46 and
// the proportional pull (gain 1.2, cap 5) converges MONOTONICALLY onto the
// band center 36 from above (first-order lag, no overshoot) - the invariant
// is the band [26,46] with a +/-1.5 tolerance and |vz| <= holdCap 5.
//
// Release note (measured): the release frame adds EXACTLY escortCount drones
// (nextSeg pinned to 999999 so nothing else materializes; every item stays
// well ahead of the parked ship so nothing culls). Escorts are plain drones
// (vx=vy=0 in the drone branch - they never steer laterally), so an off-axis
// beacon (x = 10, escort x in [3,17]) can never ram a ship parked at x = 0
// (combined radius 2.4 < 3).
//
// Determinism note: a FLEEING ship (vx 40, static position) is a ghost for
// the drone lead-aim (the same trick as the wasp twin run): the committed
// line aims at ship.x + ship.vx*t (far +x) while the ship sits still at x = 0.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const W = CONFIG.enemies.beacon;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkBeacon(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "beacon", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I46: budgetFor carries the beacon chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.beacon === "number", "beacon field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.beacon;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.10, ambush: 0.10 });
});

test("I46: no beacon below the sector-4 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6600, f1); // target floor((6600+140)/60) = 112: seg 1-111, wins 0-37, sector <= 3: no beacon
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "beacon") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(12000, f2); // target floor((12000+140)/60) = 202: seg 114-201, wins 38-67, sector 4 (clamped)
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "beacon") above++;
  }
  assert.equal(below, 0, "no beacon before the sector-4 gate");
  assert.ok(above >= 1, "beacon present past the gate (got " + above + ")");
});

test("I46: approach -> station (z-standoff hold, planted, no bullets) -> charge ramp", () => {
  const field = mkField(75); const enemies = mkEnemies(75);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const o = mkBeacon(field, enemies, 0, 0, 60, 75);
  assert.equal(o.bc.st, 0, "starts in st0 APPROACH");
  assert.ok(o.vz < 0, "inherited approach vz is negative (" + o.vz.toFixed(2) + ")");
  assert.ok(Math.abs(o.vz) <= W.speed[1] + 1e-6, "approach speed in band");
  let i = 0;
  while (o.bc.st === 0 && i < 600) { step(field, enemies, ship); i++; }
  assert.equal(o.bc.st, 1, "enters st1 STATION (frame " + i + ")");
  assert.ok(i > 100 && i < 400, "approach took a believable number of frames (" + i + ")");
  assert.equal(o.bc.t, W.idleTime, "dwell timer armed at the station handoff");
  for (let j = 0; j < 40; j++) {
    assert.equal(o.bc.st, 1, "still stationed at frame " + j);
    const gap = o.z - ship.z;
    assert.ok(gap >= W.hold.min - 1.5 && gap <= W.hold.max + 1.5, "z standoff in band (frame " + j + ": " + gap.toFixed(2) + ")");
    assert.equal(o.vx, 0, "planted x (frame " + j + ")");
    assert.equal(o.vy, 0, "planted y (frame " + j + ")");
    assert.ok(Math.abs(o.vz) <= W.holdCap + 1e-6, "z-band pull bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
    assert.equal(enemies.bullets.length, 0, "the beacon fires no bullets (frame " + j + ")");
    step(field, enemies, ship);
  }
  let k = 0;
  while (o.bc.st === 1 && k < 120) { step(field, enemies, ship); k++; }
  assert.equal(o.bc.st, 2, "station dwell times out into st2 CHARGE (frame " + k + " after the window)");
  assert.equal(o.bc.charge, 0, "charge starts at 0");
  let first = null, last = 0, mono = true;
  for (let j = 0; j < 89 && o.bc.st === 2; j++) {
    const c = o.bc.charge;
    if (first === null) first = c;
    if (c < last - 1e-12) mono = false;
    last = c;
    const gap = o.z - ship.z;
    assert.ok(gap >= W.hold.min - 1.5 && gap <= W.hold.max + 1.5, "still stationed while charging (frame " + j + ": " + gap.toFixed(2) + ")");
    step(field, enemies, ship);
  }
  assert.ok(first >= 0 && first < 0.05, "charge ramp starts near 0 (" + first + ")");
  assert.ok(mono, "charge is monotonically non-decreasing");
  assert.ok(last > 0.9, "charge ramp reaches ~1 by the end of the telegraph (" + last + ")");
  assert.equal(o.bc.st, 2, "still charging after 89 frames (the 90th releases)");
  assert.equal(o.bc.releases, 0, "no release before the telegraph ends");
});

test("I46: release rim-spawns exactly escortCount drones ahead of the ship, then returns to station", () => {
  const field = mkField(76); const enemies = mkEnemies(76);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const o = mkBeacon(field, enemies, 0, 0, 60, 76);
  let i = 0;
  while (o.bc.releases < 1 && i < 500) {
    const before = field.items.length;
    step(field, enemies, ship);
    if (o.bc.releases === 1) {
      assert.equal(field.items.length, before + W.escortCount, "exactly escortCount new items on the release frame");
      const added = field.items.filter((x) => x.beaconEscort);
      assert.equal(added.length, W.escortCount, "exactly escortCount escorts released");
      for (const e of added) {
        assert.equal(e.type, "drone", "escort is a drone");
        assert.equal(e.beaconEscort, true, "escort tagged");
        assert.equal(e.radius, W.escortRadius, "escort radius in drone band");
        assert.equal(e.hp, W.escortHp, "escort hp in drone band");
        assert.ok(e.vz < 0, "escort approaches");
        assert.ok(Math.abs(e.vz) <= W.escortSpeed[1] + 1e-6, "escort speed in band (" + e.vz.toFixed(2) + ")");
        assert.ok(e.z >= ship.z + W.escortMinGap - 1e-9, "escort spawns ahead of the ship (z " + e.z.toFixed(1) + ")");
        assert.ok(Math.abs(e.x - o.x) <= W.escortSpread + 2 + 1e-9, "escort x within the rim (" + e.x.toFixed(1) + ")");
        assert.ok(Math.abs(e.y - o.y) <= W.escortSpread + 1e-9, "escort y within the rim (" + e.y.toFixed(1) + ")");
      }
      assert.equal(o.bc.st, 1, "back in st1 STATION after the release");
      assert.equal(o.bc.t, W.idleTime, "re-dwelling for the next charge");
      break;
    }
    i++;
  }
  assert.ok(i < 500, "released (frame " + i + ")");
});

test("I46: spent after releaseCap releases (fly away, all states observed)", () => {
  const field = mkField(77); const enemies = mkEnemies(77);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const o = mkBeacon(field, enemies, 0, 0, 60, 77);
  const seen = new Set();
  for (let i = 1; i <= 800; i++) { step(field, enemies, ship); seen.add(o.bc.st); }
  assert.equal(o.bc.releases, W.releaseCap, "released exactly releaseCap times");
  assert.equal(o.bc.exit, true, "spent (exit flag)");
  assert.ok(seen.has(0), "observed st0 APPROACH");
  assert.ok(seen.has(1), "observed st1 STATION");
  assert.ok(seen.has(2), "observed st2 CHARGE");
  assert.ok(Math.abs(o.vz - (-(o.spd + 6))) < 1e-9, "exit speed is exactly -(spd+6) (" + o.vz.toFixed(2) + ")");
});

test("I46: score 750 / threat 1.6 wiring + kill accounting", () => {
  assert.equal(CONFIG.combat.score.beacon, 750);
  assert.equal(CONFIG.targeting.threat.beacon, 1.6);
  const field = mkField(78); const enemies = mkEnemies(78);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkBeacon(field, enemies, 0, 0, 100, 78);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 750);
  assert.equal(ev.destroyed[0].kind, "enemy");
});

test("I46: 450-frame twin-run determinism (fleeing ship, off-axis beacon, no ram side effects)", () => {
  function run() {
    const f = mkField(79); const em = mkEnemies(79);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position): the drone lead misses, no ram
    const o2 = em.spawnEnemy(f, "beacon", 10, 0, 60, new RNG(79), 1); // off-axis: escort x in [3,17] can never reach x = 0
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      let esc = 0;
      for (const x of f.items) if (!x.dead && x.beaconEscort) esc++;
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.bc.st, o2.bc.releases, o2.bc.exit ? 1 : 0, esc, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});
