// I6 combat pins (tests/combat.test.js): pure-logic twin-run determinism +
// the cannon -> bullet -> damage -> destruction -> fragment handoff.
// World isolation: field.nextSeg is set far ahead so no natural segment
// spawns interfere with the crafted hazards (materialize only spawns while
// nextSeg < target, so a huge nextSeg means an empty world).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { FlightController } from "../src/core/flight.js";
import { Combat } from "../src/core/combat.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { RNG } from "../src/core/rng.js";

const DT = 1 / 60;

function setup(seed) {
  const flight = new FlightController();
  const field = new AsteroidField();
  field.reset(seed);
  field.nextSeg = 999999; // no natural segment spawns (crafted-hazard tests)
  const combat = new Combat();
  return { flight, field, combat };
}
function live(seed) {
  const s = setup(seed);
  s.field.nextSeg = 1; // natural world
  return s;
}
function ship(f) {
  return { x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.speed, radius: CONFIG.ship.radius };
}
function snapshot(s) {
  return {
    score: s.combat.score,
    kills: s.combat.kills,
    shots: s.combat.shots,
    bullets: s.combat.bullets.map((b) => ({ x: +b.x.toPrecision(6), y: +b.y.toPrecision(6), z: +b.z.toPrecision(6), life: +b.life.toPrecision(6) })),
    items: s.field.items.map((o) => ({ id: o.id, size: o.size, kind: o.kind, x: +o.x.toPrecision(6), y: +o.y.toPrecision(6), z: +o.z.toPrecision(6), hp: o.hp, dead: o.dead, frag: o.frag })),
  };
}

test("I6: twin same-seed runs with firing are frame-identical (natural world)", () => {
  const a = live(4242), b = live(4242);
  for (let f = 0; f < 480; f++) {
    a.flight.step(DT, {}); b.flight.step(DT, {});
    a.field.step(DT, ship(a.flight)); b.field.step(DT, ship(b.flight));
    a.combat.step(DT, ship(a.flight), a.field, { fire: true });
    b.combat.step(DT, ship(b.flight), b.field, { fire: true });
  }
  assert.deepEqual(snapshot(a), snapshot(b));
});

test("I6: cannon fires one twin volley per fireEvery while held, capped at 24", () => {
  const s = setup(7);
  let shots = 0, peak = 0;
  for (let f = 0; f < 120; f++) {
    shots += s.combat.step(DT, ship(s.flight), s.field, { fire: true }).shots;
    peak = Math.max(peak, s.combat.bullets.length);
    s.flight.step(DT, {});
  }
  // 2.0 s of holding fire: 12 full volleys (24 bullets) - the 13th is blocked
  // by the live-bullet cap because the first volley is still within its life.
  assert.equal(shots, 24);
  assert.ok(peak <= CONFIG.combat.bullets.max);
});

test("I6: a forward S-asteroid dies in one hit and scores 10", () => {
  const s = setup(3);
  const rock = s.field.makeAsteroid("S", 0, 0, 40, 0, 0, -10, new RNG(1));
  s.field.items.push(rock);
  let destroyed = 0, score = 0;
  for (let f = 0; f < 120 && destroyed === 0; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const ev = s.combat.step(DT, ship(s.flight), s.field, { fire: true });
    destroyed += ev.destroyed.length;
    score += ev.destroyed.reduce((a, d) => a + d.score, 0);
  }
  assert.equal(destroyed, 1);
  assert.equal(score, 10);
  assert.ok(!s.field.items.some((o) => o.id === rock.id && !o.dead));
});

test("I6: an L-asteroid needs its 3 hp and fragments into exactly 3 M children", () => {
  const s = setup(5);
  const rock = s.field.makeAsteroid("L", 0, 0, 45, 0, 0, -12, new RNG(2));
  s.field.items.push(rock);
  let evs = 0, score = 0, frames = 0;
  for (let f = 0; f < 180; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const ev = s.combat.step(DT, ship(s.flight), s.field, { fire: true });
    evs += ev.destroyed.length;
    score += ev.destroyed.reduce((a, d) => a + d.score, 0);
    if (evs > 0) { frames = f + 1; break; }
  }
  assert.equal(evs, 1);
  assert.equal(score, 50);
  const kids = s.field.items.filter((o) => o.frag && o.size === "M" && !o.dead);
  assert.equal(kids.length, 3);
  assert.ok(frames < 60, "killed within one second");
});

test("I6: a comet dies with no fragments and scores 75", () => {
  const s = setup(11);
  const before = s.field.items.length;
  s.field.items.push({
    id: s.field.nextId++, kind: "comet", size: null,
    x: 2, y: 0, z: 35, vx: -8, vy: 0, vz: -30,
    radius: 1.2, rot: 0, spin: 1, variant: 0,
    hp: CONFIG.combat.hp.comet, dead: false, rng: null,
  });
  let evs = 0, score = 0;
  for (let f = 0; f < 120 && evs === 0; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const ev = s.combat.step(DT, ship(s.flight), s.field, { fire: true });
    evs += ev.destroyed.length;
    score += ev.destroyed.reduce((a, d) => a + d.score, 0);
  }
  assert.equal(evs, 1);
  assert.equal(score, 75);
  s.field.step(DT, ship(s.flight)); // cull the dead comet from items
  assert.equal(s.field.items.length, before, "no fragments, no leftovers");
});

test("I6: bullets never destroy an item behind the ship", () => {
  const s = setup(13);
  const rock = s.field.makeAsteroid("S", 0, 0, -20, 0, 0, 0, new RNG(9));
  s.field.items.push(rock);
  let destroyed = 0;
  for (let f = 0; f < 90; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const ev = s.combat.step(DT, ship(s.flight), s.field, { fire: true });
    if (ev.destroyed.some((d) => d.id === rock.id)) destroyed++;
  }
  assert.equal(destroyed, 0);
});

test("I6: mixed input (steer + burst fire) is deterministic and scores", () => {
  const a = live(777), b = live(777);
  const run = (s) => {
    for (let f = 0; f < 2400; f++) { // I74 re-pin WITH MEASUREMENT: 1800 -> 2400 (first kill @1976 under approach [9,14]; was 1628 under [10,16])
      const steer = { right: (f % 120) >= 60 };
      const fire = (f % 90) < 45;
      s.flight.step(DT, steer);
      s.field.step(DT, ship(s.flight));
      s.combat.step(DT, ship(s.flight), s.field, { fire });
    }
  };
  run(a); run(b);
  assert.deepEqual(snapshot(a), snapshot(b));
  // I66: window 900 -> 1800 frames re-pinned WITH MEASUREMENT (first kill @ frame 1628 = 27.13 s
  // under the I66 pace approach [10,16] u/s; 900-frame window predates the slower approach).
  // I74: window 1800 -> 2400 frames re-pinned WITH MEASUREMENT (first kill @ frame 1976 = 32.93 s
  // under the I74 pace approach [9,14] u/s; the I74 slowdown pushed the first kill past 1800).
  assert.ok(a.combat.score > 0, "burst fire kills something");
  assert.notDeepEqual(snapshot(a), snapshot(live(778)));
});
test("I115 combat: default fire is bit-identical (2 twin bolts, dmg 1, offset pair)", () => {
  const c = new Combat();
  const field = { items: [], damage() {} };
  const sh = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 20 };
  c.step(DT, sh, field, { fire: true });
  assert.equal(c.bullets.length, 2);
  assert.equal(c.bullets[0].dmg, 1);
  assert.equal(c.bullets[1].dmg, 1);
  const mx = CONFIG.combat.cannon.muzzle.x;
  assert.ok(Math.abs(c.bullets[0].x - (-mx)) < 1e-9);
  assert.ok(Math.abs(c.bullets[1].x - (mx)) < 1e-9);
  assert.ok(Math.abs(c.fireCd - CONFIG.combat.cannon.fireEvery) < 1e-9);
});

test("I115 combat: heavy weapon - single center bolt, dmg x2, slower interval", () => {
  const c = new Combat();
  const field = { items: [], damage() {} };
  const sh = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 20 };
  c.step(DT, sh, field, { fire: true, bolts: [0], dmgMul: 2, rateMul: 0.55 });
  assert.equal(c.bullets.length, 1);
  assert.equal(c.bullets[0].dmg, 2);
  assert.ok(Math.abs(c.bullets[0].x - 0) < 1e-9);
  assert.ok(Math.abs(c.fireCd - (CONFIG.combat.cannon.fireEvery / 0.55)) < 1e-9);
});

test("I115 combat: rail weapon - 2 bolts dmg x1.5, interval /0.40", () => {
  const c = new Combat();
  const field = { items: [], damage() {} };
  const sh = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 20 };
  c.step(DT, sh, field, { fire: true, bolts: [-1, 1], dmgMul: 1.5, rateMul: 0.4 });
  assert.equal(c.bullets.length, 2);
  assert.equal(c.bullets[0].dmg, 1.5);
  assert.equal(c.bullets[1].dmg, 1.5);
  assert.ok(Math.abs(c.fireCd - (CONFIG.combat.cannon.fireEvery / 0.4)) < 1e-9);
});
