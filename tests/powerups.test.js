import test from "node:test";
import assert from "node:assert/strict";
import { PowerUpField, POWERUP_TYPES } from "../src/core/powerups.js";
import { CONFIG } from "../src/core/config.js";
import { RNG } from "../src/core/rng.js";

function make(over = {}) {
  const c = JSON.parse(JSON.stringify(CONFIG));
  Object.assign(c.powerup, over);
  return new PowerUpField(new RNG(1234), c);
}

const FAR_SHIP = { x: 0, y: 0, z: 0 };

test("pickType: zero-weight types never roll", () => {
  const f = make({ weights: { rapid: 1, spread: 0, shield: 0, bomb: 0, magnet: 0, overdrive: 0, slowmo: 0 } });
  for (let i = 0; i < 50; i++) assert.equal(f.pickType(), "rapid");
});

test("pickType: reproducible + members of POWERUP_TYPES", () => {
  const a = new PowerUpField(new RNG(777), CONFIG);
  const b = new PowerUpField(new RNG(777), CONFIG);
  const sa = [], sb = [];
  for (let i = 0; i < 20; i++) { sa.push(a.pickType()); sb.push(b.pickType()); }
  assert.deepEqual(sa, sb);
  for (const t of sa) assert.ok(POWERUP_TYPES.includes(t));
});

test("maybeDrop: honors cap + drop shape", () => {
  const f = make({ dropChance: 1, maxActiveDrops: 2 });
  const d1 = f.maybeDrop({ x: 0, y: 0, z: 10 });
  const d2 = f.maybeDrop({ x: 0, y: 0, z: 10 });
  const d3 = f.maybeDrop({ x: 0, y: 0, z: 10 });
  assert.ok(d1 && d2);
  assert.equal(d3, null);
  assert.equal(f.drops.length, 2);
  assert.equal(d1.id, 1);
  assert.equal(d2.id, 2);
  for (const d of [d1, d2]) {
    assert.equal(d.vy, 0); // I124 re-pin WITH MEASUREMENT: deck drop - no vertical component (dy draw kept for RNG stream)
    assert.ok(Math.hypot(d.vx, d.vz) <= CONFIG.powerup.drift + 1e-9, "I124: horizontal magnitude <= drift (3D-normalized dir, vy zeroed, no renormalize)");
    assert.equal(d.life, CONFIG.powerup.dropLife);
    assert.equal(d.magnetPull, false);
  }
});

test("maybeDrop: reproducible (draw discipline 1 chance + 1 pick + 3 dir)", () => {
  const c = JSON.parse(JSON.stringify(CONFIG));
  c.powerup.dropChance = 1; // make the chance draw deterministically succeed
  const a = new PowerUpField(new RNG(555), c);
  const b = new PowerUpField(new RNG(555), JSON.parse(JSON.stringify(c)));
  const da = a.maybeDrop({ x: 1, y: 2, z: 3 });
  const db = b.maybeDrop({ x: 1, y: 2, z: 3 });
  assert.equal(da.type, db.type);
  assert.equal(da.vx, db.vx);
  assert.equal(da.vy, db.vy);
  assert.equal(da.vz, db.vz);
});

test("apply: refresh never stacks", () => {
  const f = make();
  f.apply("rapid");
  f.step(3, FAR_SHIP);
  assert.ok(Math.abs(f.timeLeft.rapid - (CONFIG.powerup.types.rapid.dur - 3)) < 1e-9);
  f.apply("rapid");
  assert.ok(Math.abs(f.timeLeft.rapid - CONFIG.powerup.types.rapid.dur) < 1e-9);
});

test("shield: absorbs exactly 1 hit, expiry clears hits", () => {
  const f = make();
  f.apply("shield");
  assert.equal(f.shieldHits, 1);
  assert.equal(f.consumeShieldHit(), true);
  assert.equal(f.consumeShieldHit(), false);
  assert.equal(f.isShielding(), false);
  f.apply("shield");
  f.step(CONFIG.powerup.types.shield.dur + 0.1, FAR_SHIP);
  assert.equal(f.timeLeft.shield, 0);
  assert.equal(f.shieldHits, 0);
});

test("bomb: instant - queued, not active, taken exactly once", () => {
  const f = make();
  f.apply("bomb");
  assert.equal(f.active("bomb"), false);
  assert.equal(f.pendingInstant, "bomb");
  assert.equal(f.takeInstant(), "bomb");
  assert.equal(f.takeInstant(), null);
});

test("pickup: within pickupRadius on step", () => {
  const f = make();
  f.forceDrop({ x: 0, y: 0, z: 100 }, "magnet");
  const pks = f.step(0.1, { x: 0.5, y: 0, z: 101 });
  assert.equal(pks.length, 1);
  assert.equal(pks[0].type, "magnet");
  assert.equal(f.drops.length, 0);
  assert.equal(f.active("magnet"), true);
});

test("magnet: pulls drops inside radius without picking up", () => {
  const f = make();
  f.apply("magnet");
  const d = f.forceDrop({ x: 5, y: 0, z: 6 }, "rapid");
  assert.ok(d);
  f.step(0.2, FAR_SHIP);
  assert.equal(d.magnetPull, true);
  assert.ok(d.x < 5);
  assert.ok(d.z < 6);
  assert.equal(f.drops.length, 1);
});

test("expiry, in-place compact (identity), clear, forceDrop explicit type", () => {
  const f = make({ dropLife: 1 });
  f.forceDrop({ x: 0, y: 0, z: 100 }, "rapid");
  f.forceDrop({ x: 0, y: 0, z: 200 }, "spread");
  const arr = f.drops;
  f.step(0.5, FAR_SHIP);
  assert.equal(f.drops.length, 2);
  f.step(0.6, FAR_SHIP);
  assert.equal(f.drops.length, 0);
  assert.equal(arr, f.drops); // in-place compact keeps identity
  f.clear();
  const d = f.forceDrop({ x: 0, y: 0, z: 0 }, "slowmo");
  assert.equal(d.id, 1);
  assert.equal(d.type, "slowmo");
  assert.equal(d.vx, 0);
  assert.equal(d.vy, 0);
  assert.equal(d.vz, 0);
  const f2 = make({ maxActiveDrops: 1 });
  assert.ok(f2.forceDrop({ x: 0, y: 0, z: 0 }, "rapid"));
  assert.equal(f2.forceDrop({ x: 0, y: 0, z: 0 }, "rapid"), null);
});

test("I115 slot: same-slot newest-wins (rapid then spread -> rapid 0, spread active)", () => {
  const f = make();
  f.apply("rapid");
  assert.deepEqual(f.slotQueue, ["rapid"]);
  f.apply("spread");
  assert.equal(f.timeLeft.rapid, 0);
  assert.ok(f.active("spread"));
  assert.deepEqual(f.slotQueue, ["spread"]);
});

test("I115 slot: cap-2 FIFO eviction (rapid, slowmo, magnet -> rapid evicted)", () => {
  const f = make();
  f.apply("rapid");
  f.apply("slowmo");
  assert.deepEqual(f.slotQueue, ["rapid", "slowmo"]);
  f.apply("magnet");
  assert.equal(f.timeLeft.rapid, 0);
  assert.ok(f.active("slowmo"));
  assert.ok(f.active("magnet"));
  assert.deepEqual(f.slotQueue, ["slowmo", "magnet"]);
});

test("I115 slot: shield+bomb are not slot members (no eviction, no queue entry)", () => {
  const f = make();
  f.apply("rapid");
  f.apply("slowmo");
  f.apply("shield");
  assert.equal(f.shieldHits, 1);
  assert.deepEqual(f.slotQueue, ["rapid", "slowmo"]);
  f.apply("bomb");
  assert.equal(f.pendingInstant, "bomb");
  assert.deepEqual(f.slotQueue, ["rapid", "slowmo"]);
});

test("I115 slot: natural expiry removes the queue entry, then a fresh apply lands", () => {
  const f = make();
  f.apply("rapid");
  assert.deepEqual(f.slotQueue, ["rapid"]);
  f.step(CONFIG.powerup.types.rapid.dur + 0.1, FAR_SHIP);
  assert.equal(f.timeLeft.rapid, 0);
  assert.deepEqual(f.slotQueue, []);
  f.apply("spread");
  assert.deepEqual(f.slotQueue, ["spread"]);
  assert.ok(f.active("spread"));
});
