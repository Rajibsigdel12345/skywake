// Void Runner Flight - forward-spawning obstacle field (Phase 1, doc sections 2 + 8).
// Pure: no three.js, no DOM. The arena -> flight adaptation of the old asteroid
// spawn pattern (audit phase0-audit.md, fact 2): obstacles spawn ahead on +z,
// approach the ship with their own velocity, and are culled once safely behind
// (doc 8.2 pooling). Collision is an arcade forgiveness test: lateral circle
// overlap AND z-window overlap.
import { CONFIG } from "./config.js";

export class ObstacleField {
  constructor(rng, cfg = CONFIG.obstacles) {
    this.rng = rng;
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.items = [];
    this.nextId = 1;
    this.spawnT = 0; // first obstacle spawns on the first step
    return this;
  }
  /** One spawn ahead of the ship (positions are world space). */
  spawn(shipZ) {
    const r = this.rng, c = this.cfg;
    return {
      id: this.nextId++,
      x: r.range(-c.lateral.halfW, c.lateral.halfW),
      y: r.range(-c.lateral.halfH, c.lateral.halfH),
      z: shipZ + r.range(c.spawnAhead[0], c.spawnAhead[1]),
      vx: r.range(-c.drift[1], c.drift[1]),
      vy: r.range(-c.drift[1], c.drift[1]),
      vz: -r.range(c.speedToward[0], c.speedToward[1]),
      radius: r.range(c.radius[0], c.radius[1]),
      rot: r.range(0, Math.PI * 2),
      spin: r.range(-1, 1),
      dead: false,
    };
  }
  /**
   * Advance the field.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,radius:number}} ship
   * @returns {Array} the obstacles that touched the ship this step (already removed)
   */
  step(dt, ship) {
    const c = this.cfg, r = this.rng;
    this.spawnT -= dt;
    while (this.spawnT <= 0) {
      if (this.items.length >= c.maxConcurrent) { this.spawnT = 0; break; }
      this.items.push(this.spawn(ship.z));
      this.spawnT += r.range(c.spawnEvery[0], c.spawnEvery[1]);
    }
    const hits = [];
    for (const o of this.items) {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      o.rot += o.spin * dt;
      const rsum = o.radius + ship.radius;
      const dx = o.x - ship.x, dy = o.y - ship.y;
      if (dx * dx + dy * dy <= rsum * rsum && Math.abs(o.z - ship.z) <= rsum) {
        o.dead = true;
        hits.push(o);
      } else if (o.z < ship.z - c.cullBehind) {
        o.dead = true; // safely behind: recycle
      }
    }
    this.items = this.items.filter((o) => !o.dead);
    return hits;
  }
}