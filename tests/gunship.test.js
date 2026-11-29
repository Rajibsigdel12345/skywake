// I43 Gunship pins: the heavy-bomber FSM (st0 APPROACH -> st1 CRUISE (wider z
// standoff band + gentle lateral weave, NO orbit) -> st2 ARM (planted feet,
// band hold - the RM-safe cue) -> st3 FIRE (ONE slow fat lead-aimed bolt at
// exactly boltSpeed) -> st4 COOLDOWN, maxBursts then exit), the sector-4 spawn
// gate, budget wiring, score/threat wiring, kill accounting, and 300-frame
// twin-run determinism.
//
// Spawn note: spawnEnemy draws vz = -speed (approach) from the passed RNG;
// the gs FSM draws phase from its own per-id stream, so a direct spawn is
// deterministic per (system seed, item id).
//
// Fleeing-ship note (measured): a ship at 40 u/s +x outruns the 15 u/s bolt
// (the SLOWEST in the game) single-iteration lead (the lead point is ~140+ u
// ahead of the standing ship; the bolt reaches it at ~10.5 s > life 5.0 s),
// so the bolt structurally misses - arm/fire tests run a fleeing ship, and no
// bolt can hit it for hp side effects.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const S = CONFIG.enemies.gunship;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = 0) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkGunship(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "gunship", x, y, z, new RNG(seed), 1); }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }

test("I43: budgetFor carries the gunship chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.gunship === "number", "gunship field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.gunship;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.12, ambush: 0.15 });
});

test("I43: no gunship below the sector-4 gate, some above", () => {
  // Fresh field per window (I40 pattern): one long from-seg-1 run fills
  // world.hardCap (96) and spawnEnemy silently returns null.
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999]) {
    const f1 = new AsteroidField(); f1.reset(seed);
    const e1 = new EnemySystem(); e1.reset(seed);
    e1.materialize(4900, f1); // winIdx <= 27 (sector <= 2): no gunship
    for (const o of f1.items) if (o.kind === "enemy" && o.type === "gunship") below++;
    const f2 = new AsteroidField(); f2.reset(seed);
    const e2 = new EnemySystem(); e2.reset(seed);
    e2.nextSeg = 114; // win 38 (the sector-4 gate) starts at seg 114
    e2.materialize(7300, f2); // target floor((7300+140)/60) = 124: seg 114-123, wins 38-41, all sector 4
    for (const o of f2.items) if (o.kind === "enemy" && o.type === "gunship") above++;
  }
  assert.equal(below, 0, "no gunship before the sector-4 gate");
  assert.ok(above >= 1, "gunship present past the gate (got " + above + ")");
});

test("I43: approach -> cruise (wider z standoff band + bounded weave, no ram)", () => {
  const field = mkField(64); const enemies = mkEnemies(64);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0); // parked; gunship weaves at +-3 u around x=0, z~54 -> never in ram range
  const o = mkGunship(field, enemies, 0, 0, 100, 64);
  assert.equal(o.gs.st, 0, "starts in st0 APPROACH");
  let i = 0;
  while (o.gs.st === 0 && i < 400) { step(field, enemies, ship); i++; }
  assert.equal(o.gs.st, 1, "enters st1 CRUISE (frame " + i + ")");
  const wcap = S.weaveAmp * S.weaveOmega + 2.0; // weave velocity cap (u/s)
  for (let j = 0; j < 90; j++) {
    step(field, enemies, ship);
    const gap = o.z - ship.z;
    assert.ok(gap >= S.hold.min - 3 && gap <= S.hold.max + 3, "standoff gap in band (frame " + j + ": " + gap.toFixed(1) + ")");
    assert.ok(Math.abs(o.vx) <= wcap + 1e-6 && Math.abs(o.vy) <= wcap + 1e-6, "weave speed bounded (frame " + j + ")");
    assert.ok(Math.abs(o.vz) <= S.holdCap + 1e-6, "z-band hold bounded (frame " + j + ": " + o.vz.toFixed(2) + ")");
  }
  assert.equal(o.gs.st, 1, "still cruising at frame 90 (holdT " + S.holdT + " s = " + Math.round(S.holdT / DT) + " frames)");
  let k = 0;
  while (o.gs.st === 1 && k < 200) { step(field, enemies, ship); k++; }
  assert.equal(o.gs.st, 2, "cruise times out into st2 ARM after holdT (frame " + k + " after frame 90)");
});

test("I43: cruise -> arm (planted feet) -> fire (EXACTLY ONE bolt, boltSpeed exactly, structurally missed)", () => {
  const field = mkField(65); const enemies = mkEnemies(65);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing +x at 40 u/s: the lead misses (see header note)
  const o = mkGunship(field, enemies, 0, 0, 80, 65); // gap 56 = in-band -> st1 immediate
  let i = 0, sawArm = false;
  for (i = 0; i < 600; i++) {
    if (o.gs.st === 2) sawArm = true;
    if (o.gs.st === 3) break;
    step(field, enemies, ship);
  }
  assert.ok(i < 600, "reaches st3 FIRE (frame " + i + ")");
  assert.ok(sawArm, "a planted-feet arm precedes the bolt");
  const b0 = enemies.bullets.length;
  let j = 0;
  while (o.gs.st === 3 && j < 240) { step(field, enemies, ship); j++; }
  assert.equal(o.gs.st, 4, "st4 COOLDOWN after the bolt");
  assert.equal(enemies.bullets.length - b0, 1, "exactly ONE bolt fired (" + (enemies.bullets.length - b0) + ")");
  assert.equal(o.gs.bursts, 1, "one bolt banked");
  for (const bl of enemies.bullets) {
    const v = Math.hypot(bl.vx, bl.vy, bl.vz);
    assert.ok(Math.abs(v - S.boltSpeed) < 1e-6, "bolt speed is exactly boltSpeed (" + v + ")");
  }
});

test("I43: maxBursts bolts then exit - all states, all bolts", () => {
  const field = mkField(66); const enemies = mkEnemies(66);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 24, 40, 0, 0); // fleeing: every bolt misses, all bolts spent, then exit
  const o = mkGunship(field, enemies, 0, 0, 80, 66);
  const seen = new Set([o.gs.st]);
  let i = 0;
  for (i = 0; i < 3000; i++) {
    step(field, enemies, ship);
    seen.add(o.gs.st);
    if (o.gs.exit) break;
  }
  assert.ok(i < 3000, "reaches exit (frame " + i + ")");
  assert.equal(o.gs.exit, true);
  assert.equal(o.gs.bursts, S.maxBursts, "all bolts spent (" + o.gs.bursts + ")");
  for (const st of [0, 1, 2, 3, 4]) assert.ok(seen.has(st), "state " + st + " seen");
  assert.ok(o.gs.age < S.maxAge, "exit is via maxBursts, not maxAge (age " + o.gs.age.toFixed(1) + " < " + S.maxAge + ")");
});

test("I43: score 250 / threat 1.5 wiring + kill accounting + twin-run determinism", () => {
  assert.equal(CONFIG.combat.score.gunship, 250);
  assert.equal(CONFIG.targeting.threat.gunship, 1.5);
  const field = mkField(67); const enemies = mkEnemies(67);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const o = mkGunship(field, enemies, 0, 0, 100, 67);
  const ev = { destroyed: [], hits: 0, missiles: 0 };
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 250);
  assert.equal(ev.destroyed[0].kind, "enemy");
  // twin-run determinism: cruise -> arm -> fire -> cooldown (fleeing ship,
  // the bolt structurally misses). Includes the bolt fire + cull timeline.
  function run() {
    const f = mkField(68); const em = mkEnemies(68);
    f.enemies = em;
    const s = mkShip(0, 0, 24, 40, 0, 0);
    const o2 = mkGunship(f, em, 0, 0, 80, 68);
    const frames = [];
    for (let i = 1; i <= 300; i++) {
      step(f, em, s);
      frames.push([
        o2.x.toPrecision(7), o2.y.toPrecision(7), o2.z.toPrecision(7),
        o2.vx.toPrecision(7), o2.vy.toPrecision(7), o2.vz.toPrecision(7),
        o2.gs.st, o2.gs.bursts, em.bullets.length,
      ].join("|"));
    }
    return frames;
  }
  assert.deepEqual(run(), run(), "300-frame twin runs identical");
});
