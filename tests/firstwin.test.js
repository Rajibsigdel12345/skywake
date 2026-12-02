// I120 firstWin pins: the intra-sector debut stagger (design/scope-check-I120.md).
// ALL 6 S3 archetypes used to debut at win 28 and ALL 8 S4 archetypes at win 38
// (two debut walls); the staggered types now debut one per beat via an optional
// firstWin (absolute winIdx) checked BEFORE r.chance() in spawnSegment
// (draw-skip idiom - RNG draws below the gate are not consumed).
//
// Stagger table (frozen): S3 (wins 28-37): splitter 28, artillery 28 (sector-start,
// no key), phantom 29, hauler 30, hunter 31, wasp 32. S4 (wins 38-47): carrier 38,
// gunship 38 (sector-start, no key), bulwark 40, beacon 41, sweeper 42, sentry 44,
// aegis 45, batter 46.
//
// CONTROL IDIOM (important): the gate-off control SETS the 10 keys to 0 - it never
// DELETEs them. A deleted key makes 'b.winIdx >= undefined' evaluate to false and
// silently blocks the type forever (measured during I120 scoping); 0 passes every
// winIdx and is the true 'gate disabled' state.
//
// Walk idiom: fresh field + fresh EnemySystem per window (hardCap 96 note, the I40
// test fix); e.nextSeg = win*3; e.materialize(180*win + 40, f) materializes exactly
// the window's 3 segments (horizon 140, segmentLen 60: target = 3win+3).
//
// GATED_FIRST pins are WITH MEASUREMENT (10 frozen seeds [1,7,42,123,777,1000,2024,
// 4242,5555,9999]; I124 P5f re-pin: wasp now debuts ON its gate win 32, while
// aegis 46 and batter 47 land one win past theirs - the gate is a floor, not a
// spawn guarantee). Re-measure and re-pin when the spawn pipeline changes.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";

const enc = CONFIG.encounters;
const c = CONFIG.enemies;
const STAGGERED = [
  ["phantom", 29], ["hauler", 30], ["hunter", 31], ["wasp", 32],
  ["bulwark", 40], ["beacon", 41], ["sweeper", 42], ["sentry", 44],
  ["aegis", 45], ["batter", 46],
];
const GATED_FIRST = { phantom: 29, hauler: 30, hunter: 31, wasp: 32, bulwark: 40, beacon: 41, sweeper: 42, sentry: 44, aegis: 46, batter: 47 }; // I124 P5f re-pin (.evidence/i124repins.mjs)
const SEEDS = [1, 7, 42, 123, 777, 1000, 2024, 4242, 5555, 9999];

function sectorWins(i) { let acc = 0; for (let j = 0; j < i; j++) acc += enc.sectors[j].wins; return [acc, acc + enc.sectors[i].wins]; }
function walkWindow(seed, win) {
  const f = new AsteroidField(); f.reset(seed);
  const e = new EnemySystem(); e.reset(seed);
  e.nextSeg = win * 3;
  e.materialize(180 * win + 40, f);
  return f.items.filter((o) => o.kind === "enemy").map((o) => o.type);
}
const SAVED = {}; for (const [t] of STAGGERED) SAVED[t + "FirstWin"] = c[t + "FirstWin"];
function setGate(off) { for (const [t] of STAGGERED) c[t + "FirstWin"] = off ? 0 : SAVED[t + "FirstWin"]; }

test("I120: the stagger table is sane (in-sector, distinct staggered debuts)", () => {
  for (const [t, gate] of STAGGERED) {
    assert.equal(c[t + "FirstWin"], gate, t + " key present with the frozen value");
    const [s0, s1] = sectorWins(c[t + "Sector"]);
    assert.ok(gate >= s0 && gate < s1, t + " debut win is inside its sector");
    assert.ok(gate > s0, t + " staggered debut is past the sector-start win");
  }
  // The staggered debuts must be distinct beats; the legacy sector-start pairs
  // (splitter+artillery in S3, carrier+gunship in S4) keep their pre-I120
  // shared sector-start debut - out of scope for I120.
  const seen = {};
  for (const [t, gate] of STAGGERED) {
    const key = c[t + "Sector"] + ":" + gate;
    assert.ok(!seen[key], t + " shares its staggered debut win with another type in sector " + c[t + "Sector"]);
    seen[key] = 1;
  }
});

test("I120: wins 0..27 byte-identical with the gate off (below every gate)", () => {
  try {
    const gated = [], ctrl = [];
    setGate(false); for (const seed of [1, 42, 777]) for (let win = 0; win <= 27; win++) gated.push(walkWindow(seed, win).join(","));
    setGate(true);  for (const seed of [1, 42, 777]) for (let win = 0; win <= 27; win++) ctrl.push(walkWindow(seed, win).join(","));
    assert.deepEqual(gated, ctrl, "84 windows of enemy types identical below the gates");
  } finally { setGate(false); }
});

test("I120: win-28 contrast - the gate measurably delays the S3 debut", () => {
  try {
    let gated = 0, ctrl = 0;
    setGate(false); for (const seed of SEEDS) for (const t of ["phantom", "hauler", "hunter", "wasp"]) gated += walkWindow(seed, 28).filter((x) => x === t).length;
    setGate(true);  for (const seed of SEEDS) for (const t of ["phantom", "hauler", "hunter", "wasp"]) ctrl += walkWindow(seed, 28).filter((x) => x === t).length;
    assert.equal(gated, 0, "no staggered S3 type spawns on the sector wall win");
    assert.equal(ctrl, 14, "gate-off control pin (WITH MEASUREMENT; I124 P5f, .evidence/i124win28.mjs)");
  } finally { setGate(false); }
});

test("I120: gated first-occurrence pins (10 types x 10 frozen seeds)", () => {
  for (const [t, gate] of STAGGERED) {
    const [s0] = sectorWins(c[t + "Sector"]);
    let first = null, below = 0, atAbove = 0;
    for (const seed of SEEDS) for (let win = s0; win < s0 + enc.sectors[c[t + "Sector"]].wins; win++) {
      const n = walkWindow(seed, win).filter((x) => x === t).length;
      if (win < gate) below += n; else atAbove += n;
      if (n > 0 && (first === null || win < first)) first = win;
    }
    assert.equal(below, 0, t + ": never spawns below its gate");
    assert.equal(first, GATED_FIRST[t], t + ": first-occurrence pin (WITH MEASUREMENT)");
    assert.ok(atAbove > 0, t + ": still spawns at/above its gate");
  }
});

test("I120: without the gate the S3 types debut at the sector wall (control pins)", () => {
  try {
    setGate(true);
    for (const t of ["phantom", "hauler", "hunter", "wasp"]) {
      let first = null;
      for (const seed of SEEDS) {
        for (let win = 28; win <= 37; win++) {
          if (walkWindow(seed, win).some((x) => x === t)) { if (first === null || win < first) first = win; break; } // per-seed first, then min across seeds
        }
      }
      assert.equal(first, 28, t + " control minFirst = the sector wall");
    }
  } finally { setGate(false); }
});

test("I120: NG+ wrap - cycle-1 win 76 passes every gate (gated == gate-off)", () => {
  try {
    const gated = [], ctrl = [];
    setGate(false); for (const seed of [1, 7, 42, 123, 777]) gated.push(...walkWindow(seed, 76));
    setGate(true);  for (const seed of [1, 7, 42, 123, 777]) ctrl.push(...walkWindow(seed, 76));
    assert.deepEqual(gated, ctrl, "win 76 identical: the absolute winIdx clears every gate");
    assert.equal(gated.filter((t) => ["phantom", "hauler", "hunter", "wasp"].includes(t)).length, 9, "S3 types present at cycle-1 win 76 (WITH MEASUREMENT; I124 P5f, .evidence/i124repins.mjs)");
  } finally { setGate(false); }
});