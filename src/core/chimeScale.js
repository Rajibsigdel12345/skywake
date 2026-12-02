// Skywake - I113: per-sector chime motif (pure: no three.js, no DOM).
//
// The I110 landmark/telegraph bell (C5 + G5) was a fixed pair. I113
// transposes it: each sector carries a pentatonic root (CONFIG.chime.roots,
// C D E G A across L1..L5) and the bell rings root + perfect fifth of that
// sector, so the run climbs in pitch as it flies deeper. Sector 0 IS the
// classic C5/G5 bell (bit-identical to I110).

export const CHIME_FIFTH = 1.5; // perfect fifth, exact

// { f1, f2, root } for a sector index - wrap-safe (NG+ cycles the table),
// negative-safe, and tolerant of fractional/undefined (falls back to s0).
export function chimeTones(sector, roots) {
  const s = Number.isFinite(sector) ? sector : 0;
  const n = roots.length;
  const i = ((Math.trunc(s) % n) + n) % n;
  const f = roots[i];
  return { f1: f, f2: f * CHIME_FIFTH, root: i };
}
