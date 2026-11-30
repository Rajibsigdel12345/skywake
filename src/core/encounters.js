// Void Runner Flight - encounter director core (Phase 4 I12, doc 5 + 9; I13 breather).
// Pure: no three.js, no DOM. Deterministic given (seed).
//
// The world streams in fixed segments (doc 8.2). The director groups
// segments into ENCOUNTER WINDOWS (enc.winSegs segments each) and assigns
// each window ONE data-driven encounter type from the current sector's
// weighted table (doc 5.1 sectors / 5.2 encounter templates). The
// per-segment budget returned by budgetFor() is the only content source
// the asteroid field and the enemy system read: multipliers and chances,
// not per-encounter scripts (doc 5.2: data-driven, no hardcoded scripts).
//
// I13 breather: a heavy window (enc.breather.after: formation/ambush) is
// NEVER followed by another heavy window - the next window is forced to
// enc.breather.type (corridor). Guarantees a readable beat between enemy
// movements (no dead time AND no back-to-back pressure).
//
// RNG streams (same offset convention as the +100000 enemy stream):
//   window type/sector picks: segmentSeed(seed, winIdx + 200000)
//   (asteroids: segmentSeed(seed, k); enemies: segmentSeed(seed, k+100000))
import { CONFIG } from "./config.js";
import { RNG } from "./rng.js";
import { segmentSeed } from "./segmentSeed.js";

/** Sector index for a window: cumulative wins per sector, clamped to last. */
export function sectorOf(enc, winIdx) {
  const S = enc.sectors;
  let acc = 0, i = 0;
  while (i < S.length - 1 && winIdx >= acc + S[i].wins) { acc += S[i].wins; i++; }
  return i;
}

/** Weighted type roll for a window, BEFORE the I13 breather rule. */
function rawType(seed, enc, winIdx, sector) {
  const r = new RNG(segmentSeed(seed, winIdx + 200000));
  const weights = enc.sectors[sector].types;
  let total = 0;
  for (const t of Object.keys(weights)) total += weights[t];
  const roll = r.next() * total;
  let acc = 0, type = "corridor";
  for (const t of Object.keys(weights)) {
    acc += weights[t];
    if (roll < acc) { type = t; break; }
  }
  return type;
}

/**
 * The encounter assigned to a window. Pure + memo-free: recomputing is
 * cheap and keeps the field/enemy constructors stateless. Applies the
 * I13 breather rule (recursive in winIdx; depth <= winIdx, trivial).
 * @returns {{type:string, sector:number, winIdx:number}}
 */
export function encounterFor(seed, enc, winIdx) {
  const sector = sectorOf(enc, winIdx);
  if (winIdx < enc.firstWins) return { type: "corridor", sector, winIdx };
  if (winIdx === enc.firstWins) return { type: enc.firstType, sector, winIdx }; // guaranteed first contact
  let type = rawType(seed, enc, winIdx, sector);
  if (enc.breather && enc.breather.after.includes(encounterFor(seed, enc, winIdx - 1).type)) {
    type = enc.breather.type;
  }
  return { type, sector, winIdx };
}

/**
 * Per-segment content budget for segment k. The asteroid field consumes
 * .rocks (count multiplier) and .comets (chance multiplier); the enemy
 * system consumes .drone / .stinger (per-segment spawn chances). The
 * window's type is constant across the window's segments, so a run reads
 * as distinct encounter "movements", not noise.
 * @returns {{type:string, sector:number, winIdx:number, winSeg:number,
 *            rocks:number, comets:number, drone:number, stinger:number, seeker:number, flyer:number, splitter:number, artillery:number, carrier:number, hunter:number, hauler:number, wasp:number,
 *            diff:number}}
 */
export function budgetFor(seed, enc, k) {
  const winIdx = Math.floor(k / enc.winSegs);
  const e = enc.endless ? encounterForWrap(seed, enc, winIdx) : encounterFor(seed, enc, winIdx); // I63: NG+ wrap (dead on base)
  const b = enc.budget[e.type];
  return {
    type: e.type, sector: e.sector, winIdx, winSeg: k - winIdx * enc.winSegs,
    rocks: b.rocks, comets: b.comets, drone: b.drone, stinger: b.stinger, seeker: b.seeker, flyer: b.flyer, splitter: b.splitter, artillery: b.artillery, carrier: b.carrier, phantom: b.phantom, bulwark: b.bulwark, hunter: b.hunter, sentry: b.sentry, gunship: b.gunship, hauler: b.hauler, wasp: b.wasp, beacon: b.beacon, sweeper: b.sweeper, aegis: b.aegis, batter: b.batter, // I19 + I20 + I24 + I26 + I28 + I40 + I41 + I42 + I43 + I44 + I45 + I48 + I49
    diff: enc.endless ? Math.min(enc.endless.diffCap, enc.sectors[e.sector].diff * (1 + enc.endless.diffRamp * (e.cycle || 0))) : enc.sectors[e.sector].diff, // I14: sector difficulty (1.0 -> 1.6); I63: NG+ per-cycle ramp, capped
  };
}

/**
 * HUD-facing readout for a window (I15): the encounter's type plus the
 * sector's display name. Pure; the HUD caches per winIdx, so the
 * per-frame cost is one integer compare.
 * @returns {{type:string, sector:number, sectorName:string, winIdx:number, cycle:number}}
 */
export function windowInfo(seed, enc, winIdx) {
  const e = enc.endless ? encounterForWrap(seed, enc, winIdx) : encounterFor(seed, enc, winIdx); // I63
  return { type: e.type, sector: e.sector, winIdx: e.winIdx, sectorName: enc.sectors[e.sector].name, cycle: e.cycle || 0 }; // I63: + cycle (0 on base)
}

// ---------- I63: NG+ wrap (endless flight after campaign victory) ----------

/** Total encounter windows per cycle (sum of the sector win counts; 48). */
export function totalWinsOf(enc) {
  let n = 0;
  for (const s of enc.sectors) n += s.wins;
  return n;
}

/** Sector index for a wrapped window (NG+): winIdx mod totalWins. */
export function sectorOfWrap(enc, winIdx) {
  const T = totalWinsOf(enc);
  return sectorOf(enc, winIdx % T);
}

/** Cycle number for a wrapped window (NG+): 0 during the first campaign. */
export function cycleOf(enc, winIdx) {
  const T = totalWinsOf(enc);
  return winIdx >= 0 ? Math.floor(winIdx / T) : 0;
}

/**
 * I63: monotonic memo for the breather chain in encounterForWrap. The sim
 * walks winIdx strictly upward per run (segment streaming), so one
 * (seed, enc, winIdx) slot keeps the breather chain O(1) deep in gameplay
 * (NG+ winIdx is unbounded - the bare recursion would grow with the run).
 * It is a pure memo of the same function: the value is bit-identical.
 */
let wrapMemo = null; // { seed, enc, winIdx, type }

/**
 * The encounter assigned to a window in the wrapped (NG+) domain: the
 * sector wraps the 5-level table indefinitely and the breather rule
 * chains through the wrapped windows. For winIdx < totalWins it is
 * deep-equal to encounterFor() (plus cycle: 0) - proven by twin tests.
 * @returns {{type:string, sector:number, winIdx:number, cycle:number}}
 */
export function encounterForWrap(seed, enc, winIdx) {
  const sector = sectorOfWrap(enc, winIdx);
  const cycle = cycleOf(enc, winIdx);
  let type;
  if (winIdx < enc.firstWins) type = "corridor";
  else if (winIdx === enc.firstWins) type = enc.firstType;
  else {
    let prevType;
    if (wrapMemo && wrapMemo.seed === seed && wrapMemo.enc === enc && wrapMemo.winIdx === winIdx - 1) prevType = wrapMemo.type;
    else prevType = encounterForWrap(seed, enc, winIdx - 1).type; // chain (memo keeps the sim path O(1))
    type = enc.breather && enc.breather.after.includes(prevType) ? enc.breather.type : rawType(seed, enc, winIdx, sector);
  }
  wrapMemo = { seed, enc, winIdx, type };
  return { type, sector, winIdx, cycle };
}

/**
 * The endless (NG+) encounter table: a shallow copy of the base table with
 * an .endless gate { diffRamp, diffCap }. The sectors array is shared by
 * reference (read-only in the sim). budgetFor/windowInfo/atmo sector
 * selection branch on enc.endless (dead on the base table -> bit-identical).
 */
export function makeEndlessEnc(base, endless) {
  return Object.assign({}, base, { endless: { diffRamp: endless.diffRamp, diffCap: endless.diffCap } });
}
