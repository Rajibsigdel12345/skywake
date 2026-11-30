// Skywake - I57: campaign level table (level = sector, 1:1).
// Pure: no three.js, no DOM.
//
// A "level" IS one of the 5 sectors: level i occupies z in [zStart_i, zEnd_i)
// where every boundary is DERIVED from CONFIG alone (sector win counts x
// winSegs x segmentLen). Nothing is duplicated - if the sector win counts
// change, the level table follows.
import { CONFIG } from "./config.js";

// The 5-level table: { name, diff, winStart, winEnd, zStart, zEnd } each.
export function levelTable(cfg = CONFIG) {
  const enc = cfg.encounters;
  const winLen = enc.winSegs * cfg.world.segmentLen;
  const out = [];
  let z = 0;
  for (const s of enc.sectors) {
    const zEnd = z + s.wins * winLen;
    out.push({
      name: s.name,
      diff: s.diff,
      winStart: Math.round(z / winLen),
      winEnd: Math.round(zEnd / winLen),
      zStart: z,
      zEnd,
    });
    z = zEnd;
  }
  return out;
}

// Which level is at z? { idx, frac, zStart, zEnd, next: name|null }.
// Clamps: z <= 0 -> L1 frac 0; z >= L5 end -> L5 frac 1.
export function levelAt(z, cfg = CONFIG) {
  const T = levelTable(cfg);
  const last = T.length - 1;
  if (z <= 0) {
    const l = T[0];
    return { idx: 0, frac: 0, zStart: l.zStart, zEnd: l.zEnd, next: T[1] ? T[1].name : null };
  }
  if (z >= T[last].zEnd) {
    const l = T[last];
    return { idx: last, frac: 1, zStart: l.zStart, zEnd: l.zEnd, next: null };
  }
  for (let i = 0; i < T.length; i++) {
    if (z < T[i].zEnd) {
      const l = T[i];
      return {
        idx: i,
        frac: (z - l.zStart) / (l.zEnd - l.zStart),
        zStart: l.zStart,
        zEnd: l.zEnd,
        next: T[i + 1] ? T[i + 1].name : null,
      };
    }
  }
  const l = T[last];
  return { idx: last, frac: 1, zStart: l.zStart, zEnd: l.zEnd, next: null };
}

// I63: the NG+ wrap of levelAt: z wraps the 5-level table indefinitely
// (cycle = floor(z / cycleLen), cycleLen = T[last].zEnd = 8640). Same table
// walk on the wrapped z; `next` wraps around to L1; `cycle` is additive.
// levelAt is UNTOUCHED (base runs are bit-identical).
export function levelAtWrap(z, cfg = CONFIG) {
  const T = levelTable(cfg);
  const last = T.length - 1;
  const cycleLen = T[last].zEnd;
  const cycle = cycleLen > 0 && z > 0 ? Math.floor(z / cycleLen) : 0;
  const zi = z - cycle * cycleLen;
  let idx;
  if (zi <= 0) idx = 0;
  else {
    idx = last;
    for (let i = 0; i < T.length; i++) {
      if (zi < T[i].zEnd) { idx = i; break; }
    }
  }
  const l = T[idx];
  const frac = Math.max(0, Math.min(1, (zi - l.zStart) / (l.zEnd - l.zStart)));
  return {
    idx,
    frac,
    zStart: l.zStart,
    zEnd: l.zEnd,
    next: T[(idx + 1) % T.length].name,
    cycle,
  };
}

// The per-run WARDEN queue: one variant boss per level, standing at the
// level END (atZ = zEnd_i). Boss i spawns at atZ + 20 (the I17 +20 convention).
export function bossQueue(cfg = CONFIG) {
  return levelTable(cfg).map((l, i) => ({ atZ: l.zEnd, variant: i }));
}

// I58: the boss queue for a CHECKPOINT RESUME - the remaining levels
// startIdx..last. bossQueueFrom(0) is deep-equal to bossQueue(); startIdx >
// last -> []; startIdx < 0 -> treated as 0.
export function bossQueueFrom(startIdx, cfg = CONFIG) {
  const T = levelTable(cfg);
  const i = Math.max(0, Math.min(T.length, Math.floor(startIdx) || 0));
  return T.slice(i).map((l, k) => ({ atZ: l.zEnd, variant: i + k }));
}
