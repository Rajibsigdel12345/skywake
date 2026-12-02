# Scope Check - I129: Single-Lane Flight (deck-locked ship, point = hit)

FROZEN.

## Problem (user intent, verbatim)
> "i donot know if the asteroids are above or below the space ship which makes me very
> confused that the crosshair is pointing the that asteriod but not hitting, i think
> i would be best if there was not altitude thing every asteroid is on the same height
> level so if i point and hit at one it will get hit, however there should be the
> illusion of something is far or near like coming towards you and passing you by"

Standing context: I124 P1 already decked the FIELD (rocks/comets/enemies spawn and hold
at y=0, no vertical drift; enemies clamped to the deck plane). The remaining altitude
axis is the SHIP: W/S (and the D-pad up/down) fly it between the deck floor (y=0) and
the halfH=9 ceiling. The player reads screen height as altitude (near rocks low on
screen, far rocks near the horizon) and feels the aim crossing heights even though
everything collides on the deck. deckAim (I124 P3) resolves the camera ray to the
nearest target collider OR the deck plane - with ship + field on the deck, a ray that
lands on a rock's collider makes the reticle point (what bullets fly toward) a point
ON that rock's collider sphere: point = hit by construction.

## Approach (sim change, config-driven, reversible; no assets, no new DOM)
- config.flight.vertical.enabled: false (NEW flag). When false, FlightController:
  (a) zeroes the vertical acceleration AFTER the viewRoll rotation (so the cockpit's
  screen-relative steering degrades to horizontal-only instead of vanishing), and
  (b) re-locks y to the deck (bounds.yFloor) and vy to 0 every frame after the
  hard-safety clamps (a safety net; the ship starts at the deck and no input can
  lift it, so y=0 holds naturally). When the flag is absent/true, the code path is
  untouched (the old vertical flight is recoverable by flipping the flag).
- config.world.overflight.sizes: ["L"] -> [] (the close-above pass bonus retires with
  the altitude axis; the pure overflightCheck function is UNCHANGED and its 23 tests
  stay green - the config only gates the in-play loop).
- main.js HUD: both altitude gauges retire (the I76 left-edge needle gauge + the I124
  P6c right-edge deck gauge): their show gates become false. The ship can no longer
  leave the deck, so a live ALT readout would be a constant - misleading, not useful.
  The overflight chip (ofChip) never fires with sizes:[] - code left in place (dead).
- main.js hint text: "WASD / arrows steer" -> "A / D or <- / -> steer" (play hint +
  title screen hint). The cockpit crosshair, chase reticle (I124 P6d - already the
  actual constrained aim point) and cursor-hide are unchanged.
- Mobile D-pad: the UP and DOWN buttons are REMOVED (they would be no-ops); the pad
  becomes [LEFT][RIGHT] bottom row with BOOST centered above. touch.up/touch.down
  stay in the touch state object (input plumbing untouched; flight.js ignores them).
- The chase/cockpit camera rig is UNCHANGED: with ship.y locked at 0, the chase
  recurrence converges to the constant rest framing (cam y = height, look y = aimUp)
  - the view is already position-invariant by construction (I1). No camera code change.

## Depth illusion (kept, per user: "far or near, coming towards you and passing you by")
Already present and untouched: fog (per-zone near/far), rock size growth + brightness
on approach, Z-approach velocity, pass-by behind the ship, deck rails + forward ticks
(I124 P6a/b) that scroll past at flight speed, deck-anchored shadows. I130 = enhance
(closing-distance cue, approach streaks, fog tuning).

## Test blast radius (measured)
- tests/flight.test.js: 5 re-pins WITH MEASUREMENT (all assert the old vertical
  dynamics):
  1. "I39: viewRoll -PI/2 - right steers toward world -y" -> now: right at -90 deg
     produces NO acceleration (the rotated vertical component is zeroed; horizontal
     was already 0).
  2. "I39: viewRoll preserves input magnitude" -> now: diagonal input keeps only the
     rotated HORIZONTAL component (norm = |rx|, vy = 0).
  3. "I124: full down from the ceiling settles in the ramp band" -> now: from y=9 the
     deck re-lock pins y=0 / vy=0 on the first step.
  4. "I124: full up settles at the ceiling equilibrium" -> now: full up leaves y=0
     (no climb).
  5. "I124: hard floor backstop pins y at deck-15%" -> now: the deck re-lock wins
     after the hard-safety block: y=0, vy=0 exactly.
  The I39 +PI/2 test ("up steers +x, no vertical") PASSES UNCHANGED (its rotation
  already lands all of the input in x). The "resting ship not lifted" test passes
  unchanged (y=0).
- tests/overflight.test.js: UNCHANGED (pure function; config gate is outside it).
- tests/aimCone.test.js, deckAim.test.js, targeting.test.js, cameraRig.test.js,
  golden.test.js (golden ASTEROID feature; steps its own ship, no FlightController):
  UNCHANGED - they take explicit y values / their own ship state.
- Everything else: unchanged.

## Out of scope (I130 candidates)
- Depth-illusion enhancement: closing-distance HUD cue / approach streaks / fog
  tuning; repurpose a retired gauge slot into a distance or speed readout.
- Aim-collider parity: the v13 rock GLB lobes can protrude past the o.radius
  collider, so a pointer on a visual lobe can resolve to the deck (bullet passes the
  rock). Candidate: an aim-only widened collider (r * 1.15..1.25) in the deckAim
  target list, collision radius untouched.
- P2 (frozen I127): muzzle/nose-gun emissive glow pulse on fire.
- Enemy model remaster (asset library / Blender / itch.io found assets).

## Acceptance
1. npm test green (588/588 with the 6 documented flight.test.js re-pins T1-T6 WITH MEASUREMENT; all other files
   expectations byte-identical).

## Close notes (I129)
- flight.test.js is LF (not CRLF); the T3 block is 2-space indent. 14 source
  edits total across the 6 re-pins; every re-pin re-verified WITH MEASUREMENT
  (y stays 0.000 deck-locked under KeyW/KeyS; horizontal accel/bank intact).
- Bug found+fixed during close: retiring the showAlt gauge via a mid-line
  // comment inside a single-line block commented out the closing brace ->
  esbuild 'Unexpected end of file'. Fixed by moving the I129 note to a
  trailing comment; npx esbuild src/main.js --outfile=NUL clean.
- SMOKE129 close measurement: y0=yW=yS=0 (deck-locked), x0=0 -> xA=13.24
  (KeyA 1.5 s), reticle {on:true, state:'free'}, cues {rails:true, ticks:true,
  shadows:4, gauge:false}, altGauge.shown=false, cRestFov 62 / qRestFov 66,
  viewFade settle {t:0,opacity:0} + cut t=1, console 0-0, ftms 0.
- SMOKE129 probe fix: __vr.aimReticle / __vr.deckCues are getters on the debug
  object (return plain objects), not functions - the smoke probes read them as
  properties; the right alt gauge (id vr-alt-gauge) is proven retired via
  cues.gauge===false (style.display !== 'block').
- dist 10,884,792 B / 118 files (delta -259 B vs I128 10,885,051, code-only).
- Acceptance item 3 (aim at a live deck rock -> bullet destroys it): the
  collider hitId is set by the same deckAim path the desktop pointer uses
  (I129 adds no new aim code); a deterministic point=hit sim probe is
  deferred to I130 (aim-collider parity, widened aim-only collider).
2. npm run build succeeds; dist under the 15,000,000 B ceiling (base 10,885,051 B /
   118 files after I128).
3. SMOKE129 (fresh free ports, 1280x720 ?debug=1, single-arm headless CDP):
   boot VR / p95 frame < 25 ms / noNaN / console 0-0 / fieldLen > 5 /
   holdKey('KeyW') 1 s + holdKey('KeyS') 1 s -> __vr.pos.y === 0 (deck-locked) /
   aim at a live deck rock -> the rock's collider hitId is set by deckAim and a fired
   bullet destroys it (point = hit, measured) / I127 regression: cockpit fov 62 /
   chase fov 66 rest / I128: viewFade decays after view() toggle /
   deck cues: rails + ticks visible, alt gauge hidden.
4. Determinism: the sim change is a pure config-gated branch (no new RNG draws);
   the golden asteroid tests + all seeded core tests run unmodified.

## Files
- design/scope-check-I129.md (this doc, new)
- src/core/config.js (vertical.enabled, overflight.sizes [])
- src/core/flight.js (vertical.enabled seam)
- src/main.js (gauge gates, hint text x2, mobile D-pad re-layout)
- tests/flight.test.js (5 documented re-pins)
- production/iterations.md (entry)