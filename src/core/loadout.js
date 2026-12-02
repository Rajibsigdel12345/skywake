// Skywake - I115: weapon loadout core (content roadmap MORE-CONTENT P1).
// DOM-free, three-free. The player picks a starting weapon at the menu; the
// choice persists across runs (localStorage key "skywake.loadout") and is NOT
// reset on restart(). The standard loadout is bit-identical to the base twin
// cannon (fireMul 1, dmgMul 1, bolts [-1,1]) so the causal default path is
// unchanged.
//
// A loadout def = { id, name, fireMul, dmgMul, bolts }:
//   - fireMul scales the fire interval (folded into rateMul at the main.js
//     combat call site: effective rate = rapidRate * fireMul)
//   - dmgMul scales each bolt's damage (c.cannon.dmg * dmgMul)
//   - bolts are the x-muzzle multipliers: mirrored pair [-1,1] for the twin,
//     [0] for a single center bolt.
// parse/def/mul/bolt helpers are pure + defensive: any garbage, missing, or
// non-finite input falls back to the standard twin (bit-identical default).
import { CONFIG } from "./config.js";

const DEFAULT_ID = "standard";

export function parseLoadout(raw, cfg = CONFIG) {
  if (typeof raw !== "string" || raw.length === 0) return DEFAULT_ID;
  const w = weaponDef(raw, cfg);
  return w && w.id === raw ? raw : DEFAULT_ID; // case-sensitive exact match
}

export function weaponDef(id, cfg = CONFIG) {
  const table = (cfg && cfg.loadout && cfg.loadout.weapons) || [];
  for (const w of table) if (w.id === id) return w;
  for (const w of table) if (w.id === DEFAULT_ID) return w; // fallback -> standard
  return { id: DEFAULT_ID, name: "STANDARD", fireMul: 1, dmgMul: 1, bolts: [-1, 1] };
}

export function fireMulFor(w) {
  const v = w && w.fireMul;
  return (typeof v === "number" && isFinite(v) && v > 0) ? v : 1;
}

export function dmgMulFor(w) {
  const v = w && w.dmgMul;
  return (typeof v === "number" && isFinite(v) && v > 0) ? v : 1;
}

export function boltOffsets(w) {
  const b = w && w.bolts;
  return (Array.isArray(b) && b.length > 0) ? b : [-1, 1];
}
