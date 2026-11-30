// Void Runner Flight - bounded-cone pointer aim (I66 P1).
// Pure: no three.js, no DOM. Deterministic given the dt sequence.
//
// The pointer supplies an NDC offset (mx, my) in [-1, 1]. The aim is a
// direction clamped to a CONE around +Z (the nose): yaw = mx * maxYaw,
// pitch = my * maxPitch. Screen-right is world -x (flight.js x flip),
// screen-up is world +y. The cone is bounded by construction: the maximum
// deflection from +Z is asin(hypot(sin(maxYaw), sin(maxPitch))), ~35.5 deg
// at the frozen cfg - the crosshair is a gun sight, not a free pointer.
import { CONFIG } from "./config.js";

export function aimDir(mx, my, cfg = CONFIG.aim) {
  const yaw = mx * cfg.maxYaw;
  const pitch = my * cfg.maxPitch;
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp };
}

export class AimCone {
  constructor(cfg = CONFIG.aim) {
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.x = 0; this.y = 0; this.z = 1;
    return this;
  }
  /**
   * Advance the smoothed aim toward (mx, my). Exponential damp (frame-rate
   * independent) so the crosshair glides, then re-normalize - the blend of
   * two cone directions stays inside the cone (convex, angles < 90 deg).
   * @param {number} dt seconds
   * @param {number} mx pointer NDC x in [-1,1]
   * @param {number} my pointer NDC y in [-1,1]
   * @returns {{x:number,y:number,z:number}} the smoothed unit aim
   */
  step(dt, mx, my) {
    const t = aimDir(mx, my, this.cfg);
    const k = 1 - Math.exp(-this.cfg.damp * dt);
    this.x += (t.x - this.x) * k;
    this.y += (t.y - this.y) * k;
    this.z += (t.z - this.z) * k;
    const l = Math.hypot(this.x, this.y, this.z) || 1;
    this.x /= l; this.y /= l; this.z /= l;
    return { x: this.x, y: this.y, z: this.z };
  }
}
