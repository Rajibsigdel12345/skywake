// Void Runner Flight - Warden mini-boss (Phase 5, I17; doc 6 boss design).
// Pure: no three.js, no DOM. Deterministic given (seed, ship path, dt
// sequence) - no RNG draws at all: every pattern comes from config + the
// ship's path, so a twin run is frame-identical by construction.
//
// The Warden is the slice's mini-boss (vertical-slice step 8): ONE major
// threat occupying the space ahead of the ship. Design rules (doc 6, adapted
// from the E:\Game campaignBoss reference to forward flight):
//  - it never sits still with a big hp bar: it holds a moving standoff ahead
//    of the ship (a wall you cannot fly past, cannot catch, cannot escape)
//    and attacks in readable, telegraphed patterns;
//  - patterns: an aimed barrage (the I14 radial-lead formula generalized to
//    any origin, fanned in yaw), a lateral sweep across the corridor, and a
//    radial ring (phase 3);
//  - three phases (hpFrac <= 0.66 -> 2, <= 0.33 -> 3): faster cadence,
//    bigger bursts, the ring unlocks;
//  - the Core runs a weak cycle closed -> telegraph -> open. The weak point
//    is a DAMAGE WINDOW (x2 while open), never invincible armor: the boss
//    can always be damaged, the open window just pays double (fairness).
//
// The Warden IS its field item (kind "boss"): WardenRun pushes it into
// field.items, so combat hit tests, targeting/lock-on and missile seeking
// reach it through the shared items array. AsteroidField.step skips kind
// "boss" (the Warden owns its motion) and the boss is never behind-culled.
import { CONFIG } from "./config.js";

const BOSS_ID = 10000000; // id namespace above the enemies' (1e6)

// I57: pure variant cfg merge. v == null/undefined -> the BASE object itself
// (identity: the 1-entry / variant-0 path stays bit-identical to I17).
// Otherwise a copy of base with the variant's name/hp/radius/palette overrides.
export function variantCfg(base, v) {
  if (!v) return base;
  const c = Object.assign({}, base);
  if (v.name !== undefined) c.name = v.name;
  if (v.hp !== undefined) c.hp = v.hp;
  if (v.radius !== undefined) c.radius = v.radius;
  if (v.palette !== undefined) c.palette = v.palette;
  if (v.mesh !== undefined) c.mesh = v.mesh; // I148-E: per-variant mesh lever (render-only; "archon" -> boss_archon.glb); base untouched.
  // I62: per-variant pattern lever (pat) - merged on the copy; base untouched.
  if (v.pat) {
    c.barrage = Object.assign({}, c.barrage);
    if (v.pat.stream) c.barrage.stream = v.pat.stream;
    if (v.pat.sway) c.sway = v.pat.sway;
    if (v.pat.ringFrom !== undefined) c.ring = Object.assign({}, c.ring, { from: v.pat.ringFrom });
  }
  return c;
}

// I71: NG+ per-Warden hp escalation (pure). n = the appended Warden's index
// (0-based; n=0 = the first NG+ Warden -> 1, bit-identical to I63). Ramps
// endlessCfg.wardenRamp per Warden, capped at endlessCfg.wardenCap. A null/
// absent cfg -> 1 (the base campaign path never escalates).
export function endlessWardenScale(n, endlessCfg) {
  if (!endlessCfg) return 1;
  const i = Math.max(0, n | 0);
  const ramp = typeof endlessCfg.wardenRamp === "number" ? endlessCfg.wardenRamp : 0;
  const cap = typeof endlessCfg.wardenCap === "number" ? endlessCfg.wardenCap : Infinity;
  return Math.min(cap, 1 + ramp * i);
}

// I73: NG+ Warden ring-unlock escalation (pure). n = the appended Warden's index
// (0-based; n=0 -> EXACTLY ringFrom, bit-identical to I63/I71). For n>=1 the ring
// unlocks no earlier than endlessCfg.ringFromFloor (2): later NG+ Wardens join the
// radial ring one phase sooner, but phase 1 (the readable arrival) is never armed.
// Non-number ringFrom or an absent/numberless cfg fall back to the base phase 3
// (no escalation, no crash; key absent = rollback no-op).
export function endlessWardenRingFrom(n, ringFrom, endlessCfg) {
  const i = Math.max(0, n | 0);
  if (typeof ringFrom !== "number" || !Number.isFinite(ringFrom)) return 3; // corrupt/missing from: no escalation, base phase 3
  const f = endlessCfg && endlessCfg.ringFromFloor;
  const floor = typeof f === "number" && Number.isFinite(f) ? f : ringFrom;
  return i >= 1 ? Math.min(ringFrom, floor) : ringFrom;
}

export class Warden {
  constructor(x, y, z, cfg = CONFIG.boss) {
    const c = cfg;
    this.cfg = c;
    this.id = BOSS_ID;
    this.kind = "boss";
    this.type = null;
    this.size = null;
    this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.radius = c.radius;
    this.hp = c.hp;
    this.maxHp = c.hp;
    this.name = c.name || "WARDEN"; // I57: variant display name (base = "WARDEN")
    this.palette = c.palette || null; // I57: variant tint; render swaps the 3 boss mats
    this.mesh = c.mesh || null; // I148-E: variant mesh lever (render-only; null -> boss.glb, "archon" -> boss_archon.glb)
    this.rot = 0; this.spin = 0; this.variant = 0;
    this.dead = false;
    this.frag = false;
    this.hitFlash = 0;
    this.state = "entering"; // no attacks until the standoff is reached
    this.phase = 1;
    this.weakState = "closed";
    this.weakT = c.weak.closed;
    this.barrageCd = c.barrage.cd[0];
    this.barrageTele = 0; // > 0 while the barrage telegraph runs
    this.sweepCd = c.sweep.every[0];
    this.sweepTele = 0;
    this.sweepT = 0;       // > 0 while crossing
    this.sweepDur = c.sweep.time[0];
    this.sweepFrom = 0;
    this.sweepTo = 0;
    this.sweepAlt = -1;    // first sweep crosses to +x
    this.ringCd = c.ring.every;
    this.ringShots = 0; // I73: ring-firing telemetry (never read by the sim; debug probe)
    // I62: pattern state (base cfg: streamN stays 0, tUp unused, vx path dead)
    this.tUp = 0;
    this.streamN = 0; this.streamT = 0; this.streamTwist = 0; this.streamDt = 0.1;
    this.streamAx = 0; this.streamAy = 0; this.streamAz = -1; this.streamSp = 0;
  }
  get weakOpen() { return this.weakState === "open"; }
  /**
   * Advance the boss. The boss owns its motion (AsteroidField.step skips it).
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number,radius:number}} ship
   * @param {(x:number,y:number,z:number,vx:number,vy:number,vz:number)=>void} fire bolt callback (enemy bullet pool)
   */
  step(dt, ship, fire) {
    const c = this.cfg;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    const dist = this.z - ship.z;
    if (this.state === "entering") {
      // The gap closes at exactly enterClose u/s: the boss decelerates toward
      // the ship, so even a boosting ship closes at enterClose (measured:
      // 140 u -> 50 u in 90/14 = 6.43 s).
      this.vz = ship.vz - c.enterClose;
    } else {
      const D = c.standoff;
      // Hold the standoff: proportional pull (behind) / push (ahead) with a
      // 12 u/s cap and a +-4 u deadband. The boss can never be caught - a
      // boosting ship (22.4 u/s) only shrinks the gap while the push-away
      // response catches up, and the pull never overruns (the correction is
      // proportional to the violation).
      if (dist > D + 4) this.vz = ship.vz - Math.min(12, (dist - D) * 0.5);
      else if (dist < D - 4) this.vz = ship.vz + Math.min(12, (D - dist) * 0.5);
      else this.vz = ship.vz;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (this.state === "entering") {
      if (this.z - ship.z <= c.standoff) this.state = "active";
      return; // entry: no attacks, no weak cycle (a readable arrival)
    }
    this.tUp += dt; // I62: uptime (sway phase); base cfg: unused
    // ---- active ----
    // weak cycle: closed -> tele (glow ramp) -> open (x2 dmg) -> closed ...
    this.weakT -= dt;
    if (this.weakT <= 0) {
      if (this.weakState === "closed") { this.weakState = "tele"; this.weakT = c.weak.tele; }
      else if (this.weakState === "tele") { this.weakState = "open"; this.weakT = c.weak.open; }
      else { this.weakState = "closed"; this.weakT = c.weak.closed; }
    }
    // phases by hp fraction (the ring resets its cadence when it unlocks)
    const frac = this.hp / this.maxHp;
    if (this.phase === 1 && frac <= 0.66) this.phase = 2;
    if (this.phase === 2 && frac <= 0.33) { this.phase = 3; this.ringCd = c.ring.every; }
    const pi = this.phase - 1;
    // barrage: cooldown -> telegraph -> aimed fan burst
    if (this.barrageTele > 0) {
      this.barrageTele -= dt;
      if (this.barrageTele <= 0) {
        if (c.barrage.stream) {
          // I62 B1: rotating stream - freeze the aim axis, fire the fan over time
          const a = this.aimAxis(ship);
          this.streamAx = a.ax; this.streamAy = a.ay; this.streamAz = a.az;
          this.streamSp = c.boltSpeed;
          this.streamN = c.barrage.burst[pi]; this.streamT = 0;
          this.streamTwist = c.barrage.stream.twist; this.streamDt = c.barrage.stream.dt;
        } else {
          this.burst(ship, c.barrage.burst[pi], c.barrage.spread, c.boltSpeed, fire);
        }
        this.barrageCd = c.barrage.cd[pi];
      }
    } else {
      this.barrageCd -= dt;
      if (this.barrageCd <= 0) this.barrageTele = c.barrage.tele;
    }
    // I62 B1: fire the rotating stream (one bolt per stream.dt around the frozen axis)
    if (this.streamN > 0) {
      this.streamT -= dt;
      while (this.streamN > 0 && this.streamT <= 0) {
        const k = c.barrage.burst[pi] - this.streamN;
        const ang = k * this.streamTwist;
        const co = Math.cos(ang), si = Math.sin(ang);
        fire(this.x, this.y, this.z,
          (this.streamAx * co + this.streamAz * si) * this.streamSp,
          this.streamAy * this.streamSp,
          (-this.streamAx * si + this.streamAz * co) * this.streamSp);
        this.streamN--; this.streamT += this.streamDt;
      }
    }
    // sweep: cooldown -> telegraph -> linear cross to +-sweep.x, alternating
    if (this.sweepT > 0) {
      this.sweepT -= dt;
      const f = Math.min(1, 1 - this.sweepT / this.sweepDur);
      this.x = this.sweepFrom + (this.sweepTo - this.sweepFrom) * f;
      if (this.sweepT <= 0) {
        this.x = this.sweepTo; // exact landing (no dt quantization drift)
        this.sweepCd = c.sweep.every[pi];
      }
    } else if (this.sweepTele > 0) {
      this.sweepTele -= dt;
      if (this.sweepTele <= 0) {
        this.sweepAlt = -this.sweepAlt;
        this.sweepTo = this.sweepAlt * c.sweep.x;
        this.sweepFrom = this.x;
        this.sweepDur = c.sweep.time[pi];
        this.sweepT = this.sweepDur;
      }
    } else {
      this.sweepCd -= dt;
      if (this.sweepCd <= 0) this.sweepTele = c.sweep.tele;
    }
    // I62 B2: lateral standoff sway (vx = derivative of amp*sin(w*tUp))
    if (c.sway && this.sweepT <= 0) {
      const w = (2 * Math.PI) / c.sway.period;
      this.vx = c.sway.amp * w * Math.cos(w * this.tUp);
    } else {
      this.vx = 0;
    }
    // ring: phase 3 only - 8 even bolts across the corridor
    if (this.phase >= c.ring.from) {
      this.ringCd -= dt;
      if (this.ringCd <= 0) {
        this.ringCd = c.ring.every;
        this.ringShots++; // I73: telemetry (never read by the sim)
        for (let i = 0; i < c.ring.count; i++) {
          const th = (i / c.ring.count) * Math.PI * 2;
          fire(this.x, this.y, this.z,
            Math.cos(th) * c.ring.speed, Math.sin(th) * c.ring.speed, -c.ring.back);
        }
      }
    }
  }
  /** I62: lead-aim axis (the I14 radial-lead formula generalized to any
   *  origin). burst() and the rotating stream share it. */
  aimAxis(ship) {
    const sp = this.cfg.boltSpeed;
    const dx = ship.x - this.x, dy = ship.y - this.y, dz = ship.z - this.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const d0x = dx / dist, d0y = dy / dist, d0z = dz / dist;
    const radial = ship.vx * d0x + ship.vy * d0y + ship.vz * d0z;
    const closing = sp - radial;
    const t = dist / (closing > 4 ? closing : sp);
    let ax = ship.x + ship.vx * t - this.x;
    let ay = 0 - this.y; // I124 P4: deck-bound boss bolt
    let az = ship.z + ship.vz * t - this.z;
    const al = Math.hypot(ax, ay, az) || 1;
    return { ax: ax / al, ay: ay / al, az: az / al };
  }
  /** Telegraphed aimed fan: the I14 radial-lead formula generalized to any
   *  origin, with a small yaw spread around the aim axis (readable). */
  burst(ship, n, spread, sp, fire) {
    const a = this.aimAxis(ship);
    for (let i = 0; i < n; i++) {
      const ang = (i - (n - 1) / 2) * spread;
      const co = Math.cos(ang), si = Math.sin(ang);
      fire(this.x, this.y, this.z,
        (a.ax * co + a.az * si) * sp,
        a.ay * sp,
        (-a.ax * si + a.az * co) * sp);
    }
  }
}

export class WardenRun {
  constructor(seed, cfg = CONFIG.boss, queue = null, endless = null) {
    this.cfg = cfg;
    // I57: per-run boss queue. Default (queue omitted/empty) = the I17
    // single-boss behavior at cfg.atZ, variant 0 - bit-identical.
    this.queue = queue && queue.length ? queue : [{ atZ: cfg.atZ, variant: 0 }];
    this.endless = endless || null; // I63: NG+ arm (null = legacy; the lazy append stays dead)
    this.baseLen = this.queue.length; // I63: queue length at ctor/rebase
    this.endlessN = 0; // I63: appended-boss counter (index into endless.variants)
    this.reset(seed);
  }
  reset(seed = 1) {
    this.seed = seed >>> 0;
    this.status = "none"; // none -> ahead -> active -> clear
    this.warden = null;
    this.i = 0;           // I57: index of the next queue entry
    this.killed = 0;      // I57: bosses destroyed this run
    this.lastName = null; // I57: display name of the last spawned variant
    if (this.endless && this.queue.length > this.baseLen) this.queue.length = this.baseLen; // I63: truncate NG+ appends on a fresh run
    this.endlessN = 0; // I63: restart the variant cycle
    return this;
  }
  // I63: re-base after the queue array is REPLACED (checkpoint resume in
  // main.js): baseLen tracks the new array so reset() truncates correctly.
  rebase() {
    this.baseLen = this.queue.length;
    this.endlessN = 0;
    return this;
  }
  // I57: display name of the next queued boss (banner "<NAME> AHEAD").
  get pendingName() {
    const q = this.queue[this.i];
    if (!q) return null;
    const v = this.cfg.variants ? this.cfg.variants[q.variant] : null;
    return v && v.name ? v.name : "WARDEN";
  }
  /**
   * Advance the boss lifecycle.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,vx:number,vy:number,vz:number}} ship
   * @param {import("./asteroidField.js").AsteroidField} field (the warden is pushed into field.items)
   * @param {(x:number,y:number,z:number,vx:number,vy:number,vz:number)=>void} fire bolt callback
   * @returns {string} this.status
   */
  step(dt, ship, field, fire) {
    const c = this.cfg;
    if (this.endless && (this.status === "none" || this.status === "clear") && this.i >= this.queue.length) {
      // I63: NG+ lazy append - the next Warden stands wardenEvery beyond the
      // last queue entry, variant cycled from endless.variants. The only
      // place the queue grows; also handles the post-5th-death "clear"
      // (i == queue.length) where the lifecycle would otherwise stall.
      const v = this.endless.variants;
      const mul = endlessWardenScale(this.endlessN, this.endless); // I71: per-Warden hp escalation (1.0 at n=0)
      this.queue.push({ atZ: this.queue[this.queue.length - 1].atZ + this.endless.wardenEvery, variant: v[this.endlessN % v.length], mul, n: this.endlessN }); // I73: n indexes the ring-unlock escalation (base entries: no n key)
      this.endlessN++;
      if (this.status === "clear") this.status = "none";
    }
    if (this.status === "none") {
      const q = this.queue[this.i];
      if (q && ship.z >= q.atZ - c.aheadZ) this.status = "ahead";
    }
    if (this.status === "ahead") {
      const q = this.queue[this.i];
      if (q && ship.z >= q.atZ - c.enterZ) {
        const v = c.variants ? c.variants[q.variant] : null;
        let vc = variantCfg(c, v);
        if (q.mul !== undefined && q.mul !== 1) vc = Object.assign({}, vc, { hp: Math.max(1, Math.round(vc.hp * q.mul)) }); // I71: NG+ Warden hp escalation (fresh copy - variantCfg returns base by identity when v is null)
        if (typeof q.n === "number") vc = Object.assign({}, vc, { ring: Object.assign({}, vc.ring, { from: endlessWardenRingFrom(q.n, vc.ring.from, this.endless) }) }); // I73: NG+ Warden ring-unlock escalation (fresh ring copy ALWAYS - variants 1-3 share the base ring object by identity)
        this.warden = new Warden(0, 0, q.atZ + 20, vc);
        this.warden.paletteIdx = q.variant; // I57: render swaps to this tint
        this.lastName = this.warden.name;
        field.items.push(this.warden);
        this.status = "active";
        this.i++;
      }
    }
    if (this.status === "active" && this.warden) {
      if (this.warden.dead) {
        this.status = "clear";
        this.killed = this.i;
        this.warden = null; // I57: free it; the field culls the item on its own step
        if (this.i < this.queue.length) this.status = "none";
      } else {
        this.warden.step(dt, ship, fire);
      }
    }
    return this.status;
  }
}
