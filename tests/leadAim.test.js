// I130 P3: leadDir - closed-form lead aim for the cannon (pure core).
//
// The bullet is fired with WORLD velocity V + d*S (V = ship velocity, S =
// cannon.speed, d = aim unit direction) and must pass the moving target
// centre C0 + W t. leadDir returns that d.
import test from "node:test";
import assert from "node:assert/strict";
import { leadDir } from "../src/core/leadAim.js";

const S = 95; // CONFIG.combat.cannon.speed

test("head-on: closing rock ahead -> dead-forward aim", () => {
  const d = leadDir({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 14 }, { x: 0, y: 0, z: 30, vx: 0, vy: 0, vz: -20 }, S);
  assert.ok(d, "a solution exists");
  assert.ok(Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9, "no lateral/vertical component");
  assert.ok(Math.abs(d.z - 1) < 1e-6, "straight ahead");
});

test("lateral closing rock: aim carries the lead (x towards the rock, z forward)", () => {
  const d = leadDir({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 14 }, { x: 18, y: 0, z: 30, vx: 0, vy: 0, vz: -20 }, S);
  assert.ok(d, "a solution exists");
  assert.ok(d.x > 0.5 && d.x < 1, "aimed well to the side (world +x = the rock's side)");
  assert.ok(d.z > 0.5, "and still forward");
  assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9, "unit direction");
});

test("static target, stationary ship: aim at the centre (no lead needed)", () => {
  const d = leadDir({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 18, y: 0, z: 24, vx: 0, vy: 0, vz: 0 }, S);
  const n = 1 / Math.hypot(18, 0, 24);
  assert.ok(Math.abs(d.x - 18 * n) < 1e-9 && Math.abs(d.y) < 1e-9 && Math.abs(d.z - 24 * n) < 1e-9, "normalised muzzle->centre");
});

test("trajectory actually intersects a moving target (60fps discrete sim)", () => {
  const M = { x: 0, y: -0.1, z: 1.4 }; // the centreline muzzle offset
  const V = { x: 0, y: 0, z: 14 };
  const T = { x: 18, y: 0, z: 30, vx: 0, vy: 0, vz: -20 };
  const d = leadDir(M, V, T, S);
  const DT = 1 / 60;
  const bl = { x: M.x, y: M.y, z: M.z, vx: V.x + d.x * S, vy: V.y + d.y * S, vz: V.z + d.z * S };
  const rk = { x: T.x, y: T.y, z: T.z };
  let minD = Infinity;
  for (let i = 0; i < 120; i++) {
    bl.x += bl.vx * DT; bl.y += bl.vy * DT; bl.z += bl.vz * DT;
    rk.x += T.vx * DT; rk.y += T.vy * DT; rk.z += T.vz * DT;
    const dist = Math.hypot(rk.x - bl.x, rk.y - bl.y, rk.z - bl.z);
    if (dist < minD) minD = dist;
    if (dist <= 1.5 + 0.12) break;
  }
  assert.ok(minD <= 1.5 + 0.12, "the bullet reaches the rock collider (minD " + minD.toFixed(3) + ")");
});

test("degenerate: target at the muzzle -> null (fall back to the sight)", () => {
  assert.equal(leadDir({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 14 }, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, S), null);
});

test("unsolvable: the target out-runs the bullet (S <= |U|) -> null", () => {
  assert.equal(leadDir({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 30, vx: 0, vy: 0, vz: -200 }, S), null);
});
