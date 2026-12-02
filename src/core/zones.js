// I138: campaign zones - zone-level gameplay modifiers + arrival identity.
// Pure: no three.js, no DOM, no RNG. Campaign-only by contract: callers gate
// on enc.endless (endless/NG+ must never apply zone modifiers, which keeps
// the endless path bit-identical). See design/scope-check-I138.md.
//
// A zone covers a contiguous sector range and carries ONE data-driven
// modifier (CONFIG.zones): Z01 denser obstacles (rock/comet budget
// multipliers), Z02 a rhythmic visibility haze (render-only, driven by
// zoneHaze(t)). Later iterations add Z03/Z04 by extending CONFIG.zones.
import { CONFIG } from "./config.js";

/** Zone table: { name, tagline, secStart, secEnd (exclusive), modifier }. */
export function zoneTable(cfg = CONFIG) {
  const out = [];
  for (const z of cfg.zones.zones) {
    out.push({
      name: z.name,
      tagline: z.tagline,
      secStart: Math.min(...z.sectors),
      secEnd: Math.max(...z.sectors) + 1,
      modifier: z.modifier,
    });
  }
  return out;
}

/** Zone index for a sector, or -1 when the sector has no zone (yet). */
export function zoneAt(sectorIdx, cfg = CONFIG) {
  const T = zoneTable(cfg);
  for (let i = 0; i < T.length; i++) {
    if (sectorIdx >= T[i].secStart && sectorIdx < T[i].secEnd) return i;
  }
  return -1;
}

/**
 * Zone density modifier for a per-segment budget: multiplies .rocks and
 * .comets by the zone modifier. Returns the SAME reference when the sector
 * has no zone or the modifier is neutral (identity passthrough keeps the
 * value path bit-identical; the original budget is never mutated).
 */
export function zoneBudget(b, sectorIdx, cfg = CONFIG) {
  const zi = zoneAt(sectorIdx, cfg);
  if (zi < 0) return b;
  const m = zoneTable(cfg)[zi].modifier;
  if (!m || (m.rockMul === 1 && m.cometMul === 1)) return b;
  const out = Object.assign({}, b);
  out.rocks = b.rocks * m.rockMul;
  out.comets = b.comets * m.cometMul;
  return out;
}

/**
 * Zone haze pulse at time t (run seconds) for a sector:
 * { p, fogDip, starDim }. p is a smooth 0->1->0 bump inside the pulse
 * window (0 at both window edges, 1 at the window center), periodic with
 * hz.period. All-zero when the sector has no haze zone. Deterministic
 * (pure in t), no RNG. Negative t folds into the period (defensive).
 */
export function zoneHaze(t, sectorIdx, cfg = CONFIG) {
  const zero = { p: 0, fogDip: 0, starDim: 0 };
  const zi = zoneAt(sectorIdx, cfg);
  if (zi < 0) return zero;
  const hz = zoneTable(cfg)[zi].modifier.haze;
  if (!hz) return zero;
  const p = ((t % hz.period) + hz.period) % hz.period;
  if (p >= hz.width) return zero;
  const x = p / hz.width;
  const e = x < 0.5 ? 2 * x : 2 * (1 - x);
  const s = e * e * (3 - 2 * e);
  return { p: s, fogDip: s * hz.fogDip, starDim: s * hz.starDim };
}
