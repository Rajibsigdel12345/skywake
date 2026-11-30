// Void Runner Flight - Phase 1 tests: CameraRig (doc section 3).
import test from "node:test";
import assert from "node:assert/strict";
import { CameraRig } from "../src/core/cameraRig.js";
import { CONFIG } from "../src/core/config.js";
const CONFIG_CAMERA = CONFIG.camera; // I38: cockpit offset/fov values

const DT = 1 / 60;
const ship = (x0 = 0) => ({ x: x0, y: 0, z: 0, bank: 0 });
const fly = (r, s, n) => { for (let i = 0; i < n; i++) { s.z += 14 * DT; r.step(DT, s); } };

test("reset places the rig behind + above the ship, looking ahead", () => {
  const r = new CameraRig();
  assert.equal(r.x, 0); assert.equal(r.y, 7.0); assert.equal(r.z, -17); // I74 re-pin WITH MEASUREMENT (9.5/-20 -> 7.0/-17)
  assert.equal(r.lookX, 0); assert.equal(r.lookY, 2.8); // I69+I74: rest-pose look target = aimUp (re-pin WITH MEASUREMENT: 2.2 -> 2.8)
  assert.equal(r.lookZ, 14);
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
  assert.ok(Math.abs(off1.y - 7.0) < 0.01); // I74 re-pin WITH MEASUREMENT
  assert.ok(off1.z < 0 && off1.z > -26, "camera stays behind the ship, lag bounded");
  assert.ok(off1.lz > 4 && off1.lz < 14.01, "look target stays ahead of the ship");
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
  assert.equal(a.y, 7.0); assert.equal(a.z, -17); assert.equal(a.lookZ, 14); // I74 re-pin WITH MEASUREMENT
});

// I38: cockpit (first-person) view mode + view-invariance proof.
test("I38: cockpit is rigid - camera = ship + offset exactly, no lag, roll = bank", () => {
  const r = new CameraRig();
  r.setMode("cockpit");
  const s1 = { x: 3.5, y: -2, z: 100, bank: 0.35 };
  r.step(DT, s1);
  const k = CONFIG_CAMERA.cockpit;
  assert.equal(r.x, 3.5);
  assert.equal(r.y, -2 + k.height);
  assert.equal(r.z, 100 + k.z);
  assert.equal(r.lookZ, 100 + k.lookAhead);
  assert.equal(r.roll, 0.35);
  // still rigid after many steps at speed + turning
  for (let i = 0; i < 300; i++) { s1.x += 0.3; s1.z += 14 * DT; s1.bank = Math.sin(i * 0.05) * 0.6; r.step(DT, s1); }
  assert.ok(Math.abs(r.x - s1.x) < 1e-9, "no x lag");
  assert.ok(Math.abs(r.y - (s1.y + k.height)) < 1e-9, "no y lag");
  assert.ok(Math.abs(r.z - (s1.z + k.z)) < 1e-9, "no z lag");
  assert.equal(r.roll, Math.sin(299 * 0.05) * 0.6, "roll tracks bank exactly");
});

test("I38: setMode('cockpit') snaps the pose (first-person cut is instant)", () => {
  const r = new CameraRig();
  const s1 = { x: 1, y: 0, z: 50, bank: 0 };
  for (let i = 0; i < 60; i++) { s1.z += 14 * DT; r.step(DT, s1); } // mid-chase, transient
  r.setMode("cockpit");
  r.step(DT, s1);
  const k = CONFIG_CAMERA.cockpit;
  assert.equal(r.x, 1);
  assert.equal(r.y, k.height);
  assert.equal(r.z, s1.z + k.z);
});

test("I38: toggling back to chase re-converges to the chase steady state", () => {
  const r = new CameraRig();
  const s1 = { x: 0, y: 0, z: 0, bank: 0 };
  for (let i = 0; i < 300; i++) { s1.z += 14 * DT; r.step(DT, s1); }
  r.setMode("cockpit");
  for (let i = 0; i < 120; i++) { s1.z += 14 * DT; r.step(DT, s1); }
  r.setMode("chase");
  for (let i = 0; i < 600; i++) { s1.z += 14 * DT; r.step(DT, s1); } // 10 s >> 1/lambda
  assert.ok(Math.abs(r.y - (s1.y + 7.0)) < 1e-3, "height re-converged"); // I74 re-pin WITH MEASUREMENT
  assert.ok(r.z < s1.z - 17 + 6 && r.z > s1.z - 17 - 6, "pulled back behind the ship (I74 re-pin WITH MEASUREMENT: followDist 20 -> 17)");
  assert.ok(r.lookZ > s1.z, "looking ahead again");
  assert.ok(Math.abs(r.roll) < 1e-6, "roll unwound");
});

test("I38: position invariance - the view is the same wherever the ship is (z=0 vs z=12345.7)", () => {
  // Same input sequence, ships starting 12,345.7 units apart. The chase
  // recurrence never sees the ship's absolute z, so the relative pose must
  // match to machine precision once both have converged.
  const a = new CameraRig(), b = new CameraRig();
  const sa = { x: 0, y: 0, z: 0, bank: 0 };
  const sb = { x: 0, y: 0, z: 12345.7, bank: 0 };
  for (let i = 0; i < 1200; i++) {
    sa.z += 14 * DT; sb.z += 14 * DT;
    if (i > 600) { sa.bank = sb.bank = 0.3; sa.x = 2; sb.x = 2; }
    a.step(DT, sa); b.step(DT, sb);
  }
  for (const k of ["x", "y", "z"]) {
    const ra = a[k] - sa[k], rb = b[k] - sb[k];
    assert.ok(Math.abs(ra - rb) < 1e-9, k + " relative pose identical at both positions");
  }
  const la = { x: a.lookX - sa.x, y: a.lookY - sa.y, z: a.lookZ - sa.z };
  const lb = { x: b.lookX - sb.x, y: b.lookY - sb.y, z: b.lookZ - sb.z };
  for (const k of ["x", "y", "z"]) assert.ok(Math.abs(la[k] - lb[k]) < 1e-9, "look " + k);
  // and the camera -> ship view vector itself (what the player actually sees)
  const va = [sa.x - a.x, sa.y - a.y, sa.z - a.z];
  const vb = [sb.x - b.x, sb.y - b.y, sb.z - b.z];
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(va[i] - vb[i]) < 1e-9, "view vector " + i);
});

test("I38: reset preserves the mode; unknown mode throws", () => {
  const r = new CameraRig();
  r.setMode("cockpit");
  r.reset();
  const k = CONFIG_CAMERA.cockpit;
  assert.equal(r.mode, "cockpit");
  assert.equal(r.y, k.height);
  assert.equal(r.z, k.z);
  assert.equal(r.lookZ, k.lookAhead);
  r.setMode("chase");
  r.reset();
  assert.equal(r.y, 7.0);
  assert.equal(r.z, -17); // I74 re-pin WITH MEASUREMENT
  assert.equal(r.lookZ, 14);
  assert.throws(() => r.setMode("orbit"));
});

// I69: altitude-locked chase framing - the camera resists ship altitude (yFollow F),
// so the ship sweeps the frame as an altitude meter while the look target carries aimUp.
test("I69: chase framing resists altitude - exact steady states at y=+9 / 0 / -9", () => {
  const c = CONFIG_CAMERA;
  const F = c.yFollow;
  const cases = [
    { y: 9,  camY: 9 * F + c.height,  lookY: 9 * F + c.aimUp },
    { y: 0,  camY: c.height,           lookY: c.aimUp },
    { y: -9, camY: -9 * F + c.height,  lookY: -9 * F + c.aimUp },
  ];
  for (const t of cases) {
    const r = new CameraRig();
    const s = { x: 0, y: t.y, z: 0, bank: 0 };
    for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s); }
    assert.ok(Math.abs(r.y - t.camY) < 1e-3, `y=${t.y} camY ${r.y} -> ${t.camY}`);
    assert.ok(Math.abs(r.lookY - t.lookY) < 1e-3, `y=${t.y} lookY ${r.lookY} -> ${t.lookY}`);
  }
});

test("I69: camera pitch is rigid - the camY-lookY gap is exactly height - aimUp at all times", () => {
  // F_pos == F_look makes both recurrences lag by the same factor, so the vertical
  // camera->look gap converges to (height - aimUp) from the reset pose and stays there:
  // constant pitch, world parallaxes, ship reads as the altitude meter.
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  const s = { x: 0, y: 0, z: 0, bank: 0 };
  for (let i = 0; i < 600; i++) {
    s.y = Math.sin(i / 40) * 9; // full altitude swing
    s.z += 14 * DT;
    r.step(DT, s);
    assert.ok(Math.abs((r.y - r.lookY) - (c.height - c.aimUp)) < 1e-9, "pitch gap exact at step " + i);
  }
});

// I70: boost FOV punch - the chase fov damps to fovBoost while boosting and back to
// fov on release; the punch is projection-only (no position/look change) and the
// I69 pitch-gap invariant holds under boost.
test("I70: chase fov at rest is exactly the base fov", () => {
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  fly(r, ship(), 600);
  assert.ok(Math.abs(r.fov() - c.fov) < 1e-9, "rest fov " + r.fov() + " -> " + c.fov);
});

test("I70: chase fov damps to fovBoost while boosting (exact steady state)", () => {
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s, true); }
  assert.ok(Math.abs(r.fov() - c.fovBoost) < 1e-9, "boost fov " + r.fov() + " -> " + c.fovBoost);
});

test("I70: the fov punch moves nothing - position/look identical with vs without boost", () => {
  const a = new CameraRig(), b = new CameraRig();
  const sa = ship(), sb = ship();
  for (let i = 0; i < 300; i++) {
    sa.z += 14 * DT; sb.z += 14 * DT;
    a.step(DT, sa);
    b.step(DT, sb, true);
  }
  for (const k of ["x", "y", "z", "lookX", "lookY", "lookZ", "roll"]) assert.equal(a[k], b[k], k + " unchanged by boost");
  assert.ok(Math.abs(a.fov() - b.fov()) > 10, "but the fov differs (68 -> 80 punch)");
});

test("I70: the I69 pitch-gap invariant holds under boost (rigid pitch, projection-only punch)", () => {
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 600; i++) {
    s.y = Math.sin(i / 40) * 9;
    s.z += 14 * DT;
    r.step(DT, s, true);
    assert.ok(Math.abs((r.y - r.lookY) - (c.height - c.aimUp)) < 1e-9, "pitch gap exact under boost at step " + i);
  }
});

test("I70: cockpit fov() is the fixed cockpit fov, boost or not", () => {
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  r.setMode("cockpit");
  const s = ship();
  assert.equal(r.fov(), c.cockpit.fov);
  for (let i = 0; i < 120; i++) { s.z += 14 * DT; r.step(DT, s, true); }
  assert.equal(r.fov(), c.cockpit.fov);
});
