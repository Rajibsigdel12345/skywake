// Skywake - off-screen hazard pips (I55). Pure core: no three.js, no DOM.
//
// Gives the player AWARENESS of threats behind or beside the camera (off the back edge of
// the screen) WITHOUT changing the camera pose, controls, or the ship-relative fire/aim
// architecture. The render layer builds the camera basis from the rig pose and feeds it +
// threat world positions; this module returns screen-rect-edge NDC positions.
//
// Convention:
//  - In FRONT of the camera but off the frame: perspective-project, clamp to the frame edge.
//  - BEHIND the camera: radar bearing to the frame edge (rect perimeter); dead-behind (no
//    lateral offset) -> bottom-center (0,-1), which never clashes with the center reticle.
//  - On-screen threats are omitted (already visible).
//  - Nearest first, and REAR (behind) threats fill the cap slots before front-side ones.

const EPS = 1e-4;

function norm(x, y, z) {
  const m = Math.sqrt(x * x + y * y + z * z);
  if (m < EPS) return { x: 0, y: 0, z: 1 };
  return { x: x / m, y: y / m, z: z / m };
}
function cross(ax, ay, az, bx, by, bz) {
  return { x: ay * bz - az * by, y: az * bx - ax * bz, z: ax * by - ay * bx };
}
function dot(ax, ay, az, bx, by, bz) { return ax * bx + ay * by + az * bz; }
function rotateAboutAxis(v, ax, ay, az, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  const x = v.x, y = v.y, z = v.z;
  return {
    x: (t * ax * ax + c * ax) * x + (t * ax * ay - s * az) * y + (t * ax * az + s * ay) * z,
    y: (t * ax * ay + s * az) * x + (t * ay * ay + c) * y + (t * ay * az - s * ax) * z,
    z: (t * ax * az - s * ay) * x + (t * ay * az + s * ax) * y + (t * az * az + c) * z,
  };
}

/**
 * Camera world basis from eye + look target + bank roll.
 * @param {{x,y,z}} eye
 * @param {{x,y,z}} target
 * @param {number} roll  camera bank roll, radians (about the view axis).
 * @returns {{fwd:{x,y,z}, rgt:{x,y,z}, up:{x,y,z}}} unit vectors.
 */
export function camBasis(eye, target, roll) {
  const fwd = norm(target.x - eye.x, target.y - eye.y, target.z - eye.z);
  const c = cross(0, 1, 0, fwd.x, fwd.y, fwd.z); // cross(worldUp, fwd) -> screen-right
  const rgt = norm(c.x, c.y, c.z);
  const up = cross(fwd.x, fwd.y, fwd.z, rgt.x, rgt.y, rgt.z);
  if (roll !== 0) {
    const r2 = rotateAboutAxis(rgt, fwd.x, fwd.y, fwd.z, roll);
    const u2 = rotateAboutAxis(up, fwd.x, fwd.y, fwd.z, roll);
    rgt.x = r2.x; rgt.y = r2.y; rgt.z = r2.z;
    up.x = u2.x; up.y = u2.y; up.z = u2.z;
  }
  return { fwd, rgt, up };
}

/**
 * @param {object} a
 * @param {{x,y,z}} a.camPos
 * @param {{x,y,z}} a.fwd  camera world forward (unit)
 * @param {{x,y,z}} a.rgt  camera world right (unit)
 * @param {{x,y,z}} a.up   camera world up (unit)
 * @param {number} a.fovY  vertical FOV, degrees
 * @param {number} a.aspect width / height
 * @param {Array<{x,y,z}>} a.threats world positions
 * @param {number} [a.maxCount] (default 8)
 * @returns {Array<{nx:number,ny:number,behind:boolean,dist:number}>}
 */
export function hazardPips(a) {
  const tanY = Math.tan((a.fovY * 0.5) * Math.PI / 180);
  const tanX = tanY * a.aspect;
  const maxCount = a.maxCount != null ? a.maxCount : 8;
  const out = [];
  for (const t of a.threats) {
    const dx = t.x - a.camPos.x, dy = t.y - a.camPos.y, dz = t.z - a.camPos.z;
    const cz = dot(dx, dy, dz, a.fwd.x, a.fwd.y, a.fwd.z);
    const cx = dot(dx, dy, dz, a.rgt.x, a.rgt.y, a.rgt.z);
    const cy = dot(dx, dy, dz, a.up.x, a.up.y, a.up.z);
    let nx, ny;
    let behind;
    if (cz > EPS) {
      behind = false;
      nx = cx / (cz * tanX); ny = cy / (cz * tanY);
      const ax = nx < 0 ? -nx : nx, ay = ny < 0 ? -ny : ny;
      if (ax <= 1 && ay <= 1) continue; // on screen -> no pip
      const m = ax > ay ? ax : ay;
      if (m > 1) { const f = 1 / m; nx *= f; ny *= f; }
    } else {
      behind = true;
      const m = Math.max(cx < 0 ? -cx : cx, cy < 0 ? -cy : cy);
      if (m < EPS) { nx = 0; ny = -1; } // dead behind -> bottom center
      else { nx = cx / m; ny = cy / m; }
    }
    out.push({ nx: nx, ny: ny, behind: behind, dist: Math.sqrt(dx * dx + dy * dy + dz * dz) });
  }
  // rear first (nearest), then front-side (nearest)
  out.sort((p, q) => (p.behind === q.behind ? p.dist - q.dist : (p.behind ? -1 : 1)));
  return out.length > maxCount ? out.slice(0, maxCount) : out;
}
