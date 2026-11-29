// Void Runner Flight - hybrid combat core (Phase 3, doc section 4).
// Pure: no three.js, no DOM. Deterministic given (ship state, field, input).
//
// I6 scope: twin-cannon primary (doc 4.1 "implement the basic cannon first")
// + pooled bullets + asteroid/comet damage and destruction + score.
// field.damage owns the kill path, so a shot-kill fragments EXACTLY like a
// ram-kill (same fragment RNG, same child classes). Targeting / lock-on
// (I8), homing missiles (I9) and enemy fire (I10) extend this step contract.
import { CONFIG } from "./config.js";

export class Combat {
  constructor(cfg = CONFIG.combat) {
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.bullets = [];
    this.fireCd = 0;
    this.score = 0;
    this.kills = 0;
    this.shots = 0;
    return this;
  }
  /**
   * Advance combat: fire (if held and ready), integrate + cull bullets, hit
   * test against the field.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number}} ship
   * @param {import("./asteroidField.js").AsteroidField} field
   * @param {{fire?:boolean, aim?:{{x:number,y:number,z:number}}|null}} input  // I8 assist dir (unit, +Z forward)
   * @returns {{shots:number,hits:number,destroyed:Array}}
   */
  step(dt, ship, field, input) {
    const c = this.cfg;
    const ev = { shots: 0, hits: 0, destroyed: [] };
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
        field.damage(hit, bl.dmg, ev);
      }
    }
    for (const d of ev.destroyed) this.score += d.score;
    this.kills += ev.destroyed.length;
    return ev;
  }
}