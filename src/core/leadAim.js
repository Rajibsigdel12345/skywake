// I130: closed-form lead aim for the cannon.
//
// combat.js fires bullets with WORLD velocity V + d*S (V = ship velocity,
// S = cannon.speed, d = the aim unit direction). To pass the bullet exactly
// through a moving target's centre C(t) = C0 + W t, solve for d:
//
//   M + (V + d S) t = C0 + W t
//   a + (U - d S) t = 0            a = C0 - M,  U = W - V
//   |a + U t| = S t
//   (S^2 - |U|^2) t^2 - 2 (a.U) t - |a|^2 = 0
//
// S > |U| always holds in-game (cannon 95 u/s > max relative approach), so
// A = S^2 - |U|^2 > 0 and the positive root is
//   t = ((a.U) + sqrt((a.U)^2 + A|a|^2)) / A
//   d = (a + U t) / (S t)
//
// Pure: no three.js, no DOM, no RNG. Deterministic. Returns null when the
// geometry is degenerate (target at the muzzle, or S <= |U|) so the caller
// falls back to the sight direction.
export function leadDir(muzzle, shipVel, target, speed) {
  const ax = target.x - muzzle.x, ay = target.y - muzzle.y, az = target.z - muzzle.z;
  const ux = (target.vx || 0) - (shipVel.x || 0);
  const uy = (target.vy || 0) - (shipVel.y || 0);
  const uz = (target.vz || 0) - (shipVel.z || 0);
  const aU = ax * ux + ay * uy + az * uz;
  const a2 = ax * ax + ay * ay + az * az;
  const u2 = ux * ux + uy * uy + uz * uz;
  const A = speed * speed - u2;
  if (A <= 1e-9 || a2 < 1e-12) return null;
  const t = (aU + Math.sqrt(aU * aU + A * a2)) / A;
  if (!(t > 0)) return null;
  const s = speed * t;
  return { x: (ax + ux * t) / s, y: (ay + uy * t) / s, z: (az + uz * t) / s };
}