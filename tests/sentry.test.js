// I42 Sentry pins: the squad-shooter FSM (st0 APPROACH -> st1 HOLD (orbit
// strafe + z standoff-band) -> st2 CHARGE (feet planted, barrel locked - the
// RM-safe cue) -> st3 BURST (3 lead-aimed bolts, middle dead-aimed) -> st4
// COOLDOWN, maxBursts then exit), the sector-4 spawn gate, budget wiring,
// score/threat wiring, kill accounting, and 300-frame twin-run determinism.
//
// Spawn note: spawnEnemy draws vz = -speed (approach) from the passed RNG;
// the sn FSM draws ang/strafeDir from its own per-id stream, so a direct
// spawn at (0,0,60) is deterministic per (system seed, item id).
//
// Fleeing-ship note (measured): a ship at 40 u/s +x outruns the 22 u/s
// bolts' single-iteration lead (the lead point is ~50+ u off the standing
// ship), so burst bolts structurally miss - charge/burst tests run a
// fleeing ship, and no bolt can hit it for hp side effects.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const S = CONFIG.enemies.sentry;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkSentry(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "sentry", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I42: budgetFor carries the sentry chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.sentry === "number", "sentry field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.sentry;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.15, ambush: 0.2 });
});

test("I42: no sentry below the sector-4 gate, some above", () => {
  // Fresh field per window (I40 pattern): one long from-seg-1 run fills
  // world.hardCap (96) and spawnEnemy silently returns null.
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no sentry
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "sentry") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 132; // win 44 (the I120 firstWin debut gate) starts at seg 132
    e2.materialize(8500, f2); // target floor((8500+140)/60) = 144: seg 132-143, wins 44-47 (I120 re-pin WITH MEASUREMENT: 11 across the 10 seeds; wins 38-41 = 0 under the stagger)
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "sentry") above++;
  }
  assert.equal(below, 0, "no sentry before the sector-4 gate");
  assert.ok(above >= 1, "sentry present past the gate (got " + above + ")");
});

test("I42: approach -> hold (z standoff band + bounded orbit strafe, no ram)", () => {
  const field = mkField(61); const enemies = mkEnemies(61);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked; sentry orbits at radius 9 / 5.4, z~42 -> never in ram range
  const o = mkSentry(field, enemies, 0, 0, 60, 61);
  assert.equal(o.sn.st, 0, "starts in st0 APPROACH");
  let i = 0;
  while (o.sn.st === 0 && i < 400) { step(field, enemies, ship); i++; }
  assert.equal(o.sn.st, 1, "enters st1 HOLD (frame " + i + ")");
  const cap = S.strafeOmega * S.strafeR; // tangential strafe cap (u/s)
  for (let j = 0; j < 90; j++) {
    step(field, enemies, ship);
    const gap = o.z - ship.z;
    assert.ok(gap >= S.hold.min - 3 && gap <= S.hold.max + 3, "standoff gap in band (frame " + j + ": " + gap.toFixed(1) + ")");
    assert.ok(Math.abs(o.vx) <= cap + 1e-6 && Math.abs(o.vy) <= cap + 1e-6, "strafe speed bounded (frame " + j + ")");
    assert.ok(Math.abs(o.vz) <= S.holdCap + 1e-6, "z-band hold bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
  }
  assert.equal(o.sn.st, 1, "still holding at frame 90 (holdT " + S.holdT + " s = " + Math.round(S.holdT / DT) + " frames)");
  let k = 0;
  while (o.sn.st === 1 && k < 200) { step(field, enemies, ship); k++; }
  assert.equal(o.sn.st, 2, "hold times out into st2 CHARGE after holdT (frame " + k + " after frame 90)");
});

test("I42: hold -> charge (planted feet) -> burst (3 bolts, boltSpeed exactly, structurally missed)", () => {
  const field = mkField(62); const enemies = mkEnemies(62);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x at 40 u/s: the lead misses (see header note)
  const o = mkSentry(field, enemies, 0, 0, 60, 62);
  let i = 0, sawCharge = false;
  for (i = 0; i < 600; i++) {
    if (o.sn.st === 2) sawCharge = true;
    if (o.sn.st === 3) break;
    step(field, enemies, ship);
  }
  assert.ok(i < 600, "reaches st3 BURST (frame " + i + ")");
  assert.ok(sawCharge, "a planted-feet charge precedes the burst");
  const b0 = enemies.bullets.length;
  let j = 0;
  while (o.sn.st === 3 && j < 240) { step(field, enemies, ship); j++; }
  assert.equal(o.sn.st, 4, "st4 COOLDOWN after the burst");
  assert.equal(enemies.bullets.length - b0, S.burst, "exactly burst bolts fired (" + (enemies.bullets.length - b0) + ")");
  assert.equal(o.sn.bursts, 1, "one burst banked");
  for (const bl of enemies.bullets) {
    const v = Math.hypot(bl.vx, bl.vy, bl.vz);
    assert.ok(Math.abs(v - S.boltSpeed) < 1e-6, "bolt speed is exactly boltSpeed (" + v + ")");
  }
});

test("I42: maxBursts bursts then exit - all states, all bursts", () => {
  const field = mkField(63); const enemies = mkEnemies(63);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing: every burst misses, all bursts spent, then exit
  const o = mkSentry(field, enemies, 0, 0, 60, 63);
  const seen = new Set([o.sn.st]);
  let i = 0;
  for (i = 0; i < 3000; i++) {
    step(field, enemies, ship);
    seen.add(o.sn.st);
    if (o.sn.exit) break;
  }
  assert.ok(i < 3000, "reaches exit (frame " + i + ")");
  assert.equal(o.sn.exit, true);
  assert.equal(o.sn.bursts, S.maxBursts, "all bursts spent (" + o.sn.bursts + ")");
  for (const st of [0, 1, 2, 3, 4]) assert.ok(seen.has(st), "state " + st + " seen");
  assert.ok(o.sn.age < S.maxAge, "exit is via maxBursts, not maxAge (age " + o.sn.age.toFixed(1) + " < " + S.maxAge + ")");
});

test("I42: score 200 / threat 1.4 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.sentry, 200);
  assert.equal(CONFIG.targeting.threat.sentry, 1.4);
  const field = mkField(47); const enemies = mkEnemies(47);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkSentry(field, enemies, 0, 0, 100, 47);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 200);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism: hold -> charge -> burst -> cooldown (fleeing ship,
  // bolts structurally miss). Includes the 3-bolt fire + cull timeline.
  function run() {
    const f = mkField(53); const em = mkEnemies(53);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0);
    const o2 = mkSentry(f, em, 0, 0, 60, 53);
    const frames = [];
    for (let i = 1; i <= 300; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.sn.st, o2.sn.bursts, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "300-frame twin runs identical");
});
