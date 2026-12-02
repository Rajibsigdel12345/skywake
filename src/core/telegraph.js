// Void Runner Flight - encounter telegraph (I119, POLISH P1 readability).
// Pure: no three.js, no DOM, no RNG. Given the ship's forward position and
// current speed, previews the encounter window that is about to begin (its
// start within `lead` seconds) so the HUD can show a what-is-coming chip.
//
// No new sim state: encounters.js is pure + stateless, so the upcoming
// window's type is recomputed on demand with the SAME branch the sim uses
// (budgetFor): enc.endless ? encounterForWrap : encounterFor. The preview
// therefore always matches what the field/enemy system will actually spawn.
import { encounterFor, encounterForWrap } from './encounters.js';

/**
 * @param {number} seed run encounter seed (field.seed)
 * @param {object} enc active encounter table (field.enc; the endless table
 *   in NG+ so the preview wraps exactly like the sim)
 * @param {number} z ship forward position (u)
 * @param {number} speed current forward speed (u/s; boost-aware, flight.speed)
 * @param {number} lead telegraph lead time (s) - chip visible window
 * @param {number} segLen world segment length (u) (CONFIG.world.segmentLen)
 * @returns {{type:string, winIdx:number, eta:number} | null}
 *   null when the next window boundary is not ahead within `lead`.
 */
export function telegraphFor(seed, enc, z, speed, lead, segLen) {
  if (!(z >= 0) || !(speed > 0) || !(segLen > 0) || !(lead > 0)) return null;
  const k = Math.floor(z / segLen);
  const winIdx = Math.floor(k / enc.winSegs);
  const boundaryZ = (winIdx + 1) * enc.winSegs * segLen; // start of the next window
  const eta = (boundaryZ - z) / speed;
  if (!(eta > 0) || eta > lead) return null;
  const next = enc.endless ? encounterForWrap(seed, enc, winIdx + 1) : encounterFor(seed, enc, winIdx + 1);
  return { type: next.type, winIdx: next.winIdx, eta };
}
