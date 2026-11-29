// Void Runner Flight - Phase 1 tests: CameraRig (doc section 3).
import test from "node:test";
import assert from "node:assert/strict";
import { CameraRig } from "../src/core/cameraRig.js";

const DT = 1 / 60;
const ship = (x0 = 0) => ({ x: x0, y: 0, z: 0, bank: 0 });
const fly = (r, s, n) => { for (let i = 0; i < n; i++) { s.z += 14 * DT; r.step(DT, s); } };

test("reset places the rig behind + above the ship, looking ahead", () => {
  const r = new CameraRig();
  assert.equal(r.x, 0); assert.equal(r.y, 7); assert.equal(r.z, -16);
  assert.equal(r.lookX, 0); assert.equal(r.lookY, 0); assert.equal(r.lookZ, 10);
});

test("steady-state offsets converge and are invariant at constant speed", () => {
  const r = new CameraRig();
  const s = ship();
  fly(r, s, 120); // t = 2 s
  const off1 = { x: r.x - s.x, y: r.y - s.y, z: r.z - s.z, lz: r.lookZ - s.z };
  fly(r, s, 180); // t = 5 s
  const off2 = { x: r.x - s.x, y: r.y - s.y, z: r.z - s.z, lz: r.lookZ - s.z };
  for (const k of ["x", "y", "z", "lz"]) assert.ok(Math.abs(off1[k] - off2[k]) < 1e-4, k + " invariant");
  // sanity bounds (the first-order lag at 14 u/s with lambda 7 is v/lambda = 2)
  assert.ok(off1.x > -0.01 && off1.x < 0.01);
  assert.ok(Math.abs(off1.y - 7) < 0.01);
  assert.ok(off1.z < 0 && off1.z > -20, "camera stays behind the ship, lag bounded");
  assert.ok(off1.lz > 4 && off1.lz < 10.01, "look target stays ahead of the ship");
});

test("look target stays ahead of the ship at all times", () => {
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 600; i++) {
    s.z += 14 * DT;
    r.step(DT, s);
    assert.ok(r.lookZ > s.z);
  }
});

test("banking shifts the camera subtly, toward the turn", () => {
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 240; i++) { s.z += 14 * DT; s.bank = 0.4; r.step(DT, s); }
  const offBanked = r.x - s.x;
  const r0 = new CameraRig();
  const s0 = ship();
  for (let i = 0; i < 240; i++) { s0.z += 14 * DT; r0.step(DT, s0); }
  const offLevel = r0.x - s0.x;
  assert.ok(offBanked > 0.1, "camera responds to bank");
  assert.ok(Math.abs(offBanked - offLevel) < 2.5, "subtle: well under a meter of extra shift");
});

test("determinism + reset", () => {
  const a = new CameraRig(), b = new CameraRig();
  const sa = ship(3), sb = ship(3);
  for (let i = 0; i < 300; i++) {
    sa.z += 14 * DT; sa.bank = Math.sin(i * 0.1) * 0.5;
    sb.z += 14 * DT; sb.bank = Math.sin(i * 0.1) * 0.5;
    a.step(DT, sa); b.step(DT, sb);
  }
  for (const k of ["x", "y", "z", "lookX", "lookY", "lookZ"]) assert.equal(a[k], b[k]);
  a.reset();
  assert.equal(a.y, 7); assert.equal(a.z, -16); assert.equal(a.lookZ, 10);
});