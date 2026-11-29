// I8 targeting pins (tests/targeting.test.js): cone membership, acquire,
// hysteresis + grace maintenance, occlusion scoring, aim clamp, assisted
// fire integration and twin-run determinism.
//
// Static geometry tests drive Targeting.step directly with a mutable ship
// object and crafted rocks (no world stepping) so the state-machine math is
// pinned exactly. The integration + determinism tests run the full
// flight/field/combat loop like the I6 pins.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { FlightController } from "../src/core/flight.js";
import { Targeting } from "../src/core/targeting.js";
import { Combat } from "../src/core/combat.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { RNG } from "../src/core/rng.js";

const DT = 1 / 60;

function setup(seed) {
  const flight = new FlightController();
  const field = new AsteroidField();
  field.reset(seed);
  field.nextSeg = 999999; // no natural segment spawns (crafted-hazard tests)
  const targeting = new Targeting();
  return { flight, field, targeting };
}
function live(seed) {
  const s = setup(seed);
  s.field.nextSeg = 1; // natural world
  return s;
}
function originShip() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
}
function ship(f) {
  return { x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.speed, radius: CONFIG.ship.radius };
}
function rock(field, cls, x, y, z) {
  const o = field.makeAsteroid(cls, x, y, z, 0, 0, 0, new RNG(1));
  field.items.push(o);
  return o;
}

test("I8: cone membership - inside the forward cone and range, field order", () => {
  const s = setup(1);
  const a = rock(s.field, "M", 0, 0, 50);   // on axis
  const b = rock(s.field, "M", 15, 0, 50);  // 0.2915 rad off-axis (inside 0.35)
  const c = rock(s.field, "M", 25, 0, 40);  // 0.5576 rad off-axis (outside)
  const d = rock(s.field, "M", 0, 0, 95);   // beyond range 90
  const e = rock(s.field, "M", 0, 0, -10);  // behind the ship
  const f = rock(s.field, "M", 0, 0, 30);   // dead
  f.dead = true;
  const ship = originShip();
  const ids = s.targeting.candidates(ship, s.field).map((cd) => cd.o.id);
  assert.deepEqual(ids, [a.id, b.id]);
});

test("I8: acquire - charge to full, then lock the higher-scored candidate", () => {
  const s = setup(2);
  rock(s.field, "S", 0, 0, 40);  // score 3.333
  const big = rock(s.field, "L", 5, 0, 60);  // score 3.489 (threat + proximity)
  const ship = originShip();
  let lockedAt = null;
  for (let f = 0; f < 60; f++) {
    const r = s.targeting.step(DT, ship, s.field, { lock: true });
    if (r.lockedId !== null && lockedAt === null) lockedAt = f + 1;
  }
  assert.ok(lockedAt >= 35 && lockedAt <= 37, "charge (0.6 s) completes at step 36, got " + lockedAt);
  assert.equal(s.targeting.lockedId, big.id, "the L (threat 1.0) beats the S (threat 0.5)");
});

test("I8: hold - hysteresis keeps the lock, then grace runs the drop down", () => {
  const s = setup(3);
  const big = rock(s.field, "L", 5, 0, 60);
  const ship = originShip();
  for (let f = 0; f < 40; f++) s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(s.targeting.lockedId, big.id);
  // 27/60 = 0.4271 rad off-axis: outside the acquire cone (0.35), inside the
  // hysteresis cone (0.455) -> the lock holds
  ship.x -= 22;
  for (let f = 0; f < 10; f++) s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(s.targeting.lockedId, big.id, "held inside the hysteresis cone");
  // 50/60 = 0.6947 rad off-axis: outside the hysteresis cone -> grace
  // (1.5 s = 90 frames) runs down, then the lock drops
  ship.x -= 23;
  let n = 0;
  let r = s.targeting.step(DT, ship, s.field, { lock: true });
  while (r.lockedId !== null) { n++; r = s.targeting.step(DT, ship, s.field, { lock: true }); }
  assert.ok(n >= 88 && n <= 92, "grace ran ~1.5 s (90 frames), got " + n);
  assert.equal(s.targeting.lockedId, null);
});

test("I8: grace - re-entering the cone resets the grace timer", () => {
  const s = setup(4);
  const big = rock(s.field, "L", 5, 0, 60);
  const ship = originShip();
  for (let f = 0; f < 40; f++) s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(s.targeting.lockedId, big.id);
  // 50/60 = 0.6947 rad off-axis: outside the hysteresis cone, grace decays
  ship.x -= 45;
  for (let f = 0; f < 10; f++) s.targeting.step(DT, ship, s.field, { lock: false });
  assert.ok(Math.abs(s.targeting.grace - (1.5 - 10 / 60)) < 1e-12, "grace decayed 1.5 -> 1.333");
  // back in the cone: grace resets, the lock survives
  ship.x += 45;
  for (let f = 0; f < 30; f++) s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(s.targeting.lockedId, big.id, "still locked after re-entry");
});

test("I8: occlusion - a body between ship and candidate cuts the score by 1.5", () => {
  const s = setup(5);
  const target = rock(s.field, "M", 0, 0, 80);
  const ship = originShip();
  const candOf = (o) => s.targeting.candidates(ship, s.field).find((c) => c.o === o);
  const clear = s.targeting.scoreCandidate(ship, candOf(target), s.field);
  rock(s.field, "L", 0, 0, 3); // coaxial occluder just ahead of the cone gate
  const blocked = s.targeting.scoreCandidate(ship, candOf(target), s.field);
  assert.ok(Math.abs(clear - blocked - 1.5) < 1e-9, "occluder cuts exactly 1.5");
});

test("I8: lock picks the clear candidate over the occluded one", () => {
  const s = setup(6);
  const a = rock(s.field, "L", 0, 0, 80); // occluded by the rock at (0,0,4): 1.667
  const b = rock(s.field, "S", 15, 0, 55); // clear (0.2663 rad > 0.2490 rad disk sum): 2.979
  rock(s.field, "S", 0, 0, 4);            // occluder: dz 4 <= 4 -> not itself a candidate
  const ship = originShip();
  for (let f = 0; f < 40; f++) s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(s.targeting.lockedId, b.id, "the unoccluded S beats the occluded L");
});

test("I8: aim - null with no candidates, clamped to maxDeflect from +Z", () => {
  const s = setup(7);
  const ship = originShip();
  let r = s.targeting.step(DT, ship, s.field, { lock: true });
  assert.equal(r.aim, null, "no candidates -> no aim");
  rock(s.field, "L", 15, 0, 60); // 0.2450 rad off-axis, beyond maxDeflect 0.14
  for (let f = 0; f < 40; f++) r = s.targeting.step(DT, ship, s.field, { lock: true });
  assert.ok(r.locked);
  const a = Math.acos(r.aim.z);
  assert.ok(a <= CONFIG.targeting.maxDeflect + 1e-9, "deflection clamped to 0.14");
  assert.ok(r.aim.x > 0 && r.aim.y === 0);
  assert.ok(Math.abs(Math.hypot(r.aim.x, r.aim.y, r.aim.z) - 1) < 1e-9, "unit vector");
});

test("I8: assist - locked aim kills an off-axis rock straight fire misses", () => {
  const s = setup(21);
  const target = s.field.makeAsteroid("S", 6, 0, 60, 0, 0, 0, new RNG(1));
  s.field.items.push(target); // 5.7 deg off-axis; a straight +Z bullet from
  // either muzzle (x = -/+0.9) passes 5.1 units clear of the rock, so only
  // the assisted aim can reach it
  const combat = new Combat();
  const targeting = new Targeting();
  let destroyed = 0;
  for (let f = 0; f < 300; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const tg = targeting.step(DT, ship(s.flight), s.field, { lock: true });
    const ev = combat.step(DT, ship(s.flight), s.field, { fire: true, aim: tg.aim });
    destroyed += ev.destroyed.length;
  }
  assert.ok(destroyed >= 1, "assisted fire kills the rock");
  assert.ok(!s.field.items.some((o) => o.id === target.id && !o.dead));
});

test("I8: determinism - twin runs with lock + assisted fire are frame-identical", () => {
  const mk = () => { const s = live(999); s.combat = new Combat(); s.targeting = new Targeting(); return s; };
  const snap = (s, tg) => JSON.stringify({
    lockedId: tg.lockedId,
    charge: +tg.charge.toPrecision(6),
    aim: tg.aim ? { x: +tg.aim.x.toPrecision(6), y: +tg.aim.y.toPrecision(6), z: +tg.aim.z.toPrecision(6) } : null,
    score: s.combat.score,
    items: s.field.items.map((o) => ({ id: o.id, dead: o.dead, x: +o.x.toPrecision(6), y: +o.y.toPrecision(6), z: +o.z.toPrecision(6) })),
  });
  const run = (s) => {
    let last;
    for (let f = 0; f < 600; f++) {
      s.flight.step(DT, { right: f % 120 >= 60 });
      s.field.step(DT, ship(s.flight));
      const tg = s.targeting.step(DT, ship(s.flight), s.field, { lock: f % 180 < 90 });
      s.combat.step(DT, ship(s.flight), s.field, { fire: true, aim: tg.aim });
      last = snap(s, tg);
    }
    return last;
  };
  const a = run(mk());
  const b = run(mk());
  assert.equal(a, b);
});