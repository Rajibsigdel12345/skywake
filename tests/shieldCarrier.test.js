// I28 Shield Carrier pins: the doc-6 "Shield Carrier" archetype (new enemy #3) -
// a tanky convoy escort whose shield generator redirects damage from nearby
// enemies onto itself. Pins: budget wiring, the sector-4 spawn gate, the
// shield absorption contract (full redirect inside radius, offline on break,
// no self-shield, no absorption outside radius), the escort orbit band control
// (pull in / push out / hold / cruise), score/threat wiring, and twin-run
// determinism of the escort + shield-pressure sequence.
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
const FS = CONFIG.flight.forwardSpeed;
const car = CONFIG.enemies.carrier;
const SH = car.shield;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkCarrier(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "carrier", x, y, z, new RNG(seed), 1); }
function mkDrone(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "drone", x, y, z, new RNG(seed), 1); }
function ev0() { return { destroyed: [], hits: 0, missiles: 0 }; }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I28: budgetFor carries the carrier chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.carrier === "number", "carrier field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.carrier;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.3, ambush: 0.25 });
});

test("I28: no carrier below the sector-4 gate, some above", () => {
  // Each window gets a FRESH field: one long from-seg-1 run fills world.hardCap
  // (96 items) and spawnEnemy silently returns null - with the I40 phantom/bulwark
  // draws in-tree the old single-field above-window reached the cap before seg 114
  // and every carrier spawn was dropped (I40 test fix, same shape as bulwark/phantom).
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(6700, f1); // winIdx <= 37 (sector <= 3): no carrier
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "carrier") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(7000, f2); // win 38-39 (sector 4), fresh window: no cap pressure
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "carrier") above++;
  }
  assert.equal(below, 0, "no carrier before the sector-4 gate");
  assert.ok(above >= 1, "carrier present past the gate (got " + above + ")");
});

test("I28: the shield absorbs a hit inside radius (victim untouched)", () => {
  const field = mkField(11); const enemies = mkEnemies(11);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked
  const c1 = mkCarrier(field, enemies, 0, 0, 100, 11);
  const d = mkDrone(field, enemies, 3, 0, 100, 12);
  c1.x = 0; c1.y = 0; c1.z = 100;
  d.x = 3; d.y = 0; d.z = 100;
  const sh0 = c1.shield.hp;
  const hp0 = d.hp;
  const ev = ev0();
  field.damage(d, 2, ev, ship);
  assert.equal(d.hp, hp0, "victim takes nothing while the shield is up");
  assert.equal(c1.shield.hp, sh0 - 2, "the shield eats the full hit");
  assert.equal(ev.destroyed.length, 0, "no kill from an absorbed hit");
});

test("I28: shield break at 0 - after, the victim takes the damage", () => {
  const field = mkField(13); const enemies = mkEnemies(13);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const c1 = mkCarrier(field, enemies, 0, 0, 100, 13);
  const d = mkDrone(field, enemies, 2, 0, 100, 14);
  c1.x = 0; c1.y = 0; c1.z = 100;
  d.x = 2; d.y = 0; d.z = 100;
  const ev = ev0();
  c1.shield.hp = 1; // one hit left
  const hp0 = d.hp;
  field.damage(d, 3, ev, ship); // the breaking hit still redirects
  assert.equal(d.hp, hp0, "the breaking hit still redirects to the shield");
  assert.ok(c1.shield.hp <= 0, "shield offline after the breaking hit");
  const ev2 = ev0();
  const hp1 = d.hp;
  field.damage(d, 1, ev2, ship);
  assert.equal(d.hp, hp1 - 1, "offline shield: the victim takes the hit");
  assert.ok(!d.dead, "the drone survives the 1-damage hit");
});

test("I28: no absorption outside radius; no self-shield", () => {
  const field = mkField(17); const enemies = mkEnemies(17);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const c1 = mkCarrier(field, enemies, 0, 0, 100, 17);
  const d = mkDrone(field, enemies, 15, 0, 100, 18);
  c1.x = 0; c1.y = 0; c1.z = 100;
  d.x = 15; d.y = 0; d.z = 100;
  const sh0 = c1.shield.hp;
  const hp0 = d.hp;
  field.damage(d, 1, ev0(), ship);
  assert.equal(d.hp, hp0 - 1, "outside the shield radius the victim takes the hit");
  assert.equal(c1.shield.hp, sh0, "the shield stays untouched");
  const chp0 = c1.hp;
  field.damage(c1, 2, ev0(), ship);
  assert.equal(c1.hp, chp0 - 2, "damaging the carrier hits the carrier");
  assert.equal(c1.shield.hp, sh0, "no self-shield");
});

test("I28: escort orbit - pull in / push out / hold / cruise", () => {
  const L = car.link;
  // (a) too far (dl 10 > 1.4*orbit): pull in toward the target
  {
    const field = mkField(21); const enemies = mkEnemies(21);
    const ship = mkShip(0, 0, 0, 0, 0, 0);
    const t = mkDrone(field, enemies, 10, 0, 100, 22);
    const c1 = mkCarrier(field, enemies, 0, 0, 100, 23);
    c1.x = 0; c1.y = 0; c1.z = 100;
    t.x = 10; t.y = 0; t.z = 100;
    step(field, enemies, ship);
    assert.ok(c1.vx > 0, "pull-in: vx toward the target (" + c1.vx + ")");
  }
  // (b) too close (dl 2 < 0.6*orbit): push out away from the target
  {
    const field = mkField(25); const enemies = mkEnemies(25);
    const ship = mkShip(0, 0, 0, 0, 0, 0);
    const t = mkDrone(field, enemies, 2, 0, 100, 26);
    const c1 = mkCarrier(field, enemies, 0, 0, 100, 27);
    c1.x = 0; c1.y = 0; c1.z = 100;
    t.x = 2; t.y = 0; t.z = 100;
    step(field, enemies, ship);
    assert.ok(c1.vx < 0, "push-out: vx away from the target (" + c1.vx + ")");
  }
  // (c) in the band (dl == orbit): hold (no lateral velocity)
  {
    const field = mkField(29); const enemies = mkEnemies(29);
    const ship = mkShip(0, 0, 0, 0, 0, 0);
    const t = mkDrone(field, enemies, L.orbit, 0, 100, 30);
    const c1 = mkCarrier(field, enemies, 0, 0, 100, 31);
    c1.x = 0; c1.y = 0; c1.z = 100;
    t.x = L.orbit; t.y = 0; t.z = 100;
    step(field, enemies, ship);
    assert.equal(c1.vx, 0, "in-band: hold (x)");
    assert.equal(c1.vy, 0, "in-band: hold (y)");
  }
  // (d) no target in range: straight cruise (vx=vy=0, vz from spawn)
  {
    const field = mkField(33); const enemies = mkEnemies(33);
    const ship = mkShip(0, 0, 0, 0, 0, 0);
    const c1 = mkCarrier(field, enemies, 0, 0, 100, 34);
    const vz0 = c1.vz;
    step(field, enemies, ship);
    assert.equal(c1.vx, 0, "cruise: vx 0");
    assert.equal(c1.vy, 0, "cruise: vy 0");
    assert.equal(c1.vz, vz0, "cruise: vz unchanged");
  }
});

test("I28: score 120 / threat 1.2 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.carrier, 120);
  assert.equal(CONFIG.targeting.threat.carrier, 1.2);
  const field = mkField(39); const enemies = mkEnemies(39);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0); // parked
  const o = mkCarrier(field, enemies, 0, 0, 100, 39);
  const ev = ev0();
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 120);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism of the escort + shield-pressure sequence
  function run() {
    const f = mkField(53); const em = mkEnemies(53);
    f.enemies = em;
    const s = mkShip(85, 0, 0, 0, 0, 0); // parked
    const c1 = mkCarrier(f, em, 0, 0, 120, 53);
    const d = mkDrone(f, em, 6, 0, 120, 54);
    c1.x = 0; c1.y = 0; c1.z = 120;
    d.x = 6; d.y = 0; d.z = 120;
    const frames = [];
    for (let i = 1; i <= 300; i++) {
      if (i % 10 === 0) f.damage(d, 1, ev0(), s); // periodic shield pressure
      step(f, em, s);
      frames.push([
        c1.x.toPrecision(7), c1.y.toPrecision(7), c1.z.toPrecision(7),
        c1.vz.toPrecision(7), c1.shield.hp,
        d.x.toPrecision(7), d.y.toPrecision(7), d.z.toPrecision(7),
        d.dead ? "D" : d.hp,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "300-frame twin runs identical");
});
