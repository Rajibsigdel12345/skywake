# Scope Check — I124: Altitude-Flattening (2.5D Combat Deck)

FROZEN. Consult: ChatGPT conversation "Skywake Combat Design" (chatgpt.com/c/6b0fc1bc-5d60-83e8-82a2-63ad792a42aa), completed pre-I124. Do not re-consult.

## Problem (user intent, verbatim)
> I donot know if the asteroids are above or below the space ship which makes me very confused that the crosshair is pointing the that asteriod but not hitting, i think i would be best if there was not altitude thing every asteroid is on the same height level so if i point and hit at one it will get hit, however there should be the illusion of something is far or near like coming towards you and passing you by.

Standing constraints (user): crosshair is a LIMITED gun-sight (not a free cursor); ship up/down movement must KEEP meaning (dodge + shooting accessibility), not become redundant.

## Root cause (verified)
Aim = yaw/pitch cone around ship +Z from pointer NDC (src/core/aimCone.js) while the camera (13.5u behind, 8.5u above, yFollow 0.32) partially follows altitude, so world Y parallaxes: screen position != bullet direction, especially in Y. Hazards spawn in a full 3D volume (+/-8u).

## Architecture: 2.5D combat in a 3D forward-flight world

- **P1 Fixed combat deck at world y=0.** ALL gameplay entity ANCHORS (asteroids, comets, enemies, boss, enemy bullets, powerups) at exact y=0. Models keep their 3D volume; centers sit on the deck. Rock/shadow separation on overflight preserved (P6b).
- **P2 Ship y-movement = altitude lane [0, +9].** Deck is the floor (start y=0); x stays +/-14. Climbing = defensive dodge: at altitude h the minimum aimable forward distance = h/tan(23deg) (h=9 -> 21.2u). Endorsed trade-off: climbing increases defensive freedom but reduces immediate offensive access. Risk gradient: at y=+3 an L rock still rams (2.86+1.4=4.26>3), M marginal, S clears; at +9 everything clears. Camping prevented: kill-to-progress + 21.2u min aim range.
- **P3 Aim pipeline (src/core/deckAim.js NEW, pure, testable).** (1) pointer -> camera NDC -> world ray; (2) raycast vs actual target colliders first (ray-sphere per field item, nearest wins), else intersect deck plane y=0; (3) enforce weapon cone (+/-23deg pitch / +/-29deg yaw) from muzzle to aim point; (4) reticle/crosshair displays the FINAL constrained aim point, never the raw mouse (near-constant reticle size; small separate range readout); (5) bullets fly straight muzzle -> resolved point. **Player bullets: straight 3D muzzle-to-target (deliberate exception). Enemy bullets: deck-bound.**
- **P4 Enemy bullets deck-bound** (all lead sites).
- **P5 Camera yFollow 0.32 -> 1.0** (config-only). Ship fixed in frame; the deck reads as falling away when climbing. Do NOT dim asteroids below the ship.
- **P6 Readability cues (render-only):** (a) subtle luminous longitudinal deck rails + transverse perspective markers at y~0.03 moving toward the camera (reference height, NOT a floor); (b) faint projected shadows of larger (L/M) asteroids on the deck; (c) small vertical HUD altitude gauge with a DECK marker (not an instrument panel); (d) reticle/crosshair = projected constrained aim point in BOTH chase + cockpit, replacing the raw-pointer cockpit crosshair, + small distance readout.
- **P7 DEFERRED TO I125:** overflight bonus (passing close above a large asteroid -> small score).
- **Boredom prevention (E):** vary encounters ON the deck (spawn distances/speeds/sizes/formations - most already exists); behavior-driven enemy variety (exists); encounter composition > density.

### Three non-negotiables
1. Vertical movement must change collision outcomes.
2. Vertical movement must change shooting accessibility.
3. Vertical movement must NEVER change the world-space height of the combat field.

### 8-item acceptance checklist
1. Deck consistency: every gameplay anchor at y=0 (unit: spawn asserts).
2. Deck-level aiming: at y=0, pointing at a rock hits that rock (unit: deckAim ray-sphere).
3. Altitude aiming: at y=9, min aimable forward range = 21.2u (unit).
4. Cone enforcement: output dir always inside cone (unit).
5. Overflight collision: at y=+3 an L rock still collides, S clears (smoke numerics).
6. Enemy-bullet dodge: at y=+9 a deck-bound bolt passes below, no hit (smoke numerics).
7. Camera readability: climbing, deck reads below ship (visual).
8. Depth perception: far/near illusion intact via speed/size/parallax (visual).

Precedents (C): Star Fox movement + R-Type combat readability + modern 3D presentation. 3D Asteroids full-volume combat = explicitly rejected model.
No i18n strings needed (gauge is symbol-only).

## Affected files (verified line refs, I124 recon)

- src/core/deckAim.js — NEW pure module: createDeckAim(cam) + step(dt, ndc, ship, targets, coneCfg) -> {yaw,pitch,dir,point,range,hitId,clamped}. Reuses aimDir parametric form for cone-clamped output. ~10 unit tests (tests/deckAim.test.js): ray-through-rock-screen-point hits rock sphere; deck fallback; cone clamp at altitude 9 => min range 21.2u; smoothing convergence; no-NaN on parallel ray; determinism (twin).
- src/core/config.js — aim cone kept (maxYaw 0.5 / maxPitch 0.40 / damp 14); camera.yFollow 0.32 -> 1.0; flight.bounds gains yFloor: 0 (+ yFloorRamp: 2), halfW unchanged.
- src/core/flight.js — asymmetric vertical bounds: floor 0 (soft ramp band ~2u), ceiling +9 (existing halfH). Hard safety with +/-15% margin. x untouched. reset() y=0 already.
- src/core/asteroidField.js — asteroid y draw (line 80) + vy drift (82-83): keep draws, output 0. Comet y (line 95): keep draw, output 0. step(): add deck clamp o.y = clamp(o.y, -0.26, 0.26) after integration (covers fragment children + enemy position orbits that use ship.y).
- src/core/enemies.js — spawn y draws (62,70,80,90,101,111,122,133,140,149,158,164,170,179,185): keep draw, output 0. Formation y0 (200) + wasp pack (210): pass 0 for y args, keep x/z offsets (vRise/rise nullified at call sites). Batter (261): same. Enemy bullet lead ty (297,532,575,629,703,732,788,948,1148): ty = 0 - o.y. Full-lead 3D by (839,877,1117): by = 0 - o.y. Position orbits using ship.y (822, 930/936, 1010, 1103): LEAVE AS-IS; deck clamp flattens them (wasp corkscrew degenerates to horizontal swirl - intended).
- src/core/boss.js — line 250: let ay = ship.y + ship.vy * t - this.y -> let ay = 0 - this.y. Boss spawn already at y=0 (line 338) - no change.
- src/core/powerups.js — drift dy (line 71): keep draw, output vy: 0 (line 80). Magnet (line 148) harmless, keep.
- src/main.js — line 1713 spawn y override (hauler 8 / wasp -8): nullify to 0. simStep aim block (1905-1907): replace aimCone with deckAim using camPose from rig (x/y/z/lookX/lookY/lookZ, fov=rig.fov(), aspect=camera.aspect); keep lock priority curAim = tg.aim || deckAim. updateAimReticle (1307) gains point+range params: chase reticle AND cockpit crosshair project the constrained deck-aim point. P6 cues: deck rails + markers (new meshes, +2 draw calls, additive faint), L/M rock deck shadows (projected quad per L/M rock), HUD altitude gauge (DOM, symbol-only).
- tests/flight.test.js — add asymmetric-bounds tests (floor 0 / ceiling 9 / no negative-y drift).
- tests/cameraRig.test.js — lines 318-324 read CONFIG.camera.yFollow SYMBOLICALLY; expect green after config change; verify + re-pin WITH MEASUREMENT anyway.

## RNG discipline (#1 correctness risk)
Every existing draw is KEPT in place; only the OUTPUT is nullified (const yDraw = r.range(...); ... y: 0). The RNG stream stays bit-identical -> twin-run golden/segment/determinism tests stay green automatically (verified: asteroidField.test.js 16-29, enemies.test.js 133-167 are twin-run comparisons).

## Re-pin plan
- cameraRig yFollow test: verify symbolic read, re-pin measured.
- flight: new asymmetric-bounds tests added.
- spawn: y~0 asserts where cheap (deck clamp already guarantees).
- golden/segment/determinism: expect green unmodified (RNG untouched).

## Smoke plan
Single-arm headless god-mode ~14s, fresh ports (4353/4463/9353; Test-NetConnection first; I123 used 4333/4443/9333). 1280x720, ?debug=1, window.__vr.menuNew(); window.__vr.god(). Assert: boot VR / ft<25ms / noNaN / console 0-0 / max |field item y| <= 0.26 / ship y >= -0.1 / reticle+crosshair visible. Mirror .evidence/I123/smoke123.cjs (killAll on exit).

## Ceiling
Dist base 10,876,098 B / 116 files. Ceiling 15,000,000 B. No new GLBs this iteration; code-only growth (est < 40 KB) - no renegotiation needed. Re-baseline WITH MEASUREMENT at ship.

## Deferred (I125+)
- P7 overflight bonus.
- (open) campaign/level pacing revisit if the deck changes the feel.