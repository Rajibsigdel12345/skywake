// I18: pure run-stats + end-of-run score summary computation (vertical-slice
// step 9, doc section 12). No DOM, no three.js - unit-testable.
//
// runSummary() takes the frozen end-of-run state (captured by main.js the
// moment the run ends) and returns the display-ready summary. Sector math
// reuses the same window mapping as the HUD readout (I15):
// winIdx = floor(floor(z / segmentLen) / winSegs).
import { CONFIG } from "./config.js";
import { windowInfo } from "./encounters.js";

// Format sim seconds as "M:SS", e.g. 59 -> "0:59", 3723 -> "62:03".
export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return m + ":" + String(s % 60).padStart(2, "0");
}

// state: { z, score, kills, time, bossKilled, best, seed, enc }
// returns: { score, newBest, best, distance, sector, sectorName, time, kills, bossKilled }
// sector is 1-based display (S1..S5); sectorName is the sector's display name.
// newBest is true only when score strictly exceeds the previous best; best is
// the resulting (max) best for persistence.
export function runSummary(state) {
  const wNow = Math.floor(Math.floor(state.z / CONFIG.world.segmentLen) / CONFIG.encounters.winSegs);
  const wi = windowInfo(state.seed, state.enc, wNow);
  const prevBest = Math.max(0, state.best || 0);
  return {
    score: state.score,
    newBest: state.score > prevBest,
    best: Math.max(state.score, prevBest),
    distance: Math.round(state.z),
    sector: wi.sector + 1,
    sectorName: wi.sectorName,
    time: fmtTime(state.time),
    kills: state.kills,
    bossKilled: !!state.bossKilled,
  };
}
