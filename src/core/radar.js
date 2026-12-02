// Skywake - 360-degree threat radar (I132). Pure core: no three.js, no DOM.
//
// Ship at the dial center, forward (+z) UP, right = +x. Gives the player
// AWARENESS of what is behind/beside the ship WITHOUT changing the camera
// pose, controls, or the ship-relative fire/aim architecture (ChatGPT consult
// verdict for I132: "the camera is not the problem, threat awareness is").
//
// Conventions:
//  - Blip radius = dist / range (dial edge = range, dead zone at center).
//  - Items past range are dropped (range is the awareness horizon, not a
//    rendering promise - the "pips too far to matter" cheap-feel warning).
//  - When the cap is hit, threats keep their slots before hazards:
//    boss > enemy > bullet > comet > golden > fragment > asteroid, then distance.
//  - Deterministic: same input -> same output (sort is total: kind class, dist,
//    and stable input order as the final tiebreak).

const PRIORITY = { boss: 0, enemy: 1, bullet: 2, comet: 3, golden: 4, fragment: 5, asteroid: 6 };

/**
 * @param {object} a
 * @param {{x,y,z}} a.ship ship world position (dial center).
 * @param {Array<object>} a.items field items (kind: asteroid|comet|enemy|boss, frag/golden flags).
 * @param {Array<object>} [a.bullets] enemy bullets ({x,y,z}).
 * @param {number} [a.range] awareness horizon in u (default 100).
 * @param {number} [a.maxBlips] blip cap (default 24).
 * @returns {Array<{nx:number,ny:number,dist:number,kind:string}>} dial blips,
 *   (nx, ny) in [-1,1], forward = (0,-1), right = (1,0), behind = (0,1).
 */
export function radarBlips(a) {
  const R = a.range > 0 ? a.range : 100;
  const cap = a.maxBlips > 0 ? a.maxBlips : 24;
  const sx = a.ship.x, sy = a.ship.y, sz = a.ship.z;
  const out = [];
  let tie = 0;
  for (const o of a.items || []) {
    if (o.dead) continue;
    const kind = o.kind === "comet" ? "comet"
      : o.kind === "enemy" ? "enemy"
      : o.kind === "boss" ? "boss"
      : o.golden ? "golden"
      : o.frag ? "fragment"
      : "asteroid";
    const dx = o.x - sx, dy = o.y - sy, dz = o.z - sz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > R) continue;
    const ang = Math.atan2(dx, dz); // 0 = forward (+z), + = right side
    out.push({ nx: Math.sin(ang) * (dist / R), ny: -Math.cos(ang) * (dist / R), dist: dist, kind: kind, _tie: tie++ });
  }
  for (const b of a.bullets || []) {
    const dx = b.x - sx, dy = b.y - sy, dz = b.z - sz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > R) continue;
    const ang = Math.atan2(dx, dz);
    out.push({ nx: Math.sin(ang) * (dist / R), ny: -Math.cos(ang) * (dist / R), dist: dist, kind: "bullet", _tie: tie++ });
  }
  out.sort((p, q) => (PRIORITY[p.kind] - PRIORITY[q.kind]) || (p.dist - q.dist) || (p._tie - q._tie));
  const res = out.length > cap ? out.slice(0, cap) : out;
  for (const b of res) delete b._tie;
  return res;
}
