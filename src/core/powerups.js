// Skywake - I92: power-up field core (content roadmap Phase 5, P1).
// DOM-free, three-free. Forward-flight adaptation of the E:\Game ST-019 2D
// arena field: drops spawn at rock/comet kill positions, drift in 3D, and the
// ship FLYS INTO them (relative motion from forward flight replaces the arena
// rim bounce; drops that are missed simply stream past and expire).
//
// Semantics (carried over, unchanged where they still make sense):
//   - weighted drop table, ONE rng draw for the chance + weighted pick (I130)
//   - timed effects REFRESH (never stack) on same-type pickup
//   - BOMB is instant (dur 0) and queued for main to resolve (forward blast)
//   - SHIELD absorbs exactly 1 hit per pickup (shieldHits = 1)
//   - MAGNET pulls drops inside a 3D ring toward the ship (magnetPull flag
//     for the render trail)
//   - drop lifetime counts down with the UNSCALED player-side dt (a slow-mo
//     effect never extends a drop's life)
//   - compactDrops() = in-place removal (zero per-frame allocation)
//
// 3D drift: direction = 3 rng draws in [-1,1], normalized (degenerate zero
// vector falls back to +Z, deterministic). Exactly 4 rng draws per drop:
// 1 chance + 1 weighted pick + 3 direction components.
import { CONFIG } from "./config.js";

export const POWERUP_TYPES = Object.freeze(["rapid", "spread", "shield", "bomb", "magnet", "overdrive", "slowmo"]);
const TIMED = Object.freeze(["rapid", "spread", "shield", "magnet", "overdrive", "slowmo"]);

export class PowerUpField {
  constructor(rng, cfg = CONFIG) {
    this.rng = rng;
    this.cfg = cfg;
    this.drops = [];
    this.timeLeft = { rapid: 0, spread: 0, shield: 0, magnet: 0, overdrive: 0, slowmo: 0 };
    this.slotQueue = []; // I115: FIFO of active slot powerups (weapon/tempo/utility)
    this.shieldHits = 0; // hits absorbed by the current shield pickup
    this.pendingInstant = null; // 'bomb' queued for main
    this.nextId = 1;
  }

  get count() { return this.drops.length; }
  active(type) { return this.timeLeft[type] > 0; }
  isShielding() { return this.shieldHits > 0; }

  /** Weighted drop-table roll - ONE rng draw; weights rescale over their
   *  sum; zero-weight types never roll (I130 pattern). */
  pickType() {
    const ws = this.cfg.powerup.weights;
    let total = 0;
    for (const t of POWERUP_TYPES) total += ws[t] || 0;
    let r = this.rng.next() * (total || POWERUP_TYPES.length);
    for (const t of POWERUP_TYPES) {
      r -= ws[t] || 0;
      if (r < 0) return t;
    }
    return POWERUP_TYPES[POWERUP_TYPES.length - 1]; // float-edge guard
  }

  /** @returns {boolean} true when a shield hit was absorbed this call. */
  consumeShieldHit() {
    if (this.shieldHits <= 0) return false;
    this.shieldHits--;
    return true;
  }

  /** Roll a drop at a kill position {x,y,z}. Honors maxActiveDrops.
   *  Exactly 1 chance draw (null = no drop); on success +1 pick +3 dir. */
  maybeDrop(pos, dropMul = 1) {
    const p = this.cfg.powerup;
    if (this.drops.length >= p.maxActiveDrops) return null;
    if (!this.rng.chance(Math.min(1, p.dropChance * dropMul))) return null;
    const type = this.pickType();
    let dx = this.rng.next() * 2 - 1;
    let dy = this.rng.next() * 2 - 1;
    let dz = this.rng.next() * 2 - 1;
    const l = Math.hypot(dx, dy, dz);
    if (l < 1e-9) { dx = 0; dy = 0; dz = 1; }
    else { dx /= l; dy /= l; dz /= l; }
    const drop = {
      id: this.nextId++,
      type,
      x: pos.x, y: pos.y, z: pos.z,
      vx: dx * p.drift, vy: 0, vz: dz * p.drift, // I124 P1: deck drop (dy draw kept for the RNG stream; vy zeroed, no renormalize)
      life: p.dropLife,
      dead: false,
      magnetPull: false,
    };
    this.drops.push(drop);
    return drop;
  }

  /** Debug/smoke hook: force a drop of an explicit type (null = weighted pick)
   *  at pos. Zero drift (no rng dir draws); honors maxActiveDrops. */
  forceDrop(pos, type = null) {
    if (this.drops.length >= this.cfg.powerup.maxActiveDrops) return null;
    const t = type || this.pickType();
    const d = { id: this.nextId++, type: t, x: pos.x, y: pos.y, z: pos.z, vx: 0, vy: 0, vz: 0, life: this.cfg.powerup.dropLife, dead: false, magnetPull: false };
    this.drops.push(d);
    return d;
  }

  /** Enable (or refresh) an effect for a pickup type. */
  apply(type) {
    const t = this.cfg.powerup.types[type];
    if (!t) return;
    if (t.dur > 0) {
      if (t.slot) { // I115: slot powerup - newest wins its slot, FIFO cap on total active slots
        const maxSlots = this.cfg.powerup.maxActiveSlots || 2;
        for (const entry of this.slotQueue) {
          const et = this.cfg.powerup.types[entry];
          if (et && et.slot === t.slot) this.timeLeft[entry] = 0; // newest wins same slot
        }
        this.slotQueue = this.slotQueue.filter((entry) => {
          const et = this.cfg.powerup.types[entry];
          return !(et && et.slot === t.slot);
        });
        while (this.slotQueue.length >= maxSlots) { // FIFO eviction of the oldest slot
          const oldest = this.slotQueue.shift();
          this.timeLeft[oldest] = 0;
        }
        this.slotQueue.push(type);
      }
      this.timeLeft[type] = t.dur; // refresh, never stack
      if (type === "shield") this.shieldHits = 1;
    } else {
      this.pendingInstant = type; // bomb (dur 0) -> main resolves
    }
  }

  /** Main calls after consuming the queued instant effect. */
  takeInstant() {
    const i = this.pendingInstant;
    this.pendingInstant = null;
    return i;
  }

  /**
   * Drift, magnet pull, pickup, decay.
   * @param {number} dt seconds (player-side, unscaled by slow-mo)
   * @param {{x:number,y:number,z:number}} ship
   * @returns {Array<{id:number,type:string,x:number,y:number,z:number}>} pickups this frame
   */
  step(dt, ship) {
    const p = this.cfg.powerup;
    const pickups = [];
    for (const d of this.drops) {
      if (d.dead) continue;
      d.life -= dt;
      if (d.life <= 0) { d.dead = true; continue; }
      const dx = ship.x - d.x;
      const dy = ship.y - d.y;
      const dz = ship.z - d.z;
      const dist = Math.hypot(dx, dy, dz);
      d.magnetPull = this.active("magnet") && dist < p.magnetRadius && dist > 1e-3;
      if (d.magnetPull) {
        const acc = p.magnetAccel;
        d.vx += (dx / dist) * acc * dt;
        d.vy += (dy / dist) * acc * dt;
        d.vz += (dz / dist) * acc * dt;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (dist < p.pickupRadius) {
        d.dead = true;
        this.apply(d.type);
        pickups.push({ id: d.id, type: d.type, x: d.x, y: d.y, z: d.z });
      }
    }
    for (const t of TIMED) {
      if (this.timeLeft[t] > 0) {
        const tl = this.timeLeft[t] - dt; this.timeLeft[t] = tl <= 1e-6 ? 0 : tl; // I92: snap to zero (fp residue must not hold the shield past its expiry)
        if (this.timeLeft[t] === 0 && t === "shield") this.shieldHits = 0;
        if (this.timeLeft[t] === 0) { const qi = this.slotQueue.indexOf(t); if (qi !== -1) this.slotQueue.splice(qi, 1); } // I115: drop expired slot from the FIFO
      }
    }
    if (this.drops.some((d) => d.dead)) this.compactDrops();
    return pickups;
  }

  /** In-place removal of dead drops (zero per-frame allocation; keeps the
   *  array identity for render-side references). */
  compactDrops() {
    let w = 0;
    for (let i = 0; i < this.drops.length; i++) {
      if (!this.drops[i].dead) this.drops[w++] = this.drops[i];
    }
    this.drops.length = w;
  }

  clear() {
    this.drops.length = 0;
    this.nextId = 1; // fresh ID space per run
    this.timeLeft = { rapid: 0, spread: 0, shield: 0, magnet: 0, overdrive: 0, slowmo: 0 };
    this.slotQueue = []; // I115
    this.shieldHits = 0;
    this.pendingInstant = null;
  }
}