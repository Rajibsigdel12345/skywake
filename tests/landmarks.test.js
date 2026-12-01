// I109 landmark windowing pins (tests/landmarks.test.js): pure determinism of the
// per-sector scroll window - identical z-sequences drive identical active sets, step
// integrates spin without RNG, cull drops the passed, the table wraps by cycleLen,
// and reset clears. No three.js, no DOM.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { createLandmarks } from "../src/core/landmarks.js";

const cfg = CONFIG;
const L = CONFIG.landmarks;
const DT = 1 / 60;
const CYCLE = 8640; // 5 sectors x 10 wins x 3 segs x 60 u (shipped table)

function snap(f) {
  return f.items.map((it) => ({ id: it.id, sector: it.sector, z: it.z, x: it.x, y: it.y, scale: it.scale, spin: it.spin, yaw: it.yaw, ang: +it.ang.toFixed(5) }));
}

test("I109: cycleLen derives 8640 from the config sector table", () => {
  const f = createLandmarks(cfg);
  assert.equal(f.cycleLen, CYCLE);
});

test("I109: materialize is a pure function of shipZ within one cycle", () => {
  const a = createLandmarks(cfg);
  const b = createLandmarks(cfg);
  a.materialize(100);
  b.materialize(100);
  assert.deepEqual(snap(a), snap(b));
});

test("I109: the visible set is bounded to the forward window [z, z+spawnAhead]", () => {
  const f = createLandmarks(cfg);
  f.materialize(100);
  // only L1 (base 600) falls in [100-24, 100+500] = [76, 600]
  assert.equal(f.items.length, 1);
  assert.equal(f.items[0].sector, 0);
  assert.equal(f.items[0].z, 600);
  for (const it of f.items) {
    assert.ok(it.z >= 100 - L.cullBehind && it.z <= 100 + L.spawnAhead, "item inside window");
  }
});

test("I109: a full z-scan run is deterministic (same sequence -> identical history)", () => {
  const seq = [];
  for (let z = 0; z < CYCLE + 600; z += 40) seq.push(z);
  const run = () => {
    const f = createLandmarks(cfg);
    const out = [];
    for (const z of seq) { f.materialize(z); f.step(DT, z); out.push(snap(f)); }
    return out;
  };
  assert.deepEqual(run(), run());
});

test("I109: step integrates spin without RNG (membership frozen, only ang advances)", () => {
  const f = createLandmarks(cfg);
  f.materialize(100);
  const idsBefore = f.items.map((it) => it.id);
  const spin = f.items[0].spin;
  for (let k = 0; k < 10; k++) f.step(DT, 100);
  assert.deepEqual(f.items.map((it) => it.id), idsBefore, "no spawn/cull at constant shipZ");
  const expected = 10 * spin * DT;
  assert.ok(Math.abs(f.items[0].ang - expected) < 1e-9, "ang advanced by spin*10*dt");
});

test("I109: cull drops a landmark once the ship passes it by cullBehind", () => {
  const f = createLandmarks(cfg);
  f.materialize(590); // L1 base 600 active: in [566, 1090]
  assert.equal(f.items.some((it) => it.z === 600), true);
  f.materialize(700); // L1 now behind by 100 > cullBehind 24 -> gone
  assert.equal(f.items.some((it) => it.z === 600), false);
});

test("I109: the table wraps by cycleLen (L1 re-appears every cycle)", () => {
  const f = createLandmarks(cfg);
  f.materialize(600);
  assert.equal(f.items.some((it) => it.id === 0 && it.z === 600), true, "cycle 0 L1");
  f.materialize(600 + CYCLE);
  assert.equal(f.items.some((it) => it.id === 10000 && it.z === 600 + CYCLE), true, "cycle 1 L1");
});

test("I109: a downward z-jump (checkpoint resume) re-derives the set without stale far-future items", () => {
  const f = createLandmarks(cfg);
  f.materialize(5240); // L4 base 5740 active: in [5216, 5740]
  assert.equal(f.items.some((it) => it.z === 5740), true);
  f.materialize(1640); // jump back: L2 base 2140 active, L4 gone
  assert.equal(f.items.some((it) => it.z === 5740), false);
  assert.equal(f.items.some((it) => it.z === 2140), true);
});

test("I109: reset clears the active set and spin continuity", () => {
  const f = createLandmarks(cfg);
  f.materialize(100);
  assert.ok(f.items.length > 0);
  f.reset();
  assert.equal(f.items.length, 0);
  f.materialize(100);
  assert.equal(f.items[0].ang, 0, "spin continuity restarted after reset");
});

// I110: flyby-beat crossing pins - pure interval (lastZ, shipZ], once per item on a
// monotonic pass, idempotent at a frozen frame, re-anchor on backward jumps, multi-cross
// on big jumps, NG+ cycle wrap, reset clears the anchor. No three.js, no DOM.
test("I110: crossed fires exactly once when the ship passes an item (monotonic frames)", () => {
  const f = createLandmarks(cfg);
  const hits = [];
  for (let z = 0; z <= 620; z += 5) { f.materialize(z); for (const h of f.crossed(z)) hits.push(h.id + "@" + h.z); }
  assert.deepEqual(hits, ["0@600"]);
  for (let z = 625; z <= 700; z += 5) f.crossed(z); // flying on past: no re-fire
  assert.equal(hits.length, 1);
});

test("I110: crossed carries the config label + sector", () => {
  const f = createLandmarks(cfg);
  f.crossed(500);
  const x = f.crossed(610);
  assert.equal(x.length, 1);
  assert.equal(x[0].label, CONFIG.landmarks.items[0].label);
  assert.equal(x[0].sector, 0);
  assert.equal(x[0].z, 600);
});

test("I110: same-z repeat calls are no-ops (idempotent at a frozen frame)", () => {
  const f = createLandmarks(cfg);
  f.crossed(599);
  const a = f.crossed(600);
  const b = f.crossed(600);
  const c = f.crossed(600);
  assert.equal(a.length, 1);
  assert.equal(b.length, 0);
  assert.equal(c.length, 0);
});

test("I110: a backward z-jump re-anchors without firing (debug teleport)", () => {
  const f = createLandmarks(cfg);
  f.crossed(650); // crossed L1
  assert.deepEqual(f.crossed(300), []); // teleport back: no flyby
  const fwd = f.crossed(610); // fly through L1 again: a genuine forward crossing
  assert.equal(fwd.length, 1);
  assert.equal(fwd[0].z, 600);
});

test("I110: a big forward jump reports every crossed item, sorted by z", () => {
  const f = createLandmarks(cfg);
  f.crossed(100);
  const x = f.crossed(2200); // crosses L1 (600) and L2 (2140)
  assert.equal(x.length, 2);
  assert.equal(x[0].z, 600);
  assert.equal(x[1].z, 2140);
});

test("I110: NG+ cycle wrap - the same base item fires in cycle 1 under its own id", () => {
  const f = createLandmarks(cfg);
  f.crossed(CYCLE - 50);
  const x = f.crossed(CYCLE + 620); // crosses L1 of cycle 1 at z = 600 + 8640
  assert.equal(x.length, 1);
  assert.equal(x[0].z, 600 + CYCLE);
  assert.equal(x[0].id, 10000);
});

test("I110: reset clears the crossing state (no stale anchor)", () => {
  const f = createLandmarks(cfg);
  f.crossed(650);
  f.reset();
  assert.deepEqual(f.crossed(700), []); // fresh anchor at 700: nothing in (700, 700]
});
