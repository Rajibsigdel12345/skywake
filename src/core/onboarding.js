// Skywake - I111: onboarding/first-run pass. Pure: no three.js, no DOM, no RNG.
//
// createOnboarding(steps): an ordered first-run script. Each step is either
// time-based ({id, at, text}: due at runT >= at) or event-based ({id, event,
// text, fallback?}: due on event; auto-fires at runT >= fallback so the
// script never stalls). Strict order: only the PENDING step can fire.
// seen=true -> inert (main.js skips creation for seen browsers; flag for tests).
//
// telegraphText(z, speed, nextName, zEnd, lead): the next level boundary is
// within lead seconds of travel at the current speed -> return nextName.
export function createOnboarding(steps, seen = false) {
  const st = { i: 0, seen: !!seen, steps: steps.slice() };
  return {
    tick(runT) {
      if (st.seen) return null;
      const s = st.steps[st.i];
      if (!s) return null;
      if (s.at !== undefined) { if (runT >= s.at) { st.i++; return s; } return null; }
      if (s.fallback !== undefined && runT >= s.fallback) { st.i++; return s; }
      return null;
    },
    onEvent(ev) {
      if (st.seen) return null;
      const s = st.steps[st.i];
      if (!s || s.event !== ev) return null;
      st.i++; return s;
    },
    done() { return st.i >= st.steps.length; },
    ids() { const a = []; for (let k = 0; k < st.i; k++) a.push(st.steps[k].id); return a; },
  };
}

export function telegraphText(z, speed, nextName, zEnd, lead) {
  if (!nextName || zEnd === null || zEnd === undefined) return null;
  if (zEnd - z <= Math.max(speed, 0) * lead) return nextName;
  return null;
}
