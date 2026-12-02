# Scope Check - I127: Cockpit Boost Feel Pass

FROZEN.

## Problem (user intent, verbatim)
> "i like the cockpit view also, and some improvement can be done there as well."
Standing context: chase has the I70 damped boost FOV punch (68 -> 80) and the FPV frame
deliberately got NO boost response (I70 decision: "the boost punch deliberately does not
apply to the first-person frame"; cameraRig.js fov() returns the fixed cockpit fov; main.js
applies camera.fov per-frame in chase only). The cockpit is rigid and static while boosting -
no sense of speed in the view the user likes.

## Approach (render-only; no sim, no RNG, no assets, no DOM structure change)
- P1 cockpit boost FOV punch (the gap):
  - config: camera.cockpit.fovBoost = 68 (62 -> 68 = +6; gentler than chase's +12: an FPV
    punch has a higher disorientation cost, but still reads as speed).
  - cameraRig.js: new state fovCurCockpit (init = k.fov in constructor + cockpit reset());
    fov() returns it in cockpit mode; step() cockpit branch damps it with the SAME chase
    constant k = 1 - exp(-c.smoothing*dt) (I70 damping mirrored, frame-rate independent).
  - main.js: per-frame camera.fov = rig.fov() in ALL modes (was chase-only; cockpit was
    fixed so the guard existed; chase/rear behavior bit-identical - the guard only excluded
    cockpit; rear already passed because viewMode stays "chase").
- P1b streak width ramp: cockpit wind streaks (#vr-streak-a/b) transform scale 1 -> 1.05
  while boosting (damped exp(-6dt), render-only). Rest pose = scale 1 = current look
  unchanged; the baked gradient lines widen up to 5% (GPU-composited transform, 0 3D
  draw calls, 0 new DOM nodes).
- P1c debug probe: __vr.streaks() gains `scale` (streakScaleT); __vr.fov already live.
- Re-pin (documented, scope-approved): tests/cameraRig.test.js
  "I70: cockpit fov() is the fixed cockpit fov, boost or not" (hard-coded the I70 fixed-fov
  decision) -> replaced by two I127 tests: (1) rest = base fov, 600 boost steps -> fovBoost
  exact, 600 release steps -> base fov exact; (2) punch is projection-only (position/look
  identical with vs without boost, 300 steps). Test count 587 -> 588.

## Out of scope (I128 candidates)
- P2 muzzle/barrel emissive glow pulse on fire.
- P3 ~200 ms entry/exit fade on the V view toggle.
- Chase/rear fov values (68/80) untouched; I76/I77 invariants untouched.

## Acceptance
1. npm test green (588 after the documented re-pin; no other re-pins - grep first, expect none).
2. npm run build succeeds; dist under the 15,000,000 B ceiling (base 10,884,451 B / 118).
3. SMOKE127 (fresh ports 4359/9359, 1280x720 ?debug=1, single-arm headless CDP):
   boot VR / p95 frame < 25 ms / noNaN / console 0-0 / toggle to cockpit (V) /
   __vr.fov > 62 while __vr.boosting and damps back ~62 on release /
   __vr.streaks().scale > 1 while boosting and returns to ~1 on release /
   chase regression: fov damps toward 80 while boosting in chase.
4. RNG/sim untouched: golden twin-run green unmodified (render + config additions only).

## Files
- design/scope-check-I127.md (this doc, new)
- src/core/config.js (camera.cockpit.fovBoost)
- src/core/cameraRig.js (fovCurCockpit state + damping)
- src/main.js (per-frame fov all modes, streak ramp, probe)
- tests/cameraRig.test.js (I70 cockpit test -> two I127 tests)
- production/iterations.md (entry)