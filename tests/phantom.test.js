// I40 Phantom pins: the cloak/ambush FSM (st0 CLOAKED -> st1 DECKLOAK ->
// st2 STRIKE (exactly one led bolt) -> st3 GONE, re-cloaked, never fires
// again), cloak -> targeting exclusion, the sector-3 spawn gate, budget
// wiring, score/threat wiring, and twin-run determinism of the whole
// cloak -> flash -> strike -> escape sequence.
//
// Test harness note: safePos nudges a fresh spawn any field entity within
// minU (14) of, so paired-geometry tests pin the exact positions AFTER
// spawning (deterministic setup, no RNG dependence on obstacle layout).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { Targeting } from "../src/core/targeting.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const ph = CONFIG.enemies.phantom;
const CL = ph.cloak;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkPhantom(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "phantom", x, y, z, new RNG(seed), 1); }
function mkDrone(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "drone", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }
function candIds(t, ship, field) { return t.candidates(ship, field).map((c) => c.o.id); }

test("I40: budgetFor carries the phantom chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.phantom === "number", "phantom field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.phantom;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.25, ambush: 0.3 });
});

test("I40: no phantom below the sector-3 gate, some above", () => {
  // Each window gets a FRESH field: one long from-seg-1 run fills world.hardCap
  // (96 items) and spawnEnemy silently returns null - the old single-field window
  // could count spawns that were dropped before they could exist (I40 test fix).
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no phantom
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "phantom") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 84; // win 28 (the sector-3 gate) starts at seg 84
    e2.materialize(5600, f2); // win 28-31, all sector 3: phantom from here
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "phantom") above++;
  }
  assert.equal(below, 0, "no phantom before the sector-3 gate");
  assert.ok(above >= 1, "phantom present past the gate (got " + above + ")");
});

test("I40: a cloaked phantom is not a targeting candidate (control drone is)", () => {
  const field = mkField(41); const enemies = mkEnemies(41);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const o = mkPhantom(field, enemies, 6, 0, 80, 41);
  const d = mkDrone(field, enemies, 8, 0, 80, 42);
  o.x = 6; o.y = 0; o.z = 80;
  d.x = 8; d.y = 0; d.z = 80;
  const t = new Targeting();
  const ids = candIds(t, ship, field);
  assert.ok(o.cloaked, "spawns cloaked (st0)");
  assert.ok(!ids.includes(o.id), "cloaked phantom invisible to the guns");
  assert.ok(ids.includes(d.id), "control drone at the same spot IS a candidate (position, not cloak, is not the cause)");
});

test("I40: cloak FSM - decloak flash -> targetable -> ONE led bolt -> gone, re-cloaked, never fires again", () => {
  const field = mkField(43); const enemies = mkEnemies(43);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const o = mkPhantom(field, enemies, 6, 0, 80, 43);
  o.x = 6; o.y = 0; o.z = 80;
  const t = new Targeting();
  assert.equal(o.ph.st, 0, "starts in st0 CLOAKED");
  // (a) approach cloaked until the gap <= decloakGap
  let i = 0;
  while (o.ph.st === 0 && i < 400) { step(field, enemies, ship); i++; }
  assert.ok(o.ph.st >= 1, "decloaks (frame " + i + ")");
  assert.ok(o.z - ship.z <= CL.decloakGap + 1, "decloak fires at the frozen gap (" + o.z.toFixed(1) + ")");
  // (b) first frame of st1: visible AND targetable
  assert.equal(o.ph.st, 1, "st1 DECKLOAK");
  assert.ok(!o.cloaked, "cloak down from the first frame of st1");
  assert.ok(candIds(t, ship, field).includes(o.id), "targetable from the first frame of st1");
  assert.ok(o.ph.teleT > 0 && o.ph.teleT <= CL.teleFlash, "the decloak flash timer runs (teleFlash s)");
  // (c) st2 aim-tele, then exactly one bolt + the escape burn
  let vzBefore = o.vz;
  i = 0;
  while (!o.ph.fired && i < 400) {
    if (o.ph.st === 2) vzBefore = o.vz;
    step(field, enemies, ship); i++;
  }
  assert.ok(o.ph.fired, "fires (frame " + i + ")");
  assert.equal(o.ph.st, 3, "st3 GONE on the fire frame");
  assert.equal(enemies.bullets.length, 1, "exactly one bolt, ever");
  assert.ok(o.cloaked, "re-cloaked on the fire frame");
  assert.equal(o.vz, vzBefore - CL.escape, "the escape burn (vz -= escape) applies");
  // (d) it never fires again (the one bolt flies to the parked ship and is
  // removed on impact - so count the total bolts that ever existed, not the live count)
  let totalBolts = enemies.bullets.length;
  for (let j = 0; j < 600; j++) {
    step(field, enemies, ship);
    if (enemies.bullets.length > totalBolts) totalBolts = enemies.bullets.length;
  }
  assert.equal(totalBolts, 1, "no second bolt after 10 more seconds");
});

test("I40: score 80 / threat 1.1 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.phantom, 80);
  assert.equal(CONFIG.targeting.threat.phantom, 1.1);
  const field = mkField(47); const enemies = mkEnemies(47);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0); // parked
  const o = mkPhantom(field, enemies, 0, 0, 100, 47);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 80);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism of the full cloak -> flash -> strike -> escape sequence
  function run() {
    const f = mkField(53); const em = mkEnemies(53);
    f.enemies = em;
    const s = mkShip(0, 0, 0, 0, 0, 0);
    const o2 = mkPhantom(f, em, 6, 0, 80, 53);
    o2.x = 6; o2.y = 0; o2.z = 80;
    const frames = [];
    for (let i = 1; i <= 300; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vz.toPrecision(7), o2.ph.st, o2.cloaked ? 1 : 0, o2.ph.fired ? 1 : 0,
        em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "300-frame twin runs identical");
});
