// Skywake I117 - landmark atmosphere accents (roadmap I117, I109 carry).
// Pure: no three.js, no DOM. Render-only boost math: how strongly the
// nearest AHEAD landmark pulls the fog/nebula toward its accent palette.
//
// Contract: items = landmarks.items (landmarks.js materialize output: sorted
// ascending by z, each {id, sector, z, x, y, scale, spin, yaw, ang};
// id = cycle * 10000 + baseIndex). shipZ = flight.z. No RNG: the same
// (items, shipZ, cfg) triple always yields the same result.

// Linear approach ramp: 1 at dz=0 (abreast), 0 at dz>=range, 0 behind or
// for an invalid range. dz = item.z - shipZ (forward distance in u).
export function boostWeight(dz, range) {
  const r = Number(range);
  if (!Number.isFinite(r) || r <= 0) return 0;
  const d = Number(dz);
  if (!Number.isFinite(d) || d < 0 || d >= r) return 0;
  return 1 - d / r;
}

// First item at or ahead of shipZ (items sorted ascending by z per the
// landmarks.js contract). Null when nothing is ahead.
export function nearestAhead(items, shipZ) {
  if (!Array.isArray(items)) return null;
  const z0 = Number(shipZ);
  if (!Number.isFinite(z0)) return null;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it && Number.isFinite(it.z) && it.z >= z0) return it;
  }
  return null;
}

// The I117 boost for this frame: { idx, weight, dz } for the nearest ahead
// landmark within cfg.landmarks.atmoRange, else null. idx = id % 1000 maps
// the cycle id back to the 5-entry base table (10000 % 1000 === 0).
export function landmarkAtmo(items, shipZ, cfg) {
  const L = cfg && cfg.landmarks;
  if (!L || !Array.isArray(L.atmo) || L.atmo.length === 0) return null;
  const na = nearestAhead(items, shipZ);
  if (!na) return null;
  const idx = ((na.id % 1000) + 1000) % 1000;
  if (idx >= L.atmo.length) return null;
  const w = boostWeight(na.z - shipZ, L.atmoRange);
  if (w <= 0) return null;
  return { idx, weight: w, dz: na.z - shipZ };
}
