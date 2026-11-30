// Skywake - I58: campaign checkpoint save (highest level cleared).
// Pure: no three.js, no DOM.
//
// Shape (strict): JSON '{"cleared":n}' where n is an integer in [0, LEVELS].
// Anything else (garbage, non-object, wrong type, out of range) -> cleared 0.
// The level count is DERIVED from the sector table (single source of truth).
import { levelTable } from "./levels.js";

export const CAMPAIGN_KEY = "voidrunner-flight.campaign";

export function parseCampaign(raw) {
  const max = levelTable().length;
  let o = null;
  if (typeof raw === "string") {
    try { o = JSON.parse(raw); } catch (e) { o = null; }
  }
  if (typeof o !== "object" || o === null || Array.isArray(o)) return { cleared: 0 };
  const n = o.cleared;
  if (typeof n !== "number" || !Number.isFinite(n) || n !== Math.floor(n)) return { cleared: 0 };
  return { cleared: Math.max(0, Math.min(max, n)) };
}

export function campaignToRaw(c) {
  const max = levelTable().length;
  let n = c && typeof c.cleared === "number" && Number.isFinite(c.cleared) ? Math.floor(c.cleared) : 0;
  n = Math.max(0, Math.min(max, n));
  return JSON.stringify({ cleared: n });
}
