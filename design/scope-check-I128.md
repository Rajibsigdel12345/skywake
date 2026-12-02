# Scope Check - I128: View-Toggle Fade (dark-dip on the V cut)

FROZEN.

## Problem (user intent, verbatim)
> (carried from the I127 frozen out-of-scope list) "P3 ~200 ms entry/exit fade on the V view toggle."
Standing context: the V key (and the VIEW button / settings segment / __vr.setView) hard-cut
between the chase and cockpit cameras via applyView() (main.js L1544). The cut is instant -
a jarring snap between the third-person warship and the FPV eye. The I127 scope doc froze this
as the top I128 candidate.

## Approach (render-only; no sim, no RNG, no assets, 1 DOM node, 0 3D draw calls)
- A single full-screen dark-dip overlay #vr-view-fade (position:fixed;inset:0;z-index:8;
  pointer-events:none;background:#04060c;opacity:0). Sits above the WebGL canvas, below the
  cockpit streaks (z9) and crosshair (z10) - it darkens the scene at the moment of the cut,
  never occludes a HUD element permanently (transient, max opacity 0.4, ~220 ms).
- applyView(v): capture `wasMode = viewMode` before the switch; after `viewMode = v`, if
  `wasMode !== v` set `viewFadeT = 1`. Re-applying the SAME mode (boot sync, settings no-op,
  __vr.setView of the current mode) does NOT fire. setRear() (look-behind) is a SEPARATE path
  (rig.setMode, no applyView) and is intentionally NOT faded - it is a hold-key glance, not a
  committed mode change.
- Render loop (render-fn body, always running): if viewFadeT > 0 -> viewFadeT = max(0,
  viewFadeT - dt/0.22); overlay opacity = (viewFadeT * 0.4).toFixed(3). Brightest at the cut
  (0.4), linear decay to 0 over ~220 ms -> masks the snap.
- __vr.viewFade() debug probe -> { t: viewFadeT, opacity: parseFloat(el.style.opacity) }.
- No unit test: render-only, follows the I127 streak-ramp precedent (no core/sim change).
  Test count stays 588.

## Out of scope (I129 candidates)
- P2 muzzle/nose-gun emissive glow pulse on fire (cockpit firing feedback).
- Altitude/height flattening with a depth illusion (the recurring aim-confusion pain).
- Enemy model remaster via Blender MCP / asset library.

## Acceptance
1. npm test green (588/588; no re-pin - this is render-only, grep first, expect none).
2. npm run build succeeds; dist under the 15,000,000 B ceiling (base 10,884,755 B / 118).
3. SMOKE128 (fresh ports 4361/9361, 1280x720 ?debug=1, single-arm headless CDP):
   boot VR / p95 frame < 25 ms / noNaN / console 0-0 / fieldLen > 5 /
   setView('chase') + settle -> __vr.viewFade().t ~0 ->
   __vr.view() (chase->cockpit) -> __vr.viewFade().t ~1 (synchronous cut trigger) ->
   settle ~350 ms -> __vr.viewFade().t ~0 and opacity ~0 (decay complete) /
   I127 regression: cockpit rest fov 62 + streak scale 0 -> boost punch; chase rest fov 66.
4. RNG/sim untouched: golden twin-run green unmodified (render + DOM addition only).

## Files
- design/scope-check-I128.md (this doc, new)
- src/main.js (viewFadeEl DOM + viewFadeT state, applyView trigger, render-loop decay, probe)
- production/iterations.md (entry)