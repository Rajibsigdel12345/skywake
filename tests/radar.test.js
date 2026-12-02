// Skywake - I132: 360-degree threat radar (radarBlips). Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import { radarBlips } from "../src/core/radar.js";

const S = { x: 0, y: 0, z: 0 };
const item = (x, y, z, extra = {}) => Object.assign({ x, y, z, dead: false, kind: "asteroid" }, extra);
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + " ~ " + b);

test("I132: forward item (+z) plots at the TOP of the dial, right item (+x) at the right edge", () => {
  const out = radarBlips({ ship: S, items: [item(0, 0, 50), item(50, 0, 0)], range: 100 });
  assert.equal(out.length, 2);
  // priority: both asteroids, nearer (z50 == x50 distance 50) tie -> input order: forward first
  near(out[0].nx, 0); near(out[0].ny, -0.5); near(out[0].dist, 50);
  near(out[1].nx, 0.5); near(out[1].ny, 0);
});

test("I132: behind item (-z) plots at the BOTTOM; left item (-x) at the left edge", () => {
  const out = radarBlips({ ship: S, items: [item(0, 0, -75), item(-40, 0, 0)], range: 100 });
  // same class -> nearest first: left (40) before behind (75)
  near(out[0].nx, -0.4); near(out[0].ny, 0); near(out[0].dist, 40);
  near(out[1].nx, 0); near(out[1].ny, 0.75); near(out[1].dist, 75); // dead behind -> bottom
});

test("I132: blip radius = dist/range (dial edge at range)", () => {
  const out = radarBlips({ ship: S, items: [item(0, 0, 100), item(0, 0, 10)], range: 100 });
  // same class -> nearest first
  near(out[0].dist, 10); near(Math.hypot(out[0].nx, out[0].ny), 0.1);
  near(out[1].dist, 100); near(Math.hypot(out[1].nx, out[1].ny), 1.0); // dial edge at range
});

test("I132: items past range are dropped; dead items never plot", () => {
  const out = radarBlips({
    ship: S, range: 100,
    items: [item(0, 0, 120), item(0, 0, 10, { dead: true }), item(0, 0, 10)],
  });
  assert.equal(out.length, 1);
  near(out[0].dist, 10);
});

test("I132: threat class keeps cap slots before hazards (boss > enemy > bullet > comet > asteroid)", () => {
  const out = radarBlips({
    ship: S, range: 100, maxBlips: 3,
    items: [
      item(0, 0, 5, { kind: "asteroid" }),
      item(0, 0, 5, { kind: "comet" }),
      item(0, 0, 5, { kind: "enemy" }),
      item(0, 0, 5, { kind: "boss" }),
      item(0, 0, 5, { kind: "asteroid", golden: true }),
      item(0, 0, 5, { kind: "asteroid", frag: true }),
    ],
    bullets: [{ x: 0, y: 0, z: 5 }],
  });
  assert.deepEqual(out.map((b) => b.kind), ["boss", "enemy", "bullet"]);
});

test("I132: kind mapping - golden/frag flags, bullets, within-class distance order", () => {
  const out = radarBlips({
    ship: S, range: 100,
    items: [
      item(30, 0, 0, { golden: true }),
      item(10, 0, 0, { frag: true }),
      item(20, 0, 0),
    ],
  });
  assert.deepEqual(out.map((b) => b.kind), ["golden", "fragment", "asteroid"]);
  assert.ok(out[1].dist < out[0].dist); // within-class nearest first (frag 10 < golden 30)
});

test("I132: altitude (y) offsets do not break the dial (forward still up at the right radius)", () => {
  const out = radarBlips({ ship: S, items: [item(0, 30, 80)], range: 100 });
  near(out[0].nx, 0);
  near(out[0].ny, -Math.hypot(0, 30, 80) / 100);
  near(out[0].dist, Math.hypot(30, 80));
});

test("I132: deterministic - same input twice gives identical output", () => {
  const a = {
    ship: S, range: 100,
    items: [item(10, 0, -20), item(-10, 0, 20, { kind: "comet" }), item(0, 0, 5)],
    bullets: [{ x: 5, y: 0, z: -5 }],
  };
  const r1 = radarBlips(a); const r2 = radarBlips(a);
  assert.deepEqual(r1, r2);
});

test("I132: defaults - range 100 / maxBlips 24 when omitted", () => {
  const out = radarBlips({ ship: S, items: [item(0, 0, 99)] });
  assert.equal(out.length, 1); near(out[0].dist, 99);
  const many = radarBlips({ ship: S, items: Array.from({ length: 40 }, (_, i) => item(0, 0, 1 + i)) });
  assert.equal(many.length, 24);
});
