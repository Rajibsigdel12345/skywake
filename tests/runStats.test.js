// I18: end-of-run score summary tests (runStats.js, vertical-slice step 9).
// Pure-logic pins: fmtTime formatting + runSummary sector/best/boss mapping.
// Window math: 1 window = winSegs x segmentLen = 3 x 60 = 180 u; sector edges
// at windows 8/18/28/38 (I15 pins), clamped at the last sector.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { fmtTime, runSummary } from "../src/core/runStats.js";

const SEED = 7;
const enc = CONFIG.encounters;
const state = (o) => Object.assign({ z: 0, score: 0, kills: 0, time: 0, bossKilled: false, best: 0, seed: SEED, enc }, o);

test("I18-1: fmtTime formats M:SS", () => {
  assert.equal(fmtTime(0), "0:00");
  assert.equal(fmtTime(5), "0:05");
  assert.equal(fmtTime(59), "0:59");
  assert.equal(fmtTime(60), "1:00");
  assert.equal(fmtTime(3599), "59:59");
  assert.equal(fmtTime(3600), "60:00");
  assert.equal(fmtTime(3723), "62:03");
  assert.equal(fmtTime(-5), "0:00"); // floor-clamped, never negative
});

test("I18-2: runSummary at z=0 -> sector 1 (Outer Asteroid Belt), zeroed stats", () => {
  const s = runSummary(state({ time: 12.5 }));
  assert.equal(s.distance, 0);
  assert.equal(s.sector, 1);
  assert.equal(s.sectorName, "Outer Asteroid Belt");
  assert.equal(s.score, 0);
  assert.equal(s.kills, 0);
  assert.equal(s.bossKilled, false);
  assert.equal(s.time, "0:12");
  assert.equal(s.newBest, false);
  assert.equal(s.best, 0);
});

test("I18-3: post-Warden death state -> sector 2 (Comet Graveyard) + new best", () => {
  // z 1560 = winIdx floor(1560/180) = 8 = the sector-1 edge (I15 pin); the
  // Warden fights at z ~1500-1550, so a run ending just past it is S2.
  const s = runSummary(state({ z: 1560, score: 2500, best: 1000, kills: 42, time: 3723.9, bossKilled: true }));
  assert.equal(s.distance, 1560);
  assert.equal(s.sector, 2);
  assert.equal(s.sectorName, "Comet Graveyard");
  assert.equal(s.score, 2500);
  assert.equal(s.newBest, true);
  assert.equal(s.best, 2500);
  assert.equal(s.kills, 42);
  assert.equal(s.time, "62:03");
  assert.equal(s.bossKilled, true);
});

test("I18-4: best-score logic (no new best / tied / missing best)", () => {
  assert.equal(runSummary(state({ score: 500, best: 1000 })).newBest, false);
  assert.equal(runSummary(state({ score: 500, best: 1000 })).best, 1000);
  assert.equal(runSummary(state({ score: 1000, best: 1000 })).newBest, false); // tie is not a new best
  assert.equal(runSummary(state({ score: 0, best: undefined })).newBest, false);
  assert.equal(runSummary(state({ score: 0, best: undefined })).best, 0);
  assert.equal(runSummary(state({ score: 1, best: undefined })).newBest, true);
  assert.equal(runSummary(state({ score: 1, best: undefined })).best, 1);
});

test("I18-5: far run clamps to the last sector (S5 Mothership Territory)", () => {
  const s = runSummary(state({ z: 999999, time: 20000 }));
  assert.equal(s.sector, 5);
  assert.equal(s.sectorName, "Mothership Territory");
  assert.equal(s.time, "333:20");
});

test("I18-6: summary is deterministic (twin calls, all fields equal)", () => {
  const a = runSummary(state({ z: 4321, score: 999, kills: 17, time: 88.25, bossKilled: false, best: 9000 }));
  const b = runSummary(state({ z: 4321, score: 999, kills: 17, time: 88.25, bossKilled: false, best: 9000 }));
  assert.deepEqual(a, b);
});
