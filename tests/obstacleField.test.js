// Void Runner Flight - Phase 1 tests: ObstacleField (doc sections 2 + 8).
import test from "node:test";
import assert from "node:assert/strict";
import { RNG } from "../src/core/rng.js";
import { ObstacleField } from "../src/core/obstacleField.js";
import { CONFIG } from "../src/core/config.js";

const DT = 1 / 60;
const C = CONFIG.obstacles;
const SHIP = { x: 0, y: 0, z: 0, radius: 1.4 };
const PLANT = { id: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 1, rot: 0, spin: 0, dead: false };

test("first step spawns one obstacle ahead, inside the envelope", () => {
  const f = new ObstacleField(new RNG(42));
  f.step(DT, SHIP);
  assert.equal(f.items.length, 1);
  const o = f.items[0];
  assert.ok(o.z > C.spawnAhead[0] - 1, "spawned ahead (slight approach within the same step)");
  assert.ok(o.z <= C.spawnAhead[1] + 1);
  assert.ok(o.x >= -C.lateral.halfW && o.x <= C.lateral.halfW);
  assert.ok(o.y >= -C.lateral.halfH && o.y <= C.lateral.halfH);
  assert.ok(o.radius >= C.radius[0] && o.radius <= C.radius[1]);
});

test("obstacles close faster than the ships forward speed", () => {
  const f = new ObstacleField(new RNG(7));
  const s = { ...SHIP };
  f.step(DT, s);
  const o = f.items[0];
  const d0 = o.z - s.z;
  s.z += 14 * DT;
  f.step(DT, s);
  const d1 = o.z - s.z;
  assert.ok(d1 < d0 - 14 * DT, "closing = forward speed + obstacle approach speed");
});

test("culls obstacles that pass safely behind", () => {
  const f = new ObstacleField(new RNG(3));
  f.spawnT = 999; // no spawns in this test
  const s = { ...SHIP };
  f.items.push({ ...PLANT, id: 999, z: -C.cullBehind - 1, vz: -10 });
  f.step(DT, s);
  assert.equal(f.items.length, 0);
});

test("collision: lateral overlap + z-window -> hit and removal", () => {
  const f = new ObstacleField(new RNG(5));
  f.spawnT = 999;
  const s = { x: 5, y: 5, z: 100, radius: 1.4 };
  f.items.push({ ...PLANT, id: 1000, x: 5.5, y: 5.2, z: 100.3, vz: -20, radius: 1.4 });
  const hits = f.step(DT, s);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 1000);
  assert.equal(f.items.length, 0);
});

test("no hit when laterally separated, even inside the z-window", () => {
  const f = new ObstacleField(new RNG(5));
  f.spawnT = 999;
  const s = { x: 5, y: 5, z: 100, radius: 1.4 };
  f.items.push({ ...PLANT, id: 1001, x: 8.5, y: 5, z: 100, vz: -20, radius: 1.4 });
  const hits = f.step(DT, s);
  assert.equal(hits.length, 0);
  assert.equal(f.items.length, 1);
});

test("no hit when z-separated, even at the same lateral position", () => {
  const f = new ObstacleField(new RNG(5));
  f.spawnT = 999;
  const s = { x: 5, y: 5, z: 100, radius: 1.4 };
  f.items.push({ ...PLANT, id: 1002, x: 5, y: 5, z: 100 + 4, vz: -20, radius: 1.4 });
  const hits = f.step(DT, s);
  assert.equal(hits.length, 0);
});

test("concurrent count never exceeds the cap (60 s run)", () => {
  const f = new ObstacleField(new RNG(11));
  const s = { ...SHIP };
  for (let i = 0; i < 60 * 60; i++) {
    s.z += 14 * DT;
    f.step(DT, s);
    assert.ok(f.items.length <= C.maxConcurrent);
  }
  assert.ok(f.items.length > 0, "field stays populated");
});

test("seeded determinism: same seed + same ship path -> identical field", () => {
  const snap = (f) => f.items.map((o) => [o.id, o.x, o.y, o.z, o.radius]).join("|");
  const a = new ObstacleField(new RNG(99));
  const b = new ObstacleField(new RNG(99));
  for (let i = 0; i < 600; i++) {
    const s = { x: Math.sin(i * 0.01) * 5, y: Math.cos(i * 0.02) * 3, z: i * 14 * DT, radius: 1.4 };
    a.step(DT, s);
    b.step(DT, s);
  }
  assert.equal(snap(a), snap(b));
});

test("reset clears the field", () => {
  const f = new ObstacleField(new RNG(1));
  f.step(DT, SHIP);
  f.step(DT, SHIP);
  assert.ok(f.items.length >= 1);
  f.reset();
  assert.equal(f.items.length, 0);
});