// Void Runner Flight - encounter director core (Phase 4 I12, doc 5 + 9).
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

/**
 * The encounter assigned to a window. Pure + memo-free: recomputing is
 * cheap (one RNG) and keeps the field/enemy constructors stateless.
 * @returns {{type:string, sector:number, winIdx:number}}
 */
export function encounterFor(seed, enc, winIdx) {
  const sector = sectorOf(enc, winIdx);
  if (winIdx < enc.firstWins) return { type: "corridor", sector, winIdx };
  if (winIdx === enc.firstWins) return { type: enc.firstType, sector, winIdx }; // guaranteed first contact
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
  return { type, sector, winIdx };
}

/**
 * Per-segment content budget for segment k. The asteroid field consumes
 * .rocks (count multiplier) and .comets (chance multiplier); the enemy
 * system consumes .drone / .stinger (per-segment spawn chances). The
 * window's type is constant across the window's segments, so a run reads
 * as distinct encounter "movements", not noise.
 * @returns {{type:string, sector:number, winIdx:number, winSeg:number,
 *            rocks:number, comets:number, drone:number, stinger:number}}
 */
export function budgetFor(seed, enc, k) {
  const winIdx = Math.floor(k / enc.winSegs);
  const e = encounterFor(seed, enc, winIdx);
  const b = enc.budget[e.type];
  return {
    type: e.type, sector: e.sector, winIdx, winSeg: k - winIdx * enc.winSegs,
    rocks: b.rocks, comets: b.comets, drone: b.drone, stinger: b.stinger,
  };
}
