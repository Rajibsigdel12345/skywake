// I112: HUD de-emphasis during the boss window + narrow-viewport breakpoint.
// Pure decision logic (no DOM, no three) - render-only: the DOM layer applies
// an opacity class / font sizing; the sim is untouched.

/**
 * Is the boss window open?
 * Mirrors the Warden banner window: ahead (approach banner) -> active
 * (engagement, boss alive) -> destroyed down-beat (wardenDownT > 0).
 *
 * @param {{screen?:string, wardenDownT?:number, status?:string, bossAlive?:boolean}} st
 * @returns {boolean}
 */
export function bossWindowActive(st) {
  if (st.screen !== "play") return false;
  if ((st.wardenDownT || 0) > 0) return true; // destroyed down-beat
  if (st.status === "ahead") return true; // approach banner
  if (st.status === "active" && st.bossAlive) return true; // engagement
  return false;
}

/** Narrow-viewport readability breakpoint (CSS px). */
export function isNarrow(w) { return w < 560; }
