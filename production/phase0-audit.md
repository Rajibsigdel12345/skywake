# Phase 0 - Existing project audit (migration architecture + dependency map)

**Audit source:** E:\Game @ 11fba63 (stable, pushed; 1,290/1,290 tests green; dist 7,069,306 B / 209).
**Audit date:** 2026-11-29. **Method:** source read of every src/core module + structural scan of src/render + test inventory. Verdicts per void_runner_redesign.md section 13 rule 1 ("audit before editing").

## 1. Source inventory (E:\Game)

- src/main.js 145,696 B - the wiring god-file (boot, input, game loop, ALL render-layer calls, HUD DOM).
- src/core/ - ~90 pure modules (no three.js, no DOM) - the authoritative simulation.
- src/render/ - ~60 three.js/DOM modules (meshes, particles, post fx, HUD).
- src/core/config.js 107,405 B - ALL arena-tuned tunables (one file by convention).
- tests/ - 115 files, 881,099 B; 29 files reference arena geometry.

## 2. The two structural facts that shape the migration

1. **The simulation is 2D on the lateral plane, rendered 3D.** The old sim runs in (x, y); the render layer lifts it to world (x, 0, y). The redesign needs forward progression along one fixed axis (doc 8.1: Z). So the flight sim is 2D lateral + ONE monotonic scalar (forward distance) - the existing 2D math (math.js) serves the lateral plane UNCHANGED, and forward is a scalar. The sim stays cheap; 3D is a rendering concern.
2. **Arena coupling is concentrated in SPAWN POSITIONING, not in the entity models.** Every field (asteroids, mines, 13 enemies, bullets, power-ups) spawns at the arena rim (rng angle x arena.radius) and moves inward. The per-entity step/damage/split logic is largely position-agnostic. Forward flight = spawn AHEAD (z+ within a lateral envelope), move toward the player (z-), cull BEHIND (z < player.z - margin). The same pattern, rotated 90 degrees.

## 3. Ring-arena assumption map (where the old world leaks in)

- ship.js: hard rim clamp (arena.radius - ship.radius, velocity x0.6) + free 2D thrust (no forward axis). THE core replacement.
- asteroids.js spawn(): rimA = rng*2pi, r = arena.radius, heading inward + spread.
- enemyBullets.js step(): cull past arena.radius + 2.
- powerups.js: drift + rim bounce.
- All 13 enemy fields: rim spawn + arena-relative pursuit geometry.
- waves.js WaveDirector: wave/rim spawn director (replaced by encounter director).
- flightPath.js / level.js / stages.js: campaign curved race line (replaced by sector/encounter structure).
- cameraModel.js: dolly scale by dist/arenaR (rim framing fix for the old complaint - the uniform-scale factor s becomes a CONSTANT in forward flight; the damper/look-ahead math survives).
- Render: arenaFloor/arenaRing/vistaRing/themeDome/floorDisc/flightPathLine (arena scenery, replaced by environment segments); starfield/skybox (kept - they are open space).
- main.js: wires all of the above + arena DOM (HUD is mostly position-agnostic).

## 4. Per-system verdicts

### PRESERVE (copy as-is into the new project)
- rng.js (seeded mulberry32 - the determinism backbone; doc 8.3)
- math.js (2D lateral-plane math; add v3 helpers only where banking/3D collide truly need them)
- state.js (MENU/PLAYING/PAUSED/GAME_OVER/REPLAY; extend only if sector transit needs a state)
- score.js (ScoreKeeper: kills, combo + wave-scaled cap, accuracy, overdrive mult - doc 7 "preserve and adapt": actually zero adaptation needed)
- lives.js (3 lives, doc 7)
- clock.js, timeWarp.js (slow-mo), visibilityPause.js (battery-friendly pause)
- storage.js (localStorage), daily.js (daily seeded runs), share.js (shareable results)
- strings.js + i18n (en/zh/ja; the menu reorg already done in E104+ carries over conceptually)
- replay.js + recording.js (RLE-quantized intent tapes; doc 10 "preserve, update simulation compatibility" - add a SIM_VERSION identifier per doc 8.3; old tapes are NOT compatible, and we must not claim they are)
- fx.js, killPunch.js, juiceTally.js, musicIntensity.js, shakeTable.js, flashTable.js, dangerVignette.js, deathWarp.js (pure juice bookkeeping)
- adaptiveQuality.js, dprTier.js (perf tiering)
- audio.js (WebAudio-synthesized SFX + music; zero asset cost)
- rendererFactory.js + fxArm.js + webgpuFx.js + tslMaterials.js + bloom.js + gradePass.js (dual renderer arm: WebGL default / ?fx=webgpu experimental - doc 8 "rendering effects separate from authoritative simulation" already holds)
- assetLoader.js + ALL 34 GLBs + shipMesh.js + the 13 enemy *Mesh.js + asteroidRenderer.js + powerupMesh.js (the art pipeline is 100% reusable; assets already copied at bootstrap)
- particles.js, debrisField.js, afterburner.js, engineTrail.js, shockwave.js, starfield.js, skybox.js, enemyBulletMesh.js, reticle.js, bearingStrip.js, fpsMeter.js, haptics.js, recIndicator.js, installPrompt.js, debugOverlay.js, menuModel.js, installUi.js
- input.js (keyboard + mouse aim + touch zones; doc 4.4 bindings map onto it)

### ADAPT (same system, forward-flight parameterization)
- weapons.js -> primary weapons fire forward (nose direction + aim-assist offset within a targeting cone; doc 4.1). Keep the bullet pool + cooldown + spread mechanics. The existing homing (MAGNET) pattern is the template for doc 4.3 homing missiles.
- enemyBullets.js -> cull behind the player (z window) instead of past the rim.
- collision.js -> circle primitives stay; add a z-window gate (lateral circle AND |z-player.z| < sum of radii). Keep "touching = hit, arcade forgiveness".
- asteroids.js -> forward spawning (ahead envelope, toward-player velocity + lateral drift), KEEP fragmentation (splits with dirHint momentum, gen lineage), golden asteroids, shielded rocks, belt rocks (as "indestructible wall rocks" the user already tuned in E112+ - they become forward obstacles).
- powerups.js -> rim bounce becomes flight-envelope bounce; magnet still accelerates drops to the ship.
- cameraModel.js -> constant chase rig (s = 1 always): follow distance, height, look-ahead, bank response, smoothing; the uniform-scale damper math is reused verbatim.
- touchZones.js / touchAim.js / fireAim.js -> doc 4.5 mobile model (virtual steering area + fire + lock + boost buttons).
- bearing.js -> forward threat strip (already forward-facing in spirit).
- hud.js / screens.js / waveBanner.js / killFeed.js / scorePopups.js / bossHealth.js / gauges.js / cockpitFrame.js / settingsPanel.js / tutorialOverlay.js / tutorialHint.js / replayHud.js / touchStick.js / fireButton.js / rotateHint.js / enemyRim.js -> mostly position-agnostic; wave banner -> sector/encounter banner (Phase 4); cockpit frame + gauges stay (user-validated cockpit view).
- director.js + skillModel.js (Ikaruga-style dynamic difficulty) -> re-homed onto the encounter director in Phase 4 (preserve the idea, not the wave hooks).
- musicIntensity.js-driven audio -> sector identity palettes (Phase 6).

### REPLACE (new code for the forward-flight model)
- ship.js -> FlightController (doc 2): automatic forward progression, bounded lateral/vertical steering, soft boundary forces (no hard clamp), banking from steering, boost. NEW config block (doc 2.3 tuning list).
- waves.js WaveDirector -> EncounterDirector + SectorManager + DifficultyDirector (doc 5/8): data-driven encounter definitions, sector themes, spawn budgets, safe-spawn + telegraph rules. RESPECT and reuse the old pacing wisdom (speedMult curve, breather waves after boss beats, opening-batch budgets - the E92-E112 pacing lineage measured across hundreds of sweeps).
- stages.js + level.js + flightPath.js -> sector/encounter progression (doc 5.1 five sector themes; "not necessarily five handcrafted levels").
- main.js -> a NEW lean main (doc 8 tree): boot + flight + camera + obstacle render + basic HUD at Phase 1; NO god-file re-creation - each system module owns its wiring.
- config.js -> NEW config (flight, camera, encounters, weapons, lock-on, missiles); the old 107 KB stays in E:\Game as reference - do NOT copy it.
- Render arena scenery (arenaFloor/arenaRing/vistaRing/themeDome/floorDisc/flightPathLine) -> EnvironmentManager + SegmentGenerator (doc 8: rolling spatial segments; doc 8.2 streaming). starfield + skybox kept as the open-space backdrop.

### REMOVE (deliberately not migrated)
- Campaign curved race line (flightPath/level/stages machinery) - replaced by sectors; the campaign CONCEPT (checkpoint continue, highest-level persistence) can return in Phase 6 as sector checkpoints if desired - not in the vertical slice.
- Arena-specific balance-sweep evidence (E95-E112 sweeps) - those pins protect the ARENA game; they are not valid acceptance criteria for the redesign. The new project gets its own quality bar (already in AGENTS.md).
- Old test suite as-is - port tests for preserved systems (rng/math/state/score/collision/lives/replay codec) as adapted files; do not port arena-geometry tests (the 29).

## 5. Determinism and replay audit

- rng.js is the single randomness source for all gameplay - carries over (doc 8.3 requirement already met by pattern).
- replay.js: REPLAY_VERSION = 1, quant 1000, RLE intent tapes, strict decoder (tamper-safe). KEEP + bump to REPLAY_VERSION 2 with a sim-version tag. Old tapes: INCOMPATIBLE (sim shape changed) - documented, not claimed compatible (doc 8.3).
- Cosmetic randomness (particles, starfield) already separated from gameplay randomness in the old code - keep that separation.

## 6. Performance constraints (measured at bootstrap)

- dist is ALREADY 6,576,203 B / 68 files at I0 (assets 4.66 MB + vendor 1.9 MB + stub), against the carried 7,400,000 B ceiling -> ~823,797 B of headroom for ALL new code.
- **Migration lever:** curate assets/ per phase. Phase 1 needs only ship v10 + rocks v13 (L/M/S + B-variants) + comet + floor texture + skybox; the 13-ship fleet GLBs (~1.2 MB) land in Phase 5, the boss GLBs when their phase lands, garnish/powerup GLBs in Phase 6. assets/ is copied wholesale by the build, so a leaner assets/ directory IS a smaller dist. This keeps every phase under the ceiling without renegotiation.
- Pools, bounded concurrent entities, and segment streaming (doc 8.4) are the standing rules - the old code proves the pattern (maxConcurrent on every field).

## 7. Technical risks

1. God-file relapse: the new main.js must stay lean (Phase 1 target < 20 KB); the old 146 KB main is an anti-pattern to avoid, not a template.
2. Config sprawl: one config file, new blocks only (flight/camera/encounters/weapons/lock-on/missiles); no arena values copied in.
3. 2D-sim + z-scalar simplification assumes no 3D rotation matters to gameplay (doc 2.1: no 6-DOF) - bank is VISUAL. If later phases want 3D collision (e.g. a boss that attacks off-plane), the collision module gets a v3 path then, not now.
4. Enemy pursuit geometry: the old enemies pursue in the 2D arena plane; forward-flight pursuit must be re-derived (approach from ahead, hold formation, charge across the corridor - doc 6 table). Phase 5 work, after the vertical slice proves the fundamentals (doc 12).
5. Dist ceiling headroom (~824 KB code) - if Phase 1+2+3 code exceeds it before fleet assets land, curate harder (drop garnish GLBs to procedural, which the old code already had as fallback) rather than renegotiate.

## 8. Phase 1 entry plan (forward-flight prototype)

1. src/core/flight.js - FlightController: forward progression (z scalar), lateral X/Y steering with accel/damp/bounds soft force, bank from lateral velocity, boost. Pure, seeded, tested.
2. src/core/cameraRig.js - constant chase targets (follow/height/look-ahead/bank/smoothing), pure math, tested (reuses cameraModel.js damper functions).
3. src/core/obstacleField.js - forward-spawning test obstacles (reuses asteroids.js spawn pattern with forward parameters; fragmentation OFF at first).
4. src/main.js (new, lean) - import map + renderer + flight + camera + obstacle render (procedural spheres OK at this phase; rock GLBs land when the feel is right) + minimal HUD (speed, position, boost) + restart.
5. Tests: flight bounds (no hard snap), forward monotonic, camera invariance (ship screen offset constant), restart resets flight state, deterministic seed pin.
Exit criteria = doc Phase 1 list, verified with a headless-Chrome smoke (one tab, killed after) + node --check + npm test + npm run build (dist re-measured WITH MEASUREMENT).

## 9. Phase 0 exit criteria checklist

- [x] Simulation and rendering responsibilities mapped (sections 1-3).
- [x] Every ring-arena assumption identified (section 3).
- [x] Collision and spawning audited (sections 2, 3, 4).
- [x] Deterministic replay audited (section 5).
- [x] Player movement and camera behavior audited (sections 3, 4).
- [x] Arena-dependent tests identified: 29 of 115 files (section 4 REMOVE note).
- [x] Reusable enemy/weapon/score/combo/power-up/audio systems identified (section 4 PRESERVE/ADAPT).
- [x] Technical risks and migration dependencies recorded (sections 6-7).
- [x] A documented decision for every major existing system (section 4 - preserve/adapt/replace/remove).

**Deliverable complete. Next: Phase 1 - forward-flight prototype (doc section 9, Phase 1).**

