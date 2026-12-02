# Scope check - I132: threat awareness (360-deg radar + behind-cull extension)

## Problem (user, verbatim)
> "when the player goes to the very far it cannot see all the way back can it not be like same view angle wherever the ship moves"
> "i don't know if the asteroids are above or below the space ship which makes me very confused that the crosshair is pointing at the asteroid but not hitting"

PROBE132 (.evidence/probe132.cjs, ports 4368/9368) established:
- The chase/cockpit rigs are position-invariant by construction (pinned test: z=0 vs z=12345.7 EXACT); the "same view angle wherever the ship moves" property already holds.
- The OS cursor is ALREADY hidden in play (body:auto->none / canvas:auto->none; implemented since I66 P2 + I76 P5) - the queue sub-item is a verified no-op.
- The real gap: hazards are POOLED (destroyed) 24 u behind the ship (world.cullBehind), and nothing tells the player what is coming from behind or beside. The rear view (hold C) exists but shows an empty void because everything behind is already culled.

## Consultation (ChatGPT, chat /c/6b102ccd-0708-83ec-bc31-12af34ac764a - PLAYED the game, verdict)
"The camera is not the problem. Threat awareness is."
- (B) STRONGLY RECOMMENDED: small persistent 360-degree threat radar HUD - nearby enemies/asteroids/projectiles, colors/shapes per type, ship center, forward-up.
- (A) SELECTIVE YES: extend the behind-ship hazard cull 24 -> ~100-120 u + enough fog visibility for the rear view to be useful; keep the enemy cull independently configurable.
- (D) ADD: keep the existing screen-edge pips, prioritized by proximity/danger (already rear-first in hazardPips.js - no change needed).
- (C) AVOID: auto-glance-behind (disorienting, fights aiming). C stays a MANUAL rear view.
- Cheap-feel warnings: auto camera rotation; radar pips too far to matter; rendering hundreds of distant objects just to populate the rear view; treating all off-screen objects equally.

## Design (per ChatGPT B + selective A + D; C avoided)
1. src/core/radar.js NEW (pure: no three, no DOM): radarBlips(ship, items, bullets, range, maxBlips) ->
   normalized dial blips (nx, ny in [-1,1], dist, kind). Ship at center, forward (+z) UP.
   Deterministic priority when capped: threat class (boss > enemy > bullet > comet > asteroid/fragment), then distance.
   Dead items excluded; blips beyond range excluded.
2. src/core/config.js (CRLF, count-asserted patches):
   - NEW radar block { range: 100, maxBlips: 24, size: 88 } (size = render-layer px only).
   - world.cullBehind 24 -> 115 (radar.range 100 + 15 margin, so blips at the dial edge still exist in the field).
   - world.enemyCullBehind stays 60 (I14 doc-6 fire-arc lever, untouched); enemies > 60 u behind are no
     longer a threat and are absent from the radar by design.
   - landmarks.cullBehind 24 (separate block) untouched.
3. src/main.js (CRLF) render layer: 88x88 canvas dial at top:60px;right:14px (below hudTR; the right-50%
   zone is free - altGauge is I129-retired, showAlt=false). Draw per frame while playing: dial rings +
   forward tick + rear arc, center ship triangle, blips by type (asteroid 3px #9fb4cc / fragment 2px /
   golden 3px #ffd76a / comet 4px #5fe0ff / enemy 5px #ff5d5d square / boss 7px / bullet 2px). Hidden on all
   menu screens (same gate as the pips). __vr.radar debug probe {count, canvas, shown}.
4. Pips (D): NO change - hazardPips.js already rear-first, nearest within class, cap 8.

## Why cullBehind 115 is cheap (the "rendering hundreds of distant objects" warning, addressed)
- Items behind the ship in the forward view are FRUSTUM-culled by three.js: +0 draw calls in chase/cockpit.
- Simulation cost: items live (115-24)/closing (~20 u/s) ~= 4.5 s longer behind the ship ~= +25 live items
  on average (field iteration only; SMOKE132 measures the live count vs maxConcurrent 48 and frame cost).
- Fog already renders them in the rear view: rear camera (ship +13.5) to item at -115 u ~= 128 u;
  linear fog near 58 / far 300 -> ~29% haze, fully visible. NO fog change, NO re-pins.

## Blast radius
- config: 1 new block + 1 value (cullBehind). asteroidField.test.js:204 reads C.cullBehind SYMBOLICALLY
  (adapts, no re-pin); enemies/landmarks/pips tests untouched (enemyCullBehind 60 unchanged).
- No RNG stream changes (culling happens in step() after all draws).
- main.js: +1 canvas node, +~1.5 KB render code. No new 3D draw calls, no assets, no audio.
- .evidence/ scratch stays untracked.

## Acceptance
1. tests/radar.test.js NEW: dial geometry (forward=up, behind=down, left/right), range filter, dead filter,
   cap + threat priority, determinism. npm test green (598 + new), re-pin only WITH MEASUREMENT if any
   velocity/cull pin breaks.
2. npm run build; dist re-baselined WITH MEASUREMENT vs 10,885,583 B / 119 (ceiling 15,000,000 B).
3. SMOKE132 (ports 4369/9369): console 0-0; radar canvas visible in PLAYING, blip count > 0 within ~4 s;
   live item count < maxConcurrent sustained; rear view (hold C) still snaps; pips probe intact; fov 62/66.
4. Deploy gh-pages + LIVEVERIFY132 (FILES = the changed dist files per git status).
