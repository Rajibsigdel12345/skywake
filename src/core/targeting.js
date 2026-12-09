// Void Runner Flight - targeting + lock-on (Phase 3, doc 4.2, I8).
// Pure: no three.js, no DOM. Deterministic given (ship state, field, input).
//
// A forward cone independent of the camera (doc 4.2): candidates are the
// live items inside the cone ahead of the ship. RMB charge acquires the
// best candidate (score = aim quality + proximity + threat, minus an
// occlusion penalty per body standing between the ship and the target).
// Maintenance runs a hysteresis cone + range with a grace period, so the
// lock does not flicker at the cone edge. The aim output is a unit vector
// clamped to maxDeflect from +Z: aim assist, not aimbot - the cannon still
// fires straight bullets that can miss a moving target.
import { CONFIG } from "./config.js";
import { clamp } from "./math.js"; // I148: shared helper (was a local duplicate of math.js clamp)

export class Targeting {
  constructor(cfg = CONFIG.targeting) {
    this.cfg = cfg;
    this.lockedId = null;
    this.charge = 0;
    this.grace = 0;
    this.aim = null;
  }
  reset() {
    this.lockedId = null;
    this.charge = 0;
    this.grace = 0;
    this.aim = null;
    return this;
  }
  /** Live items inside the forward cone ahead of the ship, in field order
   *  (field order is the deterministic tie-break). */
  candidates(ship, field) {
    const c = this.cfg;
    const cosHalf = Math.cos(c.halfAngle);
    const out = [];
    for (const o of field.items) {
      if (o.dead) continue;
      const dx = o.x - ship.x, dy = o.y - ship.y, dz = o.z - ship.z;
      if (dz <= 4) continue; // too close to the ship to lock
      if (o.cloaked) continue; // I40: a cloaked phantom is invisible to the guns (flag only exists on phantoms -> existing types byte-identical)
      const dist = Math.hypot(dx, dy, dz);
      if (dist > c.range) continue;
      if (dz / dist < cosHalf) continue;
      out.push({ o, dx, dy, dz, dist });
    }
    return out;
  }
  threatOf(o) {
    const t = this.cfg.threat;
    return o.kind === "comet" ? t.comet : o.kind === "enemy" ? t[o.type] : o.kind === "boss" ? t.boss : t[o.size]; // I10 + I17
  }
  /** Score one candidate: aim quality + proximity + threat, minus 1.5 per
   *  occluder whose angular disk overlaps the target as seen from the ship. */
  scoreCandidate(ship, cand, field) {
    const c = this.cfg;
    let s = 2.0 * (cand.dz / cand.dist) + 1.5 * (1 - cand.dist / c.range) + this.threatOf(cand.o);
    for (const o of field.items) {
      if (o.dead || o === cand.o) continue;
      const ox = o.x - ship.x, oy = o.y - ship.y, oz = o.z - ship.z;
      if (oz < 0.5) continue;
      const d = Math.hypot(ox, oy, oz);
      if (d >= cand.dist - 0.5) continue; // only bodies in front occlude
      const dot = (ox * cand.dx + oy * cand.dy + oz * cand.dz) / (d * cand.dist);
      const ang = Math.acos(clamp(dot, -1, 1));
      const a1 = Math.asin(Math.min(1, o.radius / d));
      const a2 = Math.asin(Math.min(1, cand.o.radius / cand.dist));
      if (ang < a1 + a2) s -= 1.5;
    }
    return s;
  }
  /**
   * Advance the lock state machine.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number}} ship
   * @param {import("./asteroidField.js").AsteroidField} field
   * @param {{lock?:boolean}} input  RMB held
   * @returns {{lockedId:number|null,locked:boolean,charge:number,grace:number,aim:{{x:number,y:number,z:number}}|null,best:object|null}}
   */
  step(dt, ship, field, input = {}) {
    const c = this.cfg;
    const lock = !!input.lock;
    // charge: rises while held, falls 3x faster when released
    if (lock) this.charge = Math.min(1, this.charge + dt / c.chargeTime);
    else this.charge = Math.max(0, this.charge - dt * (3 / c.chargeTime));
    // maintain: the locked item must stay alive and inside the hysteresis
    // cone/range; outside it, grace runs down and then the lock drops
    if (this.lockedId !== null) {
      let o = null;
      for (const it of field.items) if (it.id === this.lockedId && !it.dead) { o = it; break; }
      if (!o) {
        this.lockedId = null;
        this.grace = 0;
      } else {
        const dx = o.x - ship.x, dy = o.y - ship.y, dz = o.z - ship.z;
        const dist = Math.hypot(dx, dy, dz);
        const inCone = dz > 0 && dist <= c.range * c.rangeHysteresis &&
          dz / dist >= Math.cos(c.halfAngle * c.hysteresis);
        if (inCone) this.grace = c.grace;
        else { this.grace -= dt; if (this.grace <= 0) { this.lockedId = null; this.grace = 0; } }
      }
    }
    // acquire: full charge + lock held + a best candidate
    const cands = this.candidates(ship, field);
    let best = null, bestScore = -Infinity;
    for (const cd of cands) {
      const sc = this.scoreCandidate(ship, cd, field);
      if (sc > bestScore) { bestScore = sc; best = cd; }
    }
    if (this.lockedId === null && lock && this.charge >= 1 && best) this.lockedId = best.o.id;
    // aim: the locked target direction clamped to maxDeflect from +Z
    if (this.lockedId !== null) {
      let o = null;
      for (const it of field.items) if (it.id === this.lockedId && !it.dead) { o = it; break; }
      if (o) {
        const dx = o.x - ship.x, dy = o.y - ship.y, dz = o.z - ship.z;
        const dist = Math.hypot(dx, dy, dz);
        const ang = Math.acos(clamp(dz / dist, -1, 1));
        if (ang < 1e-9) this.aim = { x: 0, y: 0, z: 1 };
        else {
          const a = Math.min(ang, c.maxDeflect);
          const f = Math.sin(a) / Math.sin(ang);
          this.aim = { x: (dx / dist) * f, y: (dy / dist) * f, z: Math.cos(a) };
        }
      } else this.aim = null;
    } else this.aim = null;
    return {
      lockedId: this.lockedId, locked: this.lockedId !== null,
      charge: this.charge, grace: this.grace, aim: this.aim,
      best: best ? best.o : null,
    };
  }
}