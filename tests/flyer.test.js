// I20 Flyer pins: the doc-6 "Flyer" archetype - "performs strafing attacks".
// Pins: budget wiring, the sector-2 spawn gate, the pre-strafe straight cruise,
// the hold-band standoff (Warden idiom, corrective sign), strafe speed +
// exactly 3 edge crosses then exit, the parked-ship threat (real hits), the
// readable bolt telegraph (one per band entry, <= 2 bolts in 2 s), the
// measured dodge (fairness: dodging ships always survive), spawn state +
// score/threat wiring, and twin-run determinism with a live flyer.
//
// Pipeline (the main.js order): field.step integrates all items (enemies
// included), THEN enemies.step runs the AI at fresh coordinates. Enemy-bolt
// ship hits (ev.hits / the hp decrement) are accounted at the END of
// enemies.step - use that, never a manual bolt-distance hit check.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const FS = CONFIG.flight.forwardSpeed;
const e = CONFIG.enemies.flyer;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function spawnFlyer(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "flyer", x, y, z, new RNG(seed), 1); }

test("I20: budgetFor carries the flyer chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.flyer === "number", "flyer field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.flyer;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.3, ambush: 0.25 });
});

test("I20: no flyer spawns below the sector-2 gate, some above", () => {
  let below = 0;
  for (const seed of [1, 7, 42, 123, 777]) {
    const field = new AsteroidField(); field.reset(seed);
    const enemies = new EnemySystem(); enemies.reset(seed);
    enemies.materialize(3159, field); // sectors 0-1: no flyers (gate = z 3240+)
    for (const o of field.items) if (o.kind === "enemy" && o.type === "flyer") below++;
    enemies.materialize(3600, field); // +sector 2: flyers from here on
    let above = 0;
    for (const o of field.items) if (o.kind === "enemy" && o.type === "flyer") above++;
    assert.ok(above >= 1, "seed " + seed + " spawns flyers from sector 2: " + above);
  }
  assert.equal(below, 0, "no flyers before z 3240 (gate)");
});

test("I20: entry cruise is a straight, telegraphed approach", () => {
  const field = mkField(3); const enemies = mkEnemies(3);
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const s = spawnFlyer(field, enemies, 0, 0, 100, 3);
  assert.equal(s.vx, 0); assert.equal(s.vy, 0); assert.equal(s.vz, -s.spd);
  assert.ok(s.fly && s.fly.st === 0, "starts in the entry state");
  let f = 0;
  while (f < 900) {
    const stBefore = s.fly.st;
    field.step(DT, ship);
    enemies.step(DT, ship, field); f++;
    // frames that ran wholly as the entry state keep the spawn velocity
    // (the flip frame is excluded: st1 already re-tuned the z velocity)
    if (stBefore === 0 && s.fly.st === 0) {
      assert.ok(Math.abs(s.x) < 1e-9 && Math.abs(s.y) < 1e-9, "no lateral drift pre-strafe @ f" + f);
      assert.ok(Math.abs(s.vz + s.spd) < 1e-9, "constant approach pre-strafe @ f" + f);
    }
    if (s.fly.st === 1) break;
  }
  assert.equal(s.fly.st, 1, "entered the strafe state");
  const gap = s.z - ship.z;
  assert.ok(f >= 180, "cruised before strafing: " + f + " frames");
  assert.ok(gap <= e.hold.max + 1e-6 && gap >= e.hold.min, "strafe begins at the band edge: gap " + gap.toFixed(2));
});

test("I20: the hold keeps the standoff band against a cruising ship", () => {
  const field = mkField(5); const enemies = mkEnemies(5);
  const ship = mkShip(0, 0, 0, 0, 0, FS);
  const s = spawnFlyer(field, enemies, 0, 0, 100, 5);
  let inSt1 = false, n = 0;
  for (let f = 0; f < 600; f++) {
    ship.z += FS * DT;
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    if (s.fly.st !== 1) continue;
    inSt1 = true; n++;
    const gap = s.z - ship.z;
    assert.ok(gap >= e.hold.min - 4 && gap <= e.hold.max + 4, "band held: gap " + gap.toFixed(2) + " @ f" + f);
    assert.ok(Math.abs(s.vz - ship.vz) <= e.holdCap + 1e-9, "capped z-tracking: dv " + (s.vz - ship.vz).toFixed(2) + " @ f" + f);
  }
  assert.ok(inSt1, "reached the strafe state");
  assert.ok(n > 100, "spent real time holding the band: " + n + " frames");
});

test("I20: strafe speed is bounded and the exit comes after exactly 3 edge crosses", () => {
  const field = mkField(7); const enemies = mkEnemies(7);
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const s = spawnFlyer(field, enemies, 0, 0, 100, 7);
  let exitF = -1, cullF = -1;
  for (let f = 0; f < 2000; f++) {
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    if (s.fly.st === 1) {
      const avx = Math.abs(s.vx);
      assert.ok(avx >= e.strafe * e.brake - 1e-9 && avx <= e.strafe + 1e-9, "strafe speed bounded: " + avx.toFixed(2) + " @ f" + f);
    }
    if (s.fly.st === 2 && exitF < 0) exitF = f;
    if (s.fly.st === 2) assert.ok(Math.abs(s.vz + (s.spd + 8)) < 1e-9, "exit velocity @ f" + f);
    if (!field.items.includes(s)) { cullF = f; break; }
  }
  assert.ok(exitF > 0, "exited the band: f" + exitF);
  assert.equal(s.fly.passes, e.passes, "exactly 3 edge crosses: " + s.fly.passes);
  assert.ok(cullF > exitF, "culled behind the ship after the exit: " + cullF + " > " + exitF);
});

test("I20: a straight parked ship is destroyed (the threat is real, measured)", () => {
  const field = mkField(21); const enemies = mkEnemies(21);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  spawnFlyer(field, enemies, 0, 0, 100, 21);
  let totalHits = 0;
  for (let f = 0; f < 1500; f++) {
    field.step(DT, ship);
    totalHits += enemies.step(DT, ship, field).hits;
    if (enemies.over) break;
  }
  assert.equal(totalHits, 3, "all three telegraphed bolts landed: " + totalHits);
  assert.equal(enemies.hp, 0);
  assert.ok(enemies.over, "the parked (worst-case) ship is destroyed");
});

test("I20: the bolt telegraph is readable (one per band entry, <= 2 bolts in 2 s)", () => {
  const field = mkField(21); const enemies = mkEnemies(21);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const s = spawnFlyer(field, enemies, 0, 0, 100, 21);
  let prevN = 0; const fireFrames = [];
  for (let f = 0; f < 1500; f++) {
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    if (enemies.bullets.length > prevN) fireFrames.push(f);
    prevN = enemies.bullets.length;
    if (!field.items.includes(s)) break;
  }
  assert.ok(fireFrames.length >= 1 && fireFrames.length <= 3, "one bolt per band entry (3 passes): " + fireFrames.length);
  let minIv = 1e9;
  for (let i = 1; i < fireFrames.length; i++) minIv = Math.min(minIv, fireFrames[i] - fireFrames[i - 1]);
  if (fireFrames.length > 1) assert.ok(minIv >= 25, "the aim-tele separates shots: " + minIv + " frames");
  let max2s = 0;
  for (let i = 0; i < fireFrames.length; i++) {
    let c = 0;
    for (const ff of fireFrames) if (ff >= fireFrames[i] && ff < fireFrames[i] + 120) c++;
    max2s = Math.max(max2s, c);
  }
  assert.ok(max2s <= 2, "never more than 2 bolts in any 2 s window: " + max2s);
});

test("I20: a dodging ship survives (fairness, measured)", () => {
  // The designed dodge: full-speed lateral oscillation between +-12 (inside
  // the spawn volume) at the 22 u/s max. The aim-brake + 0.5 s telegraph
  // cannot keep up with the ~1.09 s direction flips, so the bolts miss.
  const field = mkField(22); const enemies = mkEnemies(22);
  const ship = mkShip(0, 0, 0, 22, 0, FS);
  spawnFlyer(field, enemies, 0, 0, 100, 22);
  let totalHits = 0, minBoltDist = 1e9;
  for (let f = 0; f < 1200; f++) {
    if (ship.x >= 12) ship.vx = -22; else if (ship.x <= -12) ship.vx = 22;
    ship.x += ship.vx * DT; ship.z += FS * DT;
    field.step(DT, ship);
    totalHits += enemies.step(DT, ship, field).hits;
    for (const b of enemies.bullets) {
      const d = Math.hypot(b.x - ship.x, b.y - ship.y, b.z - ship.z);
      minBoltDist = Math.min(minBoltDist, d);
    }
    if (enemies.over) break;
  }
  assert.ok(!enemies.over, "the dodging ship survives");
  assert.equal(totalHits, 1, "at most one measured graze: " + totalHits);
  assert.equal(enemies.hp, 2);
  const rs = CONFIG.ship.radius + CONFIG.enemies.bullet.radius;
  assert.ok(minBoltDist > rs && minBoltDist < 3, "a near miss, not a wall: " + minBoltDist.toFixed(3));
  // Fairness confidence across seeds: every dodging ship survives.
  for (const seed of [1, 7, 42, 123, 777, 200, 313, 500]) {
    const f2 = mkField(seed); const e2 = mkEnemies(seed);
    const sh = mkShip(0, 0, 0, 22, 0, FS);
    spawnFlyer(f2, e2, 0, 0, 100, seed);
    for (let f = 0; f < 1200; f++) {
      if (sh.x >= 12) sh.vx = -22; else if (sh.x <= -12) sh.vx = 22;
      sh.x += sh.vx * DT; sh.z += FS * DT;
      f2.step(DT, sh);
      e2.step(DT, sh, f2);
      if (e2.over) break;
    }
    assert.ok(!e2.over && e2.hp >= 2, "dodge seed " + seed + " survives: hp " + e2.hp);
  }
});

test("I20: spawn state + score/threat wiring", () => {
  const field = mkField(17); const enemies = mkEnemies(17);
  const s = spawnFlyer(field, enemies, 2, -1, 100, 17);
  assert.equal(s.kind, "enemy"); assert.equal(s.type, "flyer");
  assert.equal(s.radius, e.radius); assert.equal(s.hp, 1);
  assert.ok(Math.abs(s.spd + s.vz) < 1e-9 && s.spd > 0);
  assert.ok(s.spd >= e.speed[0] - 1e-9 && s.spd <= e.speed[1] + 1e-9, "speed in band: " + s.spd);
  assert.equal(CONFIG.combat.score.flyer, 55);
  assert.equal(CONFIG.targeting.threat.flyer, 1.1);
  assert.equal(CONFIG.enemies.flyerSector, 2);
});

test("I20: twin runs with a live flyer are frame-identical", () => {
  const run = () => {
    const field = mkField(23); const enemies = mkEnemies(23);
    const ship = mkShip(0, 0, 0, 22, 0, FS);
    spawnFlyer(field, enemies, 0, 0, 100, 23);
    for (let f = 0; f < 600; f++) {
      if (ship.x >= 12) ship.vx = -22; else if (ship.x <= -12) ship.vx = 22;
      ship.x += ship.vx * DT; ship.z += FS * DT;
      field.step(DT, ship);
      enemies.step(DT, ship, field);
    }
    return {
      items: field.items.map((o) => ({ id: o.id, type: o.type, x: +o.x.toPrecision(7), y: +o.y.toPrecision(7), z: +o.z.toPrecision(7), vx: +o.vx.toPrecision(7), vz: +o.vz.toPrecision(7) })),
      hp: enemies.hp,
      shipX: +ship.x.toPrecision(7), shipZ: +ship.z.toPrecision(7),
    };
  };
  assert.deepEqual(run(), run());
});
