// I124 P3: deckAim - the 2.5D combat-deck pointer pipeline (pure core).
import test from "node:test";
import assert from "node:assert/strict";
import { createDeckAim } from "../src/core/deckAim.js";
import { CONFIG } from "../src/core/config.js";

const F = (66 * Math.PI) / 180; // fov 66deg in radians (CONFIG.camera.fov)
const A = 16 / 9;
const CAM = (x, y, z, lx, ly, lz) => ({ x, y, z, lookX: lx, lookY: ly, lookZ: lz, fov: F, aspect: A });
// dt=1 x2 converges the exponential smoother fully (k ~ 1 - e^-14).
const SET = (d, cam, ndc, ship, targets) => {
  let r;
  for (let i = 0; i < 2; i++) r = d.step(1, cam, ndc, ship, targets);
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
