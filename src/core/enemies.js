// Void Runner Flight - test enemies (Phase 3 I10, doc 6: Mine Drone / Stinger
// adapted to the forward-flight model). Pure: no three.js, no DOM.
// Deterministic given (seed, ship path, field).
//
// Enemies are field.items with kind "enemy" (type "drone" | "stinger"): they
// stream in with the SAME segment machinery as the asteroids (spawned into
// the given AsteroidField's items, from an offset per-segment RNG stream), so
// the existing combat hit tests, targeting candidates, lock-on and the ram
// path all reach them through the shared items array. This module owns the
// enemy-only state: per-segment spawning, the stinger weave, the drone
// aimed-shot fire, enemy bullets, and the player HP (3 hits -> game over,
// the minimal Phase 6 piece).
//
// Spawn fairness: a segment materializes with its start z0 >= 80 u ahead of
// the ship (horizon 140, segmentLen 60: z0 - shipZ >= 80 - one frame of ship
// travel) and enemies spawn at z0 + segPad, so an enemy is always telegraphed
// (well ahead) when it appears - never out of nowhere.
import { CONFIG } from "./config.js";
import { RNG } from "./rng.js";
import { segmentSeed } from "./segmentSeed.js";
import { budgetFor } from "./encounters.js";

export class EnemySystem {
  constructor(cfg = CONFIG.enemies, world = CONFIG.world, enc = CONFIG.encounters) {
    this.cfg = cfg;
    this.world = world;
    this.enc = enc;
    this.reset(1);
  }
  reset(seed = 1) {
    this.seed = seed >>> 0;
    this.nextSeg = 1;
    // Enemy ids live in a separate namespace from AsteroidField's (which
    // counts up from 1): a long run stays far below the 1e6 offset.
    this.nextId = 1000000;
    this.bullets = [];
    this.hp = this.cfg.playerHp;
    this.over = false;
    return this;
  }
  materialize(shipZ, field) {
    const c = this.world;
    const target = Math.floor((shipZ + c.horizon) / c.segmentLen);
    while (this.nextSeg < target) this.spawnSegment(this.nextSeg++, field);
  }
  spawnSegment(k, field) {
    const c = this.cfg, w = this.world;
    if (k < c.firstSeg) return; // opening stretch stays enemy-free
    const z0 = k * w.segmentLen;
    // +100000 offset: a distinct stream from the asteroids' (no correlation).
    const r = new RNG(segmentSeed(this.seed, k + 100000));
    const b = budgetFor(this.seed, this.enc, k); // I12 encounter budget
    const zAt = () => z0 + w.segPad + r.next() * (w.segmentLen - 2 * w.segPad);
    if (r.chance(b.drone)) {
      if (b.type === "formation") this.spawnV(field, r, zAt());             // I13 V formation
      else if (b.type === "ambush") this.spawnFlankPair(field, r, zAt());   // I13 flank pair
      else this.spawnEnemy(field, "drone",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        r.range(-w.lateral.halfH, w.lateral.halfH),
        zAt(), r);
    }
    if (r.chance(b.stinger)) {
      if (b.type === "ambush") this.spawnEnemy(field, "stinger",
        r.range(-2, 2), r.range(-2, 2), zAt(), r); // I13 corridor lurker (ambush signature)
      else this.spawnEnemy(field, "stinger",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        r.range(-w.lateral.halfH, w.lateral.halfH),
        zAt(), r);
    }
  }
  /** I13: V formation - leader first (closest to the ship), wings behind it
   * and offset; every offset from the segment RNG (deterministic per seed). */
  spawnV(field, r, z) {
    const f = this.cfg.formations, w = this.world;
    const x0 = r.range(-(w.lateral.halfW - 3), w.lateral.halfW - 3);
    const y0 = r.range(-(w.lateral.halfH - 2), w.lateral.halfH - 2);
    this.spawnEnemy(field, "drone", x0, y0, z, r);
    this.spawnEnemy(field, "drone", x0 - f.vSpread, y0 + f.vRise, z + f.vGap, r);
    this.spawnEnemy(field, "drone", x0 + f.vSpread, y0 - f.vRise, z + f.vGap, r);
  }
  /** I13: ambush flank pair - one drone near each corridor edge, straddling
   * the player's straight line, slightly z-staggered. */
  spawnFlankPair(field, r, z) {
    const f = this.cfg.formations;
    const side = r.next() < 0.5 ? 1 : -1;
    const y0 = r.range(-2, 2);
    this.spawnEnemy(field, "drone", side * f.flank, y0, z, r);
    this.spawnEnemy(field, "drone", -side * f.flank, -y0, z + f.flankDz, r);
  }
  /** I13 safe-spawn: push (x, y) away from the nearest intruder until no
   * live field item is within safeSpawn.minU u of (x, y, z). Each pass pushes
   * to R+1 from the nearest intruder (+ small deterministic jitter); up to
   * safeSpawn.tries passes. Returns the last candidate if still crowded
   * (never blocks a spawn - crowded segments just get the best effort). */
  safePos(field, x, y, z, r) {
    const sp = this.cfg.safeSpawn, R = sp.minU;
    for (let t = 0; t <= sp.tries; t++) {
      let hit = false, d2 = 1e18, nx = 0, ny = 0;
      for (const it of field.items) {
        if (it.dead) continue;
        const dz = z - it.z;
        if (dz < -R || dz > R) continue;
        const dx = x - it.x, dy = y - it.y;
        const q = dx * dx + dy * dy + dz * dz;
        if (q < R * R && q < d2) { d2 = q; nx = dx; ny = dy; hit = true; }
      }
      if (!hit) return { x, y };
      const d = Math.sqrt(d2);
      if (d < 1e-9) { x += (r.next() < 0.5 ? -1 : 1) * (R + 1); } // exact overlap: pick a side
      else { const push = (R + 1) / d; x += nx * push; y += ny * push; }
      x += r.range(-1, 1);
      y += r.range(-1, 1);
    }
    return { x, y };
  }
  /** Push one enemy into the field at a fixed spot (tests craft with this). */
  spawnEnemy(field, type, x, y, z, r) {
    const e = this.cfg[type];
    if (field.items.length >= this.world.hardCap) return null;
    const p = this.safePos(field, x, y, z, r); // I13: nudge to a clear spot (never blocks)
    x = p.x; y = p.y;
    const id = this.nextId++;
    const o = {
      id, kind: "enemy", type, size: null,
      x, y, z,
      vx: 0, vy: 0, vz: -r.range(e.speed[0], e.speed[1]),
      radius: e.radius,
      hp: e.hp,
      dead: false,
      frag: false,
      rot: 0, spin: 0, variant: 0,
      fireCd: type === "drone" ? e.fireEvery : 0,
      weavePhase: r.next() * Math.PI * 2,
      rng: new RNG(segmentSeed(this.seed, id)),
    };
    field.items.push(o);
    return o;
  }
  /**
   * Advance the enemies. Call AFTER field.step (enemies sit at this frame's
   * integrated positions) so the aim math sees fresh coordinates.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number,radius:number}} ship
   * @param {import("./asteroidField.js").AsteroidField} field
   * @returns {{hits:number, spawns:number, over:boolean}}
   */
  step(dt, ship, field) {
    const c = this.cfg;
    const ev = { hits: 0, spawns: 0, over: false };
    const before = field.items.length;
    this.materialize(ship.z, field);
    ev.spawns = field.items.length - before;
    // enemy behavior
    if (!this.over) {
      for (const o of field.items) {
        if (o.kind !== "enemy" || o.dead) continue;
        if (o.type === "stinger") {
          const e = c.stinger;
          o.weavePhase += e.weaveFreq * dt;
          o.vx = e.weaveAmp * Math.sin(o.weavePhase);
          o.vy = 0; // stays on its lane; the weave is purely lateral
        } else {
          o.vx = 0;
          o.vy = 0;
          o.fireCd -= dt;
          const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
          const dist = Math.hypot(dx, dy, dz);
          if (o.fireCd <= 0 && dz > 4 && dz < c.drone.range && dist < c.drone.range && this.bullets.length < c.bullet.max) {
            o.fireCd = c.drone.fireEvery;
            // single-iteration linear lead: aim at where the ship will be
            const t = dist / c.bullet.speed;
            const tx = ship.x + ship.vx * t - o.x;
            const ty = ship.y + ship.vy * t - o.y;
            const tz = ship.z + ship.vz * t - o.z;
            const d2 = Math.hypot(tx, ty, tz) || 1;
            const sp = c.bullet.speed / d2;
            this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life });
          }
        }
      }
    }
    // enemy bullet integration + cull
    const b = this.bullets;
    for (let i = b.length - 1; i >= 0; i--) {
      const bl = b[i];
      bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.z += bl.vz * dt;
      bl.life -= dt;
      if (bl.life <= 0 || bl.z < ship.z - c.bullet.behindCull || bl.z > ship.z + c.bullet.aheadCull) b.splice(i, 1);
    }
    // hit the ship (one hit per frame: readable, one flash per hit)
    if (!this.over) {
      for (let i = b.length - 1; i >= 0; i--) {
        const bl = b[i];
        const rs = ship.radius + c.bullet.radius;
        const dx = bl.x - ship.x, dy = bl.y - ship.y, dz = bl.z - ship.z;
        if (dx * dx + dy * dy + dz * dz <= rs * rs) {
          b.splice(i, 1);
          ev.hits++;
          this.hp--;
          if (this.hp <= 0) { this.hp = 0; this.over = true; ev.over = true; }
          break;
        }
      }
    }
    return ev;
  }
}