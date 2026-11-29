// I44 Hauler pins: the slow armored ore-truck FSM (st0 APPROACH -> st1 PLOD (MID z
// standoff band + slow closed-form lateral plod around the spawn anchor, NO orbit)
// -> st2 ARM (planted, sponson-bay tele) -> st3 UNLOAD (ONE UNAIMED cargo bolt
// straight down the corridor at exactly cargoSpeed - the only non-aimed
// projectile in the fleet), maxDrops 4 then exit), the sector-3 spawn gate,
// budget wiring, score/threat wiring, kill accounting, and 450-frame twin-run
// determinism.
//
// Unaimed-cargo note (measured): the cargo has vx=vy=0 and falls straight -z
// through the plod lane (x in [x0-4.5, x0+4.5]). A ship parked at x=0 does NOT
// structurally miss it (the plod is centered at the spawn x), so the
// arm/unload, maxDrops and determinism tests offset the ship to x=14 - a
// position offset, not a velocity one (step() only reads ship.x/y/z for the
// collision; the unaimed cargo ignores the velocity field entirely).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const S = CONFIG.enemies.hauler;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkHauler(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "hauler", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I44: budgetFor carries the hauler chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.hauler === "number", "hauler field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.hauler;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.1, ambush: 0.12 });
});

test("I44: no hauler below the sector-3 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no hauler
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "hauler") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 84; // win 28 (the sector-3 gate) starts at seg 84
    e2.materialize(7300, f2); // target floor((7300+140)/60) = 124: seg 84-123, wins 28-41, sector 3-4
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "hauler") above++;
  }
  assert.equal(below, 0, "no hauler before the sector-3 gate");
  assert.ok(above >= 1, "hauler present past the gate (got " + above + ")");
});

test("I44: approach -> plod (MID z standoff band + bounded plod, no ram)", () => {
  const field = mkField(69); const enemies = mkEnemies(69);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked; hauler plods at +-4.5 around x=0, z~31 -> never in ram range
  const o = mkHauler(field, enemies, 0, 0, 100, 69);
  assert.equal(o.hl.st, 0, "starts in st0 APPROACH");
  let i = 0;
  while (o.hl.st === 0 && i < 600) { step(field, enemies, ship); i++; }
  assert.equal(o.hl.st, 1, "enters st1 PLOD (frame " + i + ")");
  const pcap = S.plodAmp * S.plodOmega + 2.0; // plod velocity cap (u/s) = 3.125
  for (let j = 0; j < 90; j++) {
    step(field, enemies, ship);
    const gap = o.z - ship.z;
    assert.ok(gap >= S.hold.min - 3 && gap <= S.hold.max + 3, "standoff gap in band (frame " + j + ": " + gap.toFixed(1) + ")");
    assert.ok(Math.abs(o.vx) <= pcap + 1e-6 && Math.abs(o.vy) <= pcap + 1e-6, "plod speed bounded (frame " + j + ")");
    assert.ok(Math.abs(o.vz) <= S.holdCap + 1e-6, "z-band hold bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
  }
  assert.equal(o.hl.st, 1, "still plodding at frame 90 (plodT " + S.plodT + " s = " + Math.round(S.plodT / DT) + " frames)");
  let k = 0;
  while (o.hl.st === 1 && k < 200) { step(field, enemies, ship); k++; }
  assert.equal(o.hl.st, 2, "plod tele times out into st2 ARM (frame " + k + " after frame 90)");
});

test("I44: plod -> arm (planted feet) -> unload (EXACTLY ONE UNAIMED cargo, cargoSpeed exactly, structurally missed)", () => {
  const field = mkField(70); const enemies = mkEnemies(70);
  field.enemies = enemies;
  const ship = mkShip(14, 0, 24, 0, 0, 0); // offset +x: the unaimed cargo (drop lane x in [-4.5, 4.5]) structurally misses
  const o = mkHauler(field, enemies, 0, 0, 80, 70); // gap 56 -> approach, then plod in-band
  let i = 0, sawArm = false;
  for (i = 0; i < 600; i++) {
    if (o.hl.st === 2) sawArm = true;
    if (o.hl.st === 3) break;
    step(field, enemies, ship);
  }
  assert.ok(i < 600, "reaches st3 UNLOAD (frame " + i + ")");
  assert.ok(sawArm, "a planted sponson-bay arm precedes the cargo");
  const b0 = enemies.bullets.length;
  let j = 0;
  while (o.hl.st === 3 && j < 240) { step(field, enemies, ship); j++; }
  assert.equal(o.hl.st, 1, "back to st1 PLOD after the drop (recoil " + S.recoil + " s)");
  assert.equal(o.hl.drops, 1, "one drop banked");
  assert.equal(enemies.bullets.length - b0, 1, "exactly ONE cargo bolt (" + (enemies.bullets.length - b0) + ")");
  for (const bl of enemies.bullets) {
    assert.ok(Math.abs(bl.vx) < 1e-6 && Math.abs(bl.vy) < 1e-6, "cargo is UNAIMED (vx=vy=0)");
    assert.ok(Math.abs(bl.vz - (-S.cargoSpeed)) < 1e-6, "cargo vz is exactly -cargoSpeed (" + bl.vz + ")");
  }
});

test("I44: maxDrops 4 then exit - all states, all drops", () => {
  const field = mkField(71); const enemies = mkEnemies(71);
  field.enemies = enemies;
  const ship = mkShip(14, 0, 24, 0, 0, 0); // offset: every unaimed cargo misses, all drops spent, then exit
  const o = mkHauler(field, enemies, 0, 0, 80, 71);
  const seen = new Set([o.hl.st]);
  let i = 0;
  for (i = 0; i < 3000; i++) {
    step(field, enemies, ship);
    seen.add(o.hl.st);
    if (o.hl.exit) break;
  }
  assert.ok(i < 3000, "reaches exit (frame " + i + ")");
  assert.equal(o.hl.exit, true);
  assert.equal(o.hl.drops, S.maxDrops, "all drops spent (" + o.hl.drops + ")");
  for (const st of [0, 1, 2, 3]) assert.ok(seen.has(st), "state " + st + " seen");
  assert.ok(o.hl.age < S.maxAge, "exit is via maxDrops, not maxAge (age " + o.hl.age.toFixed(1) + " < " + S.maxAge + ")");
});

test("I44: score 300 / threat 1.4 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.hauler, 300);
  assert.equal(CONFIG.targeting.threat.hauler, 1.4);
  const field = mkField(73); const enemies = mkEnemies(73);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkHauler(field, enemies, 0, 0, 100, 73);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 300);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism: approach -> plod -> arm -> unload (offset ship, the
  // unaimed cargo structurally misses). 450 frames includes the first cargo
  // fire (~339f) + the cull-start window.
  function run() {
    const f = mkField(74); const em = mkEnemies(74);
    f.enemies = em;
    const s = mkShip(14, 0, 24, 0, 0, 0);
    const o2 = mkHauler(f, em, 0, 0, 80, 74);
    const frames = [];
    for (let i = 1; i <= 450; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.hl.st, o2.hl.drops, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "450-frame twin runs identical");
});
