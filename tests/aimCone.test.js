// Void Runner Flight - I66 P1 aimCone pins: the bounded-cone pointer aim.
import test from "node:test";
import assert from "node:assert/strict";
import { aimDir, AimCone } from "../src/core/aimCone.js";
import { CONFIG } from "../src/core/config.js";
const A = CONFIG.aim;
const DT = 1 / 60;

test("aimDir: dead center is +Z exactly", () => {
  const d = aimDir(0, 0);
  assert.ok(d.x === 0 && d.y === 0 && d.z === 1);
});
test("aimDir: screen-right aims to world -x (flight.js x flip)", () => {
  const d = aimDir(1, 0);
  assert.ok(d.x < -0.4, "right mouse -> -x (" + d.x.toFixed(3) + ")");
  assert.ok(d.y === 0);
  assert.ok(d.z > 0);
});
test("aimDir: screen-up aims to world +y", () => {
  const d = aimDir(0, 1);
  assert.ok(d.y > 0.3, "up mouse -> +y (" + d.y.toFixed(3) + ")");
  assert.ok(d.x === 0);
});
test("aimDir: unit length on a 25x25 ndc grid", () => {
  for (let i = -25; i <= 25; i++) for (let j = -25; j <= 25; j++) {
    const d = aimDir(i / 25, j / 25);
    assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9);
  }
});
test("aimDir: cone bound - max deflection from +Z over the whole grid", () => {
  const cap = Math.asin(Math.hypot(Math.sin(A.maxYaw), Math.sin(A.maxPitch)));
  let worst = 0;
  for (let i = -25; i <= 25; i++) for (let j = -25; j <= 25; j++) {
    const d = aimDir(i / 25, j / 25);
    const ang = Math.acos(Math.min(1, d.z));
    worst = Math.max(worst, ang);
  }
  assert.ok(worst <= cap + 1e-9, "worst " + worst.toFixed(4) + " <= " + cap.toFixed(4));
  assert.ok(worst > 0.55, "the grid actually reaches near the cap");
});
test("AimCone: rests at +Z, step(0,0) stays exactly", () => {
  const c = new AimCone();
  for (let i = 0; i < 120; i++) c.step(DT, 0, 0);
  assert.ok(c.x === 0 && c.y === 0 && c.z === 1);
});
test("AimCone: converges to the target on the cone", () => {
  const c = new AimCone();
  let a = null;
  for (let i = 0; i < 300; i++) a = c.step(DT, 1, 0.5);
  const t = aimDir(1, 0.5);
  assert.ok(Math.abs(a.x - t.x) < 1e-6 && Math.abs(a.y - t.y) < 1e-6 && Math.abs(a.z - t.z) < 1e-6);
});
test("AimCone: smoothing is a glide (one frame does not snap)", () => {
  const c = new AimCone();
  const a = c.step(DT, 1, 0);
  const t = aimDir(1, 0);
  assert.ok(Math.abs(a.x - t.x) > 0.05, "one frame does not snap");
});
test("AimCone: reset returns to the nose", () => {
  const c = new AimCone();
  for (let i = 0; i < 60; i++) c.step(DT, 1, -0.5);
  c.reset();
  assert.equal(c.x, 0); assert.equal(c.y, 0); assert.equal(c.z, 1);
});
test("AimCone: twin-run determinism", () => {
  const a = new AimCone(), b = new AimCone();
  for (let i = 0; i < 600; i++) {
    const u = Math.sin(i * 0.13), v = Math.cos(i * 0.07);
    a.step(DT, u, v); b.step(DT, u, v);
  }
  assert.equal(a.x, b.x); assert.equal(a.y, b.y); assert.equal(a.z, b.z);
});
