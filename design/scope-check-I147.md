# scope-check-I147 - FLAT DECK: aim-reliability + altitude-illusion pass (FROZEN)

## User complaint (verbatim, the recurring #1)
> "i donot know if the asteroids are above or below the space ship which makes me
> very confused that the crosshair is pointing at the asteroid but not hitting...
> i think it would be best if there was not altitude thing, every asteroid is on
> the same height level so if i point and hit at one it will get hit, however
> there should be the illusion of something is far or near like coming towards
> you and passing you by"

## Diagnosis (code-measured, I146 tree a6fb710)
- I124 already decks asteroids/comets/enemy spawns (y=0) and I129 deck-locks the
  ship; I124 P6a/b already draws deck rails + range ticks + L/M rock shadows.
- The miss is AIM RESOLUTION, not the sim plane:
  1. deckAim resolves the pointer as a strict camera ray vs EXACT target spheres
     (raySphere, r = o.radius). A M rock (r ~1.5) at 30u is a 2.9-deg target on
     screen; any hand jitter / reticle damp lag (damp 24) makes the ray miss the
     exact sphere -> falls back to the deck plane -> the bullet flies to a deck
     point that misses the rock. The reticle (deck point) reads as "pointing at
     the rock" while the shot passes beside it.
  2. Fragments: asteroidField.fragment() gives vy = o.vy + sin(ang)*burst
     (3..7 u/s) -> shards drift OFF the combat deck seconds after the parent
     dies -> untargetable by the flat sight (free-aim maxPitch 0.40 reach at
     close range ~4u) and they read as "above/below" the ship.
  3. Chase cam (height 8.5, aimUp 1.8) looks ~4 deg UP: distant deck rocks
     project well above the ship -> the same-plane field reads as an altitude
     field.
- Lead aim (I130 P3) already intercepts a resolved collider exactly, so
  "point = hit" reduces to: make the ray resolve to the rock the player means.

## Direction (user-specified): FLAT DECK
No combat altitude. All destructibles live on the y=0 combat plane. Depth = Z
only (rocks come from far, pass the ship by - the existing near/far illusion,
kept). The aim pointer snaps to the rock the player is pointing at.

## Levers
### P1 - AIM SNAP (core, deckAim.js + config.js)  [THE fix]
When the strict ray-sphere pass misses every collider, a second pass takes the
target with the MINIMUM ray->centre angle among targets ahead of the camera;
if that angle <= CONFIG.aim.snap (0.16 rad ~ 9 deg) it becomes the resolved
target (lockCone applies, lead aim fires through its centre). Resolution point
= ray vs inflated sphere (r + snapPad 0.75), else the target centre.
- Deterministic: field order iteration, strict < angle compare, first wins; no RNG.
- Output gains `snapped` (bool) for the P3 cue.
- CONFIG.aim.snap = 0 / snapPad default 0.75: snap=0 -> bit-identical legacy path.
- Snap candidates exclude kind==="powerup" (main.js passes kind in aimTg; the
  strict pass is unchanged - it keeps its exact current behaviour).

### P2 - FRAGMENTS DECKED (core, asteroidField.js)
fragment(): vy output -> 0 (ang/burst draws KEPT in the RNG stream - I124
"draw kept, output decked" pattern). Radial x/z burst unchanged. The combat
plane is then provably flat: spawn-decked (I124), fragments decked, enemy
in-flight clamp (I124 P5e), aegis keeps its signature vertical orbit (it is a
shield-escort, not a rock; reachable via lockCone + P1 snap).

### P3 - TARGET-LOCK RETICLE CUE (render-only, main.js)
Chase reticle + cockpit crosshair switch colour when the ray/snap resolved a
collider (deckAimHitId !== null): blue = free deck sight, AMBER = shot-will-hit
(target resolved; lead aim engaged). Style-only, 0 new DOM nodes, 0 draw calls.
This is the player-facing read for "point = hit".

### P4 - DECK READABILITY (camera, chase config + MEASURE)
aimUp 1.8 -> 1.1, height 8.5 -> 7.6 (look pitch 4.0 deg -> 2.4 deg up). The
deck rails/ticks/shadows occupy more of the lower frame; distant rocks sit
closer to the ship in screen-y -> "same plane" reads. GATE: pure-math screen-
projection probe (rig sim + projection) - ship must stay in the lower third
(ship screen y > 0.55 of frame) and the z=30 rock screen-y gap vs ship must
SHRINK (delta measured). C1-revert on gate fail. Cockpit untouched.

### P5 - PACE (MEASURE-ONLY decision)
Re-run the I126pace closing-speed probe on the I147-L2 tree. HOLD unless
closing p50 > 21 u/s; if the user's "too fast" persists after the aim fix, the
lever is world.asteroids.approach [4.5,7.5] -> [4.0,6.8] WITH MEASUREMENT.
Aim reliability is the primary difficulty lever this round.

## Pre-registered gates
- T1 unit: snap resolves a 0.10-rad-off rock at 20u (r1.5); does NOT resolve a
  0.30-rad miss; min-angle wins of two; ahead-only (no behind-target snap);
  powerup excluded; snapped flag; snap=0 bit-identical; determinism twin-run.
- T2 unit: fragment vy === 0 (decked), vx/vz burst intact; determinism pin.
- G1 SMOKE: console 0-0, no NaN, chase+cockpit screenshots, cursor none,
  reticle colour flip verified via __vr probe (aimHit + reticle state).
- G2 projection probe: P4 gate numbers above (measured, committed to .evidence).
- G3 npm test green; npm run build clean; dist WITH MEASUREMENT (ceiling
  15,000,000 B, headroom ~4.5 MB - no re-pin expected).
- C1 stable tag: stable-i146 @ a6fb710 (pre-L1).

## Out of scope (documented deferrals)
- Aegis orbit plane change (identity behaviour; snap makes it aimable).
- New assets, enemy types, WebGPU changes.
- Vertical flight re-enable (I129 flag stays false).
- AI-tab validation (ChatGPT/DeepSeek tabs were closed; the design follows the
  user's own stated direction verbatim - see complaint block).

## Sub-iterations
- I147-L1: P1 + P2 (core + unit tests) + SMOKE. commit + push.
- I147-L2: P3 + P4 (render + projection probe + 1 screenshot pair) + SMOKE.
- I147-L3: P5 pace decision + close (SMOKE, deploy, LIVEVERIFY, iterations.md).
