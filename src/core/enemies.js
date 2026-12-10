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
import { classifyGraze } from "./graze.js"; // I118: graze tier (pure)

// I124 P1: keep a y RNG draw in its stream position, output the deck anchor (0).
function deckY(r, lo, hi) { r.range(lo, hi); return 0; }

export /** I124 P5d: squared min distance from (x, y, z) to any LIVE field item.
 * Pure (0 RNG draws). Scores the two absolute x-placements in EnemySystem.
 * safePos so the side with more local clearance wins - on the 2.5D deck a
 * relative x-push ping-ponged between two z-frozen intruders (seed 4242
 * fr 1714: a comet + the V-leader), exhausting tries still crowded.
 */
function deckXScore(x, y, z, items) {
  let m = Infinity;
  for (const it of items) {
    if (it.dead) continue;
    const dx = x - it.x, dy = y - it.y, dz = z - it.z;
    const q = dx * dx + dy * dy + dz * dz;
    if (q < m) m = q;
  }
  return m;
}

export class EnemySystem {
  constructor(cfg = CONFIG.enemies, world = CONFIG.world, enc = CONFIG.encounters) {
    this.cfg = cfg;
    this.world = world;
    this.enc = enc;
    this.noSpawn = false; // I148-FU2: debug pin gate (debug-only __vr.noSpawn; default off = bit-identical)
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
  materialize(shipZ, field, ship) { // I48: ship ref (x/y) for the Aegis escort pick; 2-arg test calls get the corridor center
    this.lastShip = ship || { x: 0, y: 0, z: shipZ };
    const c = this.world;
    const target = Math.floor((shipZ + c.horizon) / c.segmentLen);
    if (!this.noSpawn) while (this.nextSeg < target) this.spawnSegment(this.nextSeg++, field); // I148-FU2: pinned = no new segments (catch-up burst on unpin)
  }
  spawnSegment(k, field) {
    const c = this.cfg, w = this.world;
    if (k < c.firstSeg) return; // opening stretch stays enemy-free
    const z0 = k * w.segmentLen;
    // +100000 offset: a distinct stream from the asteroids' (no correlation).
    const r = new RNG(segmentSeed(this.seed, k + 100000));
    const b = budgetFor(this.seed, this.enc, k); // I12 encounter budget
    const sc = b.diff || 1; // I14: sector difficulty scale (same RNG draws; only hp/speed shift)
    const zAt = () => z0 + w.segPad + r.next() * (w.segmentLen - 2 * w.segPad);
    if (r.chance(b.drone)) {
      if (b.type === "formation") this.spawnV(field, r, zAt(), sc);         // I13 V formation
      else if (b.type === "ambush") this.spawnFlankPair(field, r, zAt(), sc); // I13 flank pair
      else this.spawnEnemy(field, "drone",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (r.chance(b.stinger)) {
      if (b.type === "ambush") this.spawnEnemy(field, "stinger",
        r.range(-2, 2), deckY(r, -2, 2), zAt(), r, sc); // I13 corridor lurker (ambush signature)
      else this.spawnEnemy(field, "stinger",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I19: the Seeker (doc 6) - formation/ambush windows from sector 2 on
    // (seekerSector). Drawn AFTER the stinger draw: the drone/stinger RNG
    // stream is untouched; below the gate the draw is skipped entirely
    // (byte-identical behavior, the Phase 4 pins are untouched).
    if (b.seeker > 0 && b.sector >= c.seekerSector && r.chance(b.seeker)) {
      this.spawnEnemy(field, "seeker",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I20: the Flyer (doc 6: "performs strafing attacks") - formation/ambush
    // windows from sector 2 on (flyerSector), drawn AFTER the seeker draw:
    // the drone/stinger/seeker RNG stream is untouched; below the gate the
    // draw is skipped entirely (byte-identical, the Phase 4 + I19 pins stand).
    if (b.flyer > 0 && b.sector >= c.flyerSector && r.chance(b.flyer)) {
      this.spawnEnemy(field, "flyer",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I24: the Splitter (doc 6 new enemy #4) - a big slow target that releases
    // two fast one-shot children on death. Drawn AFTER the flyer draw: the
    // drone/stinger/seeker/flyer RNG stream is untouched; below the gate
    // (sector < splitterSector) the draw is skipped entirely (byte-identical,
    // the Phase 4 + I19 + I20 pins stand).
    if (b.splitter > 0 && b.sector >= c.splitterSector && r.chance(b.splitter)) {
      this.spawnEnemy(field, "splitter",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I26 (doc 6 new enemy #2): the Artillery - heavy long-range gun barge.
    // Drawn AFTER the splitter draw: the drone/stinger/seeker/flyer/splitter RNG
    // stream is untouched; below the gate (sector < artillerySector) the draw is
    // skipped entirely (byte-identical, the Phase 4 + I19 + I20 + I24 pins stand).
    if (b.artillery > 0 && b.sector >= c.artillerySector && r.chance(b.artillery)) {
      this.spawnEnemy(field, "artillery",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I28 (doc 6 new enemy #3): the Shield Carrier - a tanky convoy escort
    // that shields nearby enemies. Drawn AFTER the artillery draw: the
    // drone/stinger/seeker/flyer/splitter/artillery RNG stream is untouched;
    // below the gate (sector < carrierSector) the draw is skipped entirely
    // (byte-identical, the Phase 4 + I19 + I20 + I24 + I26 pins stand).
    if (b.carrier > 0 && b.sector >= c.carrierSector && r.chance(b.carrier)) {
      this.spawnEnemy(field, "carrier",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I40: the Phantom (design/i40-enemy-art-research.md: the documented E69
    // cloak role gap). Drawn AFTER the carrier draw: the drone/stinger/seeker/
    // flyer/splitter/artillery/carrier RNG stream is untouched; below the gate
    // (sector < phantomSector) the draw is skipped entirely (byte-identical,
    // the I19/I20/I24/I26/I28 pins stand).
    if (b.phantom > 0 && b.sector >= c.phantomSector && b.winIdx >= c.phantomFirstWin && r.chance(b.phantom)) {
      this.spawnEnemy(field, "phantom",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I40: the Bulwark (enforcer/heavy tank; drawn AFTER the phantom draw).
    if (b.bulwark > 0 && b.sector >= c.bulwarkSector && b.winIdx >= c.bulwarkFirstWin && r.chance(b.bulwark)) {
      this.spawnEnemy(field, "bulwark",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I41: the Hunter (recon stalker; drawn AFTER the bulwark draw - last in
    // spawnSegment; below the gate the draw is skipped entirely, so the
    // I19/I20/I24/I26/I28/I40 RNG streams are untouched, byte-identical).
    if (b.hunter > 0 && b.sector >= c.hunterSector && b.winIdx >= c.hunterFirstWin && r.chance(b.hunter)) {
      this.spawnEnemy(field, "hunter",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    // I42: the Sentry (deliberate squad shooter; drawn AFTER the hunter draw - last in
    // spawnSegment; below the gate the draw is skipped entirely, so the
    // I19/I20/I24/I26/I28/I40/I41 RNG streams are untouched, byte-identical).
    if (b.sentry > 0 && b.sector >= c.sentrySector && b.winIdx >= c.sentryFirstWin && r.chance(b.sentry)) {
      this.spawnEnemy(field, "sentry",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (b.gunship > 0 && b.sector >= c.gunshipSector && r.chance(b.gunship)) { // I43: slow heavy-bomber (sector 4+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnEnemy(field, "gunship",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (b.hauler > 0 && b.sector >= c.haulerSector && b.winIdx >= c.haulerFirstWin && r.chance(b.hauler)) { // I44: slow armored ore truck (sector 3+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnEnemy(field, "hauler",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (b.wasp > 0 && b.sector >= c.waspSector && b.winIdx >= c.waspFirstWin && r.chance(b.wasp)) { // I45: popcorn swarm darter (sector 3+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnWaspPack(field, r, zAt(), sc);
    }
    if (b.beacon > 0 && b.sector >= c.beaconSector && b.winIdx >= c.beaconFirstWin && r.chance(b.beacon)) { // I46: the Beacon - the signal island (sector 4+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnEnemy(field, "beacon",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (b.sweeper > 0 && b.sector >= c.sweeperSector && b.winIdx >= c.sweeperFirstWin && r.chance(b.sweeper)) { // I47: the Sweeper - the arc triangle (sector 4+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnEnemy(field, "sweeper",
        r.range(-w.lateral.halfW, w.lateral.halfW),
        deckY(r, -w.lateral.halfH, w.lateral.halfH),
        zAt(), r, sc);
    }
    if (b.aegis > 0 && b.sector >= c.aegisSector && b.winIdx >= c.aegisFirstWin && r.chance(b.aegis)) { // I48: the Aegis - shield escort (sector 4+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnAegis(field, r, sc);
    }
    if (b.batter > 0 && b.sector >= c.batterSector && b.winIdx >= c.batterFirstWin && r.chance(b.batter)) { // I49: the Batter - sustained-fire artillery kiter (sector 4+; below the gate the draw is skipped entirely, so the RNG streams are untouched, byte-identical)
      this.spawnBatter(field, r, zAt(), sc);
    }
  }
  /** I13: V formation - leader first (closest to the ship), wings behind it
   * and offset; every offset from the segment RNG (deterministic per seed). */
  spawnV(field, r, z, sc = 1) { // I14: sector scale (defaults keep 3-arg test calls valid)
    const f = this.cfg.formations, w = this.world;
    const x0 = r.range(-(w.lateral.halfW - 3), w.lateral.halfW - 3);
    const y0 = deckY(r, -(w.lateral.halfH - 2), w.lateral.halfH - 2); // I124 P1: draw kept, output decked
    this.spawnEnemy(field, "drone", x0, y0, z, r, sc);
    this.spawnEnemy(field, "drone", x0 - f.vSpread, 0, z + f.vGap, r, sc); // I124 P1: wing y-offset nullified (deck anchor)
    this.spawnEnemy(field, "drone", x0 + f.vSpread, 0, z + f.vGap, r, sc); // I124 P1: wing y-offset nullified (deck anchor)
  }
  /** I45: tight V-pack of 3 wasps - leader first, wings z-staggered so the
   * corkscrew entry + dash stagger across the pack (deterministic per seed). */
  spawnWaspPack(field, r, z, sc = 1) { // I45: swarm darter pack (defaults keep 4-arg call shape valid)
    const pk = this.cfg.wasp.pack, w = this.world;
    const x0 = r.range(-(w.lateral.halfW - 3), w.lateral.halfW - 3);
    const y0 = deckY(r, -(w.lateral.halfH - 2), w.lateral.halfH - 2); // I124 P1: draw kept, output decked
    this.spawnEnemy(field, "wasp", x0, y0, z, r, sc);
    this.spawnEnemy(field, "wasp", x0 - pk.spread, 0, z + pk.gap, r, sc); // I124 P1: wing y-offset nullified (deck anchor)
    this.spawnEnemy(field, "wasp", x0 + pk.spread, 0, z + pk.gap, r, sc); // I124 P1: wing y-offset nullified (deck anchor)
  }
  /** I48 (E:/Game ST-666 legacy, forward-flight adaptation): the Aegis - shield escort.
   * Escorts the nearest LIVING non-aegis enemy to the ship (3D distance - the
   * legacy was 2D; VR-F is a 3D corridor). Its shield arc faces THROUGH the
   * escort and negates far-side player bullets (combat.js pass). 8 negations
   * -> STUN 1.8 s + exactly ONE lead-aimed bolt. Escort gone -> FLEE 4 s.
   * RNG: offset 130001, 3 frozen draws (orbitR / bearing / orbitDir) at spawn. */
  spawnAegis(field, r, sc = 1) {
    const e = this.cfg.aegis;
    const sh = this.lastShip;
    if (!sh) return null;
    let live = 0;
    for (const it of field.items) if (!it.dead && it.kind === "enemy" && it.type === "aegis") live++;
    if (live >= e.maxConcurrent) return null; // cap BEFORE any per-id draws
    let esc = null, d2 = 1e18;
    for (const it of field.items) {
      if (it.dead || it.kind !== "enemy" || it.type === "aegis") continue;
      const dx = it.x - sh.x, dy = it.y - sh.y, dz = it.z - sh.z;
      const q = dx * dx + dy * dy + dz * dz;
      if (q < d2) { d2 = q; esc = it; }
    }
    if (!esc) return null; // no escort -> no aegis (before per-id draws)
    const id = this.nextId; // peek: no draws between peek and spawnEnemy
    const r7 = new RNG(segmentSeed(this.seed, id + 130001));
    const orbitR = r7.next() * (e.orbitMax - e.orbitMin) + e.orbitMin;
    const bearing = r7.next() * Math.PI * 2; // consumed for stream parity; used only for static escorts
    const orbitDir = r7.next() < 0.5 ? -1 : 1;
    let ox, oy;
    const esp = Math.hypot(esc.vx, esc.vy);
    if (esp > 0.15) { ox = esc.x - (esc.vx / esp) * orbitR; oy = esc.y - (esc.vy / esp) * orbitR; } // behind the travel
    else { ox = esc.x + Math.cos(bearing) * orbitR; oy = esc.y + Math.sin(bearing) * orbitR; } // static: polar
    const o = this.spawnEnemy(field, "aegis", ox, oy, esc.z, r, sc);
    if (!o) return null;
    o.ae.escortId = esc.id;
    o.ae.orbitA = Math.atan2(oy - esc.y, ox - esc.x); // safePos nudge self-corrects on the first step (orbit ring snap; documented)
    return o;
  }
  /** I49: the Batter (sustained-fire artillery kiter). Cap BEFORE any draws;
    * x/y from the segment stream, z from the caller; the per-id FSM RNG
    * (offset 140001) is drawn in the spawnEnemy bt: initializer. */
  spawnBatter(field, r, z, sc = 1) {
    const e = this.cfg.batter;
    let live = 0;
    for (const it of field.items) if (!it.dead && it.kind === "enemy" && it.type === "batter") live++;
    if (live >= e.maxConcurrent) return null; // cap BEFORE any per-id draws
    return this.spawnEnemy(field, "batter",
      r.range(-this.world.lateral.halfW, this.world.lateral.halfW),
      deckY(r, -this.world.lateral.halfH, this.world.lateral.halfH), // I124 P1: deck anchor
      z, r, sc);
  }
  /** I48: the Aegis shield pass (combat.js calls it BEFORE any hit test).
   * Legacy 2D geometry in the x/y plane: a player bullet is negated when it
   * is on the FAR side of the aegis relative to its escort (dd >= 0.95*cd)
   * and inside the shield arc (dot >= cos(arcHalf)). Returns true when eaten.
   * 8 negations -> STUN + exactly ONE lead-aimed bolt (stun enters even if
   * the bullet cap blocks the bolt). */
  tryAegisNegate(bl, field, ship) {
    const c = this.cfg, e = c.aegis;
    for (const o of field.items) {
      if (o.dead || o.kind !== "enemy" || o.type !== "aegis" || o.ae.st !== 0) continue;
      let esc = null;
      for (const it of field.items) if (!it.dead && it.kind === "enemy" && it.id === o.ae.escortId) { esc = it; break; }
      if (!esc) continue;
      const cx = esc.x - o.x, cy = esc.y - o.y;
      const cd = Math.hypot(cx, cy) || 1;
      const dx = bl.x - o.x, dy = bl.y - o.y;
      const dd = Math.hypot(dx, dy) || 1;
      if (dd < 0.95 * cd) continue; // bullet not beyond the escort
      if ((cx * dx + cy * dy) / (cd * dd) < Math.cos(e.arcHalf)) continue; // outside the arc
      const a48 = o.ae;
      a48.negations++;
      a48.negFlash = 1;
      if (a48.negations >= e.negationsToStun) {
        a48.negations = 0;
        a48.st = 1;
        a48.t = e.stunDur;
        if (this.bullets.length < c.bullet.max) {
          const ddx = ship.x - o.x, ddy = ship.y - o.y, ddz = ship.z - o.z;
          const dist = Math.hypot(ddx, ddy, ddz) || 1;
          const radial = (ship.vx * ddx + ship.vy * ddy + ship.vz * ddz) / dist;
          const closing = e.stunBoltSpeed - radial;
          const t = dist / (closing > 1 ? closing : e.stunBoltSpeed); // slow bolt: no fast-fallback
          const tx = ship.x + ship.vx * t - o.x;
          const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
          const tz = ship.z + ship.vz * t - o.z;
          const d2 = Math.hypot(tx, ty, tz) || 1;
          const sp = e.stunBoltSpeed / d2;
          this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life, r: e.stunBoltRadius });
        }
      }
      return true; // the shield ate this bullet (first shield in line wins)
    }
    return false;
  }
  /** I13: ambush flank pair - one drone near each corridor edge, straddling
   * the player's straight line, slightly z-staggered. */
  spawnFlankPair(field, r, z, sc = 1) { // I14: sector scale
    const f = this.cfg.formations;
    const side = r.next() < 0.5 ? 1 : -1;
    const y0 = deckY(r, -2, 2); // I124 P1: draw kept, output decked (y0 / -y0 already 0 below)
    this.spawnEnemy(field, "drone", side * f.flank, y0, z, r, sc);
    this.spawnEnemy(field, "drone", -side * f.flank, -y0, z + f.flankDz, r, sc);
  }
  /** I13 safe-spawn: place x so no live field item is within safeSpawn.minU
    * u of (x, y, z). Returns the best-effort candidate if still crowded
    * (never blocks a spawn - crowded segments just get the best effort).
    * I124 P5e (the deck): persistent separation is X-only. z stays FROZEN
    * (formation z-stagger exactness, I45/I13) and y is not pushed nor
    * jittered (the combat-deck clamp eats any y-push before the spawn-time
    * crowding measurement). Two earlier passes failed WITH MEASUREMENT:
    * the I13 RELATIVE x-push ping-ponged between two z-frozen intruders on
    * opposite sides (seed 4242 fr 1714, a comet + the V-leader); P5d's
    * NEAREST-intruder anchor + side score still cycled in denser fields
    * (30-seed sweep 1..30: 18 violations, worst 6.99 u - the anchor re-hops
    * between intruders). P5e picks the GLOBAL best over the whole candidate
    * set (every in-window intruder's x +/- (R+1), plus the input) in one
    * scan: no re-anchoring loop, no cycle possible, deterministic (strict >
    * keeps the earlier candidate on ties, field order). RNG profile: 0
    * draws when the input spot is clear (pre-I124 behavior kept); exactly
    * 1 jitter draw when crowded (was 1..tries+1 draws + overlap coins).
    * I124 P5f: the jitter draw comes from a DEDICATED per-spawn stream
    * (segmentSeed 200000+id), never the segment stream - so the encounter
    * type schedule is a pure function of (seed, win), crowd-independent.
    */
  safePos(field, x, y, z, r) {
    const sp = this.cfg.safeSpawn, R = sp.minU;
    const q0 = deckXScore(x, y, z, field.items);
    if (q0 >= R * R) return { x, y, z }; // clear: 0 RNG draws
    let bx = x, bs = q0;
    for (const it of field.items) {
      if (it.dead) continue;
      const dz = z - it.z;
      if (dz < -R || dz > R) continue;
      for (const c of [it.x + R + 1, it.x - (R + 1)]) {
        const sc = deckXScore(c, y, z, field.items);
        if (sc > bs + 1e-9) { bs = sc; bx = c; } // strict >: tie keeps the earlier candidate (deterministic)
      }
    }
    return { x: bx + r.range(-1, 1), y, z }; // I124 P5f: the 1 jitter draw lands in the per-spawn stream (caller passes jr; segment stream untouched)
  }
  /** Push one enemy into the field at a fixed spot (tests craft with this).
   * I14: sc = sector difficulty scale - multiplies hp and speed only, from the
   * SAME RNG draws (positions/counts unchanged; sc = 1 default keeps the
   * 6-arg test calls byte-identical in behavior). */
  spawnEnemy(field, type, x, y, z, r, sc = 1) {
    const e = this.cfg[type];
    if (field.items.length >= this.world.hardCap) return null;
    const id = this.nextId++; // I124 P5f: allocated before safePos (dedicated jitter stream below)
    const jr = new RNG(segmentSeed(this.seed, 200000 + id)); // I124 P5f: per-spawn jitter stream (segment stream untouched)
    const p = this.safePos(field, x, y, z, jr); // I13: nudge to a clear spot (never blocks); P5f: draws from jr only
    x = p.x; y = p.y; z = p.z; // I124 P5c: safePos never moves z (deck) - 3-key contract kept

    const vz = -r.range(e.speed[0] * sc, e.speed[1] * sc); // I14: sector-scaled speed (I19: hoisted for the seeker's o.spd)
    const o = {
      id, kind: "enemy", type, size: null,
      x, y, z,
      vx: 0, vy: 0, vz,
      radius: e.radius,
      hp: Math.max(1, Math.round(e.hp * sc)), // I14: sector-scaled hp (min 1)
      dead: false,
      frag: false,
      rot: 0, spin: 0, variant: 0,
      fireCd: type === "drone" || type === "splitter" || type === "artillery" || type === "bulwark" ? e.fireEvery : 0, // I24 + I26 + I40: splitter/artillery/bulwark also fire (drone idiom)
      weavePhase: r.next() * Math.PI * 2,
      spd: type === "seeker" || type === "flyer" || type === "artillery" ? -vz : 0, // I19 + I20 + I26: approach magnitude (artillery holds ahead; -vz = its approach speed)
      fly: type === "flyer" ? { st: 0, dir: 0, passes: 0, shot: false, teleT: 0 } : null, // I20: strafe state machine
      splitterChild: false, // I24: true only for a splitter's released children (they never re-split)
art: type === "artillery" ? { held: false, exit: false, tele: 0, burst: 0, gapT: 0, fired: 0 } : null, // I26: hold/telegraph/burst state
      shield: type === "carrier" ? { hp: Math.max(1, Math.round(e.shield.hp * sc)), up: true } : null, // I28: shield generator state
      ph: type === "phantom" ? { st: 0, teleT: 0, fired: false } : null, // I40: cloak FSM (st0 CLOAKED / st1 DECKLOAK / st2 STRIKE / st3 GONE)
      bw: type === "bulwark" ? { tele: 0 } : null, // I40: heavy-bolt telegraph state
      hu: type === "hunter" ? { st: 0, t: 0, charges: e.maxCharges, ax: x, ay: y, az: z - e.anchorGap } : null, // I41: stalker FSM + anchor (post-safePos)
      sn: type === "sentry" ? (() => { const r2 = new RNG(segmentSeed(this.seed, id + 70001)); return { st: 0, t: 0, held: false, exit: false, ang: r2.next() * Math.PI * 2, strafeDir: r2.next() < 0.5 ? -1 : 1, aim: Math.atan2(y, x), burst: 0, gapT: 0, firedBolts: 0, bursts: 0, age: 0 }; })() : null, // I42: squad-shooter FSM (RNG drawn at spawn, step is RNG-free)
      gs: type === "gunship" ? (() => { const r3 = new RNG(segmentSeed(this.seed, id + 80001)); return { st: 0, t: 0, exit: false, phase: r3.next() * Math.PI * 2, x0: x, y0: y, bolt: 0, bursts: 0, age: 0 }; })() : null, // I43: heavy-bomber FSM (RNG drawn at spawn, step is RNG-free)
      hl: type === "hauler" ? (() => { const r4 = new RNG(segmentSeed(this.seed, id + 90001)); return { st: 0, t: 0, exit: false, phase: r4.next() * Math.PI * 2, x0: x, y0: y, drop: 0, drops: 0, age: 0 }; })() : null, // I44: ore-truck FSM (RNG drawn at spawn, step is RNG-free)
      wp: type === "wasp" ? (() => { const r5 = new RNG(segmentSeed(this.seed, id + 100001)); return { st: 0, t: 0, exit: false, ang: 0, dir: r5.next() < 0.5 ? -1 : 1, age: 0, tele: e.tele }; })() : null, // I45: swarm-darter FSM (RNG drawn at spawn, step is RNG-free)
      bc: type === "beacon" ? { st: 0, t: 0, exit: false, releases: 0, charge: 0, age: 0 } : null, // I46: signal-island FSM (RNG-free at spawn; the release draws from o.rng)
      sw: type === "sweeper" ? (() => { const r6 = new RNG(segmentSeed(this.seed, id + 120001)); return { st: 0, t: 0, exit: false, hoverA: 0, facing: 0, nextFan: r6.next() * e.cadence, sweepDir: r6.next() < 0.5 ? -1 : 1, age: 0, fans: 0 }; })() : null, // I47: arc-triangle FSM (RNG drawn at spawn, step is RNG-free)
      ae: type === "aegis" ? (() => { const r7 = new RNG(segmentSeed(this.seed, id + 130001)); const orbitR = r7.next() * (e.orbitMax - e.orbitMin) + e.orbitMin; r7.next(); /* bearing: consumed for stream parity */ const orbitDir = r7.next() < 0.5 ? -1 : 1; return { st: 0, t: 0, exit: false, orbitR, orbitA: 0, orbitDir, negations: 0, negFlash: 0, facing: 0, fx: 1, fy: 0, escortId: 0, lastEscX: x, lastEscY: y, lastEscZ: z, fvx: 0, fvy: 0, fvz: 0, age: 0 }; })() : null, // I48: shield-escort FSM (RNG drawn at spawn, step is RNG-free)
      bt: type === "batter" ? (() => { const r8 = new RNG(segmentSeed(this.seed, id + 140001)); const homeR = r8.next() * (e.home.max - e.home.min) + e.home.min; r8.next(); /* bearing: consumed for stream parity */ const strafeDir = r8.next() < 0.5 ? -1 : 1; return { st: 0, exit: false, ring: homeR, homeR, ang: 0, dir: strafeDir, fireT: e.boltEvery, charged: false, facing: 0, fx: 1, fy: 0, age: 0 }; })() : null, // I49: artillery-kiter FSM (RNG drawn at spawn, step is RNG-free)
      cloaked: type === "phantom", // I40: true while the cloak FSM says invisible (st0 / st3); targeting.js skips cloaked items
      rng: new RNG(segmentSeed(this.seed, id)),
    };
    field.items.push(o);
    return o;
  }
  /** I24: a weapon-killed Splitter releases its children (Asteroids lineage).
   *  Children are type "drone" (drone AI + fire) tagged splitterChild - fast,
   *  one-shot (hp 1), and can NEVER re-split (only type==="splitter" splits).
   *  Spawned at the parent's position with a small radial burst + a per-child
   *  lateral offset, z clamped to >= ship.z + minGap (a child never appears on
   *  or behind the ship). A cap on live children (Asteroids' on-screen-cap
   *  lesson) bounds the swarm. Uses the parent's rng so a given kill splits
   *  identically every time. Returns the count actually spawned. */
  spawnSplitterChildren(parent, ship, field) {
    const sp = this.cfg.splitter.split;
    let live = 0;
    for (const o of field.items) if (!o.dead && o.kind === "enemy" && o.type === sp.childType && o.splitterChild) live++;
    const room = Math.max(0, sp.maxConcurrent - live);
    const n = Math.min(sp.children, room);
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      if (field.items.length >= this.world.hardCap) break;
      const ang = parent.rng.range(0, Math.PI * 2);
      const burst = parent.rng.range(sp.burst[0], sp.burst[1]);
      const side = i === 0 ? 1 : -1;
      const x = parent.x + Math.cos(ang) * burst + side * sp.lateral;
      const y = parent.y + Math.sin(ang) * burst;
      let z = parent.z + parent.rng.range(-1.5, 1.5);
      if (ship) z = Math.max(z, ship.z + sp.minGap);
      const id = this.nextId++;
      const spd = parent.rng.range(sp.childSpeed[0], sp.childSpeed[1]);
      field.items.push({
        id, kind: "enemy", type: sp.childType, size: null,
        x, y, z,
        vx: Math.cos(ang) * burst * 0.5, vy: Math.sin(ang) * burst * 0.5, vz: -spd,
        radius: sp.childRadius,
        hp: sp.childHp,
        dead: false,
        frag: true,
        rot: parent.rng.range(0, Math.PI * 2), spin: 0, variant: 0,
        fireCd: this.cfg.drone.fireEvery * 0.5,
        weavePhase: parent.rng.next() * Math.PI * 2,
        spd: 0, fly: null, splitterChild: true,
        rng: new RNG(segmentSeed(this.seed, id)),
      });
      spawned++;
    }
    return spawned;
  }
  /** I46: a Beacon release rim-spawns escort drones around the island (the
   * legacy 'release' event - game.js drops them silently, the beacon NEVER
   * hard-blocks). Escorts are type "drone" (drone AI + fire) tagged
   * beaconEscort, offset from the beacon by escortSpread with an alternating
   * lateral nudge, z clamped to >= ship.z + escortMinGap (never on or behind
   * the ship). A live-escort cap bounds the swarm. Uses the parent's rng so a
   * given release spawns identically every time. Returns the count actually
   * spawned. */
  spawnBeaconEscorts(parent, ship, field) {
    const e46 = this.cfg.beacon;
    let live = 0;
    for (const o of field.items) if (!o.dead && o.kind === "enemy" && o.type === "drone" && o.beaconEscort) live++;
    const room = Math.max(0, e46.escortMaxConcurrent - live);
    const n = Math.min(e46.escortCount, room);
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      if (field.items.length >= this.world.hardCap) break;
      const ang = parent.rng.range(0, Math.PI * 2);
      const side = i === 0 ? 1 : -1;
      const x = parent.x + Math.cos(ang) * e46.escortSpread + side * 2;
      const y = parent.y + Math.sin(ang) * e46.escortSpread;
      let z = parent.z + parent.rng.range(-1.5, 1.5);
      if (ship) z = Math.max(z, ship.z + e46.escortMinGap);
      const id = this.nextId++;
      const spd = parent.rng.range(e46.escortSpeed[0], e46.escortSpeed[1]);
      field.items.push({
        id, kind: "enemy", type: "drone", size: null,
        x, y, z,
        vx: 0, vy: 0, vz: -spd,
        radius: e46.escortRadius,
        hp: e46.escortHp,
        dead: false,
        frag: false,
        rot: parent.rng.range(0, Math.PI * 2), spin: 0, variant: 0,
        fireCd: this.cfg.drone.fireEvery * 0.5,
        weavePhase: parent.rng.next() * Math.PI * 2,
        spd: 0, fly: null, splitterChild: false,
        beaconEscort: true,
        rng: new RNG(segmentSeed(this.seed, id)),
      });
      spawned++;
    }
    return spawned;
  }
  /**
   * I14: an enemy ramming the ship costs 1 player hp (hostile contact hurts;
   * asteroid ram stays the designed FREE shatter - rocks are neutral). The
   * caller (main.js) enforces one hit per frame by breaking after the first
   * enemy ram in the frame's hit list.
   * @returns {boolean} this.over (true once hp reaches 0; sticky)
   */
  ramDamage() {
    if (this.over) return this.over;
    this.hp--;
    if (this.hp <= 0) { this.hp = 0; this.over = true; }
    return this.over;
  }
  /** I17: push a boss bolt into the shared enemy bullet pool (same 24-slot
   *  pool, physics, cull and ship hit test as drone bolts). Returns false if
   *  the pool is full (the bolt is dropped, never a hard failure). */
  spawnBossBolt(x, y, z, vx, vy, vz) {
    const c = this.cfg;
    if (this.bullets.length >= c.bullet.max) return false;
    this.bullets.push({ x, y, z, vx, vy, vz, life: c.bullet.life });
    return true;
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
    const ev = { hits: 0, spawns: 0, over: false, grazes: 0, heavy: false, grazePts: [] }; // I118: + graze/heavy extras (read-only)
    const before = field.items.length;
    this.materialize(ship.z, field, ship); // I48: ship ref for the Aegis escort pick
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
        } else if (o.type === "seeker") {
          // I19: predictive intercept (doc 6). Beyond lockRange it cruises
          // straight (telegraphed); inside it leads the ship (one-iteration
          // linear lead, the drone-fire form) and caps how fast its velocity
          // can change (steer u/s^2) - a moving ship outruns the steer, a
          // parked one does not (fairness, measured in tests/seeker.test.js).
          const e = c.seeker;
          const dxs = ship.x - o.x, dys = ship.y - o.y, dzs = o.z - ship.z;
          const dist = Math.hypot(dxs, dys, dzs);
          if (dzs > 0 && dist < e.lockRange) {
            const t = dist / Math.max(6, o.spd + 14); // closing on a cruising ship (14 = flight.forwardSpeed)
            const tx = ship.x + ship.vx * t - o.x;
            const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
            const tz = ship.z + ship.vz * t - o.z;
            const dl = Math.hypot(tx, ty, tz) || 1;
            const dvx = (o.spd * tx) / dl - o.vx;
            const dvy = (o.spd * ty) / dl - o.vy;
            const dvz = (o.spd * tz) / dl - o.vz;
            const dvl = Math.hypot(dvx, dvy, dvz);
            const cap = e.steer * dt;
            if (dvl > 1e-9) {
              const k = dvl > cap ? cap / dvl : 1;
              o.vx += dvx * k; o.vy += dvy * k; o.vz += dvz * k;
            }
          }
        } else if (o.type === "flyer") {
          // I20: the Flyer (doc 6: "performs strafing attacks"). State machine:
          // 0 = entry (straight, telegraphed cruise), 1 = strafe (hold standoff
          // band + lateral crosses, one telegraphed bolt per band entry),
          // 2 = exit (fly away behind; the field culls at enemyCullBehind).
          const e = c.flyer, f = o.fly;
          const gap = o.z - ship.z;
          if (f.st === 0 && gap <= e.hold.max) { f.st = 1; f.dir = o.x >= 0 ? -1 : 1; }
          if (f.st === 1) {
            // z: hold the standoff band (Warden idiom: proportional pull/push, capped)
            const center = (e.hold.min + e.hold.max) / 2;
            const pull = Math.max(-e.holdCap, Math.min(e.holdCap, (gap - center) * e.holdGain));
            o.vz = ship.vz - pull; // I20 fix: corrective feedback (Warden idiom) - too far ahead slows, too close pushes
            // lateral: strafe; aim-brake + telegraph + one bolt per band entry
            const inBand = Math.abs(o.x) < e.fireBand;
            if (inBand && !f.shot) {
              if (f.teleT <= 0) f.teleT = e.tele; // enter the band: begin the aim-tele
              else {
                f.teleT -= dt;
                if (f.teleT <= 0) { // tele elapsed: fire, once per crossing
                  f.teleT = 0;
                  f.shot = true;
                  const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
                  const dist = Math.hypot(dx, dy, dz);
                  if (dist > 1 && this.bullets.length < c.bullet.max) {
                    // radial-aware linear lead (the drone-fire form)
                    const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / (dist || 1);
                    const closing = c.bullet.speed - radial;
                    const t = dist / (closing > 4 ? closing : c.bullet.speed);
                    const tx = ship.x + ship.vx * t - o.x;
                    const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
                    const tz = ship.z + ship.vz * t - o.z;
                    const d2 = Math.hypot(tx, ty, tz) || 1;
                    const sp = c.bullet.speed / d2;
                    this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life });
                  }
                }
              }
              o.vx = f.dir * e.strafe * e.brake; // aim-brake while aiming
            } else {
              o.vx = f.dir * e.strafe;
              if (!inBand) f.shot = false; // rearm on leaving the band
            }
            o.vy = 0;
            // edge flip: one pass per edge-to-edge cross; exit after e.passes
            const edge = this.world.lateral.halfW - 1;
            if ((o.x >= edge && f.dir > 0) || (o.x <= -edge && f.dir < 0)) {
              f.dir *= -1;
              f.passes++;
              if (f.passes >= e.passes) { f.st = 2; o.vz = -(o.spd + 8); }
            }
          } else if (f.st === 2) {
            o.vz = -(o.spd + 8); // keep flying away; the field culls it behind
          }
        } else if (o.type === "artillery") {
          // I26 (doc 6 new enemy #2): the Artillery - heavy long-range gun barge.
          // approach -> hold the standoff band AHEAD of the ship (flyer/Warden hold
          // idiom) -> telegraphed bursts of SLOW WIDE heavy bolts -> exit after
          // maxBursts (the field culls it behind). Fire state in o.art.
          const e = c.artillery, a = o.art;
          if (!a.exit && a.fired >= e.maxBursts && a.burst === 0) { a.exit = true; o.vz = -(o.spd + 6); } // I26: exit only after the final burst's last bolt has left the tube
          if (!a.exit) {
            o.vx = 0;
            o.vy = 0;
            const gap = o.z - ship.z; // ahead distance (positive = ahead of the ship)
            if (!a.held && gap <= e.hold.max) a.held = true; // latch on entering the band
            if (a.held) {
              const center = (e.hold.min + e.hold.max) / 2;
              const pull = Math.max(-e.holdCap, Math.min(e.holdCap, (gap - center) * e.holdGain));
              o.vz = ship.vz - pull; // proportional hold (flyer idiom)
            }
            o.fireCd -= dt;
            const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
            const dist = Math.hypot(dx, dy, dz);
            if (a.burst > 0) {
              if (a.gapT <= 0) {
                a.burst--;
                a.gapT = e.burstGap;
                if (this.bullets.length < c.bullet.max) {
                  // radial-aware linear lead (the drone-fire form), lead-shot at the ship
                  const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / (dist || 1);
                  const closing = e.boltSpeed - radial;
                  const t = dist / (closing > 4 ? closing : e.boltSpeed);
                  const tx = ship.x + ship.vx * t - o.x;
                  const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
                  const tz = ship.z + ship.vz * t - o.z;
                  const d2 = Math.hypot(tx, ty, tz) || 1;
                  const sp = e.boltSpeed / d2;
                  this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life, r: e.boltRadius });
                }
              } else {
                a.gapT -= dt;
              }
            } else if (a.tele > 0) {
              a.tele -= dt;
              if (a.tele <= 0) { a.burst = e.burst; a.gapT = 0; a.fired++; } // tele complete: the burst starts (fired counts bursts)
            } else if (o.fireCd <= 0 && gap > e.minRange && gap < e.range && dist < e.range && this.bullets.length < c.bullet.max) {
              o.fireCd = e.fireEvery; // arm the next telegraph
              a.tele = e.tele;
            }
          }
        } else if (o.type === "carrier") {
          // I28 (doc 6 new enemy #3): the Shield Carrier - convoy escort.
          // Nearest live enemy (any type, not itself, field-order tie-break)
          // within link.range (u) -> lateral band-ctrl orbit around it (push
          // out < 0.6*orbit, pull in > 1.4*orbit, hold in between; cap u/s)
          // + z follow at the target's vz (clamped to cap). No target in
          // range -> straight telegraphed cruise (vx=vy=0, vz from spawn,
          // the drone-entry idiom). Its shield absorbs damage to protected
          // enemies in AsteroidField.damage (I28).
          const e = c.carrier, L = e.link;
          let t = null, td2 = L.range * L.range;
          for (const it of field.items) {
            if (it === o || it.dead || it.kind !== "enemy") continue;
            const dx = it.x - o.x, dy = it.y - o.y, dz = it.z - o.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < td2) { td2 = d2; t = it; }
          }
          if (t) {
            const dx = o.x - t.x, dy = o.y - t.y;
            const dl = Math.hypot(dx, dy);
            const px = dl > 1e-6 ? dx / dl : 1; // degenerate (same x,y): deterministic +x push
            const py = dl > 1e-6 ? dy / dl : 0;
            if (dl < L.orbit * 0.6) { o.vx = px * L.cap; o.vy = py * L.cap; }       // too close: push out
            else if (dl > L.orbit * 1.4) { o.vx = -px * L.cap; o.vy = -py * L.cap; } // too far: pull in
            else { o.vx = 0; o.vy = 0; }                                            // in the band: hold
            o.vz = Math.max(-L.cap, Math.min(L.cap, t.vz)); // z follow (clamped)
          } else {
            o.vx = 0;
            o.vy = 0;
          }
        } else if (o.type === "phantom") {
          // I40: the Phantom (cloak/ambush). st0 CLOAKED: straight approach
          // (shimmer render, NOT a targeting candidate via o.cloaked). When the
          // ahead-gap <= cloak.decloakGap -> st1 DECKLOAK: teleFlash s emissive
          // flash, targetable from the first frame. st2 STRIKE: after aimTele s
          // of aim-tele, ONE led aimed bolt (the drone lead form). st3 GONE:
          // re-cloaked, vz -= escape (flies away ahead; the field culls it).
          const e = c.phantom, ph = o.ph;
          o.vx = 0;
          o.vy = 0;
          if (ph.st === 0) {
            if (o.z - ship.z <= e.cloak.decloakGap) { ph.st = 1; ph.teleT = e.cloak.teleFlash; o.cloaked = false; }
          } else if (ph.st === 1) {
            ph.teleT -= dt;
            if (ph.teleT <= 0) { ph.st = 2; ph.teleT = e.cloak.aimTele; }
          } else if (ph.st === 2 && !ph.fired) {
            ph.teleT -= dt;
            if (ph.teleT <= 0) {
              ph.fired = true;
              const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > 1 && this.bullets.length < c.bullet.max) {
                // single-iteration linear lead (the drone-fire form)
                const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / (dist || 1);
                const closing = c.bullet.speed - radial;
                const t = dist / (closing > 4 ? closing : c.bullet.speed);
                const tx = ship.x + ship.vx * t - o.x;
                const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
                const tz = ship.z + ship.vz * t - o.z;
                const d2 = Math.hypot(tx, ty, tz) || 1;
                const sp = c.bullet.speed / d2;
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life });
              }
              ph.st = 3;
              o.vz -= e.cloak.escape;
              o.cloaked = true;
            }
          }
        } else if (o.type === "bulwark") {
          // I40: the Bulwark (enforcer). Straight armored cruise (vx=vy=0, the
          // drone-entry idiom) + one SLOW HEAVY led bolt per tele: fireCd counts
          // down, the e.tele s emissive tele (o.bw.tele) must elapse, then the
          // bolt flies (the I26 artillery heavy-bolt idiom: per-bolt speed + r).
          const e = c.bulwark, bw = o.bw;
          o.vx = 0;
          o.vy = 0;
          o.fireCd -= dt;
          const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
          const dist = Math.hypot(dx, dy, dz);
          if (bw.tele > 0) {
            bw.tele -= dt;
            if (bw.tele <= 0 && this.bullets.length < c.bullet.max) {
              const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / (dist || 1);
              const closing = e.boltSpeed - radial;
              const t = dist / (closing > 4 ? closing : e.boltSpeed);
              const tx = ship.x + ship.vx * t - o.x;
              const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
              const tz = ship.z + ship.vz * t - o.z;
              const d2 = Math.hypot(tx, ty, tz) || 1;
              const sp = e.boltSpeed / d2;
              this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life, r: e.boltRadius });
            }
          } else if (o.fireCd <= 0 && dz > 4 && dz < e.range && dist < e.range && this.bullets.length < c.bullet.max) {
            o.fireCd = e.fireEvery;
            bw.tele = e.tele;
          }
        } else if (o.type === "hunter") {
          // I41: the Hunter (recon stalker). st0 APPROACH: straight approach
          // (vz from spawn). st1 ORBIT: z-hold at the anchor z + radial
          // band-ctrl (carrier-link idiom) + fixed CCW tangential orbit;
          // dash check every frame: the anchor must sit dashMin..dashGap u
          // ahead of the ship AND the ship bearing (from the anchor) must be
          // within dashWindow of the hunter bearing (from the anchor).
          // st2 TELEGRAPH: a full stop (the readable pause). st3 DASH: a
          // committed single-iteration linear lead at dashSpeed. st4 RECOVER:
          // slow drift, re-arm. st5 FIZZLE: inert (spent / ship passed).
          // No bullets - the threat is the dash ram (the I14 enemy-ship ram).
          // Deterministic: NO RNG in step.
          const e = c.hunter, hu = o.hu;
          const gap = hu.az - ship.z;
          if (hu.st === 0) {
            o.vx = 0;
            o.vy = 0;
            if (o.z <= hu.az + e.enterGap) { hu.st = 1; hu.t = 0; }
          } else if (hu.st === 1) {
            o.vz = Math.max(-10, Math.min(10, (hu.az - o.z) * 1.5)); // z-hold (no snap)
            const rx = o.x - hu.ax, ry = o.y - hu.ay;
            const d = Math.hypot(rx, ry);
            const ux = d > 1e-6 ? rx / d : 1, uy = d > 1e-6 ? ry / d : 0; // degenerate (on axis): deterministic +x radial
            if (d < e.orbitR * 0.6) { o.vx = ux * e.bandCap; o.vy = uy * e.bandCap; }            // too close: push out
            else if (d > e.orbitR * 1.4) { o.vx = -ux * e.bandCap; o.vy = -uy * e.bandCap; }    // too far: pull in
            else { o.vx = -uy * e.orbitSpeed; o.vy = ux * e.orbitSpeed; }                       // band: tangential, fixed CCW
            if (gap < e.dashMin) { hu.st = 5; hu.t = 0; } // the ship passed the anchor (monotonic - can never dash again)
            else if (gap <= e.dashGap) {
              const sdx = ship.x - hu.ax, sdy = ship.y - hu.ay;
              const phiS = (sdx * sdx + sdy * sdy) < 1e-3 ? -Math.PI / 2 : Math.atan2(sdy, sdx); // ship on the anchor axis: deterministic
              const phiH = (d * d) < 1e-3 ? -Math.PI / 2 : Math.atan2(ry, rx);                     // hunter on the anchor axis: deterministic
              let dd = phiS - phiH;
              dd = ((dd + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // wrap to [-pi, pi]
              if (Math.abs(dd) <= e.dashWindow) { hu.st = 2; hu.t = e.telegraph; }
            }
          } else if (hu.st === 2) {
            o.vx = 0; o.vy = 0; o.vz = 0; // the full stop
            hu.t -= dt;
            if (hu.t <= 0) {
              // single-iteration linear lead (the drone-fire/bulwark-bolt form) at dashSpeed
              const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
              const dist = Math.hypot(dx, dy, dz) || 1;
              const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / dist;
              const closing = e.dashSpeed - radial;
              const t = dist / (closing > 4 ? closing : e.dashSpeed);
              const tx = ship.x + ship.vx * t - o.x;
              const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
              const tz = ship.z + ship.vz * t - o.z;
              const d2 = Math.hypot(tx, ty, tz) || 1;
              const sp = e.dashSpeed / d2;
              o.vx = tx * sp; o.vy = ty * sp; o.vz = tz * sp;
              hu.t = e.dashDur;
              hu.charges--;
              hu.st = 3;
            }
          } else if (hu.st === 3) {
            hu.t -= dt; // velocity fixed (the committed lead line)
            if (hu.t <= 0) { hu.st = 4; hu.t = e.recover; }
          } else if (hu.st === 4) {
            o.vx = 0; o.vy = 0; o.vz = -6; // slow drift, keeps closing
            hu.t -= dt;
            if (hu.t <= 0) {
              if (hu.charges <= 0 || gap < e.dashMin) { hu.st = 5; hu.t = 0; }
              else hu.st = 1;
            }
          }
        } else if (o.type === "sentry") {
          // I42: the Sentry (deliberate squad shooter). st0 APPROACH (straight, closing)
          // -> st1 HOLD (lateral orbit strafe + z standoff-band hold) -> st2 CHARGE (plant
          // feet: vx=vy=0, hold range, barrel locked - the RM-safe cue) -> st3 BURST (3
          // slow-wide bolts, middle dead-aimed, burstGap cadence) -> st4 COOLDOWN (orbit +
          // range-hold). Loop st1..st4 up to maxBursts bursts then exit (fly behind; field
          // culls). maxAge self-destruct. Deterministic: NO RNG in step.
          const e42 = c.sentry, s42 = o.sn;
          s42.age += dt;
          const gap42 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center42 = (e42.hold.min + e42.hold.max) / 2;
          const pull42 = Math.max(-e42.holdCap, Math.min(e42.holdCap, (gap42 - center42) * e42.holdGain));
          const cap42 = e42.strafeOmega * e42.strafeR; // tangential strafe cap (u/s)
          const orbX42 = ship.x + Math.cos(s42.ang) * e42.strafeR;
          const orbY42 = ship.y + Math.sin(s42.ang) * e42.strafeR * 0.6;
          const doOrbit42 = (mul) => { s42.ang += s42.strafeDir * e42.strafeOmega * mul * dt; const cp42 = cap42 * mul; o.vx = Math.max(-cp42, Math.min(cp42, (orbX42 - o.x) * 3.0)); o.vy = Math.max(-cp42, Math.min(cp42, (orbY42 - o.y) * 3.0)); };
          if (s42.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s42.st === 0) { o.vx = 0; o.vy = 0; if (gap42 <= e42.hold.max) { s42.st = 1; s42.t = 0; s42.held = true; } }
          else if (s42.st === 1) { o.vz = ship.vz - pull42; doOrbit42(1.0); s42.t += dt; if (s42.t >= e42.holdT) { s42.st = 2; s42.t = e42.tele; } }
          else if (s42.st === 2) { o.vz = ship.vz - pull42; o.vx = 0; o.vy = 0; s42.t -= dt; if (s42.t <= 0) { s42.st = 3; s42.t = 0; s42.burst = e42.burst; s42.gapT = 0; s42.firedBolts = 0; } }
          else if (s42.st === 3) {
            o.vz = ship.vz - pull42; o.vx = 0; o.vy = 0;
            if (s42.burst > 0 && s42.gapT <= 0) {
              s42.burst--; s42.gapT = e42.burstGap; s42.firedBolts++;
              if (this.bullets.length < c.bullet.max) {
                const i42 = s42.firedBolts; const mid42 = (e42.burst - 1) / 2; const off42 = (i42 - 1 - mid42) * e42.boltSpread;
                const dx42 = ship.x - o.x, dy42 = ship.y - o.y, dz42 = ship.z - o.z;
                const dist42 = Math.hypot(dx42, dy42, dz42) || 1;
                const radial42 = (ship.vx * dx42 + ship.vy * dy42 + ship.vz * dz42) / dist42;
                const closing42 = e42.boltSpeed - radial42;
                const t42 = dist42 / (closing42 > 4 ? closing42 : e42.boltSpeed);
                const bx42 = ship.x + ship.vx * t42 - o.x, by42 = 0 - o.y, bz42 = ship.z + ship.vz * t42 - o.z; // I124 P4: deck-bound bolt
                const L42 = Math.hypot(bx42, by42, bz42) || 1; const ux42 = bx42 / L42, uy42 = by42 / L42; const uz42 = bz42 / L42;
                const co42 = Math.cos(off42), so42 = Math.sin(off42); const rx42 = ux42 * co42 - uy42 * so42; const ry42 = ux42 * so42 + uy42 * co42;
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: rx42 * e42.boltSpeed, vy: ry42 * e42.boltSpeed, vz: uz42 * e42.boltSpeed, life: c.bullet.life, r: e42.boltRadius });
              }
            } else s42.gapT -= dt;
            if (s42.burst <= 0) { s42.bursts++; if (s42.bursts >= e42.maxBursts) s42.exit = true; else { s42.st = 4; s42.t = e42.fire; } }
          } else if (s42.st === 4) { o.vz = ship.vz - pull42; doOrbit42(1.0); s42.t -= dt; if (s42.t <= 0) { s42.st = 1; s42.t = 0; } }
          if (!s42.exit && s42.age >= e42.maxAge) s42.exit = true;
        } else if (o.type === "gunship") {
          // I43: the Gunship (slow heavy LOB bomber). st0 APPROACH (straight, inherited vz,
          // closing) -> st1 CRUISE (z-band proportional hold + gentle lateral weave, NO orbit)
          // -> st2 ARM (planted: vx=vy=0, band hold - the RM-safe tele cue) -> st3 FIRE (ONE
          // slow fat lead-aimed bolt at exactly boltSpeed) -> st4 COOLDOWN (weave + band hold).
          // Loop st1..st4 up to maxBursts bolts then exit (fly behind; field culls). maxAge
          // self-destruct. Deterministic: NO RNG in step.
          const e43 = c.gunship, s43 = o.gs;
          s43.age += dt;
          const gap43 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center43 = (e43.hold.min + e43.hold.max) / 2;
          const pull43 = Math.max(-e43.holdCap, Math.min(e43.holdCap, (gap43 - center43) * e43.holdGain));
          const wX43 = s43.x0 + Math.sin(s43.phase + s43.age * e43.weaveOmega) * e43.weaveAmp;
          const wY43 = s43.y0 + Math.cos(s43.phase + s43.age * e43.weaveOmega * 0.8) * e43.weaveAmp * 0.6;
          const doWeave43 = () => { const cap43 = e43.weaveAmp * e43.weaveOmega + 2.0; o.vx = Math.max(-cap43, Math.min(cap43, (wX43 - o.x) * 3.0)); o.vy = Math.max(-cap43, Math.min(cap43, (wY43 - o.y) * 3.0)); };
          if (s43.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s43.st === 0) { o.vx = 0; o.vy = 0; if (gap43 <= e43.hold.max) { s43.st = 1; s43.t = 0; } }
          else if (s43.st === 1) { o.vz = ship.vz - pull43; doWeave43(); s43.t += dt; if (s43.t >= e43.holdT) { s43.st = 2; s43.t = e43.tele; s43.bolt = 1; } }
          else if (s43.st === 2) { o.vz = ship.vz - pull43; o.vx = 0; o.vy = 0; s43.t -= dt; if (s43.t <= 0) { s43.st = 3; s43.t = e43.recoil; } }
          else if (s43.st === 3) {
            o.vz = ship.vz - pull43; o.vx = 0; o.vy = 0;
            if (s43.bolt > 0) {
              s43.bolt = 0;
              if (this.bullets.length < c.bullet.max) {
                const dx43 = ship.x - o.x, dy43 = ship.y - o.y, dz43 = ship.z - o.z;
                const dist43 = Math.hypot(dx43, dy43, dz43) || 1;
                const radial43 = (ship.vx * dx43 + ship.vy * dy43 + ship.vz * dz43) / dist43;
                const closing43 = e43.boltSpeed - radial43;
                const t43 = dist43 / (closing43 > 4 ? closing43 : e43.boltSpeed);
                const bx43 = ship.x + ship.vx * t43 - o.x, by43 = 0 - o.y, bz43 = ship.z + ship.vz * t43 - o.z; // I124 P4: deck-bound bolt
                const L43 = Math.hypot(bx43, by43, bz43) || 1;
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: (bx43 / L43) * e43.boltSpeed, vy: (by43 / L43) * e43.boltSpeed, vz: (bz43 / L43) * e43.boltSpeed, life: c.bullet.life, r: e43.boltRadius });
              }
            }
            s43.t -= dt;
            if (s43.t <= 0) { s43.bursts++; if (s43.bursts >= e43.maxBursts) s43.exit = true; else { s43.st = 4; s43.t = e43.fire; } }
          } else if (s43.st === 4) { o.vz = ship.vz - pull43; doWeave43(); s43.t -= dt; if (s43.t <= 0) { s43.st = 1; s43.t = 0; } }
          if (!s43.exit && s43.age >= e43.maxAge) s43.exit = true;
        } else if (o.type === "hauler") {
          // I44: the Hauler (slow armored ore truck). st0 APPROACH (straight, inherited
          // vz, closing) -> st1 PLOD (z-band proportional hold + a slow closed-form lateral
          // plod around the spawn anchor, NO orbit) -> st2 ARM (planted: vx=vy=0, band hold -
          // the sponson-bay tele cue) -> st3 UNLOAD (ONE UNAIMED cargo bolt straight down the
          // corridor at exactly cargoSpeed, the only non-aimed projectile in the fleet). Loop
          // st1..st3 up to maxDrops drops then exit (fly behind; field culls). maxAge
          // self-destruct. Deterministic: NO RNG in step.
          const e44 = c.hauler, s44 = o.hl;
          s44.age += dt;
          const gap44 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center44 = (e44.hold.min + e44.hold.max) / 2;
          const pull44 = Math.max(-e44.holdCap, Math.min(e44.holdCap, (gap44 - center44) * e44.holdGain));
          const pX44 = s44.x0 + Math.sin(s44.phase + s44.age * e44.plodOmega) * e44.plodAmp;
          const pY44 = s44.y0 + Math.cos(s44.phase + s44.age * e44.plodOmega * 0.8) * e44.plodAmp * 0.6;
          const doPlod44 = () => { const cap44 = e44.plodAmp * e44.plodOmega + 2.0; o.vx = Math.max(-cap44, Math.min(cap44, (pX44 - o.x) * 3.0)); o.vy = Math.max(-cap44, Math.min(cap44, (pY44 - o.y) * 3.0)); };
          if (s44.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s44.st === 0) { o.vx = 0; o.vy = 0; if (gap44 <= e44.hold.max) { s44.st = 1; s44.t = e44.plodT; } }
          else if (s44.st === 1) { o.vz = ship.vz - pull44; doPlod44(); s44.t -= dt; if (s44.t <= e44.tele) { s44.st = 2; s44.t = e44.tele; s44.drop = 1; } }
          else if (s44.st === 2) { o.vz = ship.vz - pull44; o.vx = 0; o.vy = 0; s44.t -= dt; if (s44.t <= 0) { s44.st = 3; s44.t = e44.recoil; } }
          else if (s44.st === 3) {
            o.vz = ship.vz - pull44; o.vx = 0; o.vy = 0;
            if (s44.drop > 0) {
              s44.drop = 0;
              if (this.bullets.length < c.bullet.max) {
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: -e44.cargoSpeed, life: c.bullet.life, r: e44.cargoRadius });
              }
            }
            s44.t -= dt;
            if (s44.t <= 0) { s44.drops++; if (s44.drops >= e44.maxDrops) s44.exit = true; else { s44.st = 1; s44.t = e44.unloadEvery; } }
          }
          if (!s44.exit && s44.age >= e44.maxAge) s44.exit = true;
        } else if (o.type === "wasp") {
          // I45: the Wasp (popcorn swarm darter). st0 APPROACH (straight, inherited
          // vz, closing) -> st1 CORKSCREW (tight fast spiral around the ship's
          // CURRENT x/y at R 3.5, z standoff-band hold, nose-glow tele in the last
          // 0.3 s) -> st2 DASH (ONE committed lead-aimed dash at dashSpeed, NO
          // bullets - the ram is the threat via the I14 enemy-ship ram) -> st3 EXIT
          // (one lunge each, no re-engage; fly behind, field culls). maxAge
          // self-destruct. Deterministic: NO RNG in step.
          const e45 = c.wasp, s45 = o.wp;
          s45.age += dt;
          const gap45 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          if (s45.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s45.st === 0) { o.vx = 0; o.vy = 0; if (gap45 <= e45.corkscrewEnter) { s45.st = 1; s45.t = e45.corkscrewT; s45.ang = Math.atan2(o.y - ship.y, o.x - ship.x); } }
          else if (s45.st === 1) {
            const pull45 = Math.max(-e45.corkscrewHoldCap, Math.min(e45.corkscrewHoldCap, (gap45 - e45.corkscrewZ) * e45.corkscrewHoldGain));
            o.vz = ship.vz - pull45;
            s45.ang += s45.dir * e45.corkscrewOmega * dt;
            const cx45 = ship.x + Math.cos(s45.ang) * e45.corkscrewR;
            const cy45 = ship.y + Math.sin(s45.ang) * e45.corkscrewR * 0.6;
            o.vx = Math.max(-e45.corkscrewSpeed, Math.min(e45.corkscrewSpeed, (cx45 - o.x) * 3.0));
            o.vy = Math.max(-e45.corkscrewSpeed, Math.min(e45.corkscrewSpeed, (cy45 - o.y) * 3.0));
            s45.t -= dt;
            if (s45.t <= 0) {
              // single-iteration linear lead (the drone-fire/bulwark-bolt form) at dashSpeed
              const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
              const dist = Math.hypot(dx, dy, dz) || 1;
              const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / dist;
              const closing = e45.dashSpeed - radial;
              const t = dist / (closing > 4 ? closing : e45.dashSpeed);
              const tx = ship.x + ship.vx * t - o.x;
              const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
              const tz = ship.z + ship.vz * t - o.z;
              const d2 = Math.hypot(tx, ty, tz) || 1;
              const sp = e45.dashSpeed / d2;
              o.vx = tx * sp; o.vy = ty * sp; o.vz = tz * sp;
              s45.st = 2;
              s45.t = e45.dashDur;
            }
          }
          else if (s45.st === 2) { s45.t -= dt; if (s45.t <= 0) { s45.st = 3; s45.exit = true; } } // velocity fixed (the committed lead line)
          if (!s45.exit && s45.age >= e45.maxAge) s45.exit = true;
        } else if (o.type === "beacon") {
          // I46: the Beacon (the signal island). st0 APPROACH (straight, inherited
          // vz, closing) -> st1 STATION (z-band proportional hold: the island
          // holds its ground in the hold band ahead of the ship, planted -
          // vx=vy=0) -> st2 CHARGE (still planted; the lamp brightens over
          // chargeTime - the RM-safe tele cue, o.bc.charge ramps 0->1) -> at
          // charge end: rim-spawn escortCount escort drones AHEAD of the ship
          // (the legacy 'release'; the beacon NEVER hard-blocks), releases++,
          // back to STATION - after releaseCap releases it is SPENT (fly
          // behind; field culls). maxAge self-destruct. Deterministic: NO RNG
          // in step except the release's own o.rng draws (segment-seeded at
          // spawn, so a given beacon releases identically every time).
          const e46 = c.beacon, s46 = o.bc;
          s46.age += dt;
          const gap46 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center46 = (e46.hold.min + e46.hold.max) / 2;
          const pull46 = Math.max(-e46.holdCap, Math.min(e46.holdCap, (gap46 - center46) * e46.holdGain));
          if (s46.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s46.st === 0) { o.vx = 0; o.vy = 0; if (gap46 <= e46.hold.max) { s46.st = 1; s46.t = e46.idleTime; } }
          else if (s46.st === 1) { o.vz = ship.vz - pull46; o.vx = 0; o.vy = 0; s46.t -= dt; if (s46.t <= 0) { s46.st = 2; s46.t = e46.chargeTime; s46.charge = 0; } }
          else if (s46.st === 2) {
            o.vz = ship.vz - pull46; o.vx = 0; o.vy = 0;
            s46.charge = Math.max(0, Math.min(1, 1 - s46.t / e46.chargeTime)); // lamp ramp (render reads o.bc.charge)
            s46.t -= dt;
            if (s46.t <= 0) {
              this.spawnBeaconEscorts(o, ship, field); // the release (rim-spawned escorts)
              s46.releases++;
              if (s46.releases >= e46.releaseCap) s46.exit = true; // spent
              else { s46.st = 1; s46.t = e46.idleTime; }
            }
          }
          if (!s46.exit && s46.age >= e46.maxAge) s46.exit = true;
        } else if (o.type === "sweeper") {
          // I47: the Sweeper (the arc triangle - the moving curtain). st0 APPROACH
          // (straight, inherited vz, closing) -> on gap <= hold.max: LOCK hoverA
          // = bearing (ship -> sweeper) and st1 STATION (keep the ring point
          // ship + (cos h, sin h * 0.6) * hoverDist with lateral cap hoverSpeed + 2
          // + z-band proportional hold; the materialize beat, no fire) -> st2
          // SWEEP (facing = bearing(sweeper -> ship) - sweepDir * arcSpan / 2,
          // slews at sweepSpeed; a FAN of fanBolts every cadence spread over
          // fanSubArc centered on the CURRENT facing - bolts fly LATERALLY
          // (cos f, sin f, 0) * boltSpeed, NO aim/lead: the ship flies INTO the
          // wall) -> st3 REAIM (reaimDur, keep ring, no fire, re-acquire) -> st2
          // again; maxAge self-destruct (fly behind; field culls). Deterministic:
          // NO RNG in step (sweepDir + cadencePhase are segment-seeded at spawn).
          const e47 = c.sweeper, s47 = o.sw;
          s47.age += dt;
          const gap47 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center47 = (e47.hold.min + e47.hold.max) / 2;
          const pull47 = Math.max(-e47.holdCap, Math.min(e47.holdCap, (gap47 - center47) * e47.holdGain));
          const tx47 = ship.x + Math.cos(s47.hoverA) * e47.hoverDist;
          const ty47 = ship.y + Math.sin(s47.hoverA) * e47.hoverDist * 0.6;
          const latCap47 = e47.hoverSpeed + 2;
          const keepRing47 = () => {
            o.vx = Math.max(-latCap47, Math.min(latCap47, (tx47 - o.x) * 3.0));
            o.vy = Math.max(-latCap47, Math.min(latCap47, (ty47 - o.y) * 3.0));
            o.vz = ship.vz - pull47;
          };
          if (s47.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s47.st === 0) { o.vx = 0; o.vy = 0; if (gap47 <= e47.hold.max) { s47.hoverA = Math.atan2(o.y - ship.y, o.x - ship.x); s47.st = 1; s47.t = e47.stationT; } }
          else if (s47.st === 1 || s47.st === 3) {
            keepRing47();
            s47.t -= dt;
            if (s47.t <= 0) {
              s47.st = 2; s47.t = e47.arcSpan / e47.sweepSpeed; // the sweep pass
              s47.facing = Math.atan2(ship.y - o.y, ship.x - o.x) - s47.sweepDir * e47.arcSpan / 2;
              s47.nextFan = Math.min(s47.nextFan, 0.15); // the first fan lands early in the pass
            }
          }
          else if (s47.st === 2) {
            keepRing47();
            s47.facing += s47.sweepDir * e47.sweepSpeed * dt;
            s47.t -= dt;
            s47.nextFan -= dt;
            if (s47.nextFan <= 0) {
              s47.nextFan += e47.cadence;
              s47.fans++;
              for (let f = 0; f < e47.fanBolts; f++) {
                if (this.bullets.length >= c.bullet.max) break; // hardCap-guarded
                const ang = s47.facing - e47.fanSubArc / 2 + (f / (e47.fanBolts - 1)) * e47.fanSubArc;
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: Math.cos(ang) * e47.boltSpeed, vy: Math.sin(ang) * e47.boltSpeed, vz: 0, life: e47.boltLife, r: e47.boltRadius });
              }
            }
            if (s47.t <= 0) { s47.st = 3; s47.t = e47.reaimDur; }
          }
          if (!s47.exit && s47.age >= e47.maxAge) s47.exit = true;
        } else if (o.type === "aegis") { // I48: shield-escort FSM (st0 ORBIT / st1 STUN / st2 FLEE) - NO RNG in step
          const a48 = o.ae, e48 = c.aegis;
          a48.age += dt;
          a48.negFlash = Math.max(0, a48.negFlash - 3 * dt);
          let esc = null;
          if (a48.st === 0) {
            for (const it of field.items) if (!it.dead && it.kind === "enemy" && it.id === a48.escortId) { esc = it; break; }
            if (!esc) { // escort gone -> flee
              a48.st = 2; a48.t = 0;
              let fx = o.x - a48.lastEscX, fy = o.y - a48.lastEscY;
              const fl = Math.hypot(fx, fy) || 1;
              a48.fvx = (fx / fl) * e48.fleeSpeed; a48.fvy = (fy / fl) * e48.fleeSpeed; a48.fvz = -(e48.fleeSpeed + 6);
            } else {
              a48.orbitA += a48.orbitDir * (e48.orbitSpeed / a48.orbitR) * dt;
              o.x = esc.x + Math.cos(a48.orbitA) * a48.orbitR;
              o.y = esc.y + Math.sin(a48.orbitA) * a48.orbitR;
              o.z = esc.z;
              o.vx = -Math.sin(a48.orbitA) * a48.orbitDir * e48.orbitSpeed;
              o.vy = Math.cos(a48.orbitA) * a48.orbitDir * e48.orbitSpeed;
              o.vz = esc.vz || 0;
              a48.lastEscX = esc.x; a48.lastEscY = esc.y; a48.lastEscZ = esc.z;
              const want = Math.atan2(esc.y - o.y, esc.x - o.x); // shield faces THROUGH the escort
              let dw = want - a48.facing;
              while (dw > Math.PI) dw -= 2 * Math.PI;
              while (dw < -Math.PI) dw += 2 * Math.PI;
              a48.facing += Math.max(-e48.yawRate * dt, Math.min(e48.yawRate * dt, dw));
              a48.fx = Math.cos(a48.facing); a48.fy = Math.sin(a48.facing);
            }
          } else if (a48.st === 1) {
            o.vx = 0; o.vy = 0; o.vz = 0; // frozen (the field integrates zero velocity)
            a48.t -= dt;
            if (a48.t <= 0) { a48.st = 0; a48.negations = 0; }
          } else {
            o.x += a48.fvx * dt; o.y += a48.fvy * dt; o.z += a48.fvz * dt;
            o.vx = a48.fvx; o.vy = a48.fvy; o.vz = a48.fvz;
            a48.t += dt;
            if (a48.t >= e48.fleeDur) o.dead = true;
          }
          if (!o.dead && a48.age >= e48.maxAge) o.dead = true;
        } else if (o.type === "batter") { // I49: artillery-kiter FSM (st0 APPROACH -> st1 KIT) - NO RNG in step
          const e49 = c.batter, s49 = o.bt;
          s49.age += dt;
          const gap49 = o.z - ship.z; // ahead distance (positive = ahead of the ship)
          const center49 = (e49.hold.min + e49.hold.max) / 2;
          const pull49 = Math.max(-e49.holdCap, Math.min(e49.holdCap, (gap49 - center49) * e49.holdGain));
          if (s49.exit) { o.vx = 0; o.vy = 0; o.vz = -(o.spd + 6); } // fly away behind; field culls
          else if (s49.st === 0) { // APPROACH: straight, inherited vz, no fire
            o.vx = 0; o.vy = 0;
            if (gap49 <= e49.hold.max) { s49.st = 1; s49.ang = Math.atan2(o.y - ship.y, o.x - ship.x); s49.fireT = e49.boltEvery; }
          } else { // KIT: strafe ring + z standoff + sustained fire
            s49.ang += s49.dir * e49.strafeOmega * dt;
            const r49 = Math.hypot(o.x - ship.x, o.y - ship.y);
            if (r49 < e49.backoffAt) s49.ring = Math.min(e49.band.max, s49.ring + e49.backoffSpeed * dt); // ship closed in: kite out
            else if (r49 > e49.reapproachBeyond) s49.ring = Math.max(e49.band.min, s49.ring - 6 * dt); // ship fell away: re-approach
            else if (s49.ring > s49.homeR) s49.ring = Math.max(s49.homeR, s49.ring - e49.homePullCap * dt);
            else if (s49.ring < s49.homeR) s49.ring = Math.min(s49.homeR, s49.ring + e49.homePullCap * dt);
            s49.ring = Math.max(e49.band.min, Math.min(e49.band.max, s49.ring));
            const kx49 = ship.x + Math.cos(s49.ang) * s49.ring;
            const ky49 = ship.y + Math.sin(s49.ang) * s49.ring * 0.6;
            o.vx = Math.max(-e49.strafeSpeed, Math.min(e49.strafeSpeed, (kx49 - o.x) * 3.0));
            o.vy = Math.max(-e49.strafeSpeed, Math.min(e49.strafeSpeed, (ky49 - o.y) * 3.0));
            o.vz = ship.vz - pull49;
            s49.fireT -= dt;
            s49.charged = s49.fireT <= e49.chargeTime;
            if (s49.fireT <= 0) {
              s49.fireT += e49.boltEvery; s49.charged = false;
              if (this.bullets.length < c.bullet.max) {
                const dx49 = ship.x - o.x, dy49 = ship.y - o.y, dz49 = ship.z - o.z;
                const dist49 = Math.hypot(dx49, dy49, dz49) || 1;
                const radial49 = (ship.vx * dx49 + ship.vy * dy49 + ship.vz * dz49) / dist49;
                const closing49 = e49.boltSpeed - radial49;
                const t49 = dist49 / (closing49 > 4 ? closing49 : e49.boltSpeed);
                const bx49 = ship.x + ship.vx * t49 - o.x, by49 = 0 - o.y, bz49 = ship.z + ship.vz * t49 - o.z; // I124 P4: deck-bound bolt
                const L49 = Math.hypot(bx49, by49, bz49) || 1;
                this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: (bx49 / L49) * e49.boltSpeed, vy: (by49 / L49) * e49.boltSpeed, vz: (bz49 / L49) * e49.boltSpeed, life: c.bullet.life, r: e49.boltRadius });
              }
            }
            const want49 = Math.atan2(ship.y - o.y, ship.x - o.x); // face the ship
            let dw49 = want49 - s49.facing;
            while (dw49 > Math.PI) dw49 -= 2 * Math.PI;
            while (dw49 < -Math.PI) dw49 += 2 * Math.PI;
            s49.facing += Math.max(-e49.yawRate * dt, Math.min(e49.yawRate * dt, dw49));
            s49.fx = Math.cos(s49.facing); s49.fy = Math.sin(s49.facing);
          }
          if (!s49.exit && s49.age >= e49.maxAge) s49.exit = true;
        } else {
          o.vx = 0;
          o.vy = 0;
          o.fireCd -= dt;
          const dx = ship.x - o.x, dy = ship.y - o.y, dz = ship.z - o.z;
          const dist = Math.hypot(dx, dy, dz);
          if (o.fireCd <= 0 && dz > 4 && dz < c[o.type].range && dist < c[o.type].range && this.bullets.length < c.bullet.max) { // I24: type-specific range/fireEvery (drone/stinger/splitter share the branch)
            o.fireCd = c[o.type].fireEvery; // I24: type-specific cadence (drone 2.0 / stinger 2.0 / splitter 2.4)
            // single-iteration linear lead: aim at where the ship will be.
            // I14: radial-aware closing time - the ship recedes (or approaches)
            // along the line of sight, so flight time = dist / (bulletSpeed -
            // radial) not dist / bulletSpeed. The old form aimed 16 u short on
            // a 56 u receding target (measured: second shots expired 3-5 u off);
            // the guard handles a ship outrunning the bullet (boost + lateral).
            const radial = (ship.vx * dx + ship.vy * dy + ship.vz * dz) / (dist || 1);
            const closing = c.bullet.speed - radial;
            const t = dist / (closing > 4 ? closing : c.bullet.speed);
            const tx = ship.x + ship.vx * t - o.x;
            const ty = 0 - o.y; // I124 P4: deck-bound bolt (enemy on deck => ~0)
            const tz = ship.z + ship.vz * t - o.z;
            const d2 = Math.hypot(tx, ty, tz) || 1;
            const sp = c.bullet.speed / d2;
            this.bullets.push({ x: o.x, y: o.y, z: o.z, vx: tx * sp, vy: ty * sp, vz: tz * sp, life: c.bullet.life });
          }
        }
      }
    }
    for (const o of field.items) if (o.kind === "enemy" && !o.dead && o.type !== "aegis" && o.type !== "hunter") o.y = o.y < -0.26 ? -0.26 : (o.y > 0.26 ? 0.26 : o.y); // I124 P1: flatten enemy positions to the deck (position orbits write y this frame; the field.step clamp alone would lag one frame; aegis EXCLUDED - its orbit ring is behavior-driven around the deck-anchored escort, I48 geometry depends on the ring; hunter EXCLUDED - I41 FSM vertical ring around deck-anchored hu.ay=0, scoped deviation from non-negotiable #3: anchor stays decked, only the test-pinned orbit/dash is exempt)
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
      const gband = ship.graze && ship.graze.band ? ship.graze.band : 0; // I118: graze band (passed on the ship param; <= 0 disables)
      for (let i = b.length - 1; i >= 0; i--) {
        const bl = b[i];
        const rs = ship.radius + (bl.r !== undefined ? bl.r : c.bullet.radius); // I26: per-bolt radius (heavy artillery bolts); unset r = the drone bolt (byte-identical)
        const dx = bl.x - ship.x, dy = bl.y - ship.y, dz = bl.z - ship.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= rs * rs) {
          b.splice(i, 1);
          ev.hits++;
          if (bl.r !== undefined) ev.heavy = true; // I118: heavy artillery hit (per-bolt radius set)
          this.hp--;
          if (this.hp <= 0) { this.hp = 0; this.over = true; ev.over = true; }
          break;
        }
        if (gband > 0 && !bl.grazed && classifyGraze(d2, rs, gband) === "graze") { // I118: graze (once per bolt; bolt keeps flying, never consumed)
          bl.grazed = true;
          ev.grazes++;
          if (ev.grazePts.length < 4) ev.grazePts.push({ x: bl.x, y: bl.y, z: bl.z });
        }
      }
    }
    return ev;
  }
}