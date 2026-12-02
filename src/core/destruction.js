// Skywake - I136: archetype-tiered destruction feedback (pure core, no three / no DOM).
// tierFor maps a destroyed item (kind + enemy type) to a destruction tier;
// TIER_SPECS holds the frozen per-tier FX budgets (flash / shards / ring);
// sizeMulFor scales the tier by asteroid size; DestructionBudget caps per-frame
// shards so a wave-clear never bursts unbounded. The render side (main.js)
// reads these specs and draws via 3 instanced pools (3 draw calls total).

export const ENEMY_TIER = Object.freeze({
  // spark: tiny/compact - small hot flash + 3-4 fast short-lived shards, no ring
  drone: "spark",
  seeker: "spark",
  wasp: "spark",
  // shred: standard - medium flash + ~6 shards + small ring
  stinger: "shred",
  flyer: "shred",
  sentry: "shred",
  beacon: "shred",
  sweeper: "shred",
  // heavy: armor - bigger flash + ~9 slower/heavier shards + ring
  artillery: "heavy",
  gunship: "heavy",
  hauler: "heavy",
  bulwark: "heavy",
  // shield: shield-collapse-first feel (cyan flash + collapsing ring)
  carrier: "shield",
  aegis: "shield",
  // cloak: violet fragmentation - more, faster, brighter shards, no ring
  phantom: "cloak",
  // charge: hot red/orange burst + ring
  batter: "charge",
});

// Frozen per-tier budgets (design/i136-combat-presentation.md sec 2.5).
// flash.size = peak world-space radius; life in seconds. shards.count is the
// pre-quality target; speed in u/s; ring.max = peak ring radius (null = none).
export const TIER_SPECS = Object.freeze({
  spark:  { flash: { size: 1.2, life: 0.18 }, shards: { count: 4,  speed: 6,   life: 0.32, size: 0.16 }, ring: null },
  shred:  { flash: { size: 1.8, life: 0.22 }, shards: { count: 6,  speed: 5,   life: 0.50, size: 0.20 }, ring: { max: 2.2, life: 0.35 } },
  heavy:  { flash: { size: 2.6, life: 0.30 }, shards: { count: 9,  speed: 3.5, life: 0.70, size: 0.28 }, ring: { max: 3.2, life: 0.45 } },
  shield: { flash: { size: 2.2, life: 0.30 }, shards: { count: 7,  speed: 4,   life: 0.60, size: 0.22 }, ring: { max: 3.0, life: 0.50 } },
  cloak:  { flash: { size: 2.0, life: 0.20 }, shards: { count: 12, speed: 7,   life: 0.40, size: 0.14 }, ring: null },
  charge: { flash: { size: 2.4, life: 0.24 }, shards: { count: 8,  speed: 6,   life: 0.40, size: 0.20 }, ring: { max: 2.6, life: 0.40 } },
  rock:   { flash: { size: 1.6, life: 0.24 }, shards: { count: 6,  speed: 4,   life: 0.50, size: 0.24 }, ring: null },
  boss:   { flash: { size: 5.0, life: 0.50 }, shards: { count: 20, speed: 5,   life: 0.90, size: 0.40 }, ring: { max: 8.0, life: 0.80 } },
});

export function tierFor(kind, type, size) {
  if (kind === "boss") return "boss";
  if (kind === "enemy") return ENEMY_TIER[type] || "shred"; // unknown type -> standard shred (never throws)
  if (kind === "asteroid" || kind === "comet") return "rock";
  return "shred";
}

export function sizeMulFor(kind, size) {
  if (kind === "comet") return 1.0; // comets already read big
  if (kind === "asteroid") return size === "L" ? 1.8 : size === "S" ? 0.8 : 1.2; // M is the default
  return 1.0; // enemy / boss
}

// Per-frame shard budget (pure): take() clamps to what is left, beginFrame()
// resets each sim frame so a single frame can never spawn more than max.
export class DestructionBudget {
  constructor(max) { this.max = max; this.left = max; }
  beginFrame() { this.left = this.max; }
  take(n) {
    const k = Math.max(0, Math.min(n, this.left));
    this.left -= k;
    return k;
  }
}
