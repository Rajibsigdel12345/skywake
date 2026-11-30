// Skywake - I57 tests: campaign level table (level = sector). Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { levelTable, levelAt, bossQueue, bossQueueFrom } from "../src/core/levels.js";

test("levelTable: 5 levels, one per sector", () => {
  const T = levelTable();
  assert.equal(T.length, 5);
});

test("levelTable: exact zStarts", () => {
  const T = levelTable();
  assert.deepEqual(T.map((l) => l.zStart), [0, 1440, 3240, 5040, 6840]);
});

test("levelTable: exact zEnds", () => {
  const T = levelTable();
  assert.deepEqual(T.map((l) => l.zEnd), [1440, 3240, 5040, 6840, 8640]);
});

test("levelTable: names + diff mirror CONFIG sectors", () => {
  const T = levelTable();
  T.forEach((l, i) => {
    assert.equal(l.name, CONFIG.encounters.sectors[i].name);
    assert.equal(l.diff, CONFIG.encounters.sectors[i].diff);
  });
});

test("levelTable: win ranges per level", () => {
  const T = levelTable();
  assert.deepEqual(T.map((l) => l.winStart), [0, 8, 18, 28, 38]);
  assert.deepEqual(T.map((l) => l.winEnd), [8, 18, 28, 38, 48]);
});

test("levelTable: single source of truth (derived, not duplicated)", () => {
  const T = levelTable();
  const winLen = CONFIG.encounters.winSegs * CONFIG.world.segmentLen;
  assert.equal(winLen, 180);
  // total = sum of sector wins x winLen
  assert.equal(T[T.length - 1].zEnd, CONFIG.encounters.sectors.reduce((a, s) => a + s.wins, 0) * winLen);
  T.forEach((l, i) => {
    assert.equal(l.zEnd - l.zStart, CONFIG.encounters.sectors[i].wins * winLen);
  });
});

test("levelAt(0): L1, frac 0, next = L2 name", () => {
  const l = levelAt(0);
  assert.equal(l.idx, 0);
  assert.equal(l.frac, 0);
  assert.equal(l.next, "Comet Graveyard");
});

test("levelAt just inside L1 end: still L1", () => {
  const l = levelAt(1439.999);
  assert.equal(l.idx, 0);
  assert.ok(l.frac > 0.999 && l.frac < 1);
});

test("levelAt exactly at a boundary: the NEXT level, frac 0", () => {
  const l = levelAt(1440);
  assert.equal(l.idx, 1);
  assert.equal(l.frac, 0);
  assert.equal(l.next, "Abandoned Frontier");
});

test("levelAt at L5 end: L5, frac 1, next null", () => {
  const l = levelAt(8640);
  assert.equal(l.idx, 4);
  assert.equal(l.frac, 1);
  assert.equal(l.next, null);
});

test("levelAt far past the end: clamps to L5", () => {
  const l = levelAt(999999);
  assert.equal(l.idx, 4);
  assert.equal(l.frac, 1);
  assert.equal(l.next, null);
});

test("levelAt negative: clamps to L1", () => {
  const l = levelAt(-5);
  assert.equal(l.idx, 0);
  assert.equal(l.frac, 0);
});

test("levelAt: frac monotonic within a level, idx non-decreasing globally", () => {
  // frac is the INTRA-LEVEL fraction (resets at each boundary)
  const a = levelAt(1500);
  const b = levelAt(2000);
  const c = levelAt(3000);
  assert.equal(a.idx, 1);
  assert.equal(b.idx, 1);
  assert.equal(c.idx, 1);
  assert.ok(a.frac < b.frac && b.frac < c.frac);
  // idx advances monotonically with z
  const g1 = levelAt(1000);
  const g2 = levelAt(4000);
  const g3 = levelAt(8000);
  assert.ok(g1.idx < g2.idx && g2.idx < g3.idx);
});

test("bossQueue: 5 entries, atZ = each level end, variant 0..4", () => {
  const Q = bossQueue();
  assert.equal(Q.length, 5);
  assert.deepEqual(Q.map((q) => q.atZ), [1440, 3240, 5040, 6840, 8640]);
  assert.deepEqual(Q.map((q) => q.variant), [0, 1, 2, 3, 4]);
});

test("I58 bossQueueFrom(0) deep-equals bossQueue() (bit-identity)", () => {
  assert.deepEqual(bossQueueFrom(0), bossQueue());
});

test("I58 bossQueueFrom(2) = remaining 3 entries with correct atZ + variant", () => {
  const q = bossQueueFrom(2);
  assert.equal(q.length, 3);
  assert.deepEqual(q, [{ atZ: 5040, variant: 2 }, { atZ: 6840, variant: 3 }, { atZ: 8640, variant: 4 }]);
});

test("I58 bossQueueFrom past-the-end -> []; negative -> full queue", () => {
  assert.deepEqual(bossQueueFrom(5), []);
  assert.deepEqual(bossQueueFrom(99), []);
  assert.deepEqual(bossQueueFrom(-1), bossQueue());
});
