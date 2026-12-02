# Scope check - I134: Point=Hit end-to-end proof + depth-illusion pass (FROZEN)

## User direction (verbatim, this iteration's driver)
> "i would be the best if there was not altitude thing every asteroid is on the
> same height level so if i point and hit at one it will get hit, however
> there should be the illusion of something is far or near like coming towards
> you and passing you by and such that would be the better game direction."

The altitude axis was removed at I124 P1 (deck lock: all asteroids y=0,
combat-deck clamp) and the point=hit pipeline exists (I124 P3 deckAim + I130
P3 lead aim). What the user still reports is CONFUSION, not a miss: no spatial
read on approach. So this iteration (1) PROVES the pipeline end-to-end with a
deterministic test of the user's exact scenario, and (2) makes approach/pass-by
READABLE so the flat deck feels like depth.

## P1 - Point=Hit end-to-end verification (tests/pointHit.test.js, NEW)
The existing unit tests pin deckAim in isolation and combat in isolation. The
user's scenario has never been pinned as a chain. New deterministic tests:

1. STATIC ROCK: chase camera at its converged rest pose (CameraRig, mode
   chase, stepped to convergence - the rig's z-invariance makes the pose
   exact); a crafted L rock on the deck ahead (field.items.push, the I125
   debug-hook pattern, radius 2.6). NDC computed by pinhole projection of the
   rock centre into the camera (pure math in the test, no three.js: view
   basis from cam pos/look, perspective divide with rig.fov()/aspect).
   deckAim.step x2 (damp 24 converges) -> ra.lead||ra.dir fed as combat
   input.aim with fire=true; step flight+field+combat N frames; assert the
   rock's hp hits 0 (destroyed).
2. MOVING ROCK (closing, -20 u/s vz, lateral drift): same chain; assert
   destroyed. This is the lead-aim case (I130 P3) proven through combat.
3. OFF-AXIS ROCK (lateral x within the arena, ~+14u): assert destroyed -
   the bounded gun sight reaches it (lock cone 1.1/0.7 when a collider is
   on the ray).
4. NEGATIVE CONTROL: rock BEHIND the cone reach (far off-axis) must NOT be
   hit by free-aim - pins the "bounded gun sight, never a free cursor"
   contract (clamped === true, rock survives).

Projection helper lives in the test file only (test-local; not a new core
module - the browser path already has its own three.js projection in
main.js updateAimReticle). If any of these FAIL, the failure is the bug:
fix the pipeline (deckAim/combat), not the test.

## P2 - Approach streaks (the "coming at you / passing you by" illusion)
Render-only pooled streaks on fast-closing hazards:

- Geometry: one shared elongated cone (THREE.ConeGeometry, unit, pointed at
  the viewer) + one shared additive MeshBasicMaterial (depthWrite false,
  transparent, per-mesh opacity). NO new assets, NO materials beyond the two.
- Pool: 24 streak meshes (one per potential binding), created hidden, 1 draw
  call each while visible, 0 at rest. Bound per frame to items with
  closingSpeed > 30 u/s AND range < 55 u: closingSpeed = -dot(relVel,
  dirShipToObj), relVel = o.v - ship.v, for asteroids (comets, golden,
  fragments) and enemy bullets. Cap: nearest 24 by closing speed * range.
- Look: streak runs from just behind the object (toward the ship) to a tail
  length = clamp(closing * 0.22, 1.5, 9) u behind it, aligned with the
  object's velocity direction (the direction it came from), opacity =
  clamp((closing-30)/40, 0, 1) * 0.35. Reads as motion blur / speed lines,
  strongest on the fastest approachers - exactly "something is coming at
  you"; as the object passes the ship the closing speed goes negative and
  the streak fades out - "passing you by".
- Gate: skipped entirely when settings.quality === "low" (the existing dpr
  quality setting; values checked at implementation - if the setting is
  numeric-only, gate on dprCapFor(value) < 1.5 instead). Zero core sim
  change: the pass reads field.items + flight state only, writes meshes.
- Determinism: pool binding is a pure function of (items, flight, runTime);
  streaks never affect sim state. Causal/playframe/pwa close markers stay
  byte-identical (render-only); re-run the close-gate to confirm.

## P3 (stretch, only if P1+P2 land clean) - pass-by whoosh SFX
- audio.js: new cue "whoosh" in SFX_CUES + MIN_GAPS { whoosh: 450 } +
  synthesis (noise buffer through a bandpass with a 120->400 Hz->90 Hz
  sweep, ~260 ms, gain ~0.05 - follows the existing boom/graize synth
  patterns; "must never break the sim" try/catch pattern).
- main.js trigger: when an item's range crosses the ship's near band
  (20 -> < 20 u) with closingSpeed > 30 at the crossing, sfx.play("whoosh").
  Per-item armed/disarmed state in a render-side Map (cleared on item
  death, capped size). No core change.

## Out of scope
- No altitude/vertical axis (the deck lock is deliberate - I124 P1).
- No camera rework (the z-invariant chase rig is pinned; cockpit feel is a
  separate iteration).
- No asset changes (all GLB pins / fleet totals / assetPerf stay EXACT).
- No config changes unless P1 fails and the fix requires a lever - then it
  is measured + re-pinned WITH MEASUREMENT like every prior lever.

## Acceptance bar
1. npm test: 607 + 4 (P1) + any P2/P3 tests, all green.
2. npm run build: succeeds; dist rebaselined WITH MEASUREMENT (expected
   +small KB from P2/P3 code only; ceiling 15,000,000 B unchanged).
3. SMOKE134: clone .evidence/I133/smoke133.cjs -> smoke134.cjs, fresh ports
   (4399/9399 + base arm), POST = new dist, BASE = previous dist; both arms
   boot VR 14 s god / ft<25 / noNaN / console 0-0; streaks visible in the
   debug probe (expose a __vr.streakCount() debug getter for the smoke).
4. Close-gate: causal495/causal483/playframe/pwa markers byte-identical
   (render-only iteration - zero re-pins expected; if any marker moves,
   investigate before proceeding).
5. Deploy gh-pages (worktree pattern) + LIVEVERIFY134 (changed files on the
   live site size+sha EXACT) + iterations.md CRLF append + close commit.
