// I116: dynamic music stems (roadmap I116, POLISH P2).
// Pure core (no three, no DOM): maps level/boss/time-attack state to a music
// intensity tier 0..3. Tier 0 = pad-only (bit-identical to the pre-I116 music
// bed). See design/scope-check-I116.md.
import { CONFIG } from "./config.js";

export function intensityFor(state, cfg) {
  const c = cfg || CONFIG.musicStems;
  const s = state || {};
  const li = Math.max(0, Math.min(c.bands.length - 1, Math.floor(s.levelIdx) || 0));
  let n = c.bands[li] | 0;
  if (s.bossAhead || s.bossActive) n = Math.max(n, c.boss);
  if (s.taOn) n += c.ta;
  return Math.max(0, Math.min(c.max, n));
}

export function clampIntensity(n, cfg) {
  const c = cfg || CONFIG.musicStems;
  return Math.max(0, Math.min(c.max, Math.floor(n) || 0));
}
