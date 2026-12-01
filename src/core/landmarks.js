// Skywake I109 - per-sector scrolling landmarks (one signature megastructure per
// sector the player FLYES PAST). Pure: no three.js, no DOM.
//
// A landmark is a non-interactive world-space object that scrolls at flight speed:
// it materializes in the forward window [shipZ, shipZ + spawnAhead], self-spins in
// place, and is culled behind (z < shipZ - cullBehind). It wraps the 5-sector table
// indefinitely (NG+), so worldZ = baseZ + cycle * cycleLen where cycle = floor(z /
// cycleLen). Deterministic: placement is config-driven (NO RNG); the same shipZ
// sequence drives an identical active set.
//
// The render layer (main.js) pools the GLB bodies by sector and maps each active
// item to a pooled group (position/scale/rotation). This module owns only the z
// windowing + spin integration; it never touches the GLBs.
//
// Takes the FULL config: cycleLen derives from cfg.encounters/cfg.world (same
// formula as levels.js); the landmark params come from cfg.landmarks.

function cycleLenOf(cfg) {
  const enc = cfg.encounters;
  const winLen = enc.winSegs * cfg.world.segmentLen;
  let z = 0;
  for (const s of enc.sectors) z += s.wins * winLen;
  return z; // 8640 with the shipped sector win counts
}

export function createLandmarks(cfg) {
  const L = cfg.landmarks;
  const cycleLen = cycleLenOf(cfg);
  const spawnAhead = L.spawnAhead;
  const cullBehind = L.cullBehind;
  const items = [];           // active: {id, sector, z, x, y, scale, spin, yaw, ang}
  const base = L.items;       // 5 entries {sector, z, x, y, scale, spin, yaw}
  const ang = {};             // id -> accumulated spin angle (continuity across frames)
  let lastZ = null;        // I110: flyby-beat anchor (last shipZ; null = not yet anchored)

  function reset() {
    items.length = 0;
    for (const k in ang) delete ang[k];
    lastZ = null; // I110: drop the flyby anchor
  }

  // Rebuild the active set as a pure function of shipZ (spin continuity carried by
  // the ang map). Called every frame BEFORE step, so the visible set is exactly the
  // forward window. Cycles near shipZ (c-1..c+1) cover the wrap boundary.
  function materialize(shipZ) {
    items.length = 0;
    const c0 = cycleLen > 0 ? Math.floor(shipZ / cycleLen) : 0;
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0) continue; // nothing behind the origin in cycle 0
      for (let i = 0; i < base.length; i++) {
        const b = base[i];
        const worldZ = b.z + c * cycleLen;
        if (worldZ >= shipZ - cullBehind && worldZ <= shipZ + spawnAhead) {
          const id = c * 10000 + i;
          items.push({
            id,
            sector: b.sector,
            z: worldZ,
            x: b.x,
            y: b.y,
            scale: b.scale,
            spin: b.spin,
            yaw: b.yaw,
            ang: ang[id] || 0,
          });
        }
      }
    }
    items.sort((a, b) => a.z - b.z);
  }

  // Integrate spin + cull the passed. NO RNG here: determinism is the contract.
  function step(dt, shipZ) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.ang += it.spin * dt;
      ang[it.id] = it.ang;
    }
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].z < shipZ - cullBehind) items.splice(i, 1);
    }
  }


  // I110: flyby beat - the base items the ship just PASSED (forward-only interval
  // (lastZ, shipZ]). Pure + deterministic: flight.z is monotonic in play, so each
  // item fires exactly once; a backward z-jump (debug teleport) re-anchors without
  // firing. Returns [{id, sector, z, label}] sorted by z ascending; [] otherwise.
  function crossed(shipZ) {
    if (lastZ === null) { lastZ = shipZ; return []; } // first frame: anchor, no flyby
    if (shipZ < lastZ) { lastZ = shipZ; return []; }   // backward jump: re-anchor, no flyby
    const out = [];
    const c0 = cycleLen > 0 ? Math.floor(lastZ / cycleLen) : 0;
    const c1 = cycleLen > 0 ? Math.floor(shipZ / cycleLen) : 0;
    for (let c = c0; c <= c1; c++) {
      if (c < 0) continue;
      for (let i = 0; i < base.length; i++) {
        const worldZ = base[i].z + c * cycleLen;
        if (worldZ > lastZ && worldZ <= shipZ) out.push({ id: c * 10000 + i, sector: base[i].sector, z: worldZ, label: base[i].label || "" });
      }
    }
    out.sort((a, b) => a.z - b.z);
    lastZ = shipZ;
    return out;
  }
  return { items, cycleLen, spawnAhead, cullBehind, reset, materialize, step, crossed };
}
