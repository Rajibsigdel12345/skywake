// I48 Aegis pins: the shield-escort FSM (st0 ORBIT (ring at orbitR around the
// living escort, escort z, facing slewed at yawRate to face THROUGH the
// escort; escort gone -> st2) -> st1 STUN (1.8 s frozen, entered by 8 shield
// negations + exactly ONE lead-aimed bolt at 5.0 u/s r 0.3) -> st2 FLEE
// (4.0 u/s away from the escort + -10 u/s receding, 4.0 s -> dead);
// maxAge 45 s, maxConcurrent 1), the sector-4 spawn gate, budget wiring,
// the negation geometry (far side dd >= 0.95*cd + within cos(arcHalf)),
// score/threat wiring, kill accounting, and 450-frame twin-run determinism.
//
// Determinism note: a FLEEING ship (vx 40, static position) is a ghost - the
// escort drone (z 150) is out of its 95 u fire range so nothing fires.
//
// Escort note: crafted drones are parked (vz = 0) OUTSIDE the 95 u drone
// fire range so the aegis never shares bullets with its escort in a test.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const A = CONFIG.enemies.aegis;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function step(field, enemies, ship) { field.step(DT, ship); return enemies.step(DT, ship, field); }

test("I48: budgetFor carries the aegis chance per template + the sector gate is 4", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.aegis === "number", "aegis field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.aegis;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.06, ambush: 0.06 });
  assert.equal(CONFIG.enemies.aegisSector, 4, "aegis debuts in sector 4");
});

test("I48: no aegis below the sector-4 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6600, f1); // target floor((6600+140)/60) = 112: seg 1-111, wins 0-37, sector <= 3: no aegis
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "aegis") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(12000, f2); // target floor((12000+140)/60) = 202: seg 114-201, wins 38-67, sector 4 (clamped)
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "aegis") above++;
  }
  assert.equal(below, 0, "no aegis before the sector-4 gate");
  assert.ok(above >= 1, "aegis present past the gate (got " + above + ")");
});

test("I48: no escort -> no aegis (nextId untouched, field untouched); maxConcurrent cap BEFORE draws", () => {
  const field = mkField(90); const enemies = mkEnemies(90);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  enemies.lastShip = ship;
  const idBefore = enemies.nextId;
  const before = JSON.stringify(field.items);
  assert.equal(enemies.spawnAegis(field, new RNG(85), 1), null, "empty field: no escort, no aegis");
  assert.equal(enemies.nextId, idBefore, "no per-id RNG draw on a no-op spawn");
  assert.equal(JSON.stringify(field.items), before, "field untouched");
  const esc = enemies.spawnEnemy(field, "drone", 0, 0, 120, new RNG(85), 1);
  esc.vz = 0; // parked: z 120 > drone range 95 -> never fires
  const o1 = enemies.spawnAegis(field, new RNG(85), 1);
  assert.ok(o1, "first aegis spawns around its escort");
  assert.equal(o1.ae.escortId, esc.id, "escorting the spawned drone");
  const idAfter1 = enemies.nextId;
  assert.equal(enemies.spawnAegis(field, new RNG(85), 1), null, "second aegis refused (maxConcurrent 1)");
  assert.equal(enemies.nextId, idAfter1, "cap check happens BEFORE any per-id draws");
});

test("I48: orbit band (ring radius EXACT, escort z, no fire while orbiting)", () => {
  const field = mkField(91); const enemies = mkEnemies(91);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked at origin
  const esc = enemies.spawnEnemy(field, "drone", 0, 0, 120, new RNG(85), 1);
  esc.vz = 0; // parked: z 120 > drone range 95 -> never fires
  enemies.lastShip = ship;
  const o = enemies.spawnAegis(field, new RNG(85), 1);
  assert.ok(o, "aegis spawns around the escort");
  assert.equal(o.ae.st, 0, "starts in st0 ORBIT");
  assert.ok(o.ae.orbitR >= A.orbitMin - 1e-9 && o.ae.orbitR <= A.orbitMax + 1e-9, "orbitR in band");
  for (let j = 0; j < 30; j++) {
    step(field, enemies, ship);
    const d = Math.hypot(o.x - esc.x, o.y - esc.y, o.z - esc.z);
    assert.ok(Math.abs(d - o.ae.orbitR) < 0.01, "on the orbit ring (frame " + j + ": " + d.toPrecision(6) + " vs " + o.ae.orbitR.toPrecision(6) + ")");
    assert.equal(o.z, esc.z, "shares the escort z (frame " + j + ")");
    assert.equal(enemies.bullets.length, 0, "no fire while orbiting (frame " + j + ")");
    assert.equal(o.ae.st, 0, "still st0 ORBIT (frame " + j + ")");
  }
});

test("I48: negation geometry (far side + within the arc only)", () => {
  const field = mkField(92); const enemies = mkEnemies(92);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const esc = enemies.spawnEnemy(field, "drone", 0, 0, 50, new RNG(85), 1);
  esc.vz = 0; esc.vx = 0; esc.vy = 0;
  const o = enemies.spawnEnemy(field, "aegis", -3, 0, 50, new RNG(85), 1);
  o.x = -3; o.y = 0; o.z = 50; // crafted: pin the exact geometry (safePos may have nudged)
  o.ae.escortId = esc.id;
  o.ae.orbitR = 3;
  assert.equal(o.ae.st, 0, "st0 by default");
  assert.equal(enemies.tryAegisNegate({ x: 1.5, y: 0, z: 50 }, field, ship), true, "far-side on-axis bullet negated");
  assert.equal(enemies.tryAegisNegate({ x: -1.5, y: 0, z: 50 }, field, ship), false, "near-side bullet passes (dd 1.5 < 0.95*cd 2.85)");
  assert.equal(enemies.tryAegisNegate({ x: 0.5, y: 8, z: 50 }, field, ship), false, "off-axis bullet outside the arc passes");
  assert.equal(o.ae.negations, 1, "only the negated bullet counted");
});

test("I48: 8 negations -> STUN (frozen + EXACTLY one lead-aimed bolt) -> expiry resets", () => {
  const field = mkField(93); const enemies = mkEnemies(93);
  const ship = mkShip(0, 0, 0, 10, 0, 0); // moving: the stun bolt lead-aims
  const esc = enemies.spawnEnemy(field, "drone", 0, 0, 120, new RNG(85), 1);
  esc.vz = 0; esc.vx = 0; esc.vy = 0;
  const o = enemies.spawnEnemy(field, "aegis", -3, 0, 120, new RNG(85), 1);
  o.x = -3; o.y = 0; o.z = 120; o.vx = 0; o.vy = 0; o.vz = 0; // crafted + parked
  o.ae.escortId = esc.id;
  const bl = { x: 1.5, y: 0, z: 120 };
  for (let i = 1; i < 8; i++) assert.equal(enemies.tryAegisNegate(bl, field, ship), true, "negation " + i);
  assert.equal(enemies.tryAegisNegate(bl, field, ship), true, "negation 8");
  assert.equal(o.ae.st, 1, "stunned");
  assert.equal(o.ae.t, A.stunDur, "stun timer armed");
  assert.equal(enemies.bullets.length, 1, "EXACTLY one stun bolt");
  const bolt = enemies.bullets[0];
  assert.ok(Math.abs(Math.hypot(bolt.vx, bolt.vy, bolt.vz) - A.stunBoltSpeed) < 1e-6, "bolt speed is exactly stunBoltSpeed");
  assert.equal(bolt.r, A.stunBoltRadius, "bolt radius is stunBoltRadius");
  const x0 = o.x, y0 = o.y, z0 = o.z;
  let i = 0;
  while (o.ae.st === 1 && i < 200) { step(field, enemies, ship); i++; }
  assert.ok(i >= 100 && i <= 130, "stun lasted ~stunDur (frames " + i + " vs " + Math.round(A.stunDur / DT) + ")");
  assert.ok(Math.hypot(o.x - x0, o.y - y0, o.z - z0) < 0.1, "frozen while stunned (drift " + Math.hypot(o.x - x0, o.y - y0, o.z - z0).toPrecision(4) + ")");
  assert.equal(o.ae.st, 0, "back to st0 on expiry");
  assert.equal(o.ae.negations, 0, "negation counter reset");
});

test("I48: escort gone -> FLEE (receding + lateral, fleeDur -> dead, no ship hits)", () => {
  const field = mkField(94); const enemies = mkEnemies(94);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const esc = enemies.spawnEnemy(field, "drone", 0, 0, 120, new RNG(85), 1);
  esc.vz = 0; esc.vx = 0; esc.vy = 0;
  enemies.lastShip = ship;
  const o = enemies.spawnAegis(field, new RNG(85), 1);
  assert.ok(o, "aegis spawns");
  step(field, enemies, ship);
  assert.equal(o.ae.st, 0, "orbiting first");
  esc.dead = true;
  step(field, enemies, ship);
  assert.equal(o.ae.st, 2, "escort gone -> st2 FLEE");
  const z0 = o.z;
  let i = 0;
  let anyHit = false;
  while (!o.dead && i < 400) { const ev = step(field, enemies, ship); if (ev.hits) anyHit = true; i++; }
  assert.ok(o.dead, "dead after fleeDur");
  assert.ok(i >= Math.floor(A.fleeDur / DT) - 2 && i <= Math.ceil(A.fleeDur / DT) + 2, "fled for ~fleeDur (frames " + i + " vs " + Math.round(A.fleeDur / DT) + ")");
  assert.ok(z0 - o.z >= 30, "receded (fvz = -(fleeSpeed + 6) for " + i + " frames: " + (z0 - o.z).toFixed(1) + ")");
  assert.ok(!anyHit, "no ship hits during the flee");
});

test("I48: score 350 / threat 1.35 + kill accounting + 450-frame twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.aegis, 350);
  assert.equal(CONFIG.targeting.threat.aegis, 1.35);
  const field = mkField(95); const enemies = mkEnemies(95);
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = enemies.spawnEnemy(field, "aegis", 0, 0, 100, new RNG(85), 1);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 350);
  assert.equal(ev.destroyed[0].kind, "enemy");
  function run() {
    const f = mkField(96); const em = mkEnemies(96);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x (static position) ghost
    const esc = em.spawnEnemy(f, "drone", 10, 0, 150, new RNG(96), 1);
    esc.vz = 0; // parked: dz 150-24 = 126 > drone range 95 -> never fires, never culled
    em.lastShip = s;
    const o2 = em.spawnAegis(f, new RNG(96), 1);
    assert.ok(o2, "determinism run: aegis spawned");
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.ae.st, o2.ae.negations, o2.dead ? 1 : 0, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});
