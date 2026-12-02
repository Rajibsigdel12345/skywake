// I12 encounter director pins (tests/encounters.test.js): pure budget
// determinism + seed sensitivity, the enemy-free intro windows, exact
// sector boundaries, budget field validity, the measured per-seed type
// distribution (seed 42, 300 segments, exact counts), director-driven
// density variation in the asteroid field, the enemy intro boundary +
// spawn fairness through the director, and a twin-run determinism check
// with the director wired into the field.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { budgetFor, sectorOf, encounterFor, windowInfo, totalWinsOf, sectorOfWrap, cycleOf, encounterForWrap, makeEndlessEnc } from "../src/core/encounters.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";

const enc = CONFIG.encounters;
const TYPES = Object.keys(enc.budget);
const DT = 1 / 60;

test("I12: budgetFor is a pure function of (seed, segment) and seed-sensitive", () => {
  const a = Array.from({ length: 60 }, (_, k) => budgetFor(42, enc, k));
  const b = Array.from({ length: 60 }, (_, k) => budgetFor(42, enc, k));
  assert.deepEqual(a, b);
  let differs = false;
  for (let k = 0; k < 200 && !differs; k++) {
    if (budgetFor(42, enc, k).type !== budgetFor(7, enc, k).type) differs = true;
  }
  assert.equal(differs, true);
});

test("I12: the opening windows are plain corridors (enemy-free intro)", () => {
  for (let k = 0; k < enc.firstWins * enc.winSegs; k++) {
    const b = budgetFor(123, enc, k);
    assert.equal(b.type, "corridor");
    assert.equal(b.drone, 0);
    assert.equal(b.stinger, 0);
  }
});

test("I12: sector boundaries are exact (cumulative wins, clamped at last)", () => {
  const wins = enc.sectors.map((s) => s.wins);
  const edges = [0];
  for (let i = 0; i < wins.length - 1; i++) edges.push(edges[i] + wins[i]);
  for (let w = 0; w < edges.length + 12; w++) {
    let want = 0;
    for (let i = 0; i < edges.length; i++) if (w >= edges[i]) want = i;
    assert.equal(sectorOf(enc, w), want);
  }
  assert.equal(sectorOf(enc, 9999), enc.sectors.length - 1);
});

test("I12: every budget field is valid (window math + table membership + ranges)", () => {
  for (let k = 0; k < 300; k++) {
    const b = budgetFor(777, enc, k);
    assert.ok(TYPES.includes(b.type));
    assert.equal(b.winIdx, Math.floor(k / enc.winSegs));
    assert.equal(b.winSeg, k % enc.winSegs);
    assert.ok(b.rocks > 0 && b.comets > 0);
    assert.ok(b.drone >= 0 && b.drone <= 1 && b.stinger >= 0 && b.stinger <= 1 && b.artillery >= 0 && b.artillery <= 1); // I26
    assert.equal(budgetFor(777, enc, k).type, encounterFor(777, enc, b.winIdx).type);
  }
});

test("I12: measured distribution - seed 42 over 300 segments hits all 5 templates (exact counts)", () => {
  const counts = {};
  for (let k = 0; k < 300; k++) {
    const t = budgetFor(42, enc, k).type;
    counts[t] = (counts[t] || 0) + 1;
  }
  // measured WITH probe (I13 re-pin): 43/25/7/16/9 windows - the breather rule converts heavy-after-heavy windows into corridors
  assert.deepEqual(counts, { corridor: 129, formation: 75, rockfield: 21, ambush: 48, cometstorm: 27 });
  assert.equal(Object.keys(counts).length, 5);
});

test("I12: the director varies asteroid density - formation vs rockfield segments (exact counts)", () => {
  // seed 42: win 2 = formation (rocks x0.7 -> int(round(4*0.7)=3, round(7*0.7)=5)), win 3 = corridor (x1.0 -> int(4,7) - I13 breather forces it after the heavy forced-formation win 2)
  const f = new AsteroidField();
  f.reset(42);
  const counts = [];
  for (let k = 6; k <= 11; k++) {
    const before = f.items.length;
    f.spawnSegment(k);
    counts.push(f.items.length - before);
  }
  // I103 re-pin WITH MEASUREMENT (I131 re-pin: band [4,7] - formation x0.7 band [3,5] -> 3,3,5 then corridor x1.0 band [4,7] -> 4,6,5; was 4,5,6 / 6,7,5 under [5,8])
  // I138 re-pin WITH MEASUREMENT [was 3,3,5,4,6,5]: Z01 DEBRIS FRONTIER density multipliers (rocks x1.35, comets x1.5) apply to these sector-0 segments
  assert.deepEqual(counts, [6, 5, 8, 6, 7, 5]);
});

test("I12: enemy intro boundary + director spawns stay telegraphed and in the table", () => {
  // materialize(200): target seg floor((200+140)/60) = 5 -> intro windows only
  const e1 = new EnemySystem(); e1.reset(42);
  const f1 = new AsteroidField(); f1.reset(42);
  e1.materialize(200, f1);
  assert.equal(f1.items.filter((o) => o.kind === "enemy").length, 0);
  // materialize(400): target seg 9 -> segments 6-8 (win 2, formation)
  const e2 = new EnemySystem(); e2.reset(42);
  const f2 = new AsteroidField(); f2.reset(42);
  e2.materialize(400, f2);
  const enemies = f2.items.filter((o) => o.kind === "enemy");
  assert.equal(enemies.length, 9); // measured WITH probe (I13 re-pin: the win-2 V formations spawn 3 drones per successful roll)
  for (const o of enemies) {
    assert.ok(["drone", "stinger"].includes(o.type));
    assert.ok(o.z >= 368, "spawn z inside segment 6 with segPad: " + o.z); // >= 6*60 + 8
  }
});

test("I12: twin-run field determinism with the director wired (600 frames)", () => {
  function run(seed) {
    const f = new AsteroidField();
    f.reset(seed);
    const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
    const last = [];
    for (let i = 0; i < 600; i++) {
      ship.z += ship.vz * DT;
      f.step(DT, ship);
      if (i === 599) last.push(f.items.map((o) => [o.id, o.kind, o.size, o.x.toPrecision(7), o.y.toPrecision(7), o.z.toPrecision(7)]));
    }
    return last;
  }
  assert.deepEqual(run(9), run(9));
  assert.notDeepEqual(run(9), run(10));
});

// ---------------------------------------------------------------------------
// I13: formations + safe-spawn + breather transitions (doc 5.2 / 9 Phase 4 step 2)
// ---------------------------------------------------------------------------

test("I13: breather - a heavy window is never followed by another heavy window (12 seeds x 61 wins)", () => {
  const heavy = enc.breather.after;
  for (let seed = 1; seed <= 12; seed++) {
    let prev = null;
    for (let w = 0; w <= 60; w++) {
      const t = encounterFor(seed, enc, w).type;
      assert.ok(!(prev && heavy.includes(prev) && heavy.includes(t)),
        "breather violated: seed " + seed + " win " + w + " " + prev + " -> " + t);
      prev = t;
    }
  }
});

test("I13: V formation - leader first, wings behind at exact offsets (crafted RNG)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const r = new RNG(99);
  e.spawnV(f, r, 300);
  const es = f.items.filter((o) => o.kind === "enemy");
  assert.equal(es.length, 3);
  const [lead, wl, wr] = es;
  const f13 = CONFIG.enemies.formations;
  assert.equal(lead.type, "drone");
  assert.ok(lead.z < wl.z && lead.z < wr.z, "leader is closest to the ship");
  assert.equal(wl.z, lead.z + f13.vGap);
  assert.equal(wr.z, lead.z + f13.vGap);
  assert.equal(wl.x, lead.x - f13.vSpread);
  assert.equal(wr.x, lead.x + f13.vSpread);
  assert.equal(wl.y, 0); // I124 re-pin WITH MEASUREMENT: wings decked to the 2.5D combat deck (vRise nullified at the spawn call site; x/z offsets exact, dist 15 >= minU 14 so no push)
  assert.equal(wr.y, 0); // I124 re-pin (was lead.y - f13.vRise = -4)
});

test("I13: ambush flank pair - straddles the corridor at exact |x|, mirrored y, z-staggered (crafted RNG)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const r = new RNG(99);
  e.spawnFlankPair(f, r, 300);
  const es = f.items.filter((o) => o.kind === "enemy");
  assert.equal(es.length, 2);
  const f13 = CONFIG.enemies.formations;
  assert.ok(Math.abs(es[0].x) === f13.flank && Math.abs(es[1].x) === f13.flank, "edge positions");
  assert.ok(Math.sign(es[0].x) !== Math.sign(es[1].x), "opposite sides");
  assert.ok(Math.abs(es[0].y) === Math.abs(es[1].y), "mirrored y");
  assert.ok(Math.abs(Math.abs(es[1].z) - Math.abs(es[0].z)) === f13.flankDz, "z stagger");
});

test("I13: safePos - pushes to minU from the nearest intruder (direct + degenerate overlap)", () => {
  const e = new EnemySystem(); e.reset(1);
  const f = new AsteroidField(); f.reset(1);
  const minU = CONFIG.enemies.safeSpawn.minU;
  f.items.push({ id: 1, kind: "rock", x: 0, y: 0, z: 100, radius: 1.5, dead: false });
  const p = e.safePos(f, 0, 0, 100, new RNG(5));
  const d = Math.sqrt(p.x * p.x + p.y * p.y);
  assert.ok(d >= minU, "nudged clear: " + d);
  const p2 = e.safePos(f, 1e-9, 0, 100, new RNG(7));
  const d2 = Math.sqrt(p2.x * p2.x + p2.y * p2.y);
  assert.ok(d2 >= minU, "degenerate exact overlap: " + d2);
});

test("I13: every spawned enemy is >= safeSpawn.minU from any entity at spawn time (seed 4242, 30 s)", () => {
  const minU = CONFIG.enemies.safeSpawn.minU;
  const field = new AsteroidField(); field.reset(4242);
  const enemies = new EnemySystem(); enemies.reset(4242);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
  let spawns = 0;
  for (let fr = 0; fr < 1800; fr++) {
    ship.z += CONFIG.flight.forwardSpeed * DT;
    const before = new Set(field.items.map((o) => o.id));
    field.step(DT, ship);
    enemies.step(DT, ship, field);
    for (const o of field.items) {
      if (!before.has(o.id) && o.kind === "enemy") {
        spawns++;
        for (const p of field.items) {
          if (p.id === o.id) continue;
          const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z;
          assert.ok(dx * dx + dy * dy + dz * dz >= (minU - 0.5) * (minU - 0.5),
            "spawn crowding " + Math.sqrt(dx * dx + dy * dy + dz * dz).toFixed(2) + " vs " + p.kind);
        }
      }
    }
  }
  assert.ok(spawns >= 5, "spawned enough to make this meaningful: " + spawns);
});

// ---------------------------------------------------------------------------
// I14: per-sector difficulty scaling (doc 9: difficulty scaling)
// ---------------------------------------------------------------------------

test("I14: the sector diff table is exact, strictly increasing, 1.0 -> 1.6", () => {
  const diffs = enc.sectors.map((s) => s.diff);
  assert.deepEqual(diffs, [1.0, 1.15, 1.3, 1.45, 1.6]);
  for (let i = 1; i < diffs.length; i++) assert.ok(diffs[i] > diffs[i - 1], "strictly increasing");
});

test("I14: budgetFor carries the sector diff per segment (sector 0 = 1.0 keeps all existing pins)", () => {
  assert.equal(budgetFor(123, enc, 0).diff, 1.0);   // win 0 -> sector 0
  assert.equal(budgetFor(123, enc, 23).diff, 1.0);  // last sector-0 segment (win 7)
  assert.equal(budgetFor(123, enc, 24).diff, 1.15); // win 8 -> sector 1
  assert.equal(budgetFor(123, enc, 60).diff, 1.3);  // win 20 -> sector 2
  assert.equal(budgetFor(123, enc, 90).diff, 1.45); // win 30 -> sector 3
  assert.equal(budgetFor(123, enc, 120).diff, 1.6); // win 40 -> sector 4
});

test("I14: spawnEnemy scales hp and speed by the sector diff (same RNG draws, min hp 1)", () => {
  const e = new EnemySystem(); e.reset(13);
  const f = new AsteroidField(); f.reset(13);
  const d = e.spawnEnemy(f, "drone", 0, 0, 300, new RNG(50), 1.6);
  assert.equal(d.hp, 3, "drone hp 2 x 1.6 -> round 3");
  assert.ok(Math.abs(d.vz) >= 16 && Math.abs(d.vz) <= 22.4, "drone |vz| in [10,14] x 1.6: " + Math.abs(d.vz));
  const st = e.spawnEnemy(f, "stinger", 1, 0, 400, new RNG(52), 1.6);
  assert.equal(st.hp, 2, "stinger hp 1 x 1.6 -> round 2");
  assert.ok(Math.abs(st.vz) >= 28.8 && Math.abs(st.vz) <= 41.6, "stinger |vz| in [18,26] x 1.6: " + Math.abs(st.vz));
  // default sc = 1 stays identical to the pre-I14 behavior
  const d0 = e.spawnEnemy(f, "drone", 0, 0, 500, new RNG(53));
  assert.equal(d0.hp, 2, "unscaled drone hp");
  assert.ok(Math.abs(d0.vz) >= 10 && Math.abs(d0.vz) <= 14, "unscaled |vz|: " + Math.abs(d0.vz));
});

test("I14: the natural wiring scales sector-1 spawns (seed 1, k 25 ambush flank pair, measured)", () => {
  const f = new AsteroidField(); f.reset(1);
  const e = new EnemySystem(); e.reset(1);
  e.spawnSegment(25, f);
  const drones = f.items.filter((o) => o.kind === "enemy" && o.type === "drone");
  assert.equal(drones.length, 2, "the flank pair");
  for (const d of drones) {
    assert.equal(d.hp, 2, "drone hp 2 x 1.15 -> round 2");
    assert.ok(Math.abs(d.vz) >= 11.5 && Math.abs(d.vz) <= 16.1, "|vz| in [10,14] x 1.15: " + Math.abs(d.vz));
  }
  // measured WITH probe (I14 post-wiring): -12.648 / -14.810
  // (pre-wiring -10.999 / -12.878 x 1.15 - same RNG draws, scaled band)
  const a = Math.abs(drones[0].vz), b = Math.abs(drones[1].vz);
  assert.ok(Math.abs(a - 12.648) < 0.01 && Math.abs(b - 14.810) < 0.01,
    "exact pin: " + a.toFixed(3) + " / " + b.toFixed(3));
});

// ---------- I15: windowInfo HUD readout ----------
test("I15: windowInfo returns sector name + type matching encounterFor (all sector edges)", () => {
  const enc = CONFIG.encounters, seed = 42;
  const edges = [0, 7, 8, 17, 18, 27, 28, 37, 38, 47];
  for (const w of edges) {
    const e = encounterFor(seed, enc, w);
    const wi = windowInfo(seed, enc, w);
    assert.equal(wi.type, e.type);
    assert.equal(wi.sector, e.sector);
    assert.equal(wi.winIdx, w);
    assert.equal(wi.sectorName, enc.sectors[e.sector].name);
  }
});
test("I15: sector boundary at windows 8/18/28/38 flips the sector name", () => {
  const enc = CONFIG.encounters, seed = 7;
  const names = enc.sectors.map((s) => s.name);
  assert.equal(windowInfo(seed, enc, 7).sectorName, names[0]);
  assert.equal(windowInfo(seed, enc, 8).sectorName, names[1]);
  assert.equal(windowInfo(seed, enc, 17).sectorName, names[1]);
  assert.equal(windowInfo(seed, enc, 18).sectorName, names[2]);
  assert.equal(windowInfo(seed, enc, 27).sectorName, names[2]);
  assert.equal(windowInfo(seed, enc, 28).sectorName, names[3]);
  assert.equal(windowInfo(seed, enc, 37).sectorName, names[3]);
  assert.equal(windowInfo(seed, enc, 38).sectorName, names[4]);
});
test("I15: windowInfo is deterministic for a given seed (twin calls equal)", () => {
  const enc = CONFIG.encounters;
  for (const w of [0, 3, 12, 25, 41]) {
    assert.deepEqual(windowInfo(99, enc, w), windowInfo(99, enc, w));
  }
});
test("I15: winIdx-from-z mapping (floor(z/segmentLen)/winSegs) matches budgetFor.winIdx", () => {
  const enc = CONFIG.encounters, sl = CONFIG.world.segmentLen;
  for (const z of [0, 59.9, 60, 179.9, 180, 1439.9, 1440]) {
    const k = Math.floor(z / sl);
    const w = Math.floor(k / enc.winSegs);
    assert.equal(budgetFor(5, enc, k).winIdx, w);
  }
});

// ---------- I63: NG+ encounter wrap ----------

test("I63 totalWinsOf == 48 (8+10+10+10+10)", () => {
  const enc = CONFIG.encounters;
  assert.equal(totalWinsOf(enc), 48);
  let n = 0;
  for (const s of enc.sectors) n += s.wins;
  assert.equal(totalWinsOf(enc), n);
});

test("I63 sectorOfWrap == sectorOf(w % 48) for w 0..143", () => {
  const enc = CONFIG.encounters;
  for (let w = 0; w < 144; w++) {
    assert.equal(sectorOfWrap(enc, w), sectorOf(enc, w % 48));
  }
});

test("I63 cycleOf: 0..47 -> 0, 48..95 -> 1, 96 -> 2", () => {
  const enc = CONFIG.encounters;
  assert.equal(cycleOf(enc, 0), 0);
  assert.equal(cycleOf(enc, 47), 0);
  assert.equal(cycleOf(enc, 48), 1);
  assert.equal(cycleOf(enc, 95), 1);
  assert.equal(cycleOf(enc, 96), 2);
});

test("I63 twin: encounterForWrap(w) == encounterFor(w) + cycle 0 for w 0..47", () => {
  const enc = CONFIG.encounters;
  const seed = 7;
  for (let w = 0; w < 48; w++) {
    const a = encounterFor(seed, enc, w);
    const b = encounterForWrap(seed, enc, w);
    assert.equal(b.type, a.type);
    assert.equal(b.sector, a.sector);
    assert.equal(b.winIdx, a.winIdx);
    assert.equal(b.cycle, 0);
  }
});

test("I63 encounterForWrap: sector wraps at 48 (w48 s0, w55 s0, w56 s1)", () => {
  const enc = CONFIG.encounters;
  assert.equal(encounterForWrap(11, enc, 48).sector, 0);
  assert.equal(encounterForWrap(11, enc, 55).sector, 0);
  assert.equal(encounterForWrap(11, enc, 56).sector, 1);
  assert.equal(encounterForWrap(11, enc, 48).cycle, 1);
});

test("I63 makeEndlessEnc: sectors shared by ref, endless field set", () => {
  const e = makeEndlessEnc(CONFIG.encounters, CONFIG.endless);
  assert.notEqual(e, CONFIG.encounters);
  assert.equal(e.sectors, CONFIG.encounters.sectors);
  assert.equal(e.endless.diffRamp, CONFIG.endless.diffRamp);
  assert.equal(e.endless.diffCap, CONFIG.endless.diffCap);
});

test("I63 budgetFor NG+ ramp: k=144 (w48, s0, c1) diff = 1.0 x 1.12", () => {
  const e = makeEndlessEnc(CONFIG.encounters, CONFIG.endless);
  const b = budgetFor(3, e, 144);
  assert.equal(b.winIdx, 48);
  assert.equal(b.sector, 0);
  assert.ok(Math.abs(b.diff - 1.0 * 1.12) < 1e-9);
});

test("I63 budgetFor NG+ cap: w=5000 (c104) diff capped at 2.6", () => {
  const e = makeEndlessEnc(CONFIG.encounters, CONFIG.endless);
  const b = budgetFor(3, e, 5000 * 3);
  assert.equal(b.winIdx, 5000);
  assert.equal(b.sector, 1); // 5000 % 48 = 8 -> sector 1
  assert.ok(Math.abs(b.diff - 2.6) < 1e-9);
});

test("I63 budgetFor base unchanged at k=144 (w48 clamps to s4)", () => {
  const b = budgetFor(3, CONFIG.encounters, 144);
  assert.equal(b.sector, 4);
  assert.ok(Math.abs(b.diff - 1.6) < 1e-9);
});

test("I63 windowInfo: base cycle 0, NG+ w48 cycle 1", () => {
  assert.equal(windowInfo(5, CONFIG.encounters, 3).cycle, 0);
  const e = makeEndlessEnc(CONFIG.encounters, CONFIG.endless);
  const wn = windowInfo(5, e, 48);
  assert.equal(wn.cycle, 1);
  assert.equal(wn.sector, 0);
});


test("I72 sectors: every atmo has a finite starfield drift, sector 0 is EXACTLY 0 (baseline)", () => {
  for (const s of CONFIG.encounters.sectors) {
    assert.equal(typeof s.atmo.drift, "number");
    assert.ok(Number.isFinite(s.atmo.drift));
  }
  assert.equal(CONFIG.encounters.sectors[0].atmo.drift, 0);
});

test("I72 sectors: starfield drift is bounded (|drift| <= 2 u/s, runaway streaming guard)", () => {
  for (const s of CONFIG.encounters.sectors) {
    assert.ok(Math.abs(s.atmo.drift) <= 2, s.name + " drift out of band");
  }
});


test("I101 sectors: every atmo has rock + comet tint hex numbers, sector 0 == base (bit-identity)", () => {
  for (const s of CONFIG.encounters.sectors) {
    assert.equal(typeof s.atmo.rock, "number");
    assert.equal(typeof s.atmo.comet, "number");
    assert.ok((s.atmo.rock >>> 0) !== 0 && (s.atmo.comet >>> 0) !== 0);
  }
  const a0 = CONFIG.encounters.sectors[0].atmo;
  assert.equal(a0.rock, 0x8d8272);
  assert.equal(a0.comet, 0xcfd8e6);
});

test("I101 sectors: rock/comet tint luma within +/-8% of base (subtlety guard, A/B-visible not scene-breaking)", () => {
  const lum = (h) => (0.2126 * ((h >> 16) & 255) + 0.7152 * ((h >> 8) & 255) + 0.0722 * (h & 255)) / 255;
  const rb = lum(0x8d8272), cb = lum(0xcfd8e6);
  for (const s of CONFIG.encounters.sectors) {
    assert.ok(Math.abs(lum(s.atmo.rock) - rb) / rb <= 0.08, s.name + " rock tint out of band");
    assert.ok(Math.abs(lum(s.atmo.comet) - cb) / cb <= 0.08, s.name + " comet tint out of band");
  }
});
