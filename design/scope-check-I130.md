# Scope check - I130: point = hit direct aim (lock cone + lead aim)

## Problem
I129 made the flight single-lane (deck-locked ship, point = hit), removing the
vertical axis. The remaining "I point at it but it misses" factors:
1. GUN'S REACH: the deckAim reticle is a bounded gun sight (aim cone
   maxYaw 0.5 / maxPitch 0.4) - wide/closing rocks clamp out of reach.
2. SMOOTHING LAG: damp 14 lags pointer snaps by ~4u at 50 ms.
3. LEAD: bullets fly muzzle->reticle with world velocity V + d*95; a target
   closing at -20..-24 u/s is already PAST the aim point by the time the
   bullet arrives (approach t ~ 0.2-0.3 s => 4-7u of lead error).

## Diagnosis (measured - .evidence/diag130b.mjs / diag130c.mjs, real chase pose)
- The previous hypothesis (v13 rock GLB lobes protruding past the o.radius
  collider) is DISPROVEN: the unit bounding sphere is exact
  (boundingSphere r = 1.0000, max vertex distance = 1.0000).
- Measured miss factors (chase rest pose: cam (0, 8.5, -13.5) looking at
  (0, 1.8, 12), fov 66, ship at origin flying +z):
  1. YAW CLAMP (binding). Rock z=+30, lateral offset mx: the legacy cone
     starts clamping at mx=18 (tYaw -0.540 > 0.5) -> settled xErr -1.94
     (rock r=1.5, reticle OUTSIDE the collider), worsening to -10.37 at mx=30.
     A closing rock (x=+8) starts clamping at z<=15 (xErr -2.56 @10 -> miss).
     The lock cone (maxYaw 1.1, maxPitch 0.7): no clamp anywhere in-arena
     (xErr <= -0.86, always inside the collider); clamp onset |x| = z*tan(1.1)
     = 58.9 @z30 / 19.6 @z10 - off-arena.
  2. SMOOTHING LAG (secondary). Pointer snap: damp 14 -> xErr -3.94 @50 ms,
     -1.94 @100 ms, -0.48 @200 ms; damp 24 -> -2.38 / -0.71 / -0.06. Pure
     exponential, no overshoot.
  3. The steady-state xErr of -0.2..-0.5 is NOT a defect: the reticle aims at
     the collider's NEAR-SURFACE point (camera-ray intersection) and the
     bullet passes through that point = a hit.
  4. LEAD ERROR (diag130c): legacy aim at a closing rock - bullet misses by
     6.0 u (x=8 z=10 vz=-20) and 4.96 u (x=18 z=30 vz=-20). CORRECTION from
     the first draft: there is NO sign bug in the lead math - the first
     diag script had a spread typo ({...pos, ...vel} let velocity keys
     overwrite position keys, aiming at a phantom target BEHIND the ship).
     With an explicit target the closed-form lead hits all 4 diag cases
     (head-on t=0.233 / lateral moving t=0.283 / static / closing t=0.117).

## Change (pure core, no new RNG, config-gated)
### P1 lock cone (reach)
- src/core/config.js: NEW aim.lockCone = { maxYaw: 1.1, maxPitch: 0.7 }.
- src/core/deckAim.js: after collider resolution, when a target is locked
  (hitTgt !== null) and coneCfg.lockCone exists, clamp + smooth with the lock
  cone (coneCfg merged with lockCone); deck-plane points keep the legacy cone
  - the free aim stays a bounded gun sight, a locked rock is always reachable.
### P2 smoothing lag
- src/core/config.js: aim.damp 14 -> 24 (legacy sight bound untouched).
### P3 lead aim (the bullet passes the moving target centre)
- src/core/leadAim.js (NEW, pure): leadDir(muzzle, shipVel, target, speed).
  combat.js fires with world velocity V + d*S; solving
  M + (V + dS)t = C0 + (W-V+V)t gives A = S^2 - |U|^2 (U = W - V,
  a = C0 - M) and the positive root t = (a.U + sqrt((a.U)^2 + A|a|^2)) / A,
  d = (a + Ut) / (St). S > |U| always holds in-game (95 u/s cannon > max
  relative approach). Returns null when degenerate (a2 < 1e-12 or A <= 0) so
  the caller falls back to the sight direction.
- src/core/deckAim.js: step() now returns lead - leadDir from the CENTRELINE
  muzzle (ship.x, ship.y + cannon.muzzle.y = -0.1, ship.z + cannon.muzzle.z
  = +1.4; the twin offsets mirror to x=0) with the ship velocity and the hit
  target's x/y/z + vx/vy/vz; null when no target.
- src/main.js (3 edits): (a) the aimTg targets pushed into deckAim carry
  vx/vy/vz (field items already have them); (b) the deckAim ship argument
  gains vx: flight.vx, vy: flight.vy, vz: flight.speed; (c)
  pointerAim = ra.lead || ra.dir (locked moving target -> led direction;
  deck free-aim and degenerate lead keep the sight direction). curAim =
  tg.aim || pointerAim untouched - explicit lock-on still wins.

## Blast radius
- Aim path only: no sim change (combat.js UNCHANGED - the lead is folded
  into the aim direction the bullet already uses), no assets, no new RNG
  draws, dist growth ~2 KB (one small new module + edits).
- The reticle STILL projects deckAimPoint (the sight) - the crosshair marks
  where the gun points; the bullet flies ra.lead through the moving target.
- Mobile (TOUCH_UI): untouched (deckAim is bypassed; lock-on / free +Z paths
  unchanged). Cockpit view: same pipeline, lock cone + lead apply in both.
- aimCone.js untouched (legacy module, no longer in the active pipeline).
- The old SET() helper in tests/deckAim.test.js silently dropped coneCfg -
  fixed to pass it through (undefined => step()'s CONFIG.aim default,
  bit-identical for all pre-I130 tests).

## Acceptance
1. npm test green (598/598 = 588 pre + 6 leadAim + 4 deckAim). New tests:
   leadAim.test.js: (a) head-on lead hits the moving centre; (b) lateral
   moving target; (c) static target (lead == sight); (d) 60fps discrete
   trajectory sim with combat.js rules reaches the collider; (e) degenerate
   (target at muzzle) -> null; (f) S <= |U| -> null.
   deckAim.test.js: (a) wide rock (18,0,30) from the real chase pose -
   legacy cone clamps (clamped=true, yaw pinned -0.5), lockCone unclamped
   and the gun swung past the legacy bound; (b) lead aim - a discrete 60fps
   bullet sim with the EXACT combat.js rules (world vel V + d*95 from the
   centreline muzzle) reaches the moving rock collider (minD <= r + 0.12);
   (c) closing rock x=+8 z=10 - lockCone unclamped + lead forward
   (lead.z > 0.5), legacy clamps; (d) lockCone configured but the ray misses
   every target -> the deck point keeps the legacy cone (yaw pinned +0.5),
   lead null.
2. npm run build succeeds; dist under the 15,000,000 B ceiling (re-baseline
   WITH MEASUREMENT vs 10,884,792 B / 118 files).
3. SMOKE130 (headless CDP, ?debug=1): boot -> PLAYING, console 0-0; reticle
   'free' with the pointer centred; pointer hard-right hold -> __vr.aim.x <
   -0.4 (the gun swings hard right, finite); pointer released -> aim returns
   to the nose (z > 0.95); I129 deck lock (y=0 under W/S) + I127/I128 view
   regressions hold.
4. Deploy gh-pages + LIVEVERIFY130 sha16 on the 4 touched dist files
   (config.js, core/deckAim.js, core/leadAim.js, main.js).

## Files
- design/scope-check-I130.md (this doc, rewritten - supersedes the
  disproven widened-collider draft and the first-draft P3 sign-bug section)
- src/core/config.js (aim.damp 24, aim.lockCone)
- src/core/deckAim.js (cone selection + lead output)
- src/core/leadAim.js (NEW - closed-form lead direction)
- src/main.js (aimTg velocities, ship velocity, pointerAim = lead || dir)
- tests/leadAim.test.js (NEW - 6 tests)
- tests/deckAim.test.js (SET coneCfg pass-through + 4 tests)
- production/iterations.md (entry)
