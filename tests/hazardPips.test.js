// Skywake - Phase tests: off-screen hazard pips (I55). Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import { camBasis, hazardPips } from "../src/core/hazardPips.js";

const P = (x = 0, y = 0, z = 0) => ({ x, y, z });
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + " ~ " + b);

test("camBasis: looking +Z with up +Y gives fwd +Z, rgt +X, up +Y", () => {
  const b = camBasis(P(0, 0, -16), P(0, 0, 10), 0);
  near(b.fwd.x, 0); near(b.fwd.y, 0); near(b.fwd.z, 1);
  near(b.rgt.x, 1); near(b.rgt.y, 0); near(b.rgt.z, 0);
  near(b.up.x, 0); near(b.up.y, 1); near(b.up.z, 0);
});

test("camBasis: degenerate eye==target falls back to fwd +Z", () => {
  const b = camBasis(P(5, 5, 5), P(5, 5, 5), 0);
  near(b.fwd.z, 1);
});

test("camBasis: bank roll rotates rgt/up about fwd, fwd unchanged", () => {
  const b = camBasis(P(0, 0, -16), P(0, 0, 10), Math.PI / 2);
  near(b.fwd.x, 0); near(b.fwd.y, 0); near(b.fwd.z, 1, 1e-5);
  near(b.rgt.x, 0); near(b.rgt.y, 1); near(b.rgt.z, 0); // +X rotated to +Y
  near(b.up.x, -1); near(b.up.y, 0); near(b.up.z, 0);   // +Y rotated to -X
});

// A fixed camera basis for the hazardPips cases below: looking +Z from origin.
const CAM = { camPos: P(0, 0, 0), fwd: P(0, 0, 1), rgt: P(1, 0, 0), up: P(0, 1, 0) };
const FOVY = 68, ASPECT = 16 / 9;

test("hazardPips: on-screen threat is omitted", () => {
  const r = hazardPips({ ...CAM, fovY: FOVY, aspect: ASPECT, threats: [P(0, 0, 50), P(0, 5, 50)] });
  assert.equal(r.length, 0);
});

test("hazardPips: front-side off-screen threat -> edge pip, not behind", () => {
  const r = hazardPips({ ...CAM, fovY: FOVY, aspect: ASPECT, threats: [P(120, 0, 50)] });
  assert.equal(r.length, 1);
  assert.equal(r[0].behind, false);
  near(r[0].nx, 1, 1e-3); // clamped to the right edge
  near(r[0].ny, 0, 1e-3);
});

test("hazardPips: threat behind-right -> behind pip on the right edge", () => {
  const r = hazardPips({ ...CAM, fovY: FOVY, aspect: ASPECT, threats: [P(40, 0, -30)] });
  assert.equal(r.length, 1);
  assert.equal(r[0].behind, true);
  near(r[0].nx, 1, 1e-3); near(r[0].ny, 0, 1e-3);
});

test("hazardPips: dead-behind threat -> bottom-center (0,-1)", () => {
  const r = hazardPips({ ...CAM, fovY: FOVY, aspect: ASPECT, threats: [P(0, 0, -40)] });
  assert.equal(r.length, 1);
  assert.equal(r[0].behind, true);
  near(r[0].nx, 0, 1e-6); near(r[0].ny, -1, 1e-6);
});

test("hazardPips: a threat at the camera point is graceful (finite bottom-center, no blowup)", () => {
  const r = hazardPips({ ...CAM, fovY: FOVY, aspect: ASPECT, threats: [P(0, 0, 0)] });
  assert.equal(r.length, 1);
  assert.ok(Number.isFinite(r[0].nx) && Number.isFinite(r[0].ny) && Number.isFinite(r[0].dist));
  near(r[0].nx, 0); near(r[0].ny, -1); assert.equal(r[0].behind, true);
});

test("hazardPips: rear threats take the cap slots before front-side", () => {
  // 2 rear (near) + 2 front-side (near). maxCount 2 -> only the 2 rear survive.
  const r = hazardPips({
    ...CAM, fovY: FOVY, aspect: ASPECT, maxCount: 2,
    threats: [P(150, 0, 40), P(160, 0, 40), P(30, 0, -25), P(20, 0, -20)],
  });
  assert.equal(r.length, 2);
  assert.ok(r[0].behind && r[1].behind, "rear prioritized over front-side");
});

test("hazardPips: cap keeps the NEAREST rear threats first", () => {
  const r = hazardPips({
    ...CAM, fovY: FOVY, aspect: ASPECT, maxCount: 1,
    threats: [P(10, 0, -10), P(10, 0, -50)],
  });
  assert.equal(r.length, 1);
  near(r[0].dist, 10 * Math.SQRT2, 1e-3); // the closer one (z=-10)
});

test("hazardPips: position-invariant (same relative geometry at two z's)", () => {
  const mk = (camZ, thZ) => hazardPips({
    camPos: P(0, 0, camZ), fwd: P(0, 0, 1), rgt: P(1, 0, 0), up: P(0, 1, 0),
    fovY: FOVY, aspect: ASPECT, threats: [P(200, 0, thZ)],
  });
  const a = mk(0, 40), b = mk(12345.7, 12385.7);
  assert.equal(a.length, b.length);
  near(a[0].nx, b[0].nx, 1e-6); near(a[0].ny, b[0].ny, 1e-6);
});
