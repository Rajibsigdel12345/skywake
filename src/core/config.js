// Void Runner Flight - central config. One file, commented, data-driven
// (convention carried from E:\Game). Phase 2: forward-flight + the
// deterministic segmented world. NO arena values (audit phase0-audit.md 7.2).
export const CONFIG = Object.freeze({
  // doc 2.3 movement tuning list
  flight: {
    forwardSpeed: 14,   // world units / s along +Z (doc 2.1: automatic, continuous)
    boost: {
      mult: 1.6,        // forward speed multiplier while boosting
      duration: 1.6,    // s of boost
      cooldown: 4.0,    // s until boost is available again
    },
    lateral: { accel: 42, maxSpeed: 22, damping: 3.2 },
    vertical: { accel: 42, maxSpeed: 20, damping: 3.2, enabled: false }, // I129: single-lane flight - vertical axis disabled (ship stays on the combat deck); flip enabled to true to recover the old 2D vertical flight
    bounds: {
      halfW: 14,        // flight volume half-width (doc 2.2)
      halfH: 9,         // flight volume half-height (deck ceiling; I124: deck at y=0 is the floor)
      yFloor: 0,       // I124: altitude lane floor = the combat deck (asymmetric bounds)
      yFloorRamp: 2,   // I124: soft ramp band (u) above the deck floor
      soft: 120,        // soft boundary force (must exceed lateral.accel)
      ramp: 0.8,        // force ramps 0->1 between 80% and 100% of the half extent
    },
    bank: { maxDeg: 34, response: 6.0 }, // visual bank from lateral velocity (doc 2.1)
  },
  // doc 3 camera tuning list
  camera: {
    followDist: 13.5,  // I81: closer (C1 sweep winner: true third-person presence, ship fills the lower third)
    height: 7.6,         // I147 P4: lower chase height (8.5 -> 7.6; probe147c: ship lower-third 0.7074, deck ahead in frame)
    lookAhead: 12,      // I81: tighter look-ahead with the closer rig (doc 3.2: threats visible early)
    smoothing: 7.0,     // damper lambda (frame-rate independent exponential)
    xSmoothing: 9.0,    // I139 P1: dedicated lateral (x/lookX) lambda; tighter than smoothing -> ship stays centred on strafes, still damped (not 1:1)
    yFollow: 1.0,       // I124: full altitude follow -> ship fixed in frame, deck reads below when climbing (I83 0.32 superseded)
    yLookFollow: 1.0,   // I76: look target follows ship altitude at this rate (1.0 = ship framing invariant at every altitude)
    chaseBank: 0.35,    // I76: chase camera roll = this fraction of ship bank (third-person presence; 0 = flat)
    cloudDeck: { y: 14, size: 400, opacity: 0.16 }, // I78: readable cloud floor/ceiling (height-reference sheets at y = +/-14)
    aimUp: 1.1,         // I147 P4: look-target offset (1.8 -> 1.1; probe147c: ship-ship->rock gap -18.1 px, rock stays above ship)
    bankResponse: 0.22, // camera shift per radian of bank (doc 3.3 subtle response)
    fov: 66,      // I81: C1 sweep winner (was 68)
fovBoost: 80, // I70: chase FOV while boost is active (wide-angle rush); fovBoost = fov makes the punch a no-op
    pull: { accel: 1.4, reveal: 3.2, rise: 0.4, rate: 5.0 }, // I140 G4b: pullback world-units for acceleration (boost/overdrive) and boss reveal; rise = height gain per pull unit; rate = damp lambda
    bossCine: { revealT: 2.6, kick: 0.5, flash: 0.35, stopPhase: { t: 0.10, scale: 0.45 }, stopDeath: { t: 0.16, scale: 0.30 } }, // I140 G4b: reveal duration + phase-change/destruction hit-stop (world-dt scale) + kick/flash
    // I38: cockpit (first-person) view - RIGID ship-attached camera (cameraRig.js);
    // offsets are in the fitted ship frame (nose +z, x-span = SHIP_SPAN 3.6).
    cockpit: {
      height: 0.55,  // above ship center, inside the hull near the cockpit glass
      z: 0.2,        // slightly forward of center
      lookAhead: 16, // long focus: stable FPV aim picture
      fov: 62,       // I74: widened from 58 - more cockpit presence (still narrower than chase 68)
      fovBoost: 68,  // I127: damped boost FOV punch in cockpit (mirrors the chase I70 damping; gentler +6 vs chase +12)
      sway: { x: 0.015, y: 0.020 }, // I77 P1: idle engine sway amplitudes (camera-local, cockpit only; 0 = off)
    },
  },
  // I66 P1: bounded-cone pointer aim (aimCone.js) - a gun sight, not a free pointer
  aim: {
    maxYaw: 0.5,     // rad of nose yaw at full mouse width
    maxPitch: 0.40,  // rad of nose pitch at full mouse height - I74: widened from 0.34 (22.9 deg vertical reach)
    damp: 24,        // damper lambda for the smoothed crosshair - I130 P2: 14 -> 24 (diag130b measured lag)
    lockCone: { maxYaw: 1.1, maxPitch: 0.7 }, // I130 P1: wider cone for LOCKED (hit) targets - any in-arena rock reachable; free aim keeps the legacy sight
    snap: 0.16,        // I147 P1: aim-snap cone (rad, ~9 deg) - ray within this of a target CENTRE resolves to that target (point = hit)
    snapPad: 0.75,     // I147 P1: u added to the collider radius for the snap ray-sphere resolution
  },
  // Phase 2 world: deterministic segments + asteroids + comets (doc 8.2)
  world: {
    segmentLen: 60,     // z length of one generation segment
    horizon: 140,       // how far ahead the next segment end must be to materialize
    cullBehind: 115,    // I132: radar.range 100 + 15 margin so dial-edge blips still exist in the field (was 24, doc 8.2 pooling; behind-items are frustum-culled in the forward view, +0 draw calls)
    enemyCullBehind: 60, // I14: enemies linger further behind so a drone keeps its doc-6 fire arc (range 95 / fireEvery 2.0 -> a second shot ~56 u behind, ~2 shots per pass); other items keep cullBehind
    segPad: 8,          // z padding inside a segment (hazards never at the seam)
    lateral: { halfW: 13, halfH: 8 }, // spawning flight volume
    asteroids: [4, 7], // asteroids per segment - I131: paced down WITH MEASUREMENT (probe I126pace: pass/s 1.299->1.056)
    maxConcurrent: 48,  // cap on live items while spawning a segment
    hardCap: 96,        // absolute cap incl. fragments
    sizeMix: { L: 0.18, M: 0.42 },    // S = remainder 0.40
    radius: { L: 2.6, M: 1.5, S: 0.9 },
    radiusJitter: [0.9, 1.1],
    approach: [4.5, 7.5], // own approach speed toward the ship (adds to closing) - I66 P3: paced down, I74: paced down again, I126: post-deck pace pass WITH MEASUREMENT, I131: [6,9.5]->[4.5,7.5] WITH MEASUREMENT (probe I126pace: closing p50 21.73->19.98, mean ttg 4.99->5.43 s)
    drift: 2.5,         // lateral/vertical drift speed - I74: 3 -> 2.5 (readable lateral motion)
    spin: 1.2,          // max spin
    variantB: 0.25,     // chance of the _B material variant
    fragments: { L: [2, 3], M: [2, 2], S: [0, 0] }, // ram children (min, max)
    fragBurst: [3, 7],  // radial burst speed for fragments
    comet: {
      chance: 0.22,     // per-segment comet chance
      firstSeg: 2,      // no comets in the opening stretch
      speed: [14, 20],  // own approach speed - I66 P3: paced down, I74: [22,32] -> [20,29], I131: [17,24]->[14,20] WITH MEASUREMENT (probe I126pace: ttg mean 3.19->3.57, fast3 0.34->0.14)
      cross: [8, 14],   // lateral crossing speed (born outside the corridor)
      radius: 1.2,
    },
    golden: { // I22 (doc 6): a rare high-value moving target - a fast, 5x-worth rock.
      firstSeg: 8,       // no goldens in the opening stretch (after first enemy contact ~seg 6)
      chance: 0.10,      // per-segment chance to PROMOTE one already-spawned S/M asteroid (comet pattern: a roll at the END of spawnSegment, ZERO new RNG below the gate -> existing pins byte-identical)
      speed: 1.6,        // multiplier on the asteroid's approach speed (faster, harder to sit on)
      drift: 2.5,        // extra lateral/vertical drift added on promotion
      sizes: ["S", "M"], // eligible sizes (L is too big/slow to be a dart)
      scoreMult: 5,      // score multiplier on the size base (S 10->50, M 25->125)
    },
    overflight: { // I125 (P7, scope-check-I124): a small score for flying close above a large rock - the altitude climb gets a positive payoff
      sizes: [],       // I129: [] - overflight bonus retired (single-lane: no altitude axis); was ["L"]    // L only (M too common, S too small to be an 'over' flight)
      clear: 0.5,       // min gap above the rock's crown (u); L crowns are >= 2.34 u so the ship must be well off the deck
      lateral: 1.2,     // max |ship.x - rock.x| beyond the rock radius (u) - a pass OVER, not a wide fly-by
      score: 40,        // flat at the crossing (below an L kill 50, above graze 25; NO overdrive scaling - I118 graze precedent)
    },
  },
  // Phase 4 encounter director (doc 5 + 9, I12): windows of segments,
  // per-sector weighted encounter tables, data-driven per-segment budgets.
  encounters: {
    winSegs: 3,        // segments per encounter window (3 x 60 u = 180 u)
    firstWins: 2,      // opening stretch: plain corridors
    firstType: "formation",// the first post-intro window is ALWAYS this (first enemy contact ~seg 6, guaranteed for every seed)
    breather: { after: ["formation", "ambush"], type: "corridor" }, // I13: a heavy window is never followed by another heavy window (guaranteed breather)
    telegraph: { lead: 3.0 }, // I119: encounter telegraph lead (s) - the coming-up chip window
    sectors: [         // doc 5.1 - cumulative window counts, clamped at last;
      // I14: per-sector difficulty scale (doc 9 step: difficulty scaling) - the
      // enemy spawner multiplies enemy hp and speed by diff (1.0 -> 1.6).
      { name: "Outer Asteroid Belt",     wins: 8,  diff: 1.0,  atmo: { star: 0xcfe0ff, fog: [0x04060f, 58, 300], dir: [0xbfd4ff, 1.4], amb: 0x223344, neb: [0x2a4a8a, 0x8a6a2a], drift: 0, rock: 0x8d8272, comet: 0xcfd8e6 },  types: { corridor: 3, rockfield: 3, cometstorm: 1, formation: 3, ambush: 0 } },
      { name: "Comet Graveyard",         wins: 10, diff: 1.15, atmo: { star: 0xd8f4ff, fog: [0x04101a, 54, 288], dir: [0xcfe8ff, 1.25], amb: 0x1e3340, neb: [0x2dd4bf, 0x38bdf8], drift: 1.1, rock: 0x848a7c, comet: 0xd4ecec }, types: { corridor: 1, rockfield: 2, cometstorm: 3, formation: 3, ambush: 2 } },
      { name: "Abandoned Frontier",      wins: 10, diff: 1.3,  atmo: { star: 0xe8e0d0, fog: [0x0a0806, 48, 268], dir: [0xd8c8a8, 1.1], amb: 0x2a2620, neb: [0x8a6a3a, 0x5a5a6a], drift: -0.9, rock: 0x94836b, comet: 0xdcd6c4 },  types: { corridor: 1, rockfield: 2, cometstorm: 2, formation: 3, ambush: 3 } },
      { name: "Enemy-Controlled Territory", wins: 10, diff: 1.45, atmo: { star: 0xd8ccff, fog: [0x08040f, 52, 280], dir: [0xc9a0ff, 1.3], amb: 0x241a38, neb: [0x5a3ab0, 0x7a2a6a], nebO: 0.85, drift: 0.7, rock: 0x837d84, comet: 0xd2d0ea }, types: { corridor: 1, rockfield: 1, cometstorm: 2, formation: 4, ambush: 4 } },
      { name: "Mothership Territory",    wins: 10, diff: 1.6,  atmo: { star: 0xe8d0c0, fog: [0x090608, 48, 272], dir: [0xd08a60, 1.15], amb: 0x221a18, neb: [0xa84028, 0x33243a], nebO: 0.65, drift: -1.3, rock: 0x907e6f, comet: 0xe2d2c0 },  types: { corridor: 1, rockfield: 1, cometstorm: 2, formation: 4, ambush: 4 } },
    ],
    // doc 5.2 templates -> per-segment content: rocks/comets are multipliers
    // on the world base values; drone/stinger are per-segment spawn chances.
    budget: {
      corridor:   { rocks: 1.0,  comets: 1.0,  drone: 0.0,  stinger: 0.0,  seeker: 0.0,  flyer: 0.0, splitter: 0.0,  artillery: 0.0,  carrier: 0.0,  phantom: 0.0,  bulwark: 0.0,  hunter: 0.0,  sentry: 0.0,  gunship: 0.0, hauler: 0.0, wasp: 0.0, beacon: 0.0, sweeper: 0.0, aegis: 0.0, batter: 0.0 }, // baseline
      rockfield:  { rocks: 1.6,  comets: 1.0,  drone: 0.0,  stinger: 0.0,  seeker: 0.0,  flyer: 0.0, splitter: 0.0,  artillery: 0.0,  carrier: 0.0,  phantom: 0.0,  bulwark: 0.0,  hunter: 0.0,  sentry: 0.0,  gunship: 0.0, hauler: 0.0, wasp: 0.0, beacon: 0.0, sweeper: 0.0, aegis: 0.0, batter: 0.0 }, // Asteroid Corridor: dense, pure
      cometstorm: { rocks: 0.8,  comets: 3.5,  drone: 0.0,  stinger: 0.0,  seeker: 0.0,  flyer: 0.0, splitter: 0.0,  artillery: 0.0,  carrier: 0.0,  phantom: 0.0,  bulwark: 0.0,  hunter: 0.0,  sentry: 0.0,  gunship: 0.0, hauler: 0.0, wasp: 0.0, beacon: 0.0, sweeper: 0.0, aegis: 0.0, batter: 0.0 }, // Comet Storm: fast environmental
      formation:  { rocks: 0.7,  comets: 1.0,  drone: 0.9,  stinger: 0.6,  seeker: 0.35,  flyer: 0.3, splitter: 0.35,  artillery: 0.3,  carrier: 0.3,  phantom: 0.25, bulwark: 0.2, hunter: 0.15, sentry: 0.15, gunship: 0.12, hauler: 0.10, wasp: 0.12, beacon: 0.10, sweeper: 0.08, aegis: 0.06, batter: 0.04 }, // Fighter Formation: drone-led; I19 seekers from sector 2; I28 carrier from sector 4; I40 phantom from sector 3 + bulwark from sector 4
      ambush:     { rocks: 0.9,  comets: 1.0,  drone: 0.5,  stinger: 0.9,  seeker: 0.4,  flyer: 0.25, splitter: 0.3,  artillery: 0.25,  carrier: 0.25, phantom: 0.3,  bulwark: 0.25, hunter: 0.20, sentry: 0.20, gunship: 0.15, hauler: 0.12, wasp: 0.10, beacon: 0.10, sweeper: 0.08, aegis: 0.06, batter: 0.04 }, // Ambush: stinger-led; I19 seekers from sector 2; I28 carrier from sector 4; I40 phantom from sector 3 + bulwark from sector 4
    },
  },
  // Phase 3 combat (doc 4.1): twin-cannon primary first; targeting,
  // lock-on and missiles extend this block in I8-I9 (same file, data-driven).
  combat: {
    cannon: {
      fireEvery: 0.16,  // s between twin-cannon volleys
      speed: 95,        // bullet speed relative to the ship, along +Z
      dmg: 1,
      muzzle: { x: 0.9, y: -0.1, z: 1.4 }, // twin offsets (x is mirrored)
    },
    bullets: {
      radius: 0.12,     // hit sphere
      life: 2.0,        // s
      max: 24,          // live bullet cap (pool-sized, doc 13.10)
      aheadCull: 160,   // beyond this ahead of the ship: gone
      behindCull: 12,   // behind the ship: gone
    },
    // I9: homing missiles (doc 4.1) - Space launch, turn-rate-limited seek
    missile: {
      cooldown: 1.2,    // s between launches
      speed: 70,        // constant speed, world units / s
      life: 4.0,        // s before expiry
      dmg: 3,
      turnRate: 3.5,    // max rad/s the seeker can rotate toward its target
      radius: 0.35,     // hit sphere
      max: 6,           // live missile cap (pool-sized, doc 13.10)
      aheadCull: 290,   // beyond this ahead of the ship: gone (must be >= speed*life = 280, so life is the primary cull)
      behindCull: 12,   // behind the ship: gone
    },
    hp: { L: 3, M: 2, S: 1, comet: 2 },
    score: { L: 50, M: 25, S: 10, comet: 75, drone: 40, stinger: 35, seeker: 45, flyer: 55, splitter: 60, artillery: 70, carrier: 120, phantom: 80, bulwark: 150, hunter: 100, sentry: 200, gunship: 250, hauler: 300, wasp: 50, beacon: 750, sweeper: 225, aegis: 350, batter: 450, boss: 1000 }, // I17: the Warden; I20: the Flyer; I24: the Splitter; I26: the Artillery; I28: the Shield Carrier
  },
  // I92: power-up field (content roadmap Phase 5 P1). Drops on rock/comet
  // kills only; timed effects refresh (never stack); bomb is instant (main
  // resolves the forward blast); shield absorbs exactly 1 hit per pickup.
  powerup: {
    dropChance: 0.22,    // per rock/comet kill
    dropLife: 18,        // s (unscaled player dt)
    fadeTime: 2.5,       // s shrink-out before expiry (render)
    pickupRadius: 2.0,   // u
    maxActiveDrops: 2,   // live drop cap
    maxActiveSlots: 2,   // I115: cap on concurrent slot powerups (weapon/tempo/utility)
    weights: { rapid: 20, spread: 20, shield: 15, magnet: 15, bomb: 10, overdrive: 10, slowmo: 10 },
    magnetRadius: 8,     // u
    magnetAccel: 45,     // u/s^2
    drift: 1.2,          // u/s drop drift
    types: {
      rapid: { dur: 8, rate: 2, slot: "weapon" },       // fire rate x2
      spread: { dur: 8, arc: 0.24, slot: "weapon" },    // +2 bolts fanned +/-arc/2 (twin stays 2)
      shield: { dur: 12, slot: null },  // absorbs exactly 1 hit (not a slot member)
      bomb: { dur: 0, invuln: 1.0, radius: 26, slot: null },
      magnet: { dur: 6, slot: "utility" },
      overdrive: { dur: 6, mult: 2, slot: "tempo" },   // 2x SCORE (ST-057 semantics, not speed)
      slowmo: { dur: 5, scale: 0.45, slot: "tempo" },  // world dt scale (rocks/enemies/boss)
    },
  },
  loadout: { // I115: menu-chosen starting weapon (localStorage "skywake.loadout"; persists across runs)
    weapons: [
      { id: "standard", name: "STANDARD", fireMul: 1.0,  dmgMul: 1.0, bolts: [-1, 1] }, // bit-identical twin cannon
      { id: "heavy",    name: "HEAVY",    fireMul: 0.55, dmgMul: 2.0, bolts: [0] },      // slow single center bolt, 2x dmg
      { id: "rail",     name: "RAIL",     fireMul: 0.40, dmgMul: 1.5, bolts: [-1, 1] }, // punchy rail twin, 1.5x dmg
    ],
  },
  // Phase 3 targeting / lock-on (doc 4.2, I8): a forward cone independent
  // of the camera, RMB charge to lock, grace + hysteresis to maintain, and an
  // aim assist clamped to maxDeflect from forward.
  targeting: {
    range: 90,               // max candidate distance
    halfAngle: 0.35,         // rad, forward cone half angle
    hysteresis: 1.3,         // maintenance cone = halfAngle x hysteresis
    rangeHysteresis: 1.15,   // maintenance range multiplier
    chargeTime: 0.6,         // s of RMB hold to acquire a lock
    grace: 1.5,              // s of slack after the locked item leaves the maintenance cone
    maxDeflect: 0.14,        // rad (~8 deg), max aim-assist deflection from +Z
    threat: { L: 1.0, M: 0.7, S: 0.5, comet: 0.8, drone: 1.1, stinger: 0.9, seeker: 1.2, flyer: 1.1, splitter: 1.3, artillery: 1.3, carrier: 1.2, phantom: 1.1, bulwark: 1.4, hunter: 1.3, sentry: 1.4, gunship: 1.5, hauler: 1.4, wasp: 1.3, beacon: 1.6, sweeper: 1.45, aegis: 1.35, batter: 1.5, boss: 1.5 }, // I10: enemy kinds + I17: the Warden (lockable, missile-targetable); I26: the Artillery
  },
  // I17: the Warden mini-boss (vertical-slice step 8, doc 6): ONE major
  // threat occupying the space ahead of the ship. It holds a moving standoff
  // (never culled, never caught), attacks in telegraphed patterns (barrage /
  // sweep / ring), runs 3 phases, and its Core has a weak cycle - a DAMAGE
  // WINDOW (x2 while open), never invincible armor (fairness rule).
  boss: {
    atZ: 1500,        // boss anchor z (t ~ 107 s @ 14 u/s, sector 1 'Comet Graveyard')
    aheadZ: 160,      // 'WARDEN AHEAD' banner from ship.z >= atZ - aheadZ
    enterZ: 120,      // spawn when ship.z >= atZ - enterZ, at z = atZ + 20
    standoff: 50,     // holds 50 u ahead of the ship (a moving wall)
    enterClose: 14,   // u/s the gap closes during entry (boss decelerates)
    hp: 60,
    radius: 3.0,
    weakMult: 2,      // damage x2 while weakOpen (else x1)
    weak: { closed: 4.0, tele: 1.0, open: 3.0 }, // s per state (8 s cycle)
    barrage: { tele: 1.2, burst: [3, 4, 5], cd: [4.5, 3.5, 3.0], spread: 0.06 }, // per-phase burst size / cooldown; rad per fan step
    sweep: { tele: 1.0, x: 11, every: [7.0, 6.0, 5.0], time: [3.0, 2.4, 2.0] }, // corridor half-cross (inside halfW 14)
    ring: { every: 6.0, count: 8, from: 3, speed: 26, back: 18 }, // phase 3+: even x-y plane bolts, -z component toward the ship
    boltSpeed: 34,    // barrage bolt speed (the I14 drone speed: proven dodgeable)
    // I57: per-level Warden ladder (level = sector; one variant boss per level end).
    // Stat ladder FROZEN; re-tune only WITH MEASUREMENT in a later lever round.
    // variant 0 == base values (bit-identity with the I17 Warden); palette =
    // the 3 shared boss material tints (hull/crown/core) swapped at spawn.
    variants: [
      { name: "SENTINEL WARDEN",   hp: 60,  radius: 3.0, palette: { hull: 0x51486b, crown: 0x3a3352, core: 0xff8c3a } }, // L1 == base (bit-identity)
      { name: "GRAVEMINDER",       hp: 72,  radius: 3.2, palette: { hull: 0x3a5a6b, crown: 0x2a4052, core: 0x4ad8ff }, pat: { stream: { dt: 0.10, twist: 0.10 }, sway: { amp: 2.2, period: 6.0 } } }, // L2 (teal, Comet Graveyard; I62 spiral barrage + sway)
      { name: "DUSTWRIGHT",        hp: 85,  radius: 3.4, palette: { hull: 0x6b5540, crown: 0x4a3a2a, core: 0xffb04a }, pat: { stream: { dt: 0.09, twist: 0.12 }, sway: { amp: 2.5, period: 5.5 } } }, // L3 (amber, Abandoned Frontier; I62 faster spiral + sway)
      { name: "DOMINION WARDEN",   hp: 100, radius: 3.6, palette: { hull: 0x5a3a6b, crown: 0x3a2552, core: 0xc44aff }, pat: { stream: { dt: 0.08, twist: 0.14 }, sway: { amp: 2.8, period: 5.0 } } }, // L4 (violet, Enemy-Controlled; I62 tight spiral + sway)
      { name: "THE ARCHON",        hp: 120, radius: 3.8, palette: { hull: 0x483f7a, crown: 0x2a2150, core: 0xa78bfa }, pat: { stream: { dt: 0.08, twist: 0.16 }, sway: { amp: 2.4, period: 4.5 }, ringFrom: 2 }, mesh: "archon" }, // L5 (THE ARCHON - zenith violet throne; I148-E archon mesh + palette; I62 wide spiral + sway + ring from phase 2)
    ],
  },
  // I63: NEW GAME + (endless flight after campaign victory). Armed ONLY by
  // the victory-screen NG+ button in main.js (warden.endless + the
  // field/enemies enc swap); every base-campaign path is dead against it.
  endless: {
    wardenEvery: 2700, // u between recurring Warden anchors beyond the campaign end
    variants: [1, 2, 3, 4], // NG+ Warden variant cycle (skips L1 SENTINEL; wraps every 4)
    diffRamp: 0.12,    // per-cycle encounter-difficulty multiplier x(1 + ramp*cycle)
    diffCap: 2.6,      // NG+ difficulty ceiling (base sectors top out at 1.6)
    wardenRamp: 0.10,  // I71: NG+ Warden hp ramp per appended Warden (x(1 + ramp*n), n = appended-boss index)
    wardenCap: 2.5,    // I71: NG+ Warden hp ceiling (x the variant's base hp; reached at n = 15)
    ringFromFloor: 2,   // I73: NG+ Warden ring-unlock floor (phase) for appended Wardens n>=1 (n=0 keeps the variant's own from; key absent = no-op rollback)
  },
  // I138: campaign zones (design/scope-check-I138.md): one data-driven modifier
  // per zone over a sector range. Campaign-only: the asteroid field gates on
  // !enc.endless and the render gates on !ngPlusOn (endless bit-identical).
  zones: {
    zones: [
      { name: "DEBRIS FRONTIER", tagline: "DENSER DEBRIS FIELDS", sectors: [0, 1],
        modifier: { rockMul: 1.35, cometMul: 1.5, haze: null } },
      { name: "SHATTERED NEBULA", tagline: "VISIBILITY INTERMITTENT", sectors: [2, 3],
        modifier: { rockMul: 1.0, cometMul: 1.0, haze: { period: 9.0, width: 2.4, fogDip: 0.38, starDim: 0.25 } } },
    ],
  },
  // I10: test enemies (doc 6: Mine Drone / Stinger adapted for forward flight)
  enemies: {
    firstSeg: 3,        // no enemies in the opening stretch (comets start at seg 2)
    playerHp: 3,        // hits before game over (minimal Phase 6 piece)
    drone: {
      chance: 0.55,     // per-segment spawn chance from firstSeg on
      speed: [10, 14],  // own approach speed (closing ~24-28 at cruise)
      radius: 1.2,
      hp: 2,
      fireEvery: 2.0,   // s between aimed shots (doc 6: telegraphed, slow)
      range: 95,        // only fires while the ship is this far ahead
    },
    stinger: {
      chance: 0.45,
      speed: [18, 26],  // faster, weaker
      radius: 1.0,
      hp: 1,
      weaveAmp: 7,      // lateral weave speed (u/s), sinusoidal
      weaveFreq: 2.0,   // radians of weave phase per second
      fireEvery: 2.0,   // I24: fire cadence - EXACTLY the former c.drone.fireEvery the else branch referenced (byte-identical behavior)
      range: 95,        //   I24: fire range - EXACTLY the former c.drone.range (byte-identical)
    },
    seeker: { // I19 (doc 6: "intercepts the player's flight path"): predictive intercept.
      speed: [15, 21],  //   approach speed; closing ~29-35 u/s on a cruising ship
      radius: 1.0,
      hp: 1,
      steer: 16,        // I19 round 1: 24 -> 16 WITH MEASUREMENT (dodge clearance 1.63 @ 24 = a hit; the 22 u/s oscillation flips every ~0.55 s and needs <~40 u/s^2 tracking - 16 caps the swing so a moving ship outruns it)
      lockRange: 120,   //   fairness lever: the ship dodges at 22 u/s, so a MOVING ship outruns the steer; a parked one does not
    },
    seekerSector: 2,    // I19 content ramp: seekers debut in sector 2 (Abandoned Frontier, winIdx 18+ = z 3240+)
    flyer: { // I20 (doc 6: "performs strafing attacks"): standoff + high-speed lateral crosses.
      speed: [12, 16],  //   entry approach speed; closing ~26-30 u/s on a cruising ship
      radius: 1.0,
      hp: 1,
      hold: { min: 30, max: 46 }, // standoff band (u) ahead of the ship
      holdGain: 1.5,      // proportional z tracking gain (the Warden standoff idiom)
      holdCap: 8,         //   capped pull/push (u/s) - never catches up, never falls out fast
      strafe: 18,         // lateral cross speed (u/s)
      brake: 0.25,        // lateral speed multiplier while aiming (readable pause)
      passes: 3,          // edge-to-edge crosses before exit
      fireBand: 4.0,      // aim band |x| (u) - one telegraphed bolt per band entry
      tele: 0.5,          // s of aim-tele before each shot (render: emissive pulse)
    },
    flyerSector: 2,    // I20 content ramp: flyers debut with the seeker in sector 2 (winIdx 18+ = z 3240+); sector 1 stays the Warden's debut sector
    splitter: { // I24 (doc 6 new enemy #4): a big slow target that releases 2 fast one-shot children on death (Asteroids L->M lineage).
      speed: [9, 12],      //   slow-ish approach (a focusable target, closing ~23-26 on cruise)
      radius: 1.8,         //   bigger than a drone (1.2) - a real target
      hp: 4,               //   needs focus fire
      fireEvery: 2.4,      //   telegraphed aimed shots (drone idiom)
      range: 80,           //   only fires while the ship is this far ahead
      split: {
        children: 2,        // children released on death
        childType: "drone", // reuse the drone AI (straight approach + aimed fire); never re-splits
        childSpeed: [18, 26], // fast (stinger-band) chasers
        childRadius: 0.9,   // small drones
        childHp: 1,         // one-shot (Asteroids small)
        minGap: 16,         // min z ahead of the ship for a child (fairness)
        lateral: 3.0,       // lateral offset from the parent per child
        burst: [2, 5],      // radial burst (z kept ahead by the minGap clamp)
        maxConcurrent: 6,   // cap on live splitter children (Asteroids 26-cap lesson)
      },
    },
    splitterSector: 3,  // I24 content ramp: splitters debut in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    artillery: { // I26 (doc 6 new enemy #2): heavy long-range gun barge - approach, hold a standoff
      speed: [10, 14],      //   slow approach (a big telegraphed target; time to dodge the bolts)
      radius: 1.5,           //   broad barge hit radius (bigger than a drone 1.2, smaller than a splitter 1.8)
      hp: 3,                 //   heavy but killable in seconds of focused fire
      hold: { min: 75, max: 115 }, // standoff band AHEAD of the ship (flyer/Warden hold idiom)
      holdGain: 1.5,         //   proportional pull toward the band center
      holdCap: 6,            //   max hold speed adjustment (u/s)
      minRange: 55,          //   no fire inside this ahead-gap (too close to matter)
      range: 130,            //   max firing range (ahead-gap AND 3D distance)
      fireEvery: 4.5,        //   seconds between burst starts
      tele: 0.8,             //   seconds of emissive telegraph before a burst (dodgeable by design)
      burst: 3,              //   bolts per burst
      burstGap: 0.35,        //   seconds between bolts within a burst
      maxBursts: 3,          //   bursts per visit, then exit (the field culls it behind)
      boltSpeed: 22,         //   u/s - SLOW WIDE heavy bolts (lead-shotting and dodging both matter)
      boltRadius: 0.55,      //   per-bolt hit radius (vs 0.3 drone bolt)
    },
    carrier: { // I28 (doc 6 new enemy #3): the Shield Carrier - a tanky convoy escort that
      speed: [10, 14],      //   shield-generator tempo (drone band; convoy escort)
      radius: 1.4,           //   armored escort hit radius (bigger than a drone 1.2)
      hp: 5,                 //   tanky focus target (x sector 4 diff 1.6 = 8); NO fire (support role)
      link: { range: 26, orbit: 4.5, cap: 10 }, // I28 escort: nearest live enemy within range (u)
      //   -> lateral band-ctrl orbit around it (push out < 0.6*orbit, pull in > 1.4*orbit,
      //   hold in between, cap u/s) + z follow at target vz clamped to cap. No target in
      //   range -> straight telegraphed cruise (vz only, drone-entry idiom).
      shield: { radius: 9, hp: 12 }, // I28: while shield.hp > 0, 100% of damage to enemies
      //   (any type, NOT the carrier) within radius (u) is redirected onto shield.hp;
      //   break = offline (carrier keeps living as a normal target); no self-shield, no regen
    },
    carrierSector: 4,   // I28 content ramp: shield carrier debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    artillerySector: 3,  // I26 content ramp: artillery debuts in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    phantom: { // I40 (design/i40-enemy-art-research.md): the Phantom - cloak/ambush. Job: "strikes from invisible, then is gone."
      speed: [14, 18],     //   approach speed (seeker band; a moving ship can out-run the strike)
      radius: 1.1,
      hp: 2,
      cloak: { //   FSM: st0 CLOAKED (opacity 0.07 shimmer, not a targeting candidate) -> st1 DECKLOAK
        decloakGap: 55,    //     (emissive flash teleFlash s, targetable from frame 1) -> st2 STRIKE (one led
        opacity: 0.07,     //     aimed bolt after aimTele s of aim-tele) -> st3 GONE (re-cloaked, flies away
        teleFlash: 0.35,   //     ahead; field culls). Never fires twice.
        aimTele: 0.4,
        escape: 26,
      },
    },
    phantomSector: 3,   // I40 content ramp: phantom debuts in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    phantomFirstWin: 29, // I120 debut stagger: debuts 1 win into sector 3 (winIdx 29); below the gate the draw is skipped, so the RNG streams are untouched
    bulwark: { // I40 (design/i40-enemy-art-research.md): the Bulwark - enforcer. Job: "a slow armored wall
      speed: [7, 10],     //   that comes straight at you and does not die fast." Straight cruise (drone-entry
      radius: 2.0,        //   idiom, vx=vy=0) + one SLOW HEAVY led bolt per tele (artillery heavy-bolt idiom).
      hp: 10,             //   biggest non-boss target (splitter 1.8); x sector 4 diff 1.45 = 15 hp
      fireEvery: 3.5,     //   s between heavy-bolt telegraphs
      range: 95,
      tele: 0.4,          //   s of emissive telegraph before each bolt (readable pause)
      boltSpeed: 24,      //   u/s - SLOW WIDE heavy bolts (dodgeable; lead-shotting matters)
      boltRadius: 0.5,    //   per-bolt hit radius (the I26 heavy-bolt idiom)
    },
    bulwarkSector: 4,   // I40 content ramp: bulwark debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    bulwarkFirstWin: 40, // I120 debut stagger: debuts 2 wins into sector 4 (winIdx 40); below the gate the draw is skipped, so the RNG streams are untouched
    hunter: { // I41 (E:\Game ST-418 legacy, forward-flight adaptation): the Hunter - recon stalker.
      speed: [16, 20],     //   Job: "closes to your bearing, circles, then dashes through your path."
      radius: 1.0,         //   Fast approach to a fixed anchor ahead, a wide readable orbit around it,
      hp: 1,               //   a telegraphed full stop, then a committed lead-aimed dash. No bullets -
                           //   the threat is the dash ram (1 player hp via the enemy-ship ram). 1 hit to kill.
      anchorGap: 14,       //   anchor = (spawn x, spawn y, spawn z - anchorGap): between spawn and ship
      enterGap: 10,        //   orbit entry when o.z <= anchor.z + enterGap
      orbitR: 7.5,         //   orbit radius around the anchor (u)
      orbitSpeed: 14,      //   tangential u/s (fixed CCW, ~3.4 s/rev at orbitR)
      bandCap: 8,          //   radial band-ctrl cap (carrier-link idiom: <0.6R push out, >1.4R pull in)
      dashWindow: 0.45,    //   rad - dash when the ship's bearing is within this of the hunter's bearing
      dashGap: 26,         //   dash band: the anchor must be <= dashGap u ahead of the ship
      dashMin: 6,          //   ... and >= dashMin u ahead (below: the ship passed the anchor; fizzle)
      telegraph: 0.85,     //   s of full-stop emissive telegraph before the dash (legacy value)
      dashSpeed: 24,       //   u/s committed dash (bullet-geometry lead line)
      dashDur: 1.1,        //   s of dash (~26.4 u at dashSpeed)
      recover: 1.0,        //   s slow-drift recover between dashes
      maxCharges: 3,       //   dashes before the stalker fizzles (legacy 5; short corridor)
    },
    hunterSector: 3,   // I41 content ramp: hunter debuts in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    hunterFirstWin: 31, // I120 debut stagger: debuts 3 wins into sector 3 (winIdx 31); below the gate the draw is skipped, so the RNG streams are untouched
    sentry: { // I42 (E:\Game ST-448/E63 legacy, forward-flight adaptation): the Sentry - deliberate squad shooter.
      speed: [12, 15],     //   approach speed (artillery band; a moving ship drifts out of the band)
      radius: 1.1,
      hp: 3,               //   tanky focus target
      hold: { min: 34, max: 50 }, // standoff band AHEAD of the ship (u) - forward-flight orbit band
      holdGain: 1.5,       //   proportional z tracking gain (Warden/flyer hold idiom)
      holdCap: 8,          //   max z speed adjustment (u/s)
      strafeR: 9,          //   lateral orbit radius around the ship (u) - fits halfW 13 w/ margin
      strafeOmega: 0.5,    //   rad/s: orbit strafe (legacy)
      holdT: 1.6,          //   s: hold/strafe duration before the charge
      tele: 0.8,           //   s: charge telegraph (the RM-safe cue, legacy)
      burst: 3,            //   bolts per burst (legacy)
      burstGap: 0.18,      //   s between bolts (legacy)
      boltSpeed: 22,       //   u/s - SLOW WIDE heavy bolts (artillery band; lead-shotting matters)
      boltSpread: 0.10,    //   rad: side-bolt spread (middle bolt dead-aimed, legacy)
      boltRadius: 0.45,    //   per-bolt hit radius (artillery heavy-bolt idiom)
      fire: 4.0,           //   s: cooldown between bursts (legacy 3.5-4.5 band center)
      maxBursts: 3,        //   bursts per visit, then exit (artillery precedent)
      range: 70,           //   fire gate: ship within this 3D distance
      maxAge: 26,          //   s: self-destruct (seeker maxAge precedent; can't pile up)
    },
    gunship: { // I43 (E:\Game ST-418 legacy, forward-flight adaptation): the Gunship - slow heavy LOB bomber.
      speed: [6, 9],        //   approach speed (slowest enemy approach in the fleet; the bomb is the threat, not the flight)
      radius: 1.4,          //   big hull (the biggest enemy radius in the fleet)
      hp: 5,                //   armored: needs focus fire while weaving
      hold: { min: 44, max: 64 }, // WIDER standoff band AHEAD of the ship (u) - the bomber's range
      holdGain: 1.2,        //   proportional z tracking gain (sentry idiom, gentler)
      holdCap: 6,           //   max z speed adjustment (u/s) - deliberate
      weaveAmp: 3.0,        //   gentle lateral weave amplitude (u) around the spawn anchor (NO orbit - the sentry's signature)
      weaveOmega: 0.35,     //   rad/s: weave rate (slow, readable)
      holdT: 2.5,           //   s: cruise duration before arming
      tele: 1.2,            //   s: long arm telegraph (the payload-bay glow)
      boltSpeed: 15,        //   u/s - SLOWEST enemy bolt in the game (ONE fat lead-aimed bolt)
      boltRadius: 0.6,      //   per-bolt hit radius (the fattest bolt in the game)
      fire: 3.0,            //   s: cooldown between bolts
      recoil: 0.35,         //   s: recoil state after the bolt leaves
      maxBursts: 3,         //   bolts per visit, then exit
      maxAge: 30,           //   s: self-destruct (slow ship; can't pile up)
    },
    gunshipSector: 4,   // I43 content ramp: gunship debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    hauler: { // I44 (E:/Game ST-484/E69 legacy, forward-flight adaptation): the Hauler - slow armored ore truck.
      speed: [8, 12],        //   approach speed (between gunship 6-9 and sentry 12-15; the plod is the hold, not the approach)
      radius: 1.3,           //   broad truck hull (legacy 1.1; bigger than a drone 1.2)
      hp: 8,                 //   tanky focus target (bulwark 10 ceiling; x sector 3 diff 1.45 ~ 11 hp)
      hold: { min: 24, max: 38 }, // unloading standoff band AHEAD of the ship (u) - closer than sentry 34-50
      holdGain: 1.2,
      holdCap: 5,
      plodAmp: 4.5,
      plodOmega: 0.25,
      plodT: 3.5,
      tele: 0.4,             //   s: sponson-bay telegraph before each drop (RM-safe cue)
      cargoSpeed: 12,        //   u/s - UNAIMED cargo drop, straight -z only; slowest projectile in the fleet
      cargoRadius: 0.6,
      unloadEvery: 4.0,
      recoil: 0.35,
      maxDrops: 4,
      maxAge: 34,
    },
    haulerSector: 3,   // I44 content ramp: hauler debuts in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    haulerFirstWin: 30, // I120 debut stagger: debuts 2 wins into sector 3 (winIdx 30); below the gate the draw is skipped, so the RNG streams are untouched
    wasp: { // I45 (E:/Game ST-484/E69 legacy, forward-flight adaptation): the Wasp - popcorn swarm darter.
      speed: [16, 20],        //   approach speed (fastest in the fleet, tied with the hunter; the dash is the payoff)
      radius: 1.0,            //   small fast hull (the smallest enemy radius in the fleet)
      hp: 2,                  //   fragile: 2 shots (x sector 3 diff 1.45 -> 3 hp) - focus the pack before the lunges
      corkscrewEnter: 30,     //   u: gap threshold to enter the corkscrew (ahead of the ship)
      corkscrewR: 3.5,        //   u: tight spiral radius around the ship's CURRENT x/y
      corkscrewOmega: 4.0,    //   rad/s: fast tangential spin (the signature; ~1.6 s/rev)
      corkscrewSpeed: 9,      //   u/s: lateral spiral speed cap
      corkscrewZ: 22,         //   u: z-standoff band center AHEAD of the ship
      corkscrewHoldGain: 1.5, //   proportional z tracking gain (sentry idiom)
      corkscrewHoldCap: 8,    //   u/s: max z speed adjustment
      corkscrewT: 1.2,        //   s: corkscrew duration before the lunge (FIXED - fully deterministic)
      tele: 0.3,              //   s: nose-glow telegraph in the tail of the corkscrew (RM-safe cue)
      dashSpeed: 22,          //   u/s - committed lead-aimed DASH (NO bullets - the ram is the threat, under the hunter's 24)
      dashDur: 0.7,           //   s of the committed dash (~15.4 u - structurally can't complete a ram on a 14 u/s moving ship)
      maxAge: 10,             //   s: self-destruct
      pack: { spread: 3, rise: 2, gap: 6 }, // tight V-pack of 3 (the z stagger staggers the corkscrew entry + dash)
    },
    waspSector: 3,   // I45 content ramp: wasp debuts in sector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical
    waspFirstWin: 32, // I120 debut stagger: debuts 4 wins into sector 3 (winIdx 32); below the gate the draw is skipped, so the RNG streams are untouched
    beacon: { // I46 (E:/Game ST-518/E75 legacy, forward-flight adaptation): the Beacon - the signal island.
      speed: [4, 6],           //   approach speed (SLOWEST in the fleet, under the gunship's 6 - the island drifts in)
      radius: 1.6,             //   biggest hull in the fleet (the signal island's mass)
      hp: 8,                   //   tankiest non-boss (top non-boss score rung; needs sustained focus)
      hold: { min: 26, max: 46 }, //   z-standoff band AHEAD of the ship (u) - where it stations
      holdGain: 1.2,           //   proportional z tracking gain (gunship idiom, gentle)
      holdCap: 5,              //   max z speed adjustment (u/s) - deliberate
      idleTime: 0.8,           //   s: station dwell before the charge (legacy 0.8)
      chargeTime: 1.5,         //   s: lamp-charge telegraph (the RM-safe cue, legacy 1.5)
      releaseCap: 3,           //   releases per beacon, then SPENT (legacy 3)
      escortCount: 2,          //   drones rim-spawned on release (legacy 2)
      escortSpread: 4,         //   u: lateral spread of the escorts around the beacon (legacy 4)
      escortMinGap: 6,         //   u: min z AHEAD of the ship for the escort spawn (never on/behind the ship)
      escortSpeed: [10, 14],   //   u/s: escort approach (drone band)
      escortRadius: 1.2,       //   escort hit radius (drone band)
      escortHp: 2,             //   escort hp (drone band)
      escortMaxConcurrent: 8,  //   on-screen cap on live beacon-escorts
      maxAge: 40,              //   s: hard-cap self-destruct (legacy maxAge)
    },
    beaconSector: 4,   // I46 content ramp: beacon debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    beaconFirstWin: 41, // I120 debut stagger: debuts 3 wins into sector 4 (winIdx 41); below the gate the draw is skipped, so the RNG streams are untouched
    sweeper: { // I47 (E:/Game ST-518/E75 legacy, forward-flight adaptation): the Sweeper - the arc triangle (the moving curtain).
      speed: [5, 8],           //   approach speed (medium-slow; the curtain needs setup room ahead of the ship)
      radius: 0.9,             //   hit radius (medium)
      hp: 3,                   //   fragile (the shape IS the attack)
      hold: { min: 26, max: 46 }, //   z-standoff band AHEAD of the ship (u) - where it stations (legacy hover band)
      holdGain: 1.5,           //   proportional z tracking gain (sentry idiom)
      holdCap: 8,              //   u/s: max z speed adjustment
      stationT: 0.6,           //   s: station dwell (the materialize beat; no fire)
      hoverDist: 12,           //   u: hover ring radius around the ship (legacy 12)
      hoverSpeed: 4,           //   u/s: max lateral speed keeping the ring point
      arcSpan: 2.094,          //   rad: the sweep arc (120 degrees, legacy)
      sweepSpeed: 0.9,         //   rad/s: facing slew rate (legacy)
      cadence: 0.6,            //   s: fan interval (legacy)
      fanBolts: 4,             //   bolts per fan (legacy)
      fanSubArc: 0.4,          //   rad: sub-arc the fan spreads over (legacy)
      boltSpeed: 8,            //   u/s: lateral bolt speed (NO aim/lead - the ship flies INTO the wall)
      boltRadius: 0.35,        //   bolt hit radius
      boltLife: 5,             //   s: bolt life
      reaimDur: 0.7,           //   s: re-acquire between sweeps (no fire)
      maxAge: 45,              //   s: hard-cap self-destruct
    },
    sweeperSector: 4,   // I47 content ramp: sweeper debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    sweeperFirstWin: 42, // I120 debut stagger: debuts 4 wins into sector 4 (winIdx 42); below the gate the draw is skipped, so the RNG streams are untouched
    aegis: { // I48 (E:/Game ST-666 legacy, forward-flight adaptation): the Aegis - shield escort.
      speed: [5, 8],           //   inherited approach vz (drawn for stream parity; the FSM overwrites)
      radius: 0.9, hp: 3,
      orbitMin: 2.5, orbitMax: 3.5,   // u: orbit radius band (legacy)
      orbitSpeed: 3.0,                // u/s tangential (legacy)
      arcHalf: 0.5236,                // rad: shield arc half-angle (legacy)
      negationsToStun: 8, stunDur: 1.8,
      stunBoltSpeed: 5.0, stunBoltRadius: 0.3,
      fleeSpeed: 4.0, fleeDur: 4.0, yawRate: 1.2,
      maxAge: 45, maxConcurrent: 1,
    },
    aegisSector: 4,   // I48 content ramp: aegis debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    aegisFirstWin: 45, // I120 debut stagger: debuts 7 wins into sector 4 (winIdx 45); below the gate the draw is skipped, so the RNG streams are untouched
    batter: { // I49 (E:/Game ST-665 legacy, forward-flight adaptation): the Batter - the only SUSTAINED-fire artillery kiter.
      speed: [5, 8],             // inherited approach vz (drawn at spawn; the FSM overwrites from st1)
      radius: 1.3, hp: 8,
      hold: { min: 26, max: 46 },        // u: z standoff band ahead of the ship
      holdGain: 1.5, holdCap: 8,         //   proportional z hold (sentry idiom)
      band: { min: 15, max: 26 },        // u: strafe ring radius clamp
      home: { min: 17, max: 22 },        // u: home ring (drawn per id)
      backoffAt: 15, backoffSpeed: 4.0,  // u / u-s: ship closed in -> kite out
      reapproachBeyond: 24,              // u: ship fell away -> re-approach (6 u/s)
      homePullCap: 0.5,                  // u/s: slow pull toward homeR
      strafeOmega: 0.35, strafeSpeed: 6, // rad/s tangential / u-s pursuit cap (wasp-sentry idiom)
      boltEvery: 2.8, chargeTime: 1.1,   // s: sustained-fire cadence / barrel charge tele (RM-safe cue)
      boltSpeed: 7.0, boltRadius: 0.45,  // u-s / u: the fattest bolt in the game (legacy)
      yawRate: 0.9,                      // rad/s: facing slew toward the ship
      maxAge: 40, maxConcurrent: 1,
    },
    batterSector: 4,   // I49 content ramp: batter debuts in sector 4 (winIdx 38+); sectors 0-3 byte-identical
    batterFirstWin: 46, // I120 debut stagger: debuts 8 wins into sector 4 (winIdx 46); below the gate the draw is skipped, so the RNG streams are untouched
    sentrySector: 4,   // I42 content ramp: sentry debuts in sector 4 (winIdx 38+ = z 6840+); sectors 0-3 byte-identical
    sentryFirstWin: 44, // I120 debut stagger: debuts 6 wins into sector 4 (winIdx 44); below the gate the draw is skipped, so the RNG streams are untouched
    bullet: {
      speed: 34,        // aimed shot speed (lead-aimed at the ship)
      radius: 0.3,
      life: 5.0,
      max: 24,
      aheadCull: 320,   // >= speed*life (170): life is the primary cull
      behindCull: 60,   // I14: was 12 (measured no-op in natural flow - the field cullBehind 24 removed the drone before its second shot; the real lever is world.enemyCullBehind, and this must cover the ~56 u second-shot birth)
    },
    safeSpawn: { minU: 14, tries: 4 }, // I13: no field entity within minU u of a fresh spawn; RNG-offset up to tries times, never blocks
    formations: { // I13: spatial placement in formation/ambush windows (u; z+ = further ahead of the ship)
      vSpread: 9,   // V: wing x offset from the leader
      vRise: 4,     // V: wing y offset (opposite signs)
      vGap: 12,     // V: wing z offset behind the leader (leader = first contact)
      flank: 9,     // ambush flank pair |x| (straddles the straight-line corridor, halfW 13)
      flankDz: 6,   // ambush flank pair z stagger
    },
  },
  pips: { maxCount: 8, rearColor: "#ff7a5a", sideColor: "#8fd0ff" }, // I55: off-screen hazard pips
  radar: { range: 100, maxBlips: 24, size: 88 }, // I132: 360-deg threat radar (u horizon / blip cap / HUD dial px, render-only)
  ship: { radius: 1.4, graze: { band: 2.0, score: 25 } }, // I118: collision radius (lateral plane) + graze band/score
  landmarks: {   // I109: one signature per-sector megastructure scrolled PAST (world-space, fog-reveal, non-interactive)
    spawnAhead: 500,    // u: materialize window ahead of the ship (fog far ~300 -> reveal on approach)
    cullBehind: 24,     // u: cull once passed (behind the ship, fogged)
    pool: 8,            // render pool groups (<= 1-2 visible at once)
    items: [
      { sector: 0, label: "Belt Gate", z: 600,  x: -95,  y: 30,  scale: 36, spin: 0.02,   yaw: 1.15 }, // L1 beltgate
      { sector: 1, label: "Graveyard Comet", z: 2140, x: 110,  y: -35, scale: 34, spin: -0.015, yaw: 0.6 },  // L2 gravecomet
      { sector: 2, label: "Broken Station", z: 3940, x: -105, y: 40,  scale: 38, spin: 0.018,  yaw: 1.2 },  // L3 brokenstation
      { sector: 3, label: "Dominion Gate", z: 5740, x: 90,   y: -45, scale: 44, spin: 0.022,  yaw: 0.4 },  // L4 dominiongate
      { sector: 4, label: "Mothership", z: 7540, x: -120, y: 25,  scale: 52, spin: 0.012,  yaw: 0.9 },  // L5 mothership
    ],
    atmoRange: 260,  // I117: u ahead of the ship over which the landmark accent ramps 0 -> 1
    atmo: [ // I117: per-landmark accent palette (fog [color, near, far] + neb pair); blended over the sector base
      { fog: [0x0a1a3a, 40, 236], neb: [0x4a8aff, 0x8a6a2a] }, // L1 Belt Gate - cold steel blue
      { fog: [0x062028, 44, 250], neb: [0x2dd4bf, 0x67e8f9] }, // L2 Graveyard Comet - glacial teal
      { fog: [0x1a1206, 40, 230], neb: [0xd8a84a, 0x8a7a5a] }, // L3 Broken Station - amber dust
      { fog: [0x140a2e, 44, 250], neb: [0x8a5aff, 0xb04ad0] }, // L4 Dominion Gate - violet
      { fog: [0x200a06, 40, 235], neb: [0xff5a2a, 0x8a3a2a] }, // L5 Mothership - ember
    ],
  },
  onboarding: {   // I111: first-run script + level telegraph (seen flag persists: one script per browser)
    telegraphLead: 4.0, // s of travel before the next level boundary: INCOMING line
    steps: [
      { id: "fly",    at: 1.5,   text: "STEER - WASD / ARROWS" },
      { id: "shoot",  at: 7.0,   text: "FIRE - LMB / SPACE" },
      { id: "dodge",  event: "hurt",   fallback: 60,  text: "DODGE - STEER AROUND ASTEROIDS" },
      { id: "pickup", event: "pickup", fallback: 120, text: "GRAB ORBS - POWER-UPS" },
    ],
  },
  chime: {    // I113: per-sector chime motif - the I110 bell transposed to each sector
    roots: [523.25, 587.33, 659.25, 783.99, 880.0], // C D E G A pentatonic climb L1..L5; s0 = classic C5/G5
  },
  timeAttack: { duration: 60, warn: 10 }, // I114: 60 s score chase (roadmap I114); warn = urgent color threshold
gauntlet: { duration: 60, warn: 10 }, // I121: 60 s invulnerable score chase; warn = urgent color threshold
  musicStems: {  // I116: dynamic music stems (roadmap I116) - intensity tiers over the I95 pad bed
    bands: [0, 1, 2, 2, 3], // base intensity per level idx L1..L5 (0 = pad-only, bit-identical)
    boss: 3,                // warden ahead/active: full intensity
    ta: 1,                  // +1 while time-attack runs (clamped to max)
    max: 3,
  },
});