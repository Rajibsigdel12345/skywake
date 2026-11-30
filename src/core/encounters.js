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
function rawType(seed, enc, winIdx) {
  const r = new RNG(segmentSeed(seed, winIdx + 200000));
  const weights = enc.sectors[sectorOf(enc, winIdx)].types;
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
  let type = rawType(seed, enc, winIdx);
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
  const e = encounterFor(seed, enc, winIdx);
  const b = enc.budget[e.type];
  return {
    type: e.type, sector: e.sector, winIdx, winSeg: k - winIdx * enc.winSegs,
    rocks: b.rocks, comets: b.comets, drone: b.drone, stinger: b.stinger, seeker: b.seeker, flyer: b.flyer, splitter: b.splitter, artillery: b.artillery, carrier: b.carrier, phantom: b.phantom, bulwark: b.bulwark, hunter: b.hunter, sentry: b.sentry, gunship: b.gunship, hauler: b.hauler, wasp: b.wasp, beacon: b.beacon, sweeper: b.sweeper, aegis: b.aegis, batter: b.batter, // I19 + I20 + I24 + I26 + I28 + I40 + I41 + I42 + I43 + I44 + I45 + I48 + I49
    diff: enc.sectors[e.sector].diff, // I14: sector difficulty scale (1.0 -> 1.6)
  };
}

/**
 * HUD-facing readout for a window (I15): the encounter's type plus the
 * sector's display name. Pure; the HUD caches per winIdx, so the
 * per-frame cost is one integer compare.
 * @returns {{type:string, sector:number, sectorName:string, winIdx:number}}
 */
export function windowInfo(seed, enc, winIdx) {
  const e = encounterFor(seed, enc, winIdx);
  return { type: e.type, sector: e.sector, winIdx: e.winIdx, sectorName: enc.sectors[e.sector].name };
}
