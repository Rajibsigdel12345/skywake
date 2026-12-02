// Skywake I119 - encounter telegraph pure-core tests (frozen seed 42).
// Window geometry: window w occupies z in [w*180, (w+1)*180) (winSegs 3 x
// 60 u). To PREVIEW window w, stand at z = w*180 - 1 (winIdx = w-1, the
// next boundary is w*180). Tests:
// 1  z=0 -> null (first boundary 12.9 s out, beyond lead 3)
// 2  eta bounds: 0 < eta <= lead whenever non-null (seed sweep)
// 3  z exactly at a window start -> null (next boundary a full window away)
// 4  z = 180 - 1 (preview window 1) -> non-null, eta 1/14, winIdx 1
// 5  next.type === encounterFor(seed, enc, winIdx+1).type (frozen seed)
// 6  breather: heavy prev window -> telegraph type corridor (delegation pin)
// 7  window-1 preview shows corridor (firstWins = 2)
// 8  window-2 preview shows enc.firstType (guaranteed first contact)
// 9  guard cases: speed 0 / segLen 0 / lead 0 / z < 0 / z NaN -> null
// 10 endless table: within-cycle preview matches the base table (twin)
// 11 endless at the cycle wrap -> matches encounterForWrap (sector 0, cycle 1)
// 12 eta monotonic - earlier z has the larger eta
import test from "node:test";
import assert from "node:assert";
import { CONFIG } from "../src/core/config.js";
import { telegraphFor } from "../src/core/telegraph.js";
import { encounterFor, encounterForWrap, makeEndlessEnc, totalWinsOf } from "../src/core/encounters.js";

const enc = CONFIG.encounters;
const SEG = CONFIG.world.segmentLen; // 60
const SPEED = 14;                    // base forward speed
const LEAD = 3.0;
const SEED = 42;
const W = enc.winSegs * SEG;         // window length in u (180)

test("I119 t1: z=0 -> null (first boundary ~12.9 s out, beyond lead)", () => {
  assert.strictEqual(telegraphFor(SEED, enc, 0, SPEED, LEAD, SEG), null);
});

test("I119 t2: eta bounds across a seed sweep of visible windows", () => {
  let seen = 0;
  for (const s of [42, 7, 1234, 99999, 20261202]) {
    for (let z = 0; z < 4000; z += 5) {
      const t = telegraphFor(s, enc, z, SPEED, LEAD, SEG);
      if (t) { seen++; assert.ok(t.eta > 0 && t.eta <= LEAD + 1e-9, "eta in (0, lead]"); assert.ok(Number.isFinite(t.eta)); assert.strictEqual(typeof t.type, "string"); }
    }
  }
  assert.ok(seen > 50, "sweep found visible windows: " + seen);
});

test("I119 t3: z exactly at a window start -> null (next boundary a full window away)", () => {
  for (const w of [1, 3, 5, 7, 9]) {
    assert.strictEqual(telegraphFor(SEED, enc, w * W, SPEED, LEAD, SEG), null);
  }
});

test("I119 t4: one unit before the window-1 boundary (z 180) -> eta 1/14, winIdx 1", () => {
  const t = telegraphFor(SEED, enc, W - 1, SPEED, LEAD, SEG);
  assert.ok(t, "non-null just before the boundary");
  assert.ok(Math.abs(t.eta - 1 / SPEED) < 1e-9);
  assert.strictEqual(t.winIdx, 1);
});

test("I119 t5: previewed type equals encounterFor(seed, winIdx+1)", () => {
  let checked = 0;
  for (const z of [175, 179, 359, 500, 535, 719, 899, 1079, 1439, 2000]) {
    const t = telegraphFor(SEED, enc, z, SPEED, LEAD, SEG);
    if (!t) continue;
    checked++;
    const want = encounterFor(SEED, enc, t.winIdx);
    assert.strictEqual(t.type, want.type, "z=" + z);
    assert.strictEqual(t.winIdx, want.winIdx);
  }
  assert.ok(checked >= 4, "enough visible cases: " + checked);
});

test("I119 t6: breather delegation - heavy prev window forces corridor preview", () => {
  let w = -1; // a heavy window for seed 42
  for (let i = 2; i < 40; i++) {
    if (["formation", "ambush"].includes(encounterFor(SEED, enc, i).type)) { w = i; break; }
  }
  assert.ok(w >= 0, "found a heavy window");
  const t = telegraphFor(SEED, enc, (w + 1) * W - 1, SPEED, LEAD, SEG); // previews window w+1
  assert.ok(t, "visible just before the boundary");
  assert.strictEqual(t.type, "corridor", "I13 breather: heavy is never followed by heavy");
});

test("I119 t7: window-1 preview is corridor (firstWins = 2)", () => {
  const t = telegraphFor(SEED, enc, W - 1, SPEED, LEAD, SEG); // previews window 1
  assert.ok(t);
  assert.strictEqual(t.type, "corridor");
  assert.strictEqual(t.winIdx, 1);
});

test("I119 t8: window-2 preview is enc.firstType (guaranteed first contact)", () => {
  const t = telegraphFor(SEED, enc, 2 * W - 1, SPEED, LEAD, SEG); // previews window 2
  assert.ok(t);
  assert.strictEqual(t.type, enc.firstType);
  assert.strictEqual(t.winIdx, 2);
});

test("I119 t9: guard cases return null", () => {
  assert.strictEqual(telegraphFor(SEED, enc, 100, 0, LEAD, SEG), null);      // speed 0
  assert.strictEqual(telegraphFor(SEED, enc, 100, SPEED, LEAD, 0), null);    // segLen 0
  assert.strictEqual(telegraphFor(SEED, enc, 100, SPEED, 0, SEG), null);     // lead 0
  assert.strictEqual(telegraphFor(SEED, enc, -1, SPEED, LEAD, SEG), null);   // z < 0
  assert.strictEqual(telegraphFor(SEED, enc, NaN, SPEED, LEAD, SEG), null);  // z NaN
});

test("I119 t10: endless table - within-cycle preview matches the base table (twin)", () => {
  const eEnd = makeEndlessEnc(enc, CONFIG.endless);
  const T = totalWinsOf(enc); // 48
  const t = telegraphFor(SEED, eEnd, 4 * W - 1, SPEED, LEAD, SEG);   // previews window 4
  const tb = telegraphFor(SEED, enc, 4 * W - 1, SPEED, LEAD, SEG);
  assert.ok(t && tb);
  assert.strictEqual(t.type, tb.type, "within cycle 0 the wrap equals base");
  assert.strictEqual(t.winIdx, tb.winIdx);
  assert.ok(4 < T);
});

test("I119 t11: endless at the cycle wrap - matches encounterForWrap (sector 0, cycle 1)", () => {
  const eEnd = makeEndlessEnc(enc, CONFIG.endless);
  const T = totalWinsOf(enc); // window T wraps to sector 0 of cycle 1
  const t = telegraphFor(SEED, eEnd, T * W - 1, SPEED, LEAD, SEG);   // previews window T
  assert.ok(t, "visible just before the cycle-1 boundary");
  const want = encounterForWrap(SEED, eEnd, T);
  assert.strictEqual(t.type, want.type);
  assert.strictEqual(t.winIdx, want.winIdx);
  assert.strictEqual(want.sector, 0);
  assert.strictEqual(want.cycle, 1);
});

test("I119 t12: eta monotonic - earlier z has the larger eta", () => {
  const zB = 5 * W; // window-5 boundary at z 900
  const a = telegraphFor(SEED, enc, zB - 40, SPEED, 5.0, SEG);
  const b = telegraphFor(SEED, enc, zB - 10, SPEED, 5.0, SEG);
  assert.ok(a && b, "both visible with a 5 s lead");
  assert.ok(a.eta > b.eta, "eta decreases as the boundary approaches");
});
