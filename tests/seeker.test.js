// I19 Seeker pins: the doc-6 "Seeker" archetype - a predictive intercept that
// "intercepts the player's flight path". Pins: budget wiring, the sector-2
// spawn gate, the pre-lock straight cruise, the straight-ship hit (threat is
// real), the measured dodge (bound-respecting moving ship survives - fairness),
// the steer cap + speed magnitude (velocity model), spawn state + score/threat
// wiring, and twin-run determinism with a live seeker.
//
// Pipeline (the main.js order): field.step integrates all items (enemies
// included) + ship-ram, THEN enemies.step runs the AI at fresh coordinates.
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

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const e = new EnemySystem(); e.reset(seed); e.nextSeg = 999999; return e; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function spawnSeeker(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "seeker", x, y, z, new RNG(seed), 1); }

test("I19: budgetFor carries the seeker chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.seeker === "number", "seeker field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.seeker;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.35, ambush: 0.4 });
});

test("I19: no seeker spawns below the sector-2 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777]) {
    const field = new AsteroidField(); field.reset(seed);
    const enemies = new EnemySystem(); enemies.reset(seed);
    enemies.materialize(3099, field); // segs 1..52: winIdx 0..17 (sectors 0-1)
    for (const o of field.items) if (o.kind === "enemy" && o.type === "seeker") below++;
    enemies.materialize(3600, field); // +segs 53..61: winIdx 18+ (sector 2)
    for (const o of field.items) if (o.kind === "enemy" && o.type === "seeker") above++;
  }
  assert.equal(below, 0, "no seekers before z 3240 (gate)");
  assert.ok(above >= 1, "seekers spawn from sector 2 on: " + above);
});

test("I19: pre-lock cruise is a straight, telegraphed approach", () => {
  const field = mkField(3); const enemies = mkEnemies(3);
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked: worst case for the telegraph
  const s = spawnSeeker(field, enemies, 0, 0, 150, 3);
  assert.equal(s.vx, 0); assert.equal(s.vy, 0); assert.equal(s.vz, -s.spd);
  let frames = 0;
  for (let f = 0; f < 300 && s.z - ship.z > 121; f++) {
    field.step(DT, ship);
    enemies.step(DT, ship, field); frames++;
    assert.ok(Math.abs(s.x) < 1e-9 && Math.abs(s.y) < 1e-9, "no lateral drift pre-lock @ f" + f);
    assert.ok(Math.abs(s.vz + s.spd) < 1e-9, "constant approach pre-lock @ f" + f);
  }
  assert.ok(frames >= 30, "cruised before locking: " + frames + " frames");
});

test("I19: a straight ship gets hit (the threat is real)", () => {
  const field = mkField(5); const enemies = mkEnemies(5);
  const ship = mkShip(0, 0, 0, 0, 0, FS);
  const s = spawnSeeker(field, enemies, 0, 0, 100, 5);
  let hitF = -1;
  for (let f = 0; f < 600; f++) {
    ship.z += FS * DT;
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    const d = Math.hypot(s.x - ship.x, s.y - ship.y, s.z - ship.z);
    if (d <= s.radius + ship.radius) { hitF = f; break; }
  }
  assert.ok(hitF > 0, "contact measured @ frame " + hitF);
  assert.ok(hitF < 300, "fast closing threat: " + hitF);
});

test("I19: a bound-respecting dodging ship survives (fairness, measured)", () => {
  // The designed dodge: full-speed lateral oscillation between +-12 (inside
  // halfW 14) at the 22 u/s max. The capped steer cannot keep up with the
  // ~1.09 s direction flips, so the intercept must miss.
  const field = mkField(11); const enemies = mkEnemies(11);
  const ship = mkShip(0, 0, 0, 22, 0, FS);
  const s = spawnSeeker(field, enemies, 0, 0, 100, 11);
  let minDist = 1e9, minAt = -1;
  for (let f = 0; f < 400; f++) {
    if (ship.x >= 12) ship.vx = -22; else if (ship.x <= -12) ship.vx = 22;
    ship.x += ship.vx * DT; ship.z += FS * DT;
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    if (Math.abs(s.z - ship.z) < 30) {
      const d = Math.hypot(s.x - ship.x, s.y - ship.y, s.z - ship.z);
      if (d < minDist) { minDist = d; minAt = f; }
    }
    if (s.z < ship.z - 20) break; // passed the ship: intercept over
  }
  assert.ok(minAt > 0, "the seeker passed the ship's z band @ f" + minAt);
  assert.ok(minDist > s.radius + ship.radius + 2, "dodge clearance: " + minDist.toFixed(2));
});

test("I19: the steer cap and speed magnitude hold (velocity model)", () => {
  const field = mkField(13); const enemies = mkEnemies(13);
  const ship = mkShip(0, 0, 0, 0, 0, FS);
  const s = spawnSeeker(field, enemies, 6, 3, 100, 13); // offset: steering engages
  const steer = CONFIG.enemies.seeker.steer;
  let maxDv = 0, maxSpd = 0;
  for (let f = 0; f < 300; f++) {
    const pvx = s.vx, pvy = s.vy, pvz = s.vz;
    ship.z += FS * DT;
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    if (s.dead) break;
    maxDv = Math.max(maxDv, Math.hypot(s.vx - pvx, s.vy - pvy, s.vz - pvz));
    maxSpd = Math.max(maxSpd, Math.hypot(s.vx, s.vy, s.vz));
    if (s.z < ship.z - 20) break;
  }
  assert.ok(maxDv <= steer * DT + 1e-9, "delta-v cap held: " + maxDv);
  assert.ok(maxSpd <= s.spd * (1 + 1e-9), "speed magnitude held: " + maxSpd);
});

test("I19: spawn state + score/threat wiring", () => {
  const field = mkField(17); const enemies = mkEnemies(17);
  const s = spawnSeeker(field, enemies, 2, -1, 100, 17);
  assert.equal(s.kind, "enemy"); assert.equal(s.type, "seeker");
  assert.equal(s.radius, CONFIG.enemies.seeker.radius); assert.equal(s.hp, 1);
  assert.ok(Math.abs(s.spd + s.vz) < 1e-9 && s.spd > 0);
  const e = CONFIG.enemies.seeker;
  assert.ok(s.spd >= e.speed[0] - 1e-9 && s.spd <= e.speed[1] + 1e-9, "speed in band: " + s.spd);
  assert.equal(CONFIG.combat.score.seeker, 45);
  assert.equal(CONFIG.targeting.threat.seeker, 1.2);
  assert.equal(CONFIG.enemies.seekerSector, 2);
});

test("I19: twin runs with a live seeker are frame-identical", () => {
  const run = () => {
    const field = mkField(23); const enemies = mkEnemies(23);
    const ship = mkShip(0, 0, 0, 22, 0, FS);
    const s = spawnSeeker(field, enemies, 0, 0, 100, 23);
    let minDist = 1e9;
    for (let f = 0; f < 360; f++) {
      if (ship.x >= 12) ship.vx = -22; else if (ship.x <= -12) ship.vx = 22;
      ship.x += ship.vx * DT; ship.z += FS * DT;
      field.step(DT, ship);
      enemies.step(DT, ship, field);
      if (Math.abs(s.z - ship.z) < 30) {
        minDist = Math.min(minDist, Math.hypot(s.x - ship.x, s.y - ship.y, s.z - ship.z));
      }
    }
    return {
      minDist: +minDist.toPrecision(8), shipX: +ship.x.toPrecision(7), shipZ: +ship.z.toPrecision(7),
      items: field.items.map((o) => ({ id: o.id, type: o.type, x: +o.x.toPrecision(7), y: +o.y.toPrecision(7), z: +o.z.toPrecision(7), vx: +o.vx.toPrecision(7), vz: +o.vz.toPrecision(7) })),
      hp: enemies.hp,
    };
  };
  assert.deepEqual(run(), run());
});
