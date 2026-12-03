// Void Runner Flight - Phase 2 tests: AsteroidField (deterministic segments,
// ram fragmentation, fair comets, pooling/culling bounds).
import test from "node:test";
import assert from "node:assert/strict";
import { RNG } from "../src/core/rng.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { CONFIG } from "../src/core/config.js";

const DT = 1 / 60;
const C = CONFIG.world;
const SHIP = { x: 0, y: 0, z: 0, radius: 1.4 };
const snap = (f) => f.items
  .map((o) => [o.id, o.kind, o.size, o.x.toFixed(6), o.y.toFixed(6), o.z.toFixed(6)])
  .sort((a, b) => a[0] - b[0]);

test("twin runs with the same seed are frame-identical", () => {
  const a = new AsteroidField(); a.reset(7);
  const b = new AsteroidField(); b.reset(7);
  const sa = { x: 0, y: 0, z: 0, radius: 1.4 };
  const sb = { x: 0, y: 0, z: 0, radius: 1.4 };
  for (let i = 0; i < 600; i++) {
    const t = i * DT;
    sa.x = 6 * Math.sin(t * 0.7); sa.y = 3 * Math.sin(t * 0.5); sa.z = 14 * t;
    sb.x = 6 * Math.sin(t * 0.7); sb.y = 3 * Math.sin(t * 0.5); sb.z = 14 * t;
    const ha = a.step(DT, sa), hb = b.step(DT, sb);
    assert.deepEqual(snap(a), snap(b), "frame " + i);
    assert.equal(ha.length, hb.length, "same hit count, frame " + i);
  }
});

test("different seeds produce different worlds", () => {
  const a = new AsteroidField(); a.reset(7);
  const b = new AsteroidField(); b.reset(999);
  a.step(DT, SHIP);
  b.step(DT, SHIP);
  assert.notDeepEqual(snap(a), snap(b));
});

test("segments materialize in index order out to the horizon", () => {
  const f = new AsteroidField(); f.reset(3);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  for (let i = 0; i < 600; i++) { ship.z += 14 * DT; f.step(DT, ship); }
  assert.equal(f.nextSeg, Math.floor((ship.z + C.horizon) / C.segmentLen));
  for (const o of f.items) assert.ok(o.z <= ship.z + C.horizon + 1, "nothing spawns past the horizon");
});

test("first step: every hazard spawns well ahead of the ship", () => {
  const f = new AsteroidField(); f.reset(7);
  f.step(DT, SHIP);
  assert.ok(f.items.length > 0);
  for (const o of f.items) assert.ok(o.z > 50, "hazard at z " + o.z.toFixed(1) + " is >50 ahead");
});

test("all three size classes appear and radii stay in the jitter band", () => {
  const f = new AsteroidField(); f.reset(5);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  const sizes = new Set();
  for (let i = 0; i < 900; i++) {
    ship.z += 14 * DT; f.step(DT, ship);
    for (const o of f.items) if (o.kind === "asteroid") sizes.add(o.size);
  }
  assert.ok(sizes.has("L") && sizes.has("M") && sizes.has("S"), "all three size classes seen (got " + [...sizes].join(",") + ")");
  for (const o of f.items) {
    if (o.kind !== "asteroid") continue;
    const base = C.radius[o.size];
    assert.ok(o.radius >= base * 0.9 - 1e-9 && o.radius <= base * 1.1 + 1e-9, "radius in jitter band");
  }
});

test("ramming an asteroid fragments it into the right child class", () => {
  for (const [size, child, lo, hi] of [["L", "M", 2, 3], ["M", "S", 2, 2], ["S", null, 0, 0]]) {
    const f = new AsteroidField(); f.reset(11);
    const parent = f.makeAsteroid(size, 0, 0, 20, 0, 0, -4, new RNG(5));
    f.items.push(parent);
    const ship = { x: 0, y: 0, z: 20, radius: 1.4 };
    const hits = f.step(DT, ship);
    assert.equal(hits.length, 1, size + " rams produce one hit");
    assert.equal(hits[0].kind, "asteroid");
    // fragments sit at the parent position (z ~20); segment-1 spawns are far ahead
    const frags = f.items.filter((o) => o.kind === "asteroid" && Math.abs(o.z - 20) < 2);
    if (size === "S") {
      assert.equal(frags.length, 0, "S fragments into nothing");
    } else {
      assert.ok(frags.length >= lo && frags.length <= hi, size + " child count in band (got " + frags.length + ")");
      for (const k of frags) assert.equal(k.size, child, "fragment is the right child class");
    }
  }
});

test("fragmentation is deterministic per seed", () => {
  function run(seed) {
    const f = new AsteroidField(); f.reset(seed);
    f.step(DT, SHIP);
    const first = f.items.find((o) => o.kind === "asteroid");
    first.x = 0; first.y = 0; first.z = 30; first.vx = 0; first.vy = 0; first.vz = -18;
    const ship = { x: 0, y: 0, z: 30, radius: 1.4 };
    const trail = [];
    for (let i = 0; i < 240; i++) { f.step(DT, ship); trail.push(JSON.stringify(snap(f))); }
    return trail.join("|");
  }
  assert.equal(run(7), run(7), "same seed -> identical trail");
  assert.notEqual(run(7), run(8), "different seed -> different trail");
});

test("comets spawn outside the corridor, crossing, and at band speed", () => {
  const seen = new Set();
  let spawned = 0;
  for (const seed of [7, 11, 23]) {
    const f = new AsteroidField(); f.reset(seed);
    const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
    for (let i = 0; i < 1800; i++) {
      ship.z += 14 * DT; f.step(DT, ship);
      for (const o of f.items) {
        if (o.kind !== "comet") continue;
        const key = seed + "-" + o.id;
        if (seen.has(key)) continue;
        seen.add(key);
        spawned++;
        assert.ok(Math.abs(o.x) >= C.lateral.halfW, "comet born outside the corridor");
        assert.ok(o.vx * o.x < 0, "comet crossing toward the center");
        assert.ok(o.vz <= -C.comet.speed[0] + 1e-9 && o.vz >= -C.comet.speed[1] - 1e-9, "comet speed in band");
      }
    }
  }
  assert.ok(spawned >= 1, "at least one comet across the seeds (got " + spawned + ")");
});

test("I74: asteroids spawn in the approach band, drift in band (golden allowance)", () => {
  const seen = new Set();
  let spawned = 0;
  for (const seed of [7, 11, 23]) {
    const f = new AsteroidField(); f.reset(seed);
    const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
    for (let i = 0; i < 1800; i++) {
      ship.z += 14 * DT; f.step(DT, ship);
      for (const o of f.items) {
        if (o.kind !== "asteroid") continue;
        if (o.frag) continue; // fragments inherit parent velocity + radial burst (3..7 u/s)
        const key = seed + "-" + o.id;
        if (seen.has(key)) continue;
        seen.add(key);
        spawned++;
        assert.ok(o.vz <= -C.approach[0] + 1e-9 && o.vz >= -C.approach[1] - 1e-9, "asteroid approach in band: " + o.vz.toFixed(2));
        const dmax = C.drift + C.golden.drift; // golden promotion may add its own drift
        assert.ok(Math.abs(o.vx) <= dmax + 1e-9 && Math.abs(o.vy) <= dmax + 1e-9, "asteroid drift in band: vx " + o.vx.toFixed(2) + " vy " + o.vy.toFixed(2));
      }
    }
  }
  assert.ok(spawned >= 20, "plenty of asteroids across the seeds (got " + spawned + ")");
});

test("ramming a comet destroys it without fragments", () => {
  const f = new AsteroidField(); f.reset(11);
  const comet = { id: 999999, kind: "comet", size: null, x: 0, y: 0, z: 20, vx: 0, vy: 0, vz: -4, radius: 1.2, rot: 0, spin: 0, variant: 0, dead: false, rng: null };
  f.items.push(comet);
  const ship = { x: 0, y: 0, z: 20, radius: 1.4 };
  const hits = f.step(DT, ship);
  const cHits = hits.filter((h) => h.item.id === 999999);
  assert.equal(cHits.length, 1, "the comet is hit exactly once");
  assert.equal(cHits[0].kind, "comet");
  assert.ok(!f.items.some((o) => o.id === 999999), "comet removed after the hit");
});

test("every hazard is visible 40+ units ahead at first appearance", () => {
  const f = new AsteroidField(); f.reset(29);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  const firstSeen = new Map();
  for (let i = 0; i < 3600; i++) {
    ship.x = 6 * Math.sin(i * 0.011);
    ship.y = 3 * Math.sin(i * 0.017);
    ship.z += 14 * DT;
    f.step(DT, ship);
    for (const o of f.items) {
      if (o.frag) continue; // ram fragments are a player-caused consequence, not a spawn
      if (firstSeen.has(o.id)) continue;
      firstSeen.set(o.id, true);
      assert.ok(o.z - ship.z >= 40, "hazard " + o.id + " appeared only " + (o.z - ship.z).toFixed(1) + " units ahead");
    }
  }
  assert.ok(firstSeen.size > 50, "saw a healthy number of hazards (" + firstSeen.size + ")");
});

test("live hazard count stays bounded", () => {
  const f = new AsteroidField(); f.reset(41);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  let max = 0;
  for (let i = 0; i < 3600; i++) {
    ship.x = 6 * Math.sin(i * 0.011);
    ship.y = 3 * Math.sin(i * 0.017);
    ship.z += 14 * DT;
    f.step(DT, ship);
    if (f.items.length > max) max = f.items.length;
  }
  assert.ok(max <= C.hardCap, "never exceeds the hard cap (max " + max + ")");
  assert.ok(f.items.length <= 70, "settles below 70 live hazards (final " + f.items.length + ")");
});

test("nothing survives past the cull line behind the ship", () => {
  const f = new AsteroidField(); f.reset(53);
  const ship = { x: 0, y: 0, z: 0, radius: 1.4 };
  for (let i = 0; i < 1200; i++) {
    ship.z += 14 * DT;
    f.step(DT, ship);
    for (const o of f.items) assert.ok(o.z >= ship.z - (C.cullBehind + 1), "no item survives past the cull line");
  }
});

test("I147 P2: fragments spawn decked (vy = 0, y = 0) - the x/z burst stays", () => {
  const f = new AsteroidField(); f.reset(11);
  const parent = f.makeAsteroid("M", 0, 0, 20, 0, 0, -4, new RNG(5));
  f.items.push(parent);
  const ship = { x: 0, y: 0, z: 20, radius: 1.4 };
  const hits = f.step(DT, ship);
  assert.equal(hits.length, 1, "the ram produces one hit");
  const frags = f.items.filter((o) => o.kind === "asteroid" && o.frag && Math.abs(o.z - 20) < 2);
  assert.ok(frags.length >= 2, "an M ram spawns S children (got " + frags.length + ")");
  for (const k of frags) {
    assert.equal(k.vy, 0, "fragment vy is decked");
    assert.equal(k.y, 0, "fragment sits on the deck");
    assert.ok(Number.isFinite(k.vx) && Math.abs(k.vx) <= 7.001, "x burst within fragBurst");
  }
  // the burst did NOT vanish: at least one fragment drifted sideways
  assert.ok(frags.some((k) => Math.abs(k.vx) > 0.5), "the x/z radial burst is intact");
});
