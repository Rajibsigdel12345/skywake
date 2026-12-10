// Void Runner Flight - deterministic segmented world (Phase 2, doc 8.2/8.3).
// Pure: no three.js, no DOM.
//
// The world is a pure function of one master seed. It is built from fixed z
// segments (cfg.segmentLen units each). Segment k materializes when its end
// enters the horizon ahead of the ship, ALWAYS in index order, from its own
// per-segment RNG (segmentSeed(master, k)) - so a replayed run reproduces the
// exact same world (doc 8.3).
//
// Fragmentation (Asteroids lineage): ramming an L spawns 2-3 M, an M spawns
// 2 S, an S is destroyed with no children. Fragments inherit the parent
// velocity plus a radial burst, drawn from a per-asteroid seeded RNG (so a
// given ram splits the same way every time). Fragments are tagged frag=true:
// they are a consequence of the player flying into a rock (the rock was seen),
// so they are exempt from the spawn-fairness invariant.
// Comets are fair: they spawn OUTSIDE the corridor and cross it, so they are
// always seen before entering the flight volume.
import { CONFIG } from "./config.js";
import { RNG } from "./rng.js";
import { segmentSeed } from "./segmentSeed.js";
import { budgetFor } from "./encounters.js";
import { zoneBudget } from "./zones.js"; // I138: campaign zone density (endless bit-identical)

export class AsteroidField {
  constructor(cfg = CONFIG.world, enc = CONFIG.encounters) {
    this.cfg = cfg;
    this.enc = enc;
    this.noSpawn = false; // I148-FU2: debug pin gate (debug-only __vr.noSpawn; default off = bit-identical)
    this.reset(1);
  }
  reset(seed = 1) {
    this.seed = seed >>> 0;
    this.items = [];
    this.nextId = 1;
    this.nextSeg = 1; // segment 0 (z 0..segmentLen) is a safe opening stretch
    return this;
  }
  radiusFor(size, r) {
    return this.cfg.radius[size] * r.range(this.cfg.radiusJitter[0], this.cfg.radiusJitter[1]);
  }
  pickSize(r) {
    const u = r.next(), m = this.cfg.sizeMix;
    if (u < m.L) return "L";
    if (u < m.L + m.M) return "M";
    return "S";
  }
  makeAsteroid(cls, x, y, z, vx, vy, vz, r) {
    const id = this.nextId++;
    return {
      id, kind: "asteroid", size: cls, x, y, z, vx, vy, vz,
      radius: this.radiusFor(cls, r),
      rot: r.range(0, Math.PI * 2),
      spin: r.range(-this.cfg.spin, this.cfg.spin),
      variant: r.chance(this.cfg.variantB) ? 1 : 0,
      hp: CONFIG.combat.hp[cls],
      dead: false,
      frag: false,
      golden: false,   // I22: promoted to a fast, 5x-worth rock (never fragments)
      rng: new RNG(segmentSeed(this.seed, id)),
    };
  }
  materialize(shipZ) {
    const c = this.cfg;
    const target = Math.floor((shipZ + c.horizon) / c.segmentLen);
    if (!this.noSpawn) while (this.nextSeg < target) this.spawnSegment(this.nextSeg++); // I148-FU2: pinned = no new segments (catch-up burst on unpin)
  }
  spawnSegment(k) {
    const c = this.cfg;
    const z0 = k * c.segmentLen;
    const r = new RNG(segmentSeed(this.seed, k));
    let b = budgetFor(this.seed, this.enc, k); // I12 encounter budget
    if (!this.enc.endless) b = zoneBudget(b, b.sector, CONFIG); // I138: zone density (campaign only; endless passthrough)
    const count = r.int(Math.max(1, Math.round(c.asteroids[0] * b.rocks)),
      Math.max(1, Math.round(c.asteroids[1] * b.rocks)));
    const added = []; // I22: asteroids pushed by this segment (golden promotion candidates)
    for (let i = 0; i < count; i++) {
      if (this.items.length >= c.maxConcurrent) break;
      const cls = this.pickSize(r);
      const u = r.next();
      const yDraw = r.range(-c.lateral.halfH, c.lateral.halfH); // I124 P1: draw kept, output decked
      const vyDraw = r.range(-c.drift, c.drift); // I124 P1: draw kept, output decked
      const a = this.makeAsteroid(
        cls,
        r.range(-c.lateral.halfW, c.lateral.halfW),
        0, // I124 P1: deck anchor (yDraw consumed above)
        z0 + c.segPad + u * (c.segmentLen - 2 * c.segPad),
        r.range(-c.drift, c.drift),
        0, // I124 P1: no vertical drift (vyDraw consumed above)
        -r.range(c.approach[0], c.approach[1]),
        r
      );
      this.items.push(a);
      added.push(a);
    }
    if (k >= c.comet.firstSeg && r.chance(Math.min(1, c.comet.chance * b.comets))) {
      const side = r.chance(0.5) ? 1 : -1;
      const yDrawC = r.range(-c.lateral.halfH, c.lateral.halfH); // I124 P1: draw kept, output decked
      this.items.push({
        id: this.nextId++, kind: "comet", size: null,
        x: side * (c.lateral.halfW + r.range(6, 14)),
        y: 0, // I124 P1: deck anchor (yDrawC consumed above)
        z: z0 + r.range(c.segPad, c.segmentLen - c.segPad),
        vx: -side * r.range(c.comet.cross[0], c.comet.cross[1]),
        vy: 0,
        vz: -r.range(c.comet.speed[0], c.comet.speed[1]),
        radius: c.comet.radius,
        rot: r.range(0, Math.PI * 2),
        spin: r.range(-2, 2),
        variant: 0,
        hp: CONFIG.combat.hp.comet,
        dead: false,
        rng: null,
      });
    }
    // I22 (doc 6): golden promotion - a per-segment roll at the END (after the comet
    // roll) that turns ONE already-spawned S/M asteroid into a fast, 5x-worth rock.
    // Below the gate (k < firstSeg) it consumes ZERO RNG, so every existing pin is
    // byte-identical. It reuses an existing item (no new spawn, no count change), so
    // the position is already fair/visible and the spawn-fairness invariant holds.
    if (k >= c.golden.firstSeg) {
      const cands = added.filter((o) => c.golden.sizes.includes(o.size));
      if (cands.length > 0 && r.chance(c.golden.chance)) {
        const g = r.pick(cands);
        g.golden = true;
        g.vz *= c.golden.speed;
        g.vx += r.range(-c.golden.drift, c.golden.drift);
        g.vy += r.range(-c.golden.drift, c.golden.drift);
      }
    }
  }
  fragment(o) {
    const c = this.cfg;
    const n = c.fragments[o.size];
    if (!n || n[1] <= 0) return;
    const childSize = o.size === "L" ? "M" : "S";
    for (let i = 0; i < n[1]; i++) {
      if (this.items.length >= c.hardCap) return;
      const ang = o.rng.range(0, Math.PI * 2);
      const burst = o.rng.range(c.fragBurst[0], c.fragBurst[1]);
      const child = this.makeAsteroid(
        childSize, o.x, o.y, o.z,
        o.vx + Math.cos(ang) * burst,
        0, // I147 P2: fragment vertical velocity decked (the ang/burst draws are KEPT in the RNG stream - I124 pattern); x/z burst unchanged
        o.vz + o.rng.range(-1.5, 1.5),
        o.rng
      );
      child.frag = true;
      this.items.push(child);
    }
  }
  /**
   * Apply weapon damage to a live item (Phase 3 combat, doc 4.1). At hp
   * <= 0 the item dies exactly like a ram kill (asteroids fragment via
   * their own rng, comets do not) and a destruction event carrying its
   * score value is appended to ev.destroyed. Called from Combat AFTER
   * step, so fragments pushed here are active next frame - the same
   * index-capped semantics as the ram path.
   */
  damage(o, dmg, ev, ship) { // I24: ship (optional) for the Splitter child fairness clamp
    const d = o.kind === "boss" ? dmg * (o.weakOpen ? CONFIG.boss.weakMult : 1) : dmg; // I17: x2 in the weak window
    // I28: shield carrier absorption - damage to a non-carrier enemy within
    // shield.radius (u) of a live carrier (shield.hp > 0, items-order
    // deterministic pick) is redirected onto the shield; the target takes
    // nothing this hit. The carrier never self-shields; a broken shield
    // (hp <= 0) goes offline (the carrier keeps living as a normal target).
    if (o.kind === "enemy" && o.type !== "carrier") {
      const SR = CONFIG.enemies.carrier.shield.radius;
      for (const it of this.items) {
        if (it.dead || it.kind !== "enemy" || it.type !== "carrier") continue;
        const sh = it.shield;
        if (!sh || sh.hp <= 0) continue;
        const dx = o.x - it.x, dy = o.y - it.y, dz = o.z - it.z;
        if (dx * dx + dy * dy + dz * dz <= SR * SR) {
          sh.hp -= d; // shield absorbs the full hit
          if (sh.hp <= 0) ev.shieldDown = (ev.shieldDown || 0) + 1; // I137: the crossing (to offline) is the VULNERABLE signal
          return;
        }
      }
    }
    o.hp -= d;
    if (o.hp > 0) return;
    o.dead = true;
    if (o.kind === "asteroid" && !o.golden) this.fragment(o); // I22: goldens never fragment
    if (o.kind === "enemy" && o.type === "splitter" && this.enemies) this.enemies.spawnSplitterChildren(o, ship, this); // I24: release the swarm
    const s = CONFIG.combat.score;
    ev.destroyed.push({
      id: o.id, kind: o.kind, size: o.size, type: o.kind === "enemy" ? o.type : undefined, radius: o.radius, // I136: destruction tiering (additive)
      x: o.x, y: o.y, z: o.z,
      score: o.kind === "comet" ? s.comet : o.kind === "enemy" ? s[o.type] : o.kind === "boss" ? s.boss : (o.golden ? CONFIG.world.golden.scoreMult * s[o.size] : s[o.size]), // I10 + I17 + I22 (5x golden)
      golden: o.kind === "asteroid" ? !!o.golden : false, // I22: render tints the spark
    });
  }
  /**
   * Advance the world.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,radius:number}} ship
   * @returns {Array<{item:object,kind:string}>} hazards that touched the ship this step
   */
  step(dt, ship) {
    const c = this.cfg;
    this.materialize(ship.z);
    const hits = [];
    // Iterate only the items present at the start of this step: fragments
    // pushed during the pass become active next frame (no same-frame cascade).
    const n = this.items.length;
    for (let i = 0; i < n; i++) {
      const o = this.items[i];
      if (o.kind === "boss") continue; // I17: the Warden owns its motion (WardenRun.step); never culled
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (!(o.kind === "enemy" && o.type === "hunter")) o.y = o.y < -0.26 ? -0.26 : (o.y > 0.26 ? 0.26 : o.y); // I124 P1: combat deck clamp (flattens enemy position orbits too; hunter EXEMPT - I41 FSM x/y orbit ring around the deck anchor; scoped deviation from non-negotiable #3: anchor + dash stay decked, only the test-pinned ring is free)
      o.z += o.vz * dt;
      o.rot += o.spin * dt;
      const rs = o.radius + ship.radius;
      const dx = o.x - ship.x, dy = o.y - ship.y;
      if (dx * dx + dy * dy <= rs * rs && Math.abs(o.z - ship.z) <= rs) {
        o.dead = true;
        if (o.kind === "asteroid" && !o.golden) this.fragment(o); // I22: goldens never fragment
        hits.push({ item: o, kind: o.kind });
      } else if (o.z < ship.z - (o.kind === "enemy" ? (c.enemyCullBehind || c.cullBehind) : c.cullBehind)) {
        // I14: enemy items use the longer enemyCullBehind (doc 6 fire arc);
        // everything else pools at cullBehind (doc 8.2).
        o.dead = true; // safely behind: recycle
      }
    }
    this.items = this.items.filter((o) => !o.dead);
    return hits;
  }
}