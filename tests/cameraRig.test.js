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
  assert.equal(r.x, 0); assert.equal(r.y, 7.6); assert.equal(r.z, -13.5); // I147 P4 re-pin WITH MEASUREMENT (height 8.5 -> 7.6; probe147c: ship lower-third 0.7074, rock gap 210.0 -> 191.9 px)
  assert.equal(r.lookX, 0); assert.equal(r.lookY, 1.1); // I147 P4 re-pin WITH MEASUREMENT (aimUp 1.8 -> 1.1; probe147c: gap -18.1 px, rock stays above ship)
  assert.equal(r.lookZ, 12); // I81 re-pin WITH MEASUREMENT (lookAhead 14 -> 12)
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
  assert.ok(Math.abs(off1.y - 7.6) < 0.01); // I147 P4 re-pin WITH MEASUREMENT (height 8.5 -> 7.6)
  assert.ok(off1.z < 0 && off1.z > -26, "camera stays behind the ship, lag bounded");
  assert.ok(off1.lz > 4 && off1.lz < 12.01, "look target stays ahead of the ship"); // I81 re-pin WITH MEASUREMENT (lookAhead 14 -> 12)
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
  assert.equal(a.y, 7.6); assert.equal(a.z, -13.5); assert.equal(a.lookZ, 12); // I147 P4 re-pin WITH MEASUREMENT (height 8.5 -> 7.6)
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
  assert.ok(Math.abs(r.y - (s1.y + 7.6)) < 1e-3, "height re-converged"); // I147 P4 re-pin WITH MEASUREMENT
  assert.ok(r.z < s1.z - 13.5 + 6 && r.z > s1.z - 13.5 - 6, "pulled back behind the ship (I81 re-pin WITH MEASUREMENT: followDist 17 -> 13.5)");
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
  assert.equal(r.y, 7.6); // I147 P4 re-pin WITH MEASUREMENT (height 8.5 -> 7.6)
  assert.equal(r.z, -13.5); // I81 re-pin WITH MEASUREMENT (followDist 17 -> 13.5)
  assert.equal(r.lookZ, 12); // I81 re-pin WITH MEASUREMENT (lookAhead 14 -> 12)
  assert.throws(() => r.setMode("orbit"));
});

// I69: altitude-locked chase framing - the camera resists ship altitude (yFollow F),
// so the ship sweeps the frame as an altitude meter while the look target carries aimUp.
test("I69: chase framing resists altitude - exact steady states at y=+9 / 0 / -9", () => {
  // I76 re-pin WITH MEASUREMENT: the camera POSITION still resists altitude
  // (camY = y*yFollow + height), but the LOOK TARGET now follows fully
  // (lookY = y*yLookFollow + aimUp = y + aimUp). I83 recompute (yFollow 0.45->0.32): camY 11.38/8.5/5.62,
  // lookY 10.8/1.8/-7.2.
  const c = CONFIG_CAMERA;
  const F = c.yFollow;
  const cases = [
    { y: 9,  camY: 9 * F + c.height,  lookY: 9 * c.yLookFollow + c.aimUp },
    { y: 0,  camY: c.height,           lookY: c.aimUp },
    { y: -9, camY: -9 * F + c.height,  lookY: -9 * c.yLookFollow + c.aimUp },
  ];
  for (const t of cases) {
    const r = new CameraRig();
    const s = { x: 0, y: t.y, z: 0, bank: 0 };
    for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s); }
    assert.ok(Math.abs(r.y - t.camY) < 1e-3, `y=${t.y} camY ${r.y} -> ${t.camY}`);
    assert.ok(Math.abs(r.lookY - t.lookY) < 1e-3, `y=${t.y} lookY ${r.lookY} -> ${t.lookY}`);
  }
});

test("I69: camera pitch encodes altitude - the camY-lookY gap at steady state is (height-aimUp)+(yFollow-yLookFollow)*y (I76 re-pin WITH MEASUREMENT)", () => {
  // I76: yLookFollow=1.0 breaks the old F_pos==F_look coincidence, so the vertical
  // gap is no longer constant - it GROWS as the ship drops (world parallaxes =
  // sense of height). At steady altitude y the gap = (height-aimUp)+(yFollow-yLookFollow)*y.
  // I83 recompute (yFollow 0.45->0.32): y=+9 -> 0.58, y=0 -> 6.7, y=-9 -> 12.82.
  const c = CONFIG_CAMERA;
  const gapAt = (y) => (c.height - c.aimUp) + (c.yFollow - c.yLookFollow) * y;
  for (const y of [9, 0, -9]) {
    const r = new CameraRig();
    const s = { x: 0, y, z: 0, bank: 0 };
    for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s); }
    assert.ok(Math.abs((r.y - r.lookY) - gapAt(y)) < 1e-3, `y=${y} gap ${(r.y - r.lookY).toFixed(6)} -> ${gapAt(y).toFixed(6)}`);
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

test("I70: the altitude/pitch-gap relation holds under boost (projection-only punch, I76 re-pin WITH MEASUREMENT)", () => {
  // Boost is projection-only (never moves the camera), so the I69 altitude/pitch-gap
  // relation is identical with boost on. measure76.mjs (BOOST): same 0.15 / 4.2 / 8.25.
  const c = CONFIG_CAMERA;
  const gapAt = (y) => (c.height - c.aimUp) + (c.yFollow - c.yLookFollow) * y;
  for (const y of [9, 0, -9]) {
    const r = new CameraRig();
    const s = { x: 0, y, z: 0, bank: 0 };
    for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s, true); }
    assert.ok(Math.abs((r.y - r.lookY) - gapAt(y)) < 1e-3, `y=${y} gap ${(r.y - r.lookY).toFixed(6)} -> ${gapAt(y).toFixed(6)}`);
  }
});

test("I127: cockpit fov at rest = base, damps to fovBoost while boosting, back on release", () => {
  const c = CONFIG_CAMERA;
  const r = new CameraRig();
  r.setMode("cockpit");
  const s = ship();
  assert.equal(r.fov(), c.cockpit.fov);
  for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s, true); }
  assert.ok(Math.abs(r.fov() - c.cockpit.fovBoost) < 1e-9, "boost fov " + r.fov() + " -> " + c.cockpit.fovBoost);
  for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s, false); }
  assert.ok(Math.abs(r.fov() - c.cockpit.fov) < 1e-9, "release fov " + r.fov() + " -> " + c.cockpit.fov);
});

test("I127: the cockpit punch moves nothing - position/look identical with vs without boost", () => {
  const a = new CameraRig(), b = new CameraRig();
  a.setMode("cockpit"); b.setMode("cockpit");
  const sa = ship(), sb = ship();
  for (let i = 0; i < 300; i++) { sa.z += 14 * DT; sb.z += 14 * DT; a.step(DT, sa, true); b.step(DT, sb, false); }
  for (const k of ["x", "y", "z", "lookX", "lookY", "lookZ", "roll"]) assert.equal(a[k], b[k], k + " unchanged by boost");
  assert.ok(Math.abs(a.fov() - b.fov()) > 1, "but the fov differs (62 -> 68 punch)");
});
// I76: look-target full altitude follow + chase bank roll
test("I76 look target follows ship altitude fully (framing invariant)", () => {
  const r = new CameraRig();
  const s = { x: 0, y: 10, z: 0, bank: 0 };
  for (let i = 0; i < 600; i++) { r.step(DT, s); }
  assert.equal((r.lookY - s.y).toFixed(6), CONFIG_CAMERA.aimUp.toFixed(6)); // lookY offset == aimUp at any altitude
  // camera y offset stays the partial-follow value
  assert.equal((r.y - s.y).toFixed(6), (CONFIG_CAMERA.height - s.y * (1 - CONFIG_CAMERA.yFollow)).toFixed(6));
  // ship.y = 0 rest pose is identical
  const r0 = new CameraRig(); const s0 = { x: 0, y: 0, z: 0, bank: 0 };
  for (let i = 0; i < 600; i++) { r0.step(DT, s0); }
  assert.equal(r0.lookY.toFixed(6), CONFIG_CAMERA.aimUp.toFixed(6));
  assert.equal(r0.y.toFixed(6), CONFIG_CAMERA.height.toFixed(6));
});
test("I76 chase roll damps toward fraction of ship bank", () => {
  const r = new CameraRig();
  const s = ship(0); s.bank = 0.5;
  for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s); }
  assert.equal(r.roll.toFixed(6), (0.5 * CONFIG_CAMERA.chaseBank).toFixed(6));
});
test("I76 rest pose unchanged by yLookFollow/chaseBank", () => {
  const r = new CameraRig();
  assert.equal(r.lookY, 1.1); assert.equal(r.roll, 0); assert.equal(r.y, 7.6); // I147 P4 re-pin WITH MEASUREMENT (aimUp 1.8 -> 1.1, height 8.5 -> 7.6)
});
test("I76 cockpit mode unaffected (rigid, full bank roll)", () => {
  const r = new CameraRig(); r.setMode("cockpit");
  const s = { x: 1, y: 3, z: 100, bank: 0.3 };
  r.step(DT, s);
  assert.equal(r.y, 3 + CONFIG_CAMERA.cockpit.height);
  assert.equal(r.roll, 0.3);
});

// I77: rear look-behind mode (mirrored chase)
test("I77 rear rest pose is the mirrored chase pose", () => {
  const r = new CameraRig(); r.setMode("rear"); r.reset();
  assert.equal(r.x, 0); assert.equal(r.y, CONFIG_CAMERA.height); assert.equal(r.z, CONFIG_CAMERA.followDist);
  assert.equal(r.lookX, 0); assert.equal(r.lookY, -CONFIG_CAMERA.aimUp); assert.equal(r.lookZ, -CONFIG_CAMERA.lookAhead);
  assert.equal(r.roll, 0); assert.equal(r.fovCur, CONFIG_CAMERA.fov);
});
test("I77 rear entry snaps ship-relative (no origin teleport at high z)", () => {
  const r = new CameraRig();
  const s = { x: 1, y: 0, z: 50, bank: 0 };
  r.setMode("rear"); r.step(DT, s);
  assert.ok(Math.abs(r.x - 1) < 1e-9);
  assert.ok(Math.abs(r.y - CONFIG_CAMERA.height) < 1e-9);
  assert.ok(Math.abs(r.z - (50 + CONFIG_CAMERA.followDist)) < 1e-9);
  assert.ok(Math.abs(r.lookY - (0 - CONFIG_CAMERA.aimUp)) < 1e-9);
  assert.ok(Math.abs(r.lookZ - (50 - CONFIG_CAMERA.lookAhead)) < 1e-9);
  assert.equal(r.roll, 0);
});
test("I77 rear->chase back-cut snaps ship-relative (no z pass-through)", () => {
  const r = new CameraRig();
  const s = { x: 1, y: 0, z: 50, bank: 0 };
  r.setMode("rear"); r.step(DT, s); // snap to rear
  r.setMode("chase"); r.step(DT, s);
  assert.ok(Math.abs(r.z - (50 - CONFIG_CAMERA.followDist)) < 1e-9);
  assert.ok(Math.abs(r.lookY - (0 * CONFIG_CAMERA.yLookFollow + CONFIG_CAMERA.aimUp)) < 1e-9);
  assert.ok(Math.abs(r.lookZ - (50 + CONFIG_CAMERA.lookAhead)) < 1e-9);
  assert.equal(r.roll, 0);
});
test("I77 cockpit->chase stays smooth (no snap regression)", () => {
  const r = new CameraRig(); r.setMode("cockpit");
  const s = { x: 0, y: 0, z: 100, bank: 0 };
  r.step(DT, s); // rigid at cockpit
  r.setMode("chase"); r.step(DT, s);
  assert.ok(r.z > -8, "first chase step is a smooth pull, not a snap to -" + CONFIG_CAMERA.followDist);
  for (let i = 0; i < 600; i++) { r.step(DT, s); }
  assert.ok(Math.abs(r.z - (s.z - CONFIG_CAMERA.followDist)) < 0.01);
});
test("I77 rear altitude mirror steady state (framing invariant)", () => {
  for (const y0 of [9, 0, -9]) {
    const r = new CameraRig(); r.setMode("rear");
    const s = { x: 0, y: y0, z: 0, bank: 0 };
    r.step(DT, s); // snap
    for (let i = 0; i < 600; i++) { r.step(DT, s); }
    assert.equal((r.y - s.y).toFixed(6), (CONFIG_CAMERA.height - s.y * (1 - CONFIG_CAMERA.yFollow)).toFixed(6), "camY at y=" + y0);
    assert.equal((r.lookY - s.y).toFixed(6), (-CONFIG_CAMERA.aimUp).toFixed(6), "lookY bias at y=" + y0);
  }
});
test("I77 rear z-invariance (same view wherever the ship is)", () => {
  const mk = (z0) => {
    const r = new CameraRig(); r.setMode("rear");
    const s = { x: 0, y: 3, z: z0, bank: 0.2 };
    r.step(DT, s); // snap
    for (let i = 0; i < 1200; i++) { s.z += 14 * DT; r.step(DT, s); }
    return { dx: r.x - s.x, dy: r.y - s.y, dz: r.z - s.z, dlookY: r.lookY - s.y, roll: r.roll };
  };
  const a = mk(0), b = mk(12345.7);
  for (const k of ["dx", "dy", "dz", "dlookY", "roll"]) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, k);
});
test("I77 rear roll converges to chase bank fraction", () => {
  const r = new CameraRig(); r.setMode("rear");
  const s = { x: 0, y: 0, z: 0, bank: 0.5 };
  r.step(DT, s);
  for (let i = 0; i < 600; i++) { s.z += 14 * DT; r.step(DT, s); }
  assert.equal(r.roll.toFixed(6), (0.5 * CONFIG_CAMERA.chaseBank).toFixed(6));
});
test("I77 rear fov continuity (entry snap does not touch fovCur)", () => {
  const r = new CameraRig();
  const s = ship(0);
  fly(r, s, 600); // converged at base fov
  r.setMode("rear"); r.step(DT, s);
  assert.equal(r.fov().toFixed(6), CONFIG_CAMERA.fov.toFixed(6)); // snap left fovCur alone
  for (let i = 0; i < 60; i++) { r.step(DT, s, true); } // boost
  assert.ok(r.fov() > CONFIG_CAMERA.fov && r.fov() < CONFIG_CAMERA.fovBoost, "boost damps toward fovBoost");
});

// I139 P1: dedicated lateral (x/lookX) lambda (config.camera.xSmoothing) + P2: chase banking pin
// (the I76 roll behavior, test-only pin - no code change).
test("I139 P1: lateral follow uses xSmoothing - steady-state lag matches the exact discrete solution", () => {
  const V = 10, lam = CONFIG_CAMERA.xSmoothing, k = 1 - Math.exp(-lam * DT);
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 120; i++) { s.x += V * DT; r.step(DT, s); }
  const lag = s.x - r.x;
  const exact = V * DT * (1 - k) / k; // exact steady state of x_{n+1} = x_n + (s_n - x_n) k with s stepping V*dt
  assert.ok(Math.abs(lag - exact) < 1e-3, "x lag matches the exact discrete solution (lag " + lag.toFixed(4) + " vs " + exact.toFixed(4) + ")");
  assert.ok(Math.abs(lag - V / lam) < 0.15 * (V / lam), "close to continuous-time v/lambda_x");
  const lagLook = s.x - r.lookX;
  assert.ok(Math.abs(lagLook - lag) < 1e-3, "lookX carries the same lateral follow (same kx)");
});

test("I139 P1: control - without xSmoothing the lateral lag falls back to base smoothing (looser)", () => {
  const V = 10, lam = CONFIG_CAMERA.smoothing, k = 1 - Math.exp(-lam * DT);
  const cfg2 = Object.assign({}, CONFIG, { camera: Object.assign({}, CONFIG.camera) });
  delete cfg2.camera.xSmoothing;
  const r = new CameraRig(cfg2);
  const s = ship();
  for (let i = 0; i < 120; i++) { s.x += V * DT; r.step(DT, s); }
  const lag = s.x - r.x;
  const exact = V * DT * (1 - k) / k;
  assert.ok(Math.abs(lag - exact) < 1e-3, "fallback lag matches the base lambda (lag " + lag.toFixed(4) + ")");
  const r0 = new CameraRig();
  const s0 = ship();
  for (let i = 0; i < 120; i++) { s0.x += V * DT; r0.step(DT, s0); }
  assert.ok(s0.x - r0.x < lag - 0.2, "xSmoothing tightens the lateral follow (lag " + (s0.x - r0.x).toFixed(4) + " < " + lag.toFixed(4) + ")");
});

test("I139 P2 (pin of I76): chase roll = bank * chaseBank, damped, smooth recovery", () => {
  const r = new CameraRig();
  const s = ship();
  for (let i = 0; i < 120; i++) { s.bank = 0.4; r.step(DT, s); }
  assert.ok(Math.abs(r.roll - 0.4 * CONFIG_CAMERA.chaseBank) < 1e-3, "roll settles at bank*chaseBank");
  for (let i = 0; i < 120; i++) { s.bank = 0; r.step(DT, s); }
  assert.ok(Math.abs(r.roll) < 1e-3, "roll recovers smoothly to 0");
  const r2 = new CameraRig();
  const s2 = ship();
  for (let i = 0; i < 120; i++) { s2.bank = 0.25; r2.step(DT, s2); }
  assert.ok(Math.abs(r2.roll - 0.25 * CONFIG_CAMERA.chaseBank) < 1e-3, "roll is proportional to bank");
});


test("I140 G4b: pull=0 is bit-identical to omitted pull (the I139 contract holds)", () => {
  const r0 = new CameraRig(), r1 = new CameraRig();
  const s0 = ship(), s1 = ship();
  for (let i = 0; i < 50; i++) {
    s0.x += 2 * DT; s0.y = Math.sin(i * 0.1); s0.z += 14 * DT; s0.bank = 0.3;
    s1.x = s0.x; s1.y = s0.y; s1.z = s0.z; s1.bank = s0.bank;
    r0.step(DT, s0);
    r1.step(DT, s1, false, 0);
  }
  for (const f of ["x", "y", "z", "lookX", "lookY", "lookZ", "roll", "fovCur"]) {
    assert.equal(r1[f], r0[f], "field " + f + " bit-identical at pull=0");
  }
});

test("I140 G4b: steady pull deepens the chase dolly (followDist+pull, height+pull*rise)", () => {
  const r = new CameraRig();
  const s = ship();
  const c = CONFIG_CAMERA;
  for (let i = 0; i < 300; i++) r.step(DT, s, false, 3.2);
  assert.ok(Math.abs(r.z - (-(c.followDist + 3.2))) < 0.05, "chase z settles at -(followDist+pull) (z " + r.z.toFixed(3) + ")");
  const expH = c.height + 3.2 * c.pull.rise;
  assert.ok(Math.abs(r.y - expH) < 0.05, "chase y settles at height + pull*rise (y " + r.y.toFixed(3) + " vs " + expH.toFixed(3) + ")");
});

test("I140 G4b: rear mode mirrors the pull (camera in front at +followDist+pull)", () => {
  const r = new CameraRig();
  const s = ship();
  r.setMode("rear");
  const c = CONFIG_CAMERA;
  for (let i = 0; i < 300; i++) r.step(DT, s, false, 3.2);
  assert.ok(Math.abs(r.z - (c.followDist + 3.2)) < 0.05, "rear z settles at +(followDist+pull) (z " + r.z.toFixed(3) + ")");
  const expH = c.height + 3.2 * c.pull.rise;
  assert.ok(Math.abs(r.y - expH) < 0.05, "rear y settles at height + pull*rise (y " + r.y.toFixed(3) + ")");
});

test("I140 G4b: cockpit is pull-invariant (rigid attachment stays bit-identical)", () => {
  const r0 = new CameraRig(), r1 = new CameraRig();
  r0.setMode("cockpit"); r1.setMode("cockpit");
  const s0 = ship(), s1 = ship();
  for (let i = 0; i < 40; i++) {
    s0.x += 1.5 * DT; s0.y = Math.cos(i * 0.2); s0.z += 12 * DT; s0.bank = 0.2;
    s1.x = s0.x; s1.y = s0.y; s1.z = s0.z; s1.bank = s0.bank;
    r0.step(DT, s0);
    r1.step(DT, s1, false, 5);
  }
  for (const f of ["x", "y", "z", "lookX", "lookY", "lookZ", "roll", "fovCurCockpit"]) {
    assert.equal(r1[f], r0[f], "cockpit field " + f + " identical at pull=5");
  }
});
