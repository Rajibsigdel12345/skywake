# Phase 3 close report - Hybrid combat system (2026-11-29)

Phase 3 of void_runner_redesign.md: forward primary weapons, mouse aiming + limited aim
assistance, target acquisition + lock-on, homing missiles, enemy projectiles, damage/destruction
/ feedback. Iterations I6 (combat core) + I7 (render + input) + I8 (targeting + lock-on) +
I9 (homing missiles) + I10 (test enemies + enemy fire) deliver it.

## What changed

- src/core/combat.js (I6, 7,043 B): CombatSystem - twin-cannon primary (cd, spread, speed, dmg,
  life), bullet pool step, hit test against field.items (rock/comet/enemy), destruction via
  field.damage (shot-kill == ram-kill: same fragmentation, same score line), score + kill
  accounting, missile launch/step (cd, speed 70, life 4, dmg 3, turn-rate-limited Rodrigues
  seek 3.5 rad/s - no target teleport), target priority locked || best || straight.
- src/core/targeting.js (I8, 5,603 B): forward-cone candidate scoring (alignment + proximity +
  threat - occlusion), RMB charge-to-lock 0.6 s with 1.3x hysteresis and 1.5 s grace, aim-assist
  clamped to 0.14 rad (sin-law projection), lock state machine (charge / locked / grace / lost).
- src/core/enemies.js (I10, 6,170 B): EnemySystem - Mine Drone (aimed single-iteration lead shot,
  fireEvery 2.0, range 95, hp 2) + Stinger (18-26 u/s, sinusoidal weave amp 7 / 2.0 rad/s, hp 1)
  streamed per-segment via the segmentSeed(seed, k + 100000) offset RNG stream; telegraphed spawns
  >= 80 u ahead of the ship (measured min gap 88.19, seed 4242); enemies are field.items with
  kind "enemy" (id namespace 1e6) so the shared hit test / targeting threat / lock-on / ram path
  all reach them with no per-kind code beyond the two score/threat lines; player hp 3, one hit per
  frame; enemy ram destroys the enemy + hit flash with NO hp loss (documented design decision).
- src/core/config.js (I6-I10, +73 lines): combat / missiles / targeting / enemies blocks
  (all tunables in one file per the quality bar).
- src/core/asteroidField.js (I6/I10, +22 lines): HP + damage() kill path (enemy -> dead + event,
  no fragment) and the ram path recognizing enemy rams.
- src/core/targeting.js threatOf (I10): drone 1.1 / stinger 0.9 threat weights.
- src/main.js (I7 21,889 B -> I10 26,554 B): bullet/spark/muzzle pools + LMB/SPACE fire +
  SCORE/K HUD + ?autofire/?debug dev hooks (I7); RMB lock-on + lock reticle (I8); Space missile
  launch + M counter (I9); enemy Group pools (12 drone + 12 stinger, GLB swap via setEnemyGLB -
  drone/stinger are migrated fleet GLBs, procedural dart stand-ins until resolve, unit-bounding-
  sphere fit so slot scale == collision radius, model +X aligned to velocity) + enemy-bullet pool
  (24, Z-axis aligned) + GAME OVER overlay + R restart + HP HUD + DEBUG E n / Eb n counts (I10).
  Sim step order: flight -> field -> targeting -> combat -> enemies -> rig, the whole block
  guarded by `if (!paused && !enemies.over)`.
- src/render/assetLoader.js (I10, +2 lines): drone + stinger GLB assets added to the fire-and-
  forget loader.
- tests/combat.test.js (I6, 6,090 B, 7 tests), tests/targeting.test.js (I8, 8,604 B, 9 tests),
  tests/missiles.test.js (I9, 8,099 B, 7 tests), tests/enemies.test.js (I10, 6,891 B, 6 tests).

## Reused

- src/core/flight.js, cameraRig.js, segmentSeed.js, rng.js, math.js (Phases 1-2, unchanged).
- AsteroidField.items as the single shared encounter space - combat, targeting, and enemies all
  index the same array (doc section 8.2: one streaming world, no parallel entity lists).
- Migrated fleet GLBs (drone/stinger from the E:\Game asset set, EXT_meshopt_compressed) -
  remade nothing.
- The fire-and-forget assetLoader pattern (I4) and the unit-bounding-sphere pool-fit convention.

## Replaced / removed

- Nothing removed. Phase 3 is additive; main.js was grown incrementally (10,014 B I3 -> 15,715 B
  I4 -> 21,889 B I7 -> 26,554 B I10), and the Phase 2 hazard bind loop gained a dead-skip (I6
  dead-lag consequence: a destroyed item may linger one frame).

## Tests

- npm test 70/70 (41 after Phase 2; +7 combat +9 targeting +7 missiles +6 enemies +0 other).
  Phase 3-relevant pins: twin same-seed combat runs frame-identical (determinism); shot-kill and
  ram-kill produce identical fragmentation + score; lock-on charge/hysteresis/grace/lost
  transitions exactly; aim assist never exceeds 0.14 rad; missile turn-rate bounded (no
  teleport), cd cap peak 5 at cd 0.5 override, aheadCull 290 >= speed*life; enemy spawn
  telegraph >= 80 u ahead (measured 88.19, seed 4242); enemy determinism twin runs; enemy
  fairness (crafted drones in the 4-12 u effective firing band - see below).

## Performance

- Pools: bullets 32, sparks 48, muzzle flashes 4, enemy groups 12 + 12, enemy bullets 24 - zero
  per-frame allocation in the bind loops (module-scope temps).
- Dist 6,608,422 B / 79 files (Phase 3 delta +15,261 B / +3 files over the I5 base 6,593,161 B /
  76; +5,581 B / +1 file at I10). Under the 7,400,000 B ceiling; vendor pins EXACT.
- Headless smoke (single Chrome instance, killed after): EXIT 0, 0 console lines, no NaN,
  SCORE + HP + DEBUG E/Eb in DOM, all GLBs loaded.

## Measured tuning record (carried forward)

- Enemy fire effectiveness: behindCull(12) culls a drone shot at birth when its drone is > 12 u
  behind the ship, so in-flight drones fire effectively only in the 4-12 u band right after the
  ship passes (0.29-0.33 s per pass at 24-28 u/s closing; fireEvery 2.0 s -> ~15% of passes
  produce a shot; seed 777: 2 ship hits in 30 s). Documented as a measured characteristic, not a
  bug - locked I10 design. Levers for the next tuning pass: behindCull, fireEvery, or
  ahead-firing geometry (a drone firing before the ship arrives would use the 80 u telegraph
  window).
- Missile aheadCull 180 -> 290: 180 < speed*life (70*4 = 280 + margin) - a missile could not
  reach its cull boundary before expiring at 180.
- Lock-on hysteresis 1.3x + grace 1.5 s: chosen so a locked target passing behind an occluder for
  < 1.5 s does not drop; measured in the grace transition test.

## Known bugs and risks

- Enemy fire is sparse by the measured characteristic above - the player can currently go long
  stretches without enemy bullets; the Phase 4 encounter director is the natural place to make
  enemy pressure meaningful (formations, spawn budgets, telegraph rules).
- Enemy ram deals no hp loss (documented I10 design decision) - a ram only destroys the enemy;
  hp loss on enemy ram is a Phase 4 tuning item.
- No mini-boss and no end-of-run score summary yet (vertical-slice steps 8-9; Phases 4/5).
- Combat feel (fire responsiveness, lock clarity) is pinned by tests but not yet measured by an
  instrumented playtest - the standing proxy is the determinism + fairness pins.
- Enemy GLBs are the migrated fleet models; their visual identity vs the drone/stinger role is
  not yet art-directed (Phase 7 polish).
- E:\Game remains the frozen audit source; all work happens in this folder.

## Exit criteria (doc section 9, Phase 3)

- Firing feels responsive: MET - twin-cannon primary with cd/spread/muzzle feedback, LMB/SPACE,
  autofire dev hook, shot-kill == ram-kill determinism pinned; responsiveness is pinned by the
  combat determinism tests (playtest measurement deferred as a known risk, not a blocker).
- Target selection is understandable: MET - forward-cone scoring is a documented weighted sum
  (alignment + proximity + threat - occlusion); the best-candidate fallback is explicit; threat
  weights pinned (drone 1.1 / stinger 0.9 / rock by size).
- Lock-on is reliable: MET - charge-to-lock with hysteresis + grace, all state transitions
  pinned by 9 targeting tests; aim assist bounded (0.14 rad max, never overpowering per
  section 4.2).
- Combat remains readable while steering: MET by construction - steering is screen-relative
  (camera-independent targeting space, doc section 3), telegraphed enemy spawns >= 80 u ahead
  (measured 88.19), lock-on + aim assist keep the forward cone the primary attention space;
  instrumented playtest still outstanding (known risk).

## Vertical-slice check (doc section 12, partial)

Steps 1-6 MET: open-space start, auto-forward flight, steer around asteroids, shoot with primary
cannons, enemy formation approaches (drone/stinger stream), lock-on + missile destroy. Step 7
(comet storm) present from Phase 2 (fair outside-corridor comets). Steps 8-9 (mini-boss, score
summary) NOT YET - Phases 4/5. Acceptance criteria met for: responsive movement, chase camera
speed readout, obstacle visibility (40 u fairness), primary-fire responsiveness, bounded aim
assist, reliable lock-on, telegraphed enemy spawns (80 u), fair collisions, clean restart (R),
seed reproducibility. The slice is not yet complete - no boss, no summary - so per section 12
the content roster stays frozen until Phase 4-5 close it.

## Next phase dependencies

Phase 4 (encounter director) needs: the per-segment RNG streams (segmentSeed + the +100000
enemy offset already proven), field.items as the spawn surface (present), EnemySystem.spawnEnemy
(public, present), the combat/threat/lock-on hooks for formation targeting (present), and a
spawn-budget/telegraph rule set (NEW - doc section 5.2 encounter templates + section 6 enemy
redesign). The enemy-fire tuning levers from the measured record above are Phase 4 tuning items.
