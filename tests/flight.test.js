// Void Runner Flight - Phase 1 tests: FlightController (doc section 2).
import test from "node:test";
import assert from "node:assert/strict";
import { FlightController } from "../src/core/flight.js";
import { CONFIG } from "../src/core/config.js"; // I39

const DT = 1 / 60;
const STEP = (f, input, n = 1) => { for (let i = 0; i < n; i++) f.step(DT, input); };

test("forward z is monotonic and exact (2 steps)", () => {
  const f = new FlightController();
  f.step(DT, {});
  const one = 14 * DT;
  assert.equal(f.z, one);
  f.step(DT, {});
  assert.equal(f.z, one + one);
});

test("boost multiplier is active only while boosting", () => {
  const f = new FlightController();
  f.step(DT, { boost: true });
  assert.ok(f.boosting);
  const one = 14 * DT;
  assert.equal(f.z, (14 * 1.6) * DT);
  assert.ok(f.speed > 14 * 1.3);
  f.reset();
  assert.equal(f.speed, 14);
  assert.ok(!f.boosting);
});

test("boost cooldown blocks the re-trigger, then lifts", () => {
  const g = new FlightController();
  g.step(DT, { boost: true });
  STEP(g, {}, 170); // 2.83 s > 1.6 s duration
  assert.ok(!g.boosting, "boost ended after its duration");
  assert.ok(!g.boostReady, "cooldown still running");
  g.step(DT, { boost: true });
  assert.ok(!g.boosting, "re-trigger blocked during cooldown");
  STEP(g, {}, 240); // 4.0 s total since trigger
  assert.ok(g.boostReady);
  g.step(DT, { boost: true });
  assert.ok(g.boosting);
});

test("right steer moves the ship toward world -x (screen right for the chase camera)", () => {
  const f = new FlightController();
  STEP(f, { right: true }, 30);
  assert.ok(f.vx < 0);
  assert.ok(f.x < 0);
  const l = new FlightController();
  STEP(l, { left: true }, 30);
  assert.ok(l.vx > 0);
  const u = new FlightController();
  STEP(u, { up: true }, 30);
  assert.ok(Math.abs(u.vy) < 1e-9 && Math.abs(u.y - (CONFIG.flight.bounds.yFloor || 0)) < 1e-9, "I129 single-lane: up no longer lifts (deck-locked)");
});

test("lateral velocity approaches terminal accel/damping before the boundary", () => {
  const f = new FlightController();
  STEP(f, { right: true }, 60); // 1 s: |x| = 9.2, still inside the 11.2 ramp start
  const ek = Math.exp(-3.2 * DT);
  const terminal = 42 * DT * ek / (1 - ek); // discrete Euler fixed point, ~2.7% below 42/3.2
  assert.ok(Math.abs(f.x) < 11.2, "no boundary force yet");
  assert.ok(Math.abs(f.vx + terminal) < terminal * 0.05, "within 5% of discrete terminal");
  assert.ok(Math.abs(f.vx) < 22, "below maxSpeed");
});

test("banking: right turn -> positive bank; straight -> decays", () => {
  const f = new FlightController();
  STEP(f, { right: true }, 30);
  assert.ok(f.bank > 0.1);
  STEP(f, {}, 120);
  assert.ok(Math.abs(f.bank) < 0.02);
  assert.ok(Math.abs(f.vx) < 1);
});

test("soft boundary holds a 10 s full-throttle steer: no snap, settles, no runaway", () => {
  const f = new FlightController();
  let prevX = 0, maxStep = 0;
  for (let i = 0; i < 600; i++) {
    f.step(DT, { right: true });
    maxStep = Math.max(maxStep, Math.abs(f.x - prevX));
    prevX = f.x;
  }
  assert.ok(Math.abs(f.x) <= 14 + 1e-9, "settled at/inside the soft boundary");
  assert.ok(Math.abs(f.x) > 10, "pressed against the boundary");
  assert.ok(Math.abs(f.vx) < 0.5, "no runaway velocity at the boundary");
  assert.ok(maxStep < 22 * DT * 1.5, "no per-frame position snap");
});

test("releasing input eases the ship back toward center", () => {
  const f = new FlightController();
  STEP(f, { right: true }, 600);
  const xPressed = f.x;
  assert.ok(xPressed < 0);
  STEP(f, {}, 300); // 5 s straight
  assert.ok(f.x > xPressed + 1.5, "drifted back toward center (5 s release settles ~2.16 in from the boundary)");
});

test("reset restores the initial state", () => {
  const f = new FlightController();
  STEP(f, { right: true, up: true, boost: true }, 100);
  f.reset();
  assert.equal(f.x, 0); assert.equal(f.y, 0); assert.equal(f.z, 0);
  assert.equal(f.vx, 0); assert.equal(f.vy, 0); assert.equal(f.bank, 0);
  assert.equal(f.boostT, 0); assert.equal(f.boostCd, 0);
});

test("determinism: identical input sequence -> identical state", () => {
  const a = new FlightController(), b = new FlightController();
  for (let i = 0; i < 900; i++) {
    const s = {
      right: (i % 120) < 30,
      left: (i % 120) >= 60 && (i % 120) < 90,
      up: (i % 90) < 20,
      down: (i % 90) >= 45 && (i % 90) < 65,
      boost: i % 300 === 0,
    };
    a.step(DT, s);
    b.step(DT, s);
  }
  for (const k of ["x", "y", "z", "vx", "vy", "bank", "boostT", "boostCd"]) assert.equal(a[k], b[k]);
});

// I39: view-relative cockpit steering (input.viewRoll = the cockpit camera roll, rad)
test("I39: viewRoll 0 is bit-identical to omitting the field", () => {
  const f = new FlightController();
  const g = new FlightController();
  const seq = [ { right: true }, { up: true }, { right: true, up: true }, {}, { left: true, down: true }, { down: true }, { left: true, boost: true } ];
  for (const inp of seq) {
    f.step(DT, inp);
    g.step(DT, Object.assign({}, inp, { viewRoll: 0 }));
    for (const k of ["x", "y", "z", "vx", "vy", "bank", "boostT", "boostCd"]) assert.equal(f[k], g[k], k);
  }
});

const FLAT = JSON.parse(JSON.stringify(CONFIG));
FLAT.flight.lateral.damping = 0;
FLAT.flight.vertical.damping = 0;
FLAT.flight.bounds.halfW = 1e6;
FLAT.flight.bounds.halfH = 1e6;
FLAT.flight.bounds.yFloor = -1e6;
FLAT.flight.bounds.yFloorRamp = 0; // I124: deck floor off for the viewRoll purity asserts (yFloorRamp=0 -> 'y>=0' true at y=0 -> floor force 0, hard floor far below)

test("I39: viewRoll +PI/2 - up steers toward world +x, no vertical", () => {
  const f = new FlightController(FLAT);
  f.step(DT, { up: true, viewRoll: Math.PI / 2 });
  const V = CONFIG.flight.vertical.accel;
  assert.ok(Math.abs(f.vx - V * DT) < 1e-12, "up at +90deg roll accelerates world +x");
  assert.ok(Math.abs(f.vy) < 1e-12, "no vertical component");
});

test("I129: viewRoll -PI/2 - right (rolled fully vertical) is zeroed, single-lane", () => {
  const f = new FlightController(FLAT);
  f.step(DT, { right: true, viewRoll: -Math.PI / 2 });
  const L = CONFIG.flight.lateral.accel;
  assert.ok(Math.abs(f.vy) < 1e-12, "I129: fully-rolled-vertical right input is zeroed (single-lane)");
  assert.ok(Math.abs(f.vx) < 1e-12, "no horizontal component");
});

test("I129: viewRoll rotates the horizontal; vertical is zeroed (single-lane)", () => {
  const f = new FlightController(FLAT);
  f.step(DT, { right: true, up: true, viewRoll: 0.5 });
  const L = CONFIG.flight.lateral.accel, V = CONFIG.flight.vertical.accel;
  const rx = -Math.cos(0.5) * L + Math.sin(0.5) * V; // rotated horizontal (right->ix=-1, up->iy=+1)
  assert.ok(Math.abs(f.vx / DT - rx) < 1e-9, "horizontal = rotated horizontal (I129: vertical dropped)");
  assert.ok(Math.abs(f.vy) < 1e-9, "vertical zeroed (I129 single-lane)");
});
// I124 P2: asymmetric altitude bounds - the combat deck is a floor, the halfH a ceiling.
test("I129: full down is deck-locked immediately (single-lane)", () => {
  const f = new FlightController();
  f.y = 9; f.vy = 0;
  STEP(f, { down: true }, 300); // 5 s
  assert.ok(Math.abs(f.y - (CONFIG.flight.bounds.yFloor || 0)) < 1e-9, "I129 single-lane: deck-locked immediately (no descent)");
  assert.ok(f.vy === 0, "I129: vy pinned 0 by the deck re-lock");
});

test("I124: a resting ship at deck level is not lifted by the cushion (no input)", () => {
  const f = new FlightController();
  f.y = 0; f.vy = 0;
  STEP(f, {}, 60); // 1 s of nothing
  assert.ok(Math.abs(f.y) < 1e-9, "cushion gate holds a resting ship exactly on the deck");
});

test("I129: full up no longer climbs (deck-locked, single-lane)", () => {
  const f = new FlightController();
  f.y = 0; f.vy = 0;
  STEP(f, { up: true }, 300); // 5 s
  assert.ok(Math.abs(f.y - (CONFIG.flight.bounds.yFloor || 0)) < 1e-9, "I129 single-lane: up no longer climbs (deck-locked)");
  assert.ok(f.vy === 0, "I129: vy pinned 0 by the deck re-lock");
});

test("I129: re-lock pins y at the deck and kills v (single-lane)", () => {
  const f = new FlightController();
  f.y = -1; f.vy = -50;
  f.step(DT, {});
  const yf = CONFIG.flight.bounds.yFloor - CONFIG.flight.bounds.yFloorRamp * 0.15;
  assert.ok(Math.abs(f.y - (CONFIG.flight.bounds.yFloor || 0)) < 1e-9, "I129: deck re-lock pins y (re-lock wins over the hard floor)");
  assert.equal(f.vy, 0, "I129: downward velocity zeroed by the deck re-lock");
});

