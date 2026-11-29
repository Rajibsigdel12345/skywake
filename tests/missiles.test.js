// I9 missile pins (tests/missiles.test.js): launch + cooldown, straight
// flight without a target, expiry, the turn-rate limit (measured), a kill of
// a moving target, no re-acquire on a dead target, and twin-run determinism.
// World isolation: field.nextSeg is set far ahead so no natural segment
// spawns interfere (static-geometry tests never step the field).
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
    missiles: s.combat.missiles.map((m) => ({ x: +m.x.toPrecision(6), y: +m.y.toPrecision(6), z: +m.z.toPrecision(6), vx: +m.vx.toPrecision(6), vy: +m.vy.toPrecision(6), vz: +m.vz.toPrecision(6), life: +m.life.toPrecision(6), targetId: m.targetId })),
    items: s.field.items.map((o) => ({ id: o.id, size: o.size, kind: o.kind, x: +o.x.toPrecision(6), y: +o.y.toPrecision(6), z: +o.z.toPrecision(6), hp: o.hp, dead: o.dead, frag: o.frag })),
  };
}

test("I9: a missile launches into a clear world and re-launch needs the cooldown", () => {
  const s = setup(21);
  const ev1 = s.combat.step(DT, ship(s.flight), s.field, { missile: true });
  assert.equal(ev1.missiles, 1);
  assert.equal(s.combat.missiles.length, 1);
  const m = s.combat.missiles[0];
  const sp = Math.hypot(m.vx, m.vy, m.vz);
  assert.ok(Math.abs(sp - CONFIG.combat.missile.speed) < 1e-9, "constant speed");
  assert.ok(Math.abs(m.vz - CONFIG.combat.missile.speed) < 1e-9, "straight ahead");
  // held on the next frame: cooldown blocks the second launch
  for (let f = 0; f < 60; f++) {
    s.combat.step(DT, ship(s.flight), s.field, { missile: true });
  }
  assert.equal(s.combat.missiles.length, 1, "cooldown blocks re-launch");
  // after the cooldown elapses, holding fires again
  for (let f = 0; f < 72; f++) {
    s.combat.step(DT, ship(s.flight), s.field, { missile: true });
    if (s.combat.missiles.length > 1) break;
  }
  assert.ok(s.combat.missiles.length > 1, "re-launch after cooldown");
});

test("I9: without a target the missile flies straight for its life and expires", () => {
  const s = setup(22);
  s.combat.step(DT, ship(s.flight), s.field, { missile: true });
  const z0 = s.combat.missiles[0].z;
  for (let f = 0; f < 180; f++) {
    s.combat.step(DT, ship(s.flight), s.field, {});
    const m = s.combat.missiles[0];
    if (!m) break;
    assert.equal(m.vx, 0, "no lateral turn");
    assert.equal(m.vy, 0, "no vertical turn");
    assert.equal(m.vz, CONFIG.combat.missile.speed, "no speed change");
  }
  // 180 frames = 3.0 s of straight flight: z advanced exactly speed*3.0
  // (the first step already moved it, so measure the delta)
  const m = s.combat.missiles[0];
  assert.ok(m, "still alive at 3.0 s (life 4.0)");
  assert.ok(Math.abs((m.z - z0) - CONFIG.combat.missile.speed * 3.0) < 1e-6, "exact straight distance");
  // run past the life: gone
  for (let f = 0; f < 120; f++) s.combat.step(DT, ship(s.flight), s.field, {});
  assert.equal(s.combat.missiles.length, 0, "expired at 4.0 s");
});

test("I9: per-frame rotation never exceeds turnRate*dt and reaches the limit", () => {
  const s = setup(23);
  const rock = s.field.makeAsteroid("S", 12, 0, 30, 0, 0, 0, new RNG(3));
  s.field.items.push(rock); // static: the field is never stepped
  s.combat.step(DT, ship(s.flight), s.field, { missile: true, missileTarget: rock.id });
  const maxTurn = CONFIG.combat.missile.turnRate * DT;
  let prev = null;
  let observedMax = 0;
  for (let f = 0; f < 120; f++) {
    s.combat.step(DT, ship(s.flight), s.field, {});
    const m = s.combat.missiles[0];
    if (!m) break;
    const sp = Math.hypot(m.vx, m.vy, m.vz);
    const d = { x: m.vx / sp, y: m.vy / sp, z: m.vz / sp };
    if (prev) {
      let dot = prev.x * d.x + prev.y * d.y + prev.z * d.z;
      if (dot > 1) dot = 1;
      if (dot < -1) dot = -1;
      const turn = Math.acos(dot);
      assert.ok(turn <= maxTurn + 1e-9, "turn rate limit: " + turn + " <= " + maxTurn);
      observedMax = Math.max(observedMax, turn);
    }
    prev = d;
  }
  assert.ok(observedMax >= maxTurn - 1e-9, "actually turning at the limit, not below it");
});

test("I9: a missile kills a moving M-asteroid for its score", () => {
  const s = setup(24);
  const rock = s.field.makeAsteroid("M", 6, 0, 40, -4, 0, 0, new RNG(4));
  s.field.items.push(rock);
  let destroyed = 0, score = 0, frames = -1;
  for (let f = 0; f < 480; f++) {
    s.flight.step(DT, {});
    s.field.step(DT, ship(s.flight));
    const t = s.field.items.find((o) => o.id === rock.id && !o.dead);
    const ev = s.combat.step(DT, ship(s.flight), s.field, {
      missile: true,
      missileTarget: t ? t.id : null,
    });
    if (ev.destroyed.some((d) => d.id === rock.id)) { destroyed++; score += ev.destroyed.reduce((a, d) => a + d.score, 0); frames = f + 1; }
    if (destroyed) break;
  }
  assert.equal(destroyed, 1, "the missile hit the moving rock");
  assert.equal(score, CONFIG.combat.score.M, "M score for the missile kill");
  assert.ok(frames >= 0 && frames < 240, "killed within 4 s: " + frames);
});

test("I9: a dead target id makes the missile fly straight (no re-acquire)", () => {
  const s = setup(25);
  const rock = s.field.makeAsteroid("S", 8, 0, 30, 0, 0, 0, new RNG(5));
  s.field.items.push(rock);
  rock.dead = true; // already dead at launch
  s.combat.step(DT, ship(s.flight), s.field, { missile: true, missileTarget: rock.id });
  const m = s.combat.missiles[0];
  assert.equal(m.targetId, null, "dead target dropped at launch step");
  assert.ok(Math.abs(m.vz - CONFIG.combat.missile.speed) < 1e-9, "straight flight");
});

test("I9: missile cap - no launches past the live cap", () => {
  const s = setup(26);
  // default timing (cd 1.2 s, life 4.0 s) can never exceed 4 live missiles
  // (floor(4.0/1.2)+1); even cd 0.5 s falls short of the cap because float
  // timing stretches the launch spacing to ~31 frames (measured peak 5): the
  // first missile is ahead-culled one frame before the 6th launches. cd 0.3 s
  // reaches the cap exactly (measured peak 6, never above).
  s.combat = new Combat({ ...CONFIG.combat, missile: { ...CONFIG.combat.missile, cooldown: 0.3, life: 10.0 } });
  let peak = 0;
  for (let f = 0; f < 240; f++) {
    s.combat.step(DT, ship(s.flight), s.field, { missile: true });
    peak = Math.max(peak, s.combat.missiles.length);
  }
  assert.ok(peak <= CONFIG.combat.missile.max, "cap held: " + peak);
  assert.equal(peak, CONFIG.combat.missile.max, "cap actually reached");
});

test("I9: twin same-seed runs with missiles are frame-identical (natural world)", () => {
  const a = live(555), b = live(555);
  const run = (s) => {
    for (let f = 0; f < 600; f++) {
      const fire = (f % 90) < 45;
      const missile = (f % 180) < 90;
      s.flight.step(DT, {});
      s.field.step(DT, ship(s.flight));
      const t = s.field.items.find((o) => !o.dead && o.z > s.flight.z + 20);
      s.combat.step(DT, ship(s.flight), s.field, {
        fire, missile,
        missileTarget: t ? t.id : null,
      });
    }
  };
  run(a); run(b);
  assert.deepEqual(snapshot(a), snapshot(b));
  assert.ok(a.combat.missiles.length >= 0);
});