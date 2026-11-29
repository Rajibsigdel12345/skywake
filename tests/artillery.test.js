// I26 Artillery pins: the doc-6 "Artillery" archetype (new enemy #2) - a heavy
// long-range gun barge that approaches, holds a standoff band AHEAD of the
// ship, fires telegraphed bursts of SLOW WIDE heavy bolts, then exits after
// maxBursts. Pins: budget wiring, the sector-3 spawn gate, the hold band,
// the burst contract (3 x heavy bolts @ 0.35 s, lead-shot at the ship,
// 22 u/s), the minRange fire gate, the exit-after-burst-3 contract (exactly
// 9 bolts), the per-bolt hit radius, score/threat wiring, and twin-run
// determinism of the whole hold-fire-exit sequence.
//
// MEASURED FACTS (WITH MEASUREMENT, .evidence/I26/measure26*.mjs):
//   - bolt push frames (parked ship (85,0,0), spawn (0,0,95)):
//     [320, 343, 366, 591, 614, 637, 862, 885, 908]; exit at frame 909.
//   - burst gap REALIZES as 23 frames (0.383 s), not 21 (0.35 s): the
//     FP residue 0.35 - 21*(1/60) = +4.86e-17 keeps gapT > 0 for one extra
//     decrement (measured gapT trace: 4.8572e-17 at the 21st decrement,
//     -0.01667 at the 22nd). Design-intent cadence 0.35 s, asserted 21-24.
//   - cycle period: burst1->burst2 = 271 frames (4.517 s vs fireEvery 4.5).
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
const art = CONFIG.enemies.artillery;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkArt(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "artillery", x, y, z, new RNG(seed), 1); }
function ev0() { return { destroyed: [], hits: 0, missiles: 0 }; }
function step(field, enemies, ship) { field.step(DT, ship); enemies.step(DT, ship, field); }
// per-frame prev-updated counter: counts pushes; this scenario has no
// same-frame cull+push overlap (measured: expirations ~620/643/666/891/914
// vs pushes at 320..908) so the simple counter is exact (deterministic seed)
function countBolts(frames, field, enemies, ship) {
  let prev = 0, total = 0; const boltFrames = [];
  for (let i = 1; i <= frames; i++) {
    step(field, enemies, ship);
    if (enemies.bullets.length > prev) { boltFrames.push(i); total++; }
    prev = enemies.bullets.length;
  }
  return { total, boltFrames };
}

test("I26: budgetFor carries the artillery chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.artillery === "number", "artillery field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.artillery;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.3, ambush: 0.25 });
});

test("I26: no artillery below the sector-3 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242]) {
    const field = new AsteroidField(); field.reset(seed);
    const enemies = new EnemySystem(); enemies.reset(seed);
    enemies.materialize(4800, field); // winIdx <= 27 (sector <= 2): no artillery
    for (const o of field.items) if (o.kind === "enemy" && o.type === "artillery") below++;
    enemies.materialize(5200, field); // +winIdx 28+ (sector 3, z 5040+): artillery from here
    for (const o of field.items) if (o.kind === "enemy" && o.type === "artillery") above++;
  }
  assert.equal(below, 0, "no artillery before the sector-3 gate");
  assert.ok(above >= 1, "artillery appears from sector 3 across seeds: " + above);
});

test("I26: the hold stays inside the standoff band AHEAD of the ship", () => {
  const field = mkField(3); const enemies = mkEnemies(3);
  const ship = mkShip(85, 0, 0, 0, 0, 0); // parked
  const o = mkArt(field, enemies, 0, 0, 200, 3); // outside the band; approaches
  assert.ok(o, "spawned");
  let latched = false, minGap = Infinity, maxGap = -Infinity;
  for (let i = 1; i <= 900; i++) {
    step(field, enemies, ship);
    if (o.art.held) {
      const g = o.z - ship.z;
      if (g < minGap) minGap = g;
      if (g > maxGap) maxGap = g;
      latched = true;
    }
  }
  assert.ok(latched, "latched on entering the band");
  assert.ok(minGap >= art.hold.min - 0.5, "never inside hold.min (measured " + minGap.toFixed(3) + ")");
  assert.ok(maxGap <= art.hold.max + 0.5, "never outside hold.max (measured " + maxGap.toFixed(3) + ")");
});

test("I26: first burst = exactly 3 heavy bolts, 0.35 s cadence, 22 u/s lead-shot", () => {
  const field = mkField(4); const enemies = mkEnemies(4);
  const ship = mkShip(85, 0, 0, 0, 0, 0); // parked
  const o = mkArt(field, enemies, 0, 0, 95, 4); // in band, dist 127.48 < range 130
  assert.ok(o, "spawned");
  const { total, boltFrames } = countBolts(400, field, enemies, ship);
  assert.equal(total, 3, "exactly one burst in 400 frames (measured frames " + boltFrames.join(",") + ")");
  assert.ok(boltFrames[0] >= 318 && boltFrames[0] <= 322, "first bolt after 4.5 s fireCd + 0.8 s tele (measured 320)");
  for (let i = 1; i < 3; i++) {
    const gap = boltFrames[i] - boltFrames[i - 1];
    assert.ok(gap >= 21 && gap <= 24, "burst gap 0.35 s (21 f) + FP residue headroom; measured 23");
  }
  for (const b of enemies.bullets) {
    assert.equal(b.r, art.boltRadius, "per-bolt heavy hit radius");
    const spd = Math.hypot(b.vx, b.vy, b.vz);
    assert.ok(Math.abs(spd - art.boltSpeed) < 0.05, "bolt speed = boltSpeed (measured 22.000)");
  }
});

test("I26: no fire inside minRange, fire once outside", () => {
  const field = mkField(6); const enemies = mkEnemies(6);
  const ship = mkShip(85, 0, 0, 0, 0, 0); // parked
  const o = mkArt(field, enemies, 0, 0, 50, 6); // gap 50 < minRange 55
  o.art.held = true;
  for (let i = 1; i <= 300; i++) {
    step(field, enemies, ship);
    o.z = 50; o.vz = 0; // pin the gap at 50 (inside minRange)
    assert.equal(enemies.bullets.length, 0, "no bolts while gap < minRange (frame " + i + ")");
  }
  o.z = 60; o.vz = 0; // step outside minRange (fireCd already armed by now)
  let first = -1;
  for (let i = 1; i <= 400; i++) {
    step(field, enemies, ship);
    if (first < 0 && enemies.bullets.length > 0) first = i;
  }
  assert.ok(first >= 1, "fires once outside minRange (first bolt at frame " + first + " after release)");
});

test("I26: exit after burst 3 - exactly 9 bolts total, then flies away", () => {
  const field = mkField(7); const enemies = mkEnemies(7);
  const ship = mkShip(85, 0, 0, 0, 0, 0); // parked
  const o = mkArt(field, enemies, 0, 0, 95, 7);
  let prev = 0, total = 0, exitF = -1, zAtExit = 0, vzAtExit = 0;
  for (let i = 1; i <= 1400; i++) {
    step(field, enemies, ship);
    if (enemies.bullets.length > prev) total++;
    prev = enemies.bullets.length;
    if (exitF < 0 && o.art.exit) { exitF = i; zAtExit = o.z; vzAtExit = o.vz; }
  }
  assert.equal(total, 9, "exactly 3 bursts x 3 bolts (measured [320,343,366,591,614,637,862,885,908])");
  assert.ok(exitF >= 900 && exitF <= 915, "exit right after the last bolt (measured 909)");
  assert.equal(o.art.fired, 3, "three telegraphed bursts");
  assert.ok(vzAtExit < 0, "exits flying away (vz " + vzAtExit.toFixed(3) + " = -(spd+6))");
  for (let i = 1; i <= 200; i++) step(field, enemies, ship);
  assert.ok(o.z < zAtExit, "keeps receding after exit (z " + zAtExit.toFixed(1) + " -> " + o.z.toFixed(1) + ")");
  assert.ok(o.dead, "culled behind the ship (enemyCullBehind)");
  assert.equal(prev, enemies.bullets.length, "no new bolts after exit");
});

test("I26: heavy bolts hit at their own radius (drone bolts unchanged)", () => {
  // ship.radius 1.4 + artillery bolt 0.55 = 1.95 >= 1.825 -> hit
  const field = mkField(11); const enemies = mkEnemies(11);
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  enemies.bullets.push({ x: 1.825, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, r: art.boltRadius });
  const ev1 = enemies.step(DT, ship, field);
  assert.equal(ev1.hits, 1, "heavy bolt hits at ship.radius + boltRadius");
  // same bolt WITHOUT r: 1.4 + 0.3 = 1.7 < 1.825 -> no hit (drone-bolt path byte-identical)
  const field2 = mkField(12); const enemies2 = mkEnemies(12);
  enemies2.bullets.push({ x: 1.825, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1 });
  const ev2 = enemies2.step(DT, ship, field2);
  assert.equal(ev2.hits, 0, "unset r keeps the drone-bolt radius");
});

test("I26: score 70 / threat 1.3 wiring + kill accounting", () => {
  assert.equal(CONFIG.combat.score.artillery, 70);
  assert.equal(CONFIG.targeting.threat.artillery, 1.3);
  const field = mkField(39); const enemies = mkEnemies(39);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0); // parked
  const o = mkArt(field, enemies, 0, 0, 95, 39);
  const ev = ev0();
  field.damage(o, 99, ev, ship);
  assert.ok(o.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 70);
  assert.equal(ev.destroyed[0].kind, "enemy");
});

test("I26: twin-run determinism of the hold-fire sequence (600 frames)", () => {
  function run() {
    const field = mkField(53); const enemies = mkEnemies(53);
    const ship = mkShip(85, 0, 0, 0, 0, 0); // parked
    const o = mkArt(field, enemies, 0, 0, 120, 53);
    const frames = [];
    for (let i = 1; i <= 600; i++) {
      step(field, enemies, ship);
      frames.push([
        o.x.toPrecision(7), o.y.toPrecision(7), o.z.toPrecision(7), o.vz.toPrecision(7),
        o.art.fired, o.art.held, o.art.exit,
        enemies.bullets.map((b) =>
          [b.x.toPrecision(7), b.y.toPrecision(7), b.z.toPrecision(7),
           b.vx.toPrecision(7), b.vy.toPrecision(7), b.vz.toPrecision(7), b.life.toPrecision(7)].join(",")
        ).join(";"),
      ].join("|"));
    }
    return { frames, hp: enemies.hp, over: enemies.over };
  }
  const r1 = run(), r2 = run();
  assert.deepEqual(r1.frames, r2.frames, "600-frame twin runs identical");
  assert.equal(r1.hp, CONFIG.enemies.playerHp, "the lead-shot bolts expire before reaching the parked ship (127.48/22 = 5.79 s > life 5.0 s)");
  assert.ok(!r1.over, "no ship hits in the window");
});
