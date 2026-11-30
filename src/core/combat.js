// Void Runner Flight - hybrid combat core (Phase 3, doc section 4).
// Pure: no three.js, no DOM. Deterministic given (ship state, field, input).
//
// I6 scope: twin-cannon primary (doc 4.1 "implement the basic cannon first")
// + pooled bullets + asteroid/comet damage and destruction + score.
// I9: homing missiles - Space launches a turn-rate-limited seeker (no
// teleport: the velocity direction rotates by at most turnRate*dt via
// Rodrigues), target = the locked item id passed by the caller, else the
// best candidate, else straight. A lost target (dead or id null) makes the
// missile fly straight for its remaining life.
// field.damage owns the kill path, so a shot-kill fragments EXACTLY like a
// ram-kill (same fragment RNG, same child classes). Enemy fire (I10)
// extends this step contract.
import { CONFIG } from "./config.js";

export class Combat {
  constructor(cfg = CONFIG.combat) {
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.bullets = [];
    this.missiles = [];
    this.fireCd = 0;
    this.missileCd = 0;
    this.score = 0;
    this.kills = 0;
    this.shots = 0;
    return this;
  }
  /**
   * Advance combat: fire (if held and ready), integrate + cull bullets,
   * launch + steer + hit-test missiles, hit test against the field.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number}} ship
   * @param {import("./asteroidField.js").AsteroidField} field
   * @param {{fire?:boolean, aim?:{{x:number,y:number,z:number}}|null, missile?:boolean, missileTarget?:number|null}} input
   * @returns {{shots:number,hits:number,missiles:number,destroyed:Array}}
   */
  step(dt, ship, field, input) {
    const c = this.cfg;
    const ev = { shots: 0, hits: 0, missiles: 0, negated: 0, destroyed: [] }; // I48: negated = Aegis shield-eaten bullets
    this.fireCd -= dt;
    if (input.fire && this.fireCd <= 0 && this.bullets.length < c.bullets.max) {
      this.fireCd = c.cannon.fireEvery;
      for (const sx of [-1, 1]) {
        if (this.bullets.length >= c.bullets.max) break;
        this.bullets.push({
          x: ship.x + sx * c.cannon.muzzle.x,
          y: ship.y + c.cannon.muzzle.y,
          z: ship.z + c.cannon.muzzle.z,
          vx: ship.vx + (input.aim ? input.aim.x * c.cannon.speed : 0),
          vy: ship.vy + (input.aim ? input.aim.y * c.cannon.speed : 0),
          vz: ship.vz + c.cannon.speed * (input.aim ? input.aim.z : 1),
          dmg: c.cannon.dmg,
          life: c.bullets.life,
        });
        this.shots++;
        ev.shots++;
      }
    }
    // integrate + cull (expired, or outside the forward band)
    const b = this.bullets;
    for (let i = b.length - 1; i >= 0; i--) {
      const bl = b[i];
      bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.z += bl.vz * dt;
      bl.life -= dt;
      if (bl.life <= 0 || bl.z < ship.z - c.bullets.behindCull || bl.z > ship.z + c.bullets.aheadCull) b.splice(i, 1);
    }
    // I48: the Aegis shield pass - negates far-side player bullets BEFORE any hit test
    if (field.enemies && field.enemies.tryAegisNegate) {
      for (let i = b.length - 1; i >= 0; i--) {
        if (field.enemies.tryAegisNegate(b[i], field, ship)) { b.splice(i, 1); ev.negated++; }
      }
    }
    // hit test: the first live item whose sphere contains the bullet is hit
    // (field order is the deterministic tie-break)
    for (let i = b.length - 1; i >= 0; i--) {
      const bl = b[i];
      let hit = null;
      for (const o of field.items) {
        if (o.dead) continue;
        const rs = o.radius + c.bullets.radius;
        const dx = o.x - bl.x, dy = o.y - bl.y, dz = o.z - bl.z;
        if (dx * dx + dy * dy + dz * dz <= rs * rs) { hit = o; break; }
      }
      if (hit) {
        b.splice(i, 1);
        ev.hits++;
        field.damage(hit, bl.dmg, ev, ship); // I24: ship for the Splitter child fairness clamp
      }
    }
    // I9: launch (Space). Aim direction (assist) or straight ahead.
    this.missileCd -= dt;
    if (input.missile && this.missileCd <= 0 && this.missiles.length < c.missile.max) {
      this.missileCd = c.missile.cooldown;
      const a = input.aim;
      const nx = a ? a.x : 0, ny = a ? a.y : 0, nz = a ? a.z : 1;
      const nl = Math.hypot(nx, ny, nz) || 1;
      this.missiles.push({
        x: ship.x, y: ship.y, z: ship.z + 1.0,
        vx: (nx / nl) * c.missile.speed,
        vy: (ny / nl) * c.missile.speed,
        vz: (nz / nl) * c.missile.speed,
        life: c.missile.life,
        targetId: input.missileTarget !== undefined ? input.missileTarget : null,
      });
      ev.missiles++;
    }
    // I9: missile integration + cull
    const ms = this.missiles;
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      m.life -= dt;
      if (m.targetId !== null) {
        let o = null;
        for (const it of field.items) if (it.id === m.targetId && !it.dead) { o = it; break; }
        if (o) this.seek(m, o, dt, c);
        else m.targetId = null;
      }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      if (m.life <= 0 || m.z < ship.z - c.missile.behindCull || m.z > ship.z + c.missile.aheadCull) ms.splice(i, 1);
    }
    // I9: missile hit test (same first-live-item tie-break as bullets)
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      let hit = null;
      for (const o of field.items) {
        if (o.dead) continue;
        const rs = o.radius + c.missile.radius;
        const dx = o.x - m.x, dy = o.y - m.y, dz = o.z - m.z;
        if (dx * dx + dy * dy + dz * dz <= rs * rs) { hit = o; break; }
      }
      if (hit) {
        ms.splice(i, 1);
        ev.hits++;
        field.damage(hit, c.missile.dmg, ev, ship); // I24: ship for the Splitter child fairness clamp
      }
    }
    for (const d of ev.destroyed) this.score += d.score;
    this.kills += ev.destroyed.length;
    return ev;
  }
  /** Turn-rate-limited seek: rotate the velocity direction toward the target
   *  by exactly min(angle, turnRate*dt) (Rodrigues around the perpendicular
   *  axis; deterministic axis pick when nearly anti-parallel). The speed
   *  magnitude is constant. */
  seek(m, o, dt, c) {
    const dx = o.x - m.x, dy = o.y - m.y, dz = o.z - m.z;
    const dl = Math.hypot(dx, dy, dz);
    if (dl < 1e-6) return;
    const speed = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const cx = m.vx / speed, cy = m.vy / speed, cz = m.vz / speed;
    const tx = dx / dl, ty = dy / dl, tz = dz / dl;
    let dot = cx * tx + cy * ty + cz * tz;
    if (dot > 1) dot = 1;
    if (dot < -1) dot = -1;
    const ang = Math.acos(dot);
    if (ang < 1e-6) return;
    const a = Math.min(ang, c.missile.turnRate * dt);
    let ax = cy * tz - cz * ty, ay = cz * tx - cx * tz, az = cx * ty - cy * tx;
    const al = Math.hypot(ax, ay, az);
    if (al > 1e-6) { ax /= al; ay /= al; az /= al; }
    else {
      // nearly anti-parallel: a deterministic axis perpendicular to the
      // velocity (dot with v is exactly 0 in either branch)
      if (Math.abs(cx) <= 0.9) { ax = cy; ay = -cx; az = 0; }
      else { ax = 0; ay = cz; az = -cy; }
      const bl = Math.hypot(ax, ay, az) || 1;
      ax /= bl; ay /= bl; az /= bl;
    }
    const ca = Math.cos(a), sa = Math.sin(a);
    // Rodrigues with k . v = 0: v* = v*cos(a) + (k x v)*sin(a)
    const kx = ay * cz - az * cy, ky = az * cx - ax * cz, kz = ax * cy - ay * cx;
    m.vx = (cx * ca + kx * sa) * speed;
    m.vy = (cy * ca + ky * sa) * speed;
    m.vz = (cz * ca + kz * sa) * speed;
  }
}