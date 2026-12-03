// I124 P3: deckAim - the 2.5D combat-deck pointer pipeline (pure core).
import test from "node:test";
import assert from "node:assert/strict";
import { createDeckAim } from "../src/core/deckAim.js";
import { CONFIG } from "../src/core/config.js";

const F = (66 * Math.PI) / 180; // fov 66deg in radians (CONFIG.camera.fov)
const A = 16 / 9;
const CAM = (x, y, z, lx, ly, lz) => ({ x, y, z, lookX: lx, lookY: ly, lookZ: lz, fov: F, aspect: A });
// dt=1 x2 converges the exponential smoother fully (k ~ 1 - e^-14).
const SET = (d, cam, ndc, ship, targets, coneCfg) => {
  let r;
  for (let i = 0; i < 2; i++) r = d.step(1, cam, ndc, ship, targets, coneCfg);
  return r;
};

test("KEY PIN: high ship aiming down -> pitch clamps to maxPitch, range = altitude min-aim", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 10, -6, 0, 0, 6), { x: 0, y: 0 }, { x: 0, y: 9, z: 0 }, []);
  assert.ok(Math.abs(r.pitch - -CONFIG.aim.maxPitch) < 1e-6, "pitch clamps to -maxPitch");
  assert.ok(r.clamped === true, "the clamp is active");
  // along the clamped gun ray the deck-crossing point sits at 9/tan(maxPitch) ahead
  assert.ok(Math.abs((r.point.z - 0) - (9 / Math.tan(CONFIG.aim.maxPitch))) < 0.5, "deck-crossing z ~ 9/tan(maxPitch)");
});

test("rock hit: nearest collider on the ray wins, reticle lands on its surface", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 1, -8, 0, 0, 8), { x: 0, y: 0 }, { x: 0, y: 0, z: 0 }, [{ x: 0, y: 0, z: 20, r: 1.5, id: "r1" }]);
  assert.equal(r.hitId, "r1");
  assert.ok(r.clamped === false, "an on-axis target is inside the cone");
  assert.ok(Math.abs(Math.hypot(r.point.x, r.point.y, r.point.z - 20) - 1.5) < 0.2, "reticle on the collider surface");
});

test("yaw clamp: a wide side aim pins the gun to the cone limit", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 3, -8, 0, 0, 20), { x: 1, y: 0 }, { x: 0, y: 0, z: 0 }, []);
  assert.ok(Math.abs(r.yaw - CONFIG.aim.maxYaw) < 1e-6, "yaw pinned to +maxYaw");
  assert.ok(r.clamped === true);
  const d2 = createDeckAim();
  const r2 = SET(d2, CAM(0, 3, -8, 0, 0, 20), { x: -1, y: 0 }, { x: 0, y: 0, z: 0 }, []);
  assert.ok(Math.abs(r2.yaw + CONFIG.aim.maxYaw) < 1e-6, "yaw pinned to -maxYaw");
});

test("cone bound always holds for any NDC (never exceeds the sight)", () => {
  for (const nx of [-1, -0.3, 0, 0.3, 1]) {
    for (const ny of [-1, 0, 1]) {
      const d = createDeckAim();
      const r = SET(d, CAM(0, 3, -8, 0, 0, 20), { x: nx, y: ny }, { x: 0, y: 0, z: 0 }, []);
      assert.ok(Math.abs(r.yaw) <= CONFIG.aim.maxYaw + 1e-9);
      assert.ok(Math.abs(r.pitch) <= CONFIG.aim.maxPitch + 1e-9);
    }
  }
});

test("parallel-to-deck ray: no NaN, falls back to 90u ahead on the deck", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 5, -10, 0, 5, 20), { x: 0, y: 0 }, { x: 0, y: 0, z: 0 }, []);
  const finite = [r.point.x, r.point.y, r.point.z, r.range, r.yaw, r.pitch, r.dir.x, r.dir.y, r.dir.z].every(Number.isFinite);
  assert.ok(finite, "every output is finite");
  assert.ok(Math.abs(r.point.z - (0 + 90)) < 1e-6, "fallback point 90u ahead");
  assert.ok(Math.abs(r.point.y) < 1e-9, "fallback on the deck");
});

test("deck fallback (no targets): the ray resolves to the y=0 deck", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 2, -6, 0, 0, 12), { x: 0, y: 0 }, { x: 0, y: 0, z: 0 }, []);
  assert.ok(Math.abs(r.point.x) < 1e-9 && Math.abs(r.point.y) < 1e-9 && Math.abs(r.point.z - 12) < 0.1);
});

test("range clamp: a close target is held at the 8u min range", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 1, -5, 0, 0, 3), { x: 0, y: 0 }, { x: 0, y: 0, z: 0 }, [{ x: 0, y: 0, z: 3, r: 0.5, id: "c" }]);
  assert.equal(r.range, 8);
  assert.ok(Math.abs(r.point.z - 8) < 0.2, "reticle 8u out, not on the 3u target");
});

test("nearest-of-two: the closer on-axis collider wins", () => {
  const d = createDeckAim();
  const r = SET(d, CAM(0, 1, -8, 0, 0, 8), { x: 0, y: 0 }, { x: 0, y: 0, z: 0 }, [
    { x: 0, y: 0, z: 10, r: 1, id: "near" },
    { x: 0, y: 0, z: 20, r: 1, id: "far" },
  ]);
  assert.equal(r.hitId, "near");
});

test("default cone: omitting coneCfg uses CONFIG.aim", () => {
  const d = createDeckAim();
  const r = d.step(1, CAM(0, 3, -8, 0, 0, 20), { x: 1, y: 0 }, { x: 0, y: 0, z: 0 }, []);
  assert.ok(Number.isFinite(r.yaw));
  assert.ok(Math.abs(r.dir.x * r.dir.x + r.dir.y * r.dir.y + r.dir.z * r.dir.z - 1) < 1e-9, "gun direction is a unit vector");
});

test("determinism: identical dt+input sequences -> identical output (twin runs)", () => {
  const seq = [0.016, 0.033, 0.016, 0.05, 0.02];
  const ndcSeq = [{ x: 0, y: 0 }, { x: 0.4, y: 0.1 }, { x: -0.5, y: 0 }, { x: 0.9, y: -0.3 }, { x: 0, y: 0 }];
  const run = () => {
    const d = createDeckAim();
    const out = [];
    for (let rep = 0; rep < 20; rep++) {
      const r = d.step(seq[rep % 5], CAM(0, 4, -8, 0, 0, 10), ndcSeq[rep % 5], { x: 2, y: 3, z: 0 }, [
        { x: 1, y: 0, z: 14, r: 1.2, id: "a" },
        { x: -3, y: 0, z: 22, r: 0.9, id: "b" },
      ]);
      out.push(JSON.stringify({ p: r.point, d: r.dir, r: r.range, h: r.hitId, y: r.yaw, pi: r.pitch }));
    }
    return out;
  };
  assert.deepEqual(run(), run(), "two independent runs are bit-identical");
});
// I130: lockCone + lead aim. ndcAt inverts the deckAim ray construction so a
// test can point the camera ray exactly at a world point.
function ndcAt(cam, px, py, pz) {
  let fx = cam.lookX - cam.x, fy = cam.lookY - cam.y, fz = cam.lookZ - cam.z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
  const tf = Math.tan((cam.fov || 1) * 0.5);
  const wx = px - cam.x, wy = py - cam.y, wz = pz - cam.z;
  const fwdDot = wx * fx + wy * fy + wz * fz;
  return { x: (wx * rx + wy * ry + wz * rz) / (fwdDot * tf * (cam.aspect || 1)), y: (wx * ux + wy * uy + wz * uz) / (fwdDot * tf) };
}
const CHASE = CAM(0, 8.5, -13.5, 0, 1.8, 12); // the I126+ rest chase pose
const LOCKCFG = { maxYaw: 0.5, maxPitch: 0.4, damp: 24, lockCone: { maxYaw: 1.1, maxPitch: 0.7 } };
const LEGACYCFG = { maxYaw: 0.5, maxPitch: 0.4, damp: 24 };

test("I130 P1: lockCone - a wide rock on the ray is reachable (legacy clamps)", () => {
  const ndc = ndcAt(CHASE, 18, 0, 30); // rock centre, 18u to the side at z30
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
  const rock = [{ x: 18, y: 0, z: 30, r: 1.5, id: "rock" }];
  const legacy = SET(createDeckAim(), CHASE, ndc, ship, rock, LEGACYCFG);
  assert.equal(legacy.hitId, "rock");
  assert.ok(legacy.clamped === true, "the legacy cone clamps this wide rock");
  assert.ok(Math.abs(legacy.yaw - -LEGACYCFG.maxYaw) < 1e-6, "yaw pinned to -maxYaw");
  const locked = SET(createDeckAim(), CHASE, ndc, ship, rock, LOCKCFG);
  assert.equal(locked.hitId, "rock");
  assert.ok(locked.clamped === false, "the lock cone does NOT clamp it");
  assert.ok(Math.abs(locked.yaw) > 0.5, "the gun actually swung past the legacy bound");
});

test("I130 P3: lead aim - the bullet flies through the moving rock centre", () => {
  const ndc = ndcAt(CHASE, 18, 0, 30);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
  const rock = [{ x: 18, y: 0, z: 30, r: 1.5, id: "rock", vx: 0, vy: 0, vz: -20 }];
  const r = SET(createDeckAim(), CHASE, ndc, ship, rock, LOCKCFG);
  assert.ok(r.lead, "a lead direction is produced for a hit target");
  // 60fps discrete bullet sim with the EXACT combat.js rules (world vel = V + d*S)
  const M = { x: ship.x, y: ship.y - 0.1, z: ship.z + 1.4 }; // centreline muzzle
  const S = 95, DT = 1 / 60;
  const bl = { x: M.x, y: M.y, z: M.z, vx: ship.vx + r.lead.x * S, vy: ship.vy + r.lead.y * S, vz: ship.vz + r.lead.z * S };
  const rk = { x: rock[0].x, y: rock[0].y, z: rock[0].z };
  let minD = Infinity;
  for (let i = 0; i < 180; i++) {
    bl.x += bl.vx * DT; bl.y += bl.vy * DT; bl.z += bl.vz * DT;
    rk.x += rock[0].vx * DT; rk.y += rock[0].vy * DT; rk.z += rock[0].vz * DT;
    const dist = Math.hypot(rk.x - bl.x, rk.y - bl.y, rk.z - bl.z);
    if (dist < minD) minD = dist;
    if (dist <= 1.5 + 0.12) break;
  }
  assert.ok(minD <= 1.5 + 0.12, "the led bullet reaches the rock collider (minD " + minD.toFixed(3) + ")");
});

test("I130 P1: closing rock x=+8 z=10 - lockCone unclamped, legacy clamps", () => {
  const ndc = ndcAt(CHASE, 8, 0, 10);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
  const rock = [{ x: 8, y: 0, z: 10, r: 1.5, id: "rock", vx: 0, vy: 0, vz: -20 }];
  const locked = SET(createDeckAim(), CHASE, ndc, ship, rock, LOCKCFG);
  assert.equal(locked.hitId, "rock");
  assert.ok(locked.clamped === false, "unclamped in the lock cone");
  assert.ok(locked.lead, "lead direction for the closing rock");
  assert.ok(locked.lead.z > 0.5, "still aimed forward");
  const legacy = SET(createDeckAim(), CHASE, ndc, ship, rock, LEGACYCFG);
  assert.ok(legacy.clamped === true, "the legacy cone clamps this rock");
});

test("I130 P1: lockCone configured but the ray misses every target -> deck point keeps the legacy cone", () => {
  const d = createDeckAim(); // default coneCfg = CONFIG.aim (which now carries lockCone)
  const r = SET(d, CAM(0, 3, -8, 0, 0, 20), { x: 1, y: 0 }, { x: 0, y: 0, z: 0 }, [{ x: 18, y: 0, z: 30, r: 1.5, id: "far" }]);
  assert.equal(r.hitId, null, "the wide ray misses the rock");
  assert.ok(r.clamped === true, "the deck point is clamped to the legacy sight bound");
  assert.ok(Math.abs(r.yaw - CONFIG.aim.maxYaw) < 1e-6, "yaw pinned to the legacy +maxYaw");
  assert.equal(r.lead, null, "no target -> no lead");
});


// I139 P3: the rendered camera rolls by rig.roll (world-z premult, main.js);
// deckAim must build the pointer ray in the SAME rolled frame. ndcAtRoll
// inverts the rolled ray construction so a test can aim exactly at a point.
function ndcAtRoll(cam, px, py, pz) {
  let fx = cam.lookX - cam.x, fy = cam.lookY - cam.y, fz = cam.lookZ - cam.z;
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
  const th = cam.roll || 0, cs = Math.cos(th), sn = Math.sin(th);
  const f2 = [fx * cs - fy * sn, fx * sn + fy * cs, fz];
  const r2 = [rx * cs - ry * sn, rx * sn + ry * cs, rz];
  const u2 = [ux * cs - uy * sn, ux * sn + uy * cs, uz];
  const tf = Math.tan((cam.fov || 1) * 0.5);
  const wx = px - cam.x, wy = py - cam.y, wz = pz - cam.z;
  const fwdDot = wx * f2[0] + wy * f2[1] + wz * f2[2];
  return { x: (wx * r2[0] + wy * r2[1] + wz * r2[2]) / (fwdDot * tf * (cam.aspect || 1)), y: (wx * u2[0] + wy * u2[1] + wz * u2[2]) / (fwdDot * tf) };
}
const ROLLCAM = Object.assign({}, CHASE, { roll: 0.15 }); // I139: a banked chase pose
const SIDE_ROCK = [{ x: 8, y: 0, z: 10, r: 1.5, id: "rock" }]; // the I130 on-deck side rock
const SHIP14 = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };

test("I139 P3: rolled camera + rolled ndc -> reticle lands on the rock (the fix)", () => {
  const ndc = ndcAtRoll(ROLLCAM, 8, 0, 10);
  const r = SET(createDeckAim(), ROLLCAM, ndc, SHIP14, SIDE_ROCK, LOCKCFG);
  assert.equal(r.hitId, "rock");
  assert.ok(r.clamped === false, "inside the lock cone");
  assert.ok(Math.abs(Math.hypot(r.point.x - 8, r.point.y - 0, r.point.z - 10) - 1.5) < 0.2, "reticle on the collider surface");
});

test("I139 P3 NEGATIVE CONTROL: the unrolled ndc no longer lands on the rock under a rolled camera", () => {
  const ndc = ndcAt(ROLLCAM, 8, 0, 10); // unrolled construction against a rolled camera
  const r = SET(createDeckAim(), ROLLCAM, ndc, SHIP14, SIDE_ROCK, LOCKCFG);
  assert.equal(r.hitId, null, "the rolled ray now misses the rock (closest approach ~1.75u > 1.5u)");
  const hit = SET(createDeckAim(), ROLLCAM, ndcAtRoll(ROLLCAM, 8, 0, 10), SHIP14, SIDE_ROCK, LOCKCFG);
  assert.ok(Math.hypot(r.point.x - hit.point.x, r.point.y - hit.point.y, r.point.z - hit.point.z) > 1.0, "the two reticle points diverge (the fix is load-bearing)");
});

test("I139 P3: roll 0 / no roll field are bit-identical (backward compatible)", () => {
  const ndc = ndcAt(CHASE, 8, 0, 10);
  const a = SET(createDeckAim(), Object.assign({}, CHASE, { roll: 0 }), ndc, SHIP14, SIDE_ROCK, LOCKCFG);
  const b = SET(createDeckAim(), CHASE, ndc, SHIP14, SIDE_ROCK, LOCKCFG);
  assert.deepEqual({ p: a.point, d: a.dir, h: a.hitId, y: a.yaw, pi: a.pitch }, { p: b.point, d: b.dir, h: b.hitId, y: b.yaw, pi: b.pitch });
});

test("I139 P3: z-invariance under roll (the view is the same wherever the ship is)", () => {
  const Z = 12345.7;
  const camA = Object.assign({}, CHASE, { roll: 0.15 });
  const camB = { x: 0, y: 8.5, z: -13.5 + Z, lookX: 0, lookY: 1.8, lookZ: 12 + Z, fov: F, aspect: A, roll: 0.15 };
  const shipA = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
  const shipB = { x: 0, y: 0, z: Z, vx: 0, vy: 0, vz: 14 };
  const rockA = [{ x: 8, y: 0, z: 10, r: 1.5, id: "rock" }];
  const rockB = [{ x: 8, y: 0, z: 10 + Z, r: 1.5, id: "rock" }];
  const a = SET(createDeckAim(), camA, ndcAtRoll(camA, 8, 0, 10), shipA, rockA, LOCKCFG);
  const b = SET(createDeckAim(), camB, ndcAtRoll(camB, 8, 0, 10 + Z), shipB, rockB, LOCKCFG);
  assert.equal(a.hitId, b.hitId);
  assert.ok(Math.abs(a.point.x - b.point.x) < 1e-6 && Math.abs(a.point.y - b.point.y) < 1e-6, "x/y identical");
  assert.ok(Math.abs(a.point.z - (b.point.z - Z)) < 1e-6, "z offset by exactly the ship z-basis");
});

test("I139 P3: cockpit-style camera under roll aims true", () => {
  const cam = Object.assign({}, CAM(0, 0.55, 0.2, 0, 0, 16), { fov: (62 * Math.PI) / 180, roll: 0.3 });
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
  const rock = [{ x: 2, y: 0, z: 20, r: 1.5, id: "rock" }];
  const r = SET(createDeckAim(), cam, ndcAtRoll(cam, 2, 0, 20), ship, rock, LOCKCFG);
  assert.equal(r.hitId, "rock");
  assert.ok(r.clamped === false, "inside the cone");
  assert.ok(Math.abs(Math.hypot(r.point.x - 2, r.point.y - 0, r.point.z - 20) - 1.5) < 0.2, "reticle on the collider surface");
});

// I147 P1: aim snap - a ray within the snap cone of a target CENTRE (strict
// miss only) resolves to that target, so point = hit. Straight-down-the-deck
// camera at z=-10 looking +z: a yaw offset theta crosses the z=30 plane at
// x = 40*tan(theta).
const SNAPCFG = { maxYaw: 0.5, maxPitch: 0.4, damp: 24, lockCone: { maxYaw: 1.1, maxPitch: 0.7 }, snap: 0.16, snapPad: 0.75 };
const SNAPCAM = CAM(0, 0, -10, 0, 0, 10); // straight +z, deck level
const SNAPSHIP = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14 };
const SNAPTF = Math.tan(F * 0.5) * A;
const ndcForTheta = (th) => ({ x: Math.tan(th) / SNAPTF, y: 0 });
const SNAPROCK = [{ x: 0, y: 0, z: 30, r: 1.5, id: "r1" }];

test("I147 P1: ray 0.10 rad off the rock centre (strict miss) snaps to the rock", () => {
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, SNAPROCK, SNAPCFG);
  assert.equal(r.hitId, "r1", "the snap pass resolves the rock");
  assert.equal(r.snapped, true);
  assert.ok(r.lead, "a snap-resolved target feeds the lead aim");
  // ray crosses z=30 at x~4.02 > r+pad (2.25) -> resolution = the rock centre
  assert.ok(Math.hypot(r.point.x, r.point.y, r.point.z - 30) < 0.2, "reticle on the rock centre");
});

test("I147 P1: ray 0.05 rad off (inflated sphere hits) resolves onto the inflated surface", () => {
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.05), SNAPSHIP, SNAPROCK, SNAPCFG);
  assert.equal(r.hitId, "r1");
  assert.equal(r.snapped, true);
  assert.ok(Math.abs(Math.hypot(r.point.x, r.point.y, r.point.z - 30) - 2.25) < 0.3, "point on the inflated (r+pad) sphere");
});

test("I147 P1: ray 0.30 rad off (beyond the snap cone) keeps the legacy fallback", () => {
  const cam = CAM(0, 3, -10, 0, 0, 10); // elevated so a yaw-only ray still meets the deck
  const r = SET(createDeckAim(), cam, ndcForTheta(0.30), SNAPSHIP, SNAPROCK, SNAPCFG);
  assert.equal(r.hitId, null, "no snap beyond the cone");
  assert.equal(r.snapped, false);
  assert.ok([r.point.x, r.point.y, r.point.z, r.range, r.yaw, r.pitch].every(Number.isFinite), "outputs finite");
});

test("I147 P1: min centre-angle wins over ray proximity (deterministic pick)", () => {
  const tg = [{ x: 0, y: 0, z: 30, r: 1.5, id: "A" }, { x: 6, y: 0, z: 30, r: 1.5, id: "B" }];
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, tg, SNAPCFG);
  // the ray crosses x~4.02 (nearer to B), but angle(A)=0 < angle(B)=atan(6/40)~0.149
  assert.equal(r.hitId, "A", "the min-angle candidate wins");
});

test("I147 P1: a target behind the camera never snaps", () => {
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, [{ x: 0, y: 0, z: -15, r: 1.5, id: "behind" }], SNAPCFG);
  assert.equal(r.hitId, null);
  assert.equal(r.snapped, false);
});

test("I147 P1: powerups never snap (pickups stay deck-resolvable)", () => {
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, [{ x: 0, y: 0, z: 30, r: 1.5, id: "p1", kind: "powerup" }], SNAPCFG);
  assert.equal(r.hitId, null);
  assert.equal(r.snapped, false);
});

test("I147 P1: snap=0 is bit-identical to the legacy path", () => {
  const zero = Object.assign({}, SNAPCFG, { snap: 0 });
  const a = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, SNAPROCK, zero);
  const b = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.10), SNAPSHIP, SNAPROCK, LEGACYCFG);
  assert.deepEqual(
    { p: a.point, d: a.dir, rg: a.range, h: a.hitId, c: a.clamped, l: a.lead, s: a.snapped, y: a.yaw, pi: a.pitch },
    { p: b.point, d: b.dir, rg: b.range, h: b.hitId, c: b.clamped, l: b.lead, s: b.snapped, y: b.yaw, pi: b.pitch },
    "snap=0 output is the legacy output, snapped=false");
});

test("I147 P1: determinism - twin runs with snap are bit-identical", () => {
  const run = () => {
    const d = createDeckAim();
    const out = [];
    const ths = [0.05, 0.1, 0.15, 0.3, 0.0];
    for (let i = 0; i < 20; i++) {
      const r = d.step(1, SNAPCAM, ndcForTheta(ths[i % 5]), SNAPSHIP, SNAPROCK, SNAPCFG);
      out.push(JSON.stringify({ p: r.point, h: r.hitId, s: r.snapped }));
    }
    return out;
  };
  assert.deepEqual(run(), run());
});

test("I147 P1b: an off-arena rock (x=+60) never snaps, even inside the snap cone (I134 bounded sight kept)", () => {
  const cam = CAM(0, 3, -10, 0, 0, 10);
  const rock = [{ x: 60, y: 0, z: 30, r: 1.5, id: "off" }];
  // precondition (measured): the screen-edge ray is 0.1323 rad from the rock centre - INSIDE
  // the 0.16 cone - so this test only proves the arena gate, not cone geometry
  const r = SET(createDeckAim(), cam, { x: -1, y: 0 }, SNAPSHIP, rock, SNAPCFG);
  assert.equal(r.hitId, null, "the off-arena rock is never snap-locked");
  assert.equal(r.snapped, false);
  assert.ok(Math.abs(r.point.x) <= 15.01, "the reticle stays on the arena deck");
});

test("I147 P1b: an arena-edge rock (x=-14, inside halfW 14) still snaps", () => {
  const r = SET(createDeckAim(), SNAPCAM, ndcForTheta(0.28), SNAPSHIP, [{ x: -14, y: 0, z: 30, r: 1.5, id: "edge" }], SNAPCFG);
  assert.equal(r.hitId, "edge", "the in-arena edge rock snaps");
  assert.equal(r.snapped, true);
  assert.ok(Math.hypot(r.point.x + 14, r.point.y, r.point.z - 30) < 0.2, "reticle on the edge rock centre");
});
