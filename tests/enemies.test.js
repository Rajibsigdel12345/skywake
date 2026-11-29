// I10 enemy pins (tests/enemies.test.js): spawn fairness (every enemy
// telegraphed >= 80 u ahead), a drone's aimed shot converging on a static
// ship, game over at hp 0 (sticky), a player-bullet kill scoring through the
// field.damage path (pins the I10 score-line fix), stinger weave, and
// twin-run determinism over a natural world with live enemies + enemy fire.
// World isolation: field.nextSeg / enemies.nextSeg set far ahead for the
// crafted-hazard tests (the field is never stepped there).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { Combat } from "../src/core/combat.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";

const DT = 1 / 60;

function setup(seed) {
  const field = new AsteroidField();
  field.reset(seed);
  field.nextSeg = 999999; // no natural asteroid spawns
  const enemies = new EnemySystem();
  enemies.reset(seed);
  enemies.nextSeg = 999999; // no natural enemy segments
  const combat = new Combat();
  return { field, enemies, combat };
}
function shipAt(x, y, z, vx, vy, vz) {
  return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius };
}

test("I10: every spawned enemy is telegraphed >= 80 u ahead of the ship", () => {
  // I12 re-pin: the encounter director guarantees the first enemy contact in the
  // forced firstType window (seg 6+, t = 20.0 s). I13 re-pin: seed 4242 measured
  // 11 spawns in 30 s (V formations + flank pairs), min gap 92.20 u.
  const seed = 4242;
  const field = new AsteroidField();
  field.reset(seed);
  const enemies = new EnemySystem();
  enemies.reset(seed);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
  let spawns = 0;
  for (let f = 0; f < 1800; f++) { // 30 s at 60 fps
    ship.z += CONFIG.flight.forwardSpeed * DT;
    const before = new Set(field.items.map((o) => o.id));
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    for (const o of field.items) {
      if (!before.has(o.id) && o.kind === "enemy") {
        spawns++;
        assert.ok(o.z - ship.z >= 80 - 0.5, "telegraphed gap: " + (o.z - ship.z));
      }
    }
  }
  assert.ok(spawns >= 2, "the run produced enemy spawns: " + spawns);
});

test("I10: a drone's aimed shot converges on a static ship", () => {
  const s = setup(7);
  const ship = shipAt(0, 0, 0, 0, 0, 0);
  // just behind the ship (the firing geometry: the ship is ahead). The drone
  // must be within behindCull (12) of the ship or the shot is culled at birth.
  const d = s.enemies.spawnEnemy(s.field, "drone", 2, 2, -11, new RNG(9));
  d.fireCd = 0;
  let frames = -1;
  for (let f = 0; f < 600; f++) {
    s.enemies.step(DT, ship, s.field);
    if (s.enemies.hp < CONFIG.enemies.playerHp) { frames = f + 1; break; }
  }
  assert.ok(frames >= 0, "the ship was hit");
  assert.ok(frames <= 240, "hit within 4 s: " + frames);
});

test("I10: three direct hits end the run (hp 0, over sticky)", () => {
  const s = setup(8);
  const ship = shipAt(0, 0, 0, 0, 0, 0);
  // all three within behindCull (12) behind the ship or their shots are
  // culled at birth
  const spots = [[0, 0, -6], [1, 0, -9], [0, 1, -11]];
  for (let i = 0; i < 3; i++) {
    const d = s.enemies.spawnEnemy(s.field, "drone", spots[i][0], spots[i][1], spots[i][2], new RNG(20 + i));
    d.fireCd = 0;
  }
  let frames = -1;
  for (let f = 0; f < 900; f++) {
    s.enemies.step(DT, ship, s.field);
    if (s.enemies.over) { frames = f + 1; break; }
  }
  assert.ok(frames >= 0, "game over was reached");
  assert.equal(s.enemies.hp, 0, "hp at 0");
  for (let f = 0; f < 30; f++) s.enemies.step(DT, ship, s.field);
  assert.equal(s.enemies.hp, 0, "hp stays 0");
  assert.ok(s.enemies.over, "over stays true");
});

test("I10: a player-bullet kill scores through the field.damage path", () => {
  const s = setup(9);
  const ship = shipAt(0, 0, 0, 0, 0, CONFIG.flight.forwardSpeed);
  const d = s.enemies.spawnEnemy(s.field, "drone", 0, 0, 40, new RNG(30));
  // the field is never stepped: the drone holds at z=40 on the centerline
  let destroyed = null;
  for (let f = 0; f < 240 && !destroyed; f++) {
    const ev = s.combat.step(DT, ship, s.field, { fire: true });
    destroyed = ev.destroyed.find((x) => x.id === d.id) || null;
  }
  assert.ok(destroyed, "the drone died to player bullets");
  assert.ok(Number.isFinite(destroyed.score), "score is finite (not NaN)");
  assert.equal(destroyed.score, CONFIG.combat.score.drone, "drone score value");
  assert.equal(s.combat.score, CONFIG.combat.score.drone, "combat score added");
});

test("I10: a stinger weaves laterally (vx sign changes)", () => {
  const s = setup(10);
  const ship = shipAt(0, 0, 0, 0, 0, 0);
  const st = s.enemies.spawnEnemy(s.field, "stinger", 0, 0, 50, new RNG(40));
  let sign = 0, changes = 0;
  for (let f = 0; f < 240; f++) {
    s.enemies.step(DT, ship, s.field);
    const cur = Math.sign(st.vx);
    if (cur !== 0) {
      if (sign !== 0 && cur !== sign) changes++;
      sign = cur;
    }
  }
  assert.ok(changes >= 1, "vx sign changed " + changes + " times in 4 s");
});

test("I10: twin same-seed runs with enemies + enemy fire are frame-identical", () => {
  // seed 777 measured: max 2 concurrent enemies, 1 live enemy bullet,
  // 2 ship hits, no game over - the run exercises spawn/weave/fire/hit.
  const run = (seed) => {
    const field = new AsteroidField();
    field.reset(seed);
    const enemies = new EnemySystem();
    enemies.reset(seed);
    const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
    let maxE = 0, maxEb = 0;
    for (let f = 0; f < 1800; f++) {
      ship.z += CONFIG.flight.forwardSpeed * DT;
      ship.x = 5 * Math.sin(f / 90);
      ship.y = 3 * Math.cos(f / 70);
      field.step(DT, ship);
      enemies.step(DT, ship, field);
      let ec = 0;
      for (const o of field.items) if (o.kind === "enemy" && !o.dead) ec++;
      maxE = Math.max(maxE, ec);
      maxEb = Math.max(maxEb, enemies.bullets.length);
    }
    return {
      maxE, maxEb,
      items: field.items.map((o) => ({ id: o.id, kind: o.kind, type: o.type, x: +o.x.toPrecision(7), y: +o.y.toPrecision(7), z: +o.z.toPrecision(7), hp: o.hp })),
      bullets: enemies.bullets.map((b) => ({ x: +b.x.toPrecision(7), y: +b.y.toPrecision(7), z: +b.z.toPrecision(7) })),
      hp: enemies.hp, over: enemies.over,
    };
  };
  const a = run(777), b = run(777);
  assert.equal(a.maxE, b.maxE, "same peak enemy count");
  assert.equal(a.maxEb, b.maxEb, "same peak enemy bullet count");
  assert.deepEqual(a.items, b.items, "items frame-identical");
  assert.deepEqual(a.bullets, b.bullets, "enemy bullets frame-identical");
  assert.equal(a.hp, b.hp, "hp identical");
  assert.equal(a.over, b.over, "over identical");
  assert.ok(a.maxE >= 2, "run had concurrent enemies: " + a.maxE);
  assert.ok(a.maxEb >= 1, "run had live enemy bullets: " + a.maxEb);
});