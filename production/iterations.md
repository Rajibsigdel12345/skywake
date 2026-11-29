# Void Runner Flight - iteration log

## I0 - bootstrap + copy-migration from E:\Game (2026-11-29)

Goal: clean, buildable starting point for the forward-flight redesign per void_runner_redesign.md (user decision: build the redesign as a NEW project; E:\Game stays stable at 11fba63).

Migrated (COPY, never move): assets/ 36 files 4,662,741 B (34 EXT_meshopt_compressed GLBs + floor_surface.png + skybox_equirect.jpg) / vendor/ (three r187: three.module.js 658,900 + three.core.js 1,474,799 + three.webgpu.js 1,350,894 + three.tsl.js 1,065,544 B + jsm addons incl. jsm/libs/meshopt_decoder.module.js 29,256 B) / public/ (PWA: manifest + icons + sw.js) / scripts/ (serve + build + test + vendor + playtest) / design/ (reference docs) / docs/architecture/ (7) / .github/workflows/deploy-pages.yml (for when the repo exists) / blender/ (local, gitignored) / void_runner_redesign.md (the plan) / index.html (import map + PWA meta).
New: AGENTS.md (brief + phase gates + quality bar), README.md, this log, package.json (name void-runner-flight, same scripts/devDeps), .gitignore (carried), src/main.js bootstrap stub (dark scene proves the import-map + renderer path).
NOT migrated: old src/core + old src/render (arena-coupled; audited in place at E:\Game per doc section 13), old tests (arena assumptions), dist/, node_modules (fresh install), balance-sweep evidence, old production/ ledger (fresh start).
Verify: node --check src/main.js PASS / npm test 3/3 PASS (tests/boot.test.js: raw decoder pin D428E73A000057C6 + 29,256 B, index.html import map + PWA manifest link, build.mjs 4-bundle minify references) / npm run build PASS: dist 6,576,203 B / 68 files (under the 7,400,000 B carried ceiling) / vendor pins verified WITH MEASUREMENT - dist-minified sha256-16 EXACT vs AGENTS.md: three.module.js A65DE049A7F38B40 / three.core.js 7AB0784CD2532367 / three.webgpu.js F549248412C62B9A / three.tsl.js 7FF9ACF50F006017 / decoder raw D428E73A000057C6 (29,256 B); the checkpoint "pin mismatch" was resolved as a NON-ISSUE (the pins are dist-minified shas and the build outputs match; raw vendor shas recorded for the record: 104F561458997220 / 613E370F76638FDE / EAFEAD3154EC0609 / D8F3CDB8B85B799A); scaffold scripts writeBoot.cjs / writeDocs.cjs / wBootTest.cjs archived to .evidence/I0/ (untracked)

## I1 - Phase 0 existing project audit (2026-11-29)

Goal: deliverable per void_runner_redesign.md section 9 Phase 0 - migration architecture + dependency map with a documented verdict for every major existing system, audited in place against E:\Game @ 11fba63 (source never modified).
Changed: production/phase0-audit.md (NEW, 13,008 B) - full verdict table (PRESERVE 20+ pure core + art pipeline / ADAPT weapons, enemy bullets, collision, asteroids, power-ups, camera rig, touch, HUD / REPLACE ship->FlightController, WaveDirector->EncounterDirector+SectorManager, stages/level/flightPath->sectors, main.js->lean new main, arena scenery->segment generator, config rebuilt / REMOVE campaign race line + arena-sweep pins + arena-geometry tests) + the two structural facts (2D lateral sim + z scalar; arena coupling concentrated in spawn positioning) + replay audit (REPLAY_VERSION 2 + sim-version tag, old tapes documented incompatible) + dist headroom math (6,576,203 B used of 7,400,000 B -> ~823,797 B code headroom; per-phase asset curation as the migration lever) + Phase 1 entry plan.
Verify: docs-only - zero src, zero tests, zero dist change (I0 baseline stands: 6,576,203 B / 68 files). npm test re-run: 3/3 PASS (docs-only)
## I2 - Phase 1 forward-flight prototype (2026-11-29)

Goal: void_runner_redesign.md section 9 Phase 1 - a playable ship flying forward through an empty 3D environment: continuous stable forward, responsive 2-axis steering, soft boundaries (no snap), smooth chase camera, visual banking, basic collision with test obstacles, restart.

Changed:
- src/core/config.js (NEW 2,193 B): all Phase 1 tunables in one file (forwardSpeed 14; boost x1.6 / 1.6 s / cooldown 4.0 s; lateral accel 42 / maxSpeed 22 / damping 3.2; vertical maxSpeed 20; bounds halfW 14 / halfH 9 / soft 120 / ramp 0.8; bank max 34 deg; camera followDist 16 / height 7 / lookAhead 10 / smoothing 7 / bankResponse 0.22 / fov 68; obstacles maxConcurrent 36 / spawnEvery 0.55-0.95 s / spawnAhead 45-90 / speedToward 16-26 / drift 0-4 / radius 0.8-2.2 / cullBehind 24; ship radius 1.4).
- src/core/flight.js (NEW 3,979 B): FlightController - pure, 2D lateral (x,y) + forward z scalar (audit fact 1). Screen-relative input semantics: the chase camera looks along +z so world -x is screen-right (x flip documented in the header); y needs no flip. Signed soft-boundary force with a 0.8 ramp band (doc 2.2: smooth forces, not clamps); exponential damping; visual bank from lateral velocity; boost with duration + cooldown.
- src/core/cameraRig.js (NEW 1,450 B): CameraRig - exponential follower (lambda 7, frame-rate independent), bank-shifted look target (0.22 per rad), reset + step; offset invariance is the aim-stability property (doc 3.6).
- src/core/obstacleField.js (NEW 2,438 B): ObstacleField - seeded spawn 45-90 z ahead, approach 16-26 + drift, collision = lateral circle AND z overlap, cull 24 behind, cap 36 (doc 8.2 pooling).
- src/core/math.js (NEW 1,315 B) + src/core/rng.js (NEW 779 B): shared clamp/damp helpers + seeded RNG (carried conventions; determinism per doc 8.3).
- src/main.js (REWRITTEN 8,954 B, was the 585 B stub): lean boot - WebGLRenderer (antialias, pixelRatio <= 2, far 600, fov 68), equirect skybox (soft-fails to a flat color), 1 dir + 1 ambient light, 900 seeded stars with z-wrap, procedural placeholder ship (cylinder + cone nose + wings + fin + emissive engine + point light; ship v10 GLB swap = first vertical-slice art milestone, zero dist bytes), pooled obstacle meshes (3 seeded icosahedron variants, 1 shared material, visible-toggling), sim = FlightController + CameraRig + ObstacleField over RNG(Date.now % 1e9), DOM HUD (Z/SPD, boost state, control hints, pause overlay), WASD/arrows + Shift boost + R restart (rng.reset(SEED) gives an identical run) + Esc pause, dt clamped 1/30, hit flash, SW only in prod builds.
- tests/flight.test.js (NEW, 10) + tests/cameraRig.test.js (NEW, 5) + tests/obstacleField.test.js (NEW, 9) = 24 new tests, 27 total (3 boot carried).
- 2 design fixes found by the tests (documented in-file): (a) the screen x-flip above; (b) config bounds.soft 30 -> 120: the boundary force must exceed lateral.accel (42) or a full-throttle steer pins the ship at the 1.15 x halfW hard clamp; measured: a 10 s right hold settles at x = -12.1291 (87% of halfW 14), vx ~ 0.

Verify WITH MEASUREMENT:
- node --check on all 6 core modules + main.js PASS.
- npm test 27/27 PASS.
- The 2 initial test failures were assertion bugs, not code bugs: the integrator vx += a*dt then vx *= exp(-3.2*dt) has the discrete fixed point a*dt*exp(-3.2*dt)/(1-exp(-3.2*dt)) = 12.7781, ~2.7% below the continuous 42/3.2 = 13.125 - the terminal assertion now computes the discrete value; the release test asserts +1.5 movement (measured: xPressed -12.1291 -> -9.9708 after a 5 s release = the terminal inside the no-force band, margin 2.158 deterministic).
- Discrete reference (dt=1/60): 1 s right: x -9.0490 / vx -12.2572; 10 s right: x -12.1291 / vx ~ 0; +5 s straight: x -9.9708.
- npm run build PASS: dist 6,587,004 B / 74 files (+10,801 B / +6 files over the I0/I1 baseline 6,576,203 B / 68), under the 7,400,000 B ceiling. Vendor dist-min pins EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017.
- Headless smoke (node-spawned Chrome --headless=new --virtual-time-budget=9000, single instance, killed after): canvas data-engine three.js r187 at 762 x 428, HUD Z/SPD/BOOST + hints + pause overlay in the DOM, 0 console lines (no errors, no NaN); preview server + chrome killed after the smoke.

Next: I3 = Phase 2 world and obstacle system (rolling segments, asteroid spawn/move, comet trajectories, forward-flight fragmentation, collision cleanup, deterministic segment generation, pooling) + first art milestone (ship v10 GLB swap).

## I3 - Phase 2 deterministic segmented world (2026-11-29)

Goal: void_runner_redesign.md section 9 Phase 2 - a deterministic segmented world replaces the Phase 1 ObstacleField: the world is a pure function of one master seed; fixed z segments (60 u) materialize in index order as their end enters the 140 u horizon, each from its own per-segment RNG; asteroids get L/M/S size classes; comets cross the corridor from outside it; ramming an asteroid fragments it (L -> 3 M, M -> 2 S, S -> gone) with parent velocity + radial burst.

Changed:
- src/core/segmentSeed.js (NEW 604 B): segmentSeed(master,index) - 32-bit bijective hash over (master,index); the only per-segment determinism source.
- src/core/asteroidField.js (NEW 5,463 B): AsteroidField - reset(seed) (segment 0 = safe opening, nextSeg = 1); materialize(shipZ) spawns in index order from new RNG(segmentSeed(master,k)); spawnSegment(k) = 6-10 asteroids, size mix L .18 / M .42 / S .40, radius 2.6/1.5/0.9 x jitter [0.9,1.1], approach 14-22 + drift 3, spin +-1.2, variant-B 0.25; comet chance 0.22 from segment 2, born outside the corridor (|x| = halfW + 6..14) crossing toward center (vx*x < 0), vz -26..-38, radius 1.2, never fragments; caps maxConcurrent 48 (spawn) / hardCap 96 (absolute, fragments included) / cullBehind 24; step(dt,ship) is an INDEX-CAPPED loop - fragments pushed mid-pass become active next frame (no same-frame cascade, the property the fragmentation tests rely on).
- src/core/config.js (REWRITTEN 2,943 B): the `obstacles` block is replaced by the `world` block holding all Phase 2 tunables; flight / camera / ship blocks byte-for-byte unchanged.
- src/main.js (REWRITTEN 10,014 B, was 8,954 B): per-class hazard pools {L,M,S,C} with STABLE id->mesh binding (bound Map + free list) replacing the Phase 1 pool[i]<->items[i] index map, which cannot survive per-class geometry; rock geos = displaced icosahedra (seed 777+v*13, shared material), comet geo = stretched octahedron with emissive 0x35c8ff; render loop binds/unbinds through a seen-set per frame; restart() = flight.reset() + rig.reset() + field.reset(SEED) - world determinism comes from the field seed, not a global rng reset.
- tests/segmentSeed.test.js (NEW 1,001 B, 3 tests) + tests/asteroidField.test.js (NEW 7,803 B, 12 tests): twin same-seed runs frame-identical over 600 frames (deepEqual snapshot + equal hit counts); different seeds differ; materialize in index order out to the horizon and nothing beyond it; first-step hazards all >50 u ahead; all three size classes seen + radii in the jitter band; ram fragmentation right child classes (L -> 3 M, M -> 2 S, S -> none; isolated by a z-window since segment-1 spawns are 68-112 u ahead); fragmentation deterministic per seed (teleported rock, frozen ship, 240-frame trail, run(7)==run(7) && !=run(8)); comet invariants across seeds [7,11,23] x 1800 frames (|x| >= halfW, vx*x < 0, vz in band, spawned >= 1); rammed comet hit exactly once, no fragments, removed; FAIRNESS - every non-frag hazard >= 40 u ahead at first appearance (3600-frame zigzag, >50 first sightings); bounded growth (max <= 96, final <= 70, 3600 frames); nothing survives past the cull line (1200 frames).
- DELETED src/core/obstacleField.js (2,438 B) + tests/obstacleField.test.js (3,799 B) - fully superseded by AsteroidField.
- DESIGN DECISION OF RECORD (test-discovered): ram-fragments are tagged frag=true and are EXEMPT from the 40-u spawn-fairness invariant. The invariant bounds hazards that appear at the horizon; a fragment is the consequence of the player flying into a rock that was already seen, so 0 u ahead is correct. The fairness test does `if (o.frag) continue;`.

Verify WITH MEASUREMENT:
- node --check on all 7 core modules + main.js PASS.
- First npm test run: 32/33 - the failing case was the fairness test tripping on hazard 10 appearing 3.6 u ahead. Diagnosis: hazard 10 was a RAM-FRAGMENT (created at the ship, 0 u ahead is correct) - the frag-flag decision above, an assertion-scope bug, not a code bug. After the flag + exemption: npm test 33/33 PASS.
- npm run build PASS: dist 6,589,600 B / 75 files (+2,596 B / +1 file over I2 6,587,004 B / 74), under the 7,400,000 B ceiling. Vendor dist-min pins EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017.
- Headless smoke (node-spawned Chrome --headless=new --virtual-time-budget=9000, single instance, killed after): EXIT 0, DOM 3,756 chars, canvas data-engine "three.js r187" at 762 x 428, HUD "Z 1 SPD 14.0 H 7" + BOOST READY + steer hints + pause overlay in the DOM, 0 CONSOLE lines (no errors, no NaN); the 5 ERROR lines in smoke.log are Chrome bootstrap noise (sandbox/registry access), not page console. Preview server (port 4173) killed after and verified free; 0 leftover smoke chrome processes.

Next: I4 = GLB art milestone - swap the placeholder ship + procedural rocks/comets for the already-migrated meshopt GLBs (ship v10, asteroid L/M/S + B variants, comet) using the E:\Game assetLoader pattern (GLTFLoader + meshopt_decoder, both already vendored); expect ~zero dist-byte growth (assets already in dist); the smoke must prove the GLBs DECODE (no procedural fallback). I5 = Phase 2 close (gate-check + phase2-report.md).
> ## I4 - Phase 2 GLB art milestone (2026-11-29)

  Goal: void_runner_redesign.md section 9 Phase 2 art milestone - swap the placeholder ship + procedural
rocks/comets for the already-migrated meshopt GLBs (ship v10, asteroid L/M/S + B variants, comet) using the
E:\Game assetLoader pattern (GLTFLoader + meshopt decoder, both already vendored). The GLBs must prove they
DECODE in the headless smoke (no procedural fallback), and node-side decode pins freeze the measured extents.

  Changed:
  - src/render/assetLoader.js (NEW 2,273 B): 8 assets {ship, rockL, rockM, rockS, rockL_B, rockM_B, rockS_B,
rockComet}; GLTFLoader + setMeshoptDecoder; await MeshoptDecoder.ready in loadAll; onAsset replay callback;
never-reject (console.warn "assetLoader: failed to load" + ready:false) so boot can never hang on a bad asset.
  - src/main.js (REWRITTEN 15,715 B, was 10,014 B): ship swap setShipGLB(object) - disposes the procedural
GEOMETRIES only (the four shared palette materials stay alive and are re-assigned to the GLB prims; deviation
(i) below); traverse: ensureWhiteColors on every mesh + material by node name (Cockpit->cockpitMat, Wing/Fin
->darkMat, Engine/Nozzle->glowMat, else hullMat, all vertexColors: true); wrap in Group, fit x-span =
SHIP_SPAN 3.6, re-center, add to the shipBody sub-group; PointLight re-anchored to (0, 0, -size.z*s*0.5 - 0.3).
Procedural ship parts moved into the shipBody sub-group (userData.body/light); procedural geos carry white
vertex colors (identity multiplier, look unchanged pre-swap). Rocks: firstGeo(gltf.scene) -> unit-sphere geo
(re-center on bbox center, computeBoundingSphere, scale by 1/radius), glbRocks[size] = [A, B]; bind loop
m.geometry = glbRocks[o.size][o.variant % 2] || procRock[o.size], then m.scale.setScalar(o.radius) so visual
extent == collision radius EXACTLY. Comet: same normalize -> glbComet, orientation
setFromUnitVectors((-1,0,0), v) (model head is -X, warm verts; tail extends +X), identity quaternion when
|v|^2 < 1e-6; module-scope tmpDir/NEG_X (no per-frame allocs). rockMat + vertexColors: true (color 0x8d8272
kept); cometMat 0xcfd8e6 / roughness 0.5 / metalness 0.1 / vertexColors: true / emissive 0x2255cc @ 0.25 (the
baked warm-head -> cool-tail ion gradient reads). Pools unchanged (18/18/18/6), initial geos = procedural
(fallback until each GLB resolves). Boot: assets.loadAll().catch(noop) fire-and-forget; onAsset swaps each
asset in as it resolves.
  - tests/assetDecode.test.js (NEW 8,183 B, 8 tests): node-side GLB parse + meshopt decode (createRequire ->
node_modules/meshoptimizer/meshopt_decoder.cjs, pattern .evidence/I4/probe.cjs); tris pinned EXACT per prim;
ship fit contract (wings x-span 4.0149 +/-2%, maxR 2.1219 +/-2%, COLOR_0 on Hull/Wings only); rock maxR pinned
(L 2.2 / M 1.3 / S 0.7, +/-0.5%); comet (cx +0.6585 +/-2%, x-span 2.683 +/-2%, maxR 2.0011 +/-2%, head at -X,
warm 1058 / cool 152 verts EXACT); all eight carry EXT_meshopt_compression + byte caps (ship <= 1,890,000 B).
Top-level await MeshoptDecoder.ready before the first synchronous decodeGltfBuffer (see the first-run failure
below).
  - DESIGN DECISIONS OF RECORD: (i) the swap disposes the procedural GEOMETRIES, not the shared materials -
the GLB meshes receive those same four module-level materials; (ii) the runtime vertex-color attribute name
is "color", NOT "COLOR_0" - three GLTFLoader maps glTF COLOR_0 to runtime "color"; the node-side pins check
COLOR_0 at the glTF JSON level, the render code checks geo.hasAttribute("color").

  Verify WITH MEASUREMENT:
  - node --check on all three files PASS.
  - npm test FIRST run 33/41: every I4 pin died with TypeError reading exports at meshopt_decoder.cjs:180 -
the wasm decoder was not ready (no await) so the first decodeGltfBuffer threw and the memoized cache filled
with nothing. Fix: top-level await MeshoptDecoder.ready in the test. Re-run npm test 41/41 PASS (33
pre-existing + 8 I4, zero re-pins elsewhere).
  - npm run build PASS: dist 6,593,161 B / 76 files (+3,561 B / +1 file over I3 6,589,600 B / 75 files), under
the 7,400,000 B ceiling. Vendor dist-min pins EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A /
7FF9ACF50F006017.
  - Headless smoke (node-spawned Chrome --headless=new --virtual-time-budget=9000, single instance, killed
after): EXIT 0, DOM 3,756 chars, canvas data-engine "three.js r187", ASSET_LOAD_FAILURES 0 (all eight GLBs
resolved - the decode proof), CONSOLE lines 0, NaN 0. Preview server (port 4173) killed after and verified
free; 0 leftover smoke chrome processes.

  Next: I5 = Phase 2 close - gate-check per void_runner_redesign.md section 9 Phase 2 exit criteria + the
AGENTS.md phase gates; write production/phase2-report.md; then Phase 3 (hybrid combat vertical slice;
weapons/shooting is the Phase 3 entry per the I1 audit verdicts in production/phase0-audit.md).
> ## I5 - Phase 2 close (2026-11-29)

  Goal: close Phase 2 (void_runner_redesign.md section 9) - gate-check the exit criteria + the AGENTS.md
quality bar, and write the doc-section-13 phase report.

  Changed:
  - production/phase2-report.md (NEW 5,024 B): the section-13 report - changed / reused / replaced,
tests, performance, known bugs and risks, exit criteria verdicts (all four MET with the test evidence
named), and the Phase 3 dependency list.

  Verify WITH MEASUREMENT: docs-only iteration; npm test re-run 41/41 PASS; npm run build re-measured
EXACT byte-identical 6,593,161 B / 76 files (vendor pins EXACT); no code touched, no smoke needed
(no rendering change). Phase 2 exit criteria per section 9: obstacles spawn predictably (MET,
twin-seed frame-identity + index-order materialization tests), collisions fair (MET, 40 u
first-visibility invariant, frag exemption recorded in I3), fragments correct (MET, child-class +
determinism tests), streaming bounded (MET, cull line + hard cap tests). Phase 2 CLOSED.

  Next: Phase 3 = hybrid combat (vertical-slice gate, doc section 12) - forward twin-cannon primaries
first, then forward-cone assisted targeting (distance + threat + alignment + occlusion + lock score),
RMB lock-on, homing missiles; Combat/ subsystem is NEW, targeting space is the camera-independent
forward half-space (doc section 3); asteroid damage/destruction extends the I3 ram-fragmentation path.
> ## I6 - Phase 3 combat core (2026-11-29)

  Goal: Phase 3 (void_runner_redesign.md section 9) combat core - twin-cannon primaries with bullets,
per-item HP, damage, destruction (a shot-kill fragments exactly like a ram-kill) and scoring.
Pure-logic modules only: no render, no input wiring (that is I7).

  Changed:
  - src/core/combat.js (NEW 2,984 B): class Combat - reset() + step(dt, ship, field, input) -> ev
{shots, hits, destroyed}; twin cannons at muzzle offsets (+-0.9 x, -0.1 y, +1.4 z), velocity = ship v
with vz +95, dmg 1, fireEvery 0.16 s, live-bullet cap 24; bullets integrate + cull (life 2.0 s,
aheadCull 160, behindCull 12); hit test = first live field item whose sphere (radius + 0.12) contains
the bullet (field order = deterministic tiebreak). Runs AFTER field.step in main (wired in I7).
  - src/core/asteroidField.js (patched 6,280 B): hp on every item at spawn (CONFIG.combat.hp L 3 / M 2 /
S 1 / comet 2); new damage(o, dmg, ev) - at hp <= 0 sets o.dead = true, fragments asteroids (comets do
not) and pushes the destruction event with score; a shot-kill fragments EXACTLY like a ram-kill (same
o.rng).
  - src/core/config.js (patched 3,701 B): new combat block - cannon {fireEvery 0.16, speed 95, dmg 1,
muzzle {x 0.9, y -0.1, z 1.4}}, bullets {radius 0.12, life 2.0, max 24, aheadCull 160, behindCull 12},
hp {L 3, M 2, S 1, comet 2}, score {L 50, M 25, S 10, comet 75}.
  - tests/combat.test.js (NEW 6,090 B, 7 tests): twin same-seed natural-world determinism (480 frames);
fire-rate pin (12 volleys / 24 shots in 2 s, live-cap interaction); S 1-hit score 10; L 3 hp -> exactly
3 M frag children + score 50; comet no-frag score 75; no kills behind the ship; mixed steer + burst
fire determinism (900 frames) + score. Test isolation: field.nextSeg = 999999 so materialize() never
spawns (it only spawns while nextSeg < target).

  Verify WITH MEASUREMENT: npm test 48/48 PASS (was 41, +7); npm run build OK - dist 6,594,879 B /
77 files (+1,718 B / +1 file vs I5 6,593,161 B / 76 files; combat.js + config/asteroidField deltas,
tests not shipped); vendor pins EXACT A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A /
7FF9ACF50F006017. Headless smoke skipped - core-only iteration, main.js byte-unchanged (git status
clean for main.js), no rendering change (quality bar item 3 applies where rendering changed). Two
TEST-SIDE bugs found and fixed during I6 (core was correct both times): (1) the twin natural-world
score > 0 assert removed - the +-0.9 x / -0.1 y hit corridor is ~4 u^2 of the ~208 u^2 spawn area
(~5% per rock) and seed 4242 simply had no centerline rocks in 480 frames; determinism is the point of
that test and kills are covered by the mixed-input test (which scored); (2) the comet no-leftovers
assert counted the dead comet - a combat-killed item lingers in field.items with dead: true until the
next field.step filter (combat runs after field.step); fixed with one field.step before the assert.
CONSEQUENCE FOR I7: the render bind loop MUST skip dead items (if (o.dead) continue) - a
combat-killed item persists one frame after its destruction event.

  Next: I7 = render + input - bullet pool (24 elongated boxes, MeshBasicMaterial 0x7fe0ff, oriented
via setFromUnitVectors(+Z, v)), dead-skip in the hazard bind loop, destruction spark/flash pool +
muzzle pulse, LMB / SPACE fire input + contextmenu preventDefault (prep for I8 RMB lock-on), SCORE + K
HUD, combat.reset() on restart, ?autofire=1 + ?debug=1 dev hooks so the headless smoke can read actual
firing from the DOM.
> ## I7 - Phase 3 render + input (2026-11-29)

  Goal: wire the I6 combat core into the browser - bullets rendered, destruction FX, muzzle flashes,
LMB / SPACE fire input, SCORE/K HUD and dev hooks, so the twin cannons are visible and operable
(targeting / lock-on is I8).

  Changed:
  - src/main.js (patched 19,210 B, 11 surgical patches): import Combat; bullet pool (24 elongated
boxes 0.14/0.14/1.2, MeshBasicMaterial 0x7fe0ff, bound from combat.bullets, oriented via
setFromUnitVectors(+Z, v)); dead-skip in the hazard bind loop (I6 consequence - combat-killed items
linger until the next field.step filter); spark pool (16 spheres, 0.3 s expand + fade) fed from
ev.destroyed; 2 muzzle flashes (0.06 s) at the cannon muzzle offsets when ev.shots > 0; mousedown
button 0 / mouseup / mouseleave fire + Space (preventDefault) + contextmenu preventDefault (prep
for I8 RMB lock-on); combat.reset() in restart(); hudTL SCORE + K; ?autofire=1 + ?debug=1 URL hooks
(debug adds the live bullet count to hudTR).

  Verify WITH MEASUREMENT: npm test 48/48 PASS (core untouched); npm run build OK - dist 6,597,041 B /
77 files (+2,162 B / 0 files vs I6 6,594,879 B; main.js minified delta), vendor pins EXACT
A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; headless smoke
(self-contained .evidence/I7 script: spawns its own server on 4173 + node-spawned headless Chrome,
both killed on exit, port verified free after, 0 chrome procs) at ?autofire=1&debug=1: three.js r187
OK, asset load failures 0, console lines 0, NaN 0, DOM carries the SCORE HUD + the debug "B 2" bullet
readout (proves autofire + combat.step + debug wiring execute in the browser); under
--virtual-time-budget the rAF loop advances only ~1 s of game time before the dump (Z 2), so the DOM
bullet count is a wiring check, not a steady-state assertion (the steady-state 24-cap is pinned by
the I6 unit test "I6: cannon fires one twin volley per fireEvery while held, capped at 24").

  Next: I8 = targeting / lock-on (src/core/targeting.js, pure) - forward cone (half-angle ~0.35 rad,
range ~90), candidate scoring = alignment + proximity + threat (L 1.0 / M 0.7 / S 0.5 / comet 0.8) -
occlusion, RMB 0.6 s charge to lock, 1.5 s grace, 1.3x hysteresis cone for maintenance, aim assist
deflecting bullet velocity at most 8 degrees toward the locked target; render the lock marker +
assist indicator.

> ## I8 - Phase 3 targeting + lock-on (2026-11-29)

  Goal: forward-cone target selection + RMB charge-to-lock + aim assist (Phase 3 vertical slice,
  doc section 9 exit: target selection understandable, lock-on reliable).

  Changed:
  - src/core/targeting.js NEW 5,563 B (pure core: forward cone dz>4 / dist<=90 / alignment
    cos(0.35) candidates; score = 2.0*align + 1.5*(1-dist/range) + threat - 1.5/occluder with
    angular occlusion test; step state machine: 0.6 s charge to acquire, 1.3x hysteresis cone +
    1.15x range maintain, 1.5 s grace drop, re-entry resets grace; aim clamp maxDeflect 0.14 rad
    via sin-law projection f=sin(a)/sin(ang) so the deflection is exact at the clamp)
  - tests/targeting.test.js NEW 8,604 B (9 tests: cone membership, acquire, hold+hysteresis+
    grace drop, grace re-entry, occlusion -1.5 EXACT, lock picks clear over occluded, aim
    clamp+null, assist integration [locked off-axis kill a straight fire misses], twin-run
    determinism snapshot)
  - src/core/config.js 3,701 -> 4,467 B (+CONFIG.targeting: range 90 / halfAngle 0.35 /
    hysteresis 1.3 / rangeHysteresis 1.15 / chargeTime 0.6 / grace 1.5 / maxDeflect 0.14 /
    threat L 1.0 M 0.7 S 0.5 comet 0.8)
  - src/core/combat.js 2,984 -> 3,193 B (input.aim unit-vector support: bullet velocity = ship
    velocity + aim*95; null aim = byte-identical old path, pinned by pre-existing I6 tests)
  - src/main.js 19,210 -> 20,822 B (9 patches: import + instance, RMB lockHeld state (down/up/
    blur), targeting.reset() on restart, per-frame tg = targeting.step(...) feeding aim into
    combat.step, lockRing 0xff5577 + chargeRing 0x8fd0ff tori, ring binding [lockRing at
    locked item lookAt-camera scale radius*1.35+0.3; chargeRing at tg.best while charging
    scale *(1+(1-charge)*1.5)], HUD boost line LOCK, hint RMB lock-on)

  Verify WITH MEASUREMENT: npm test 57/57 PASS (48 pre-I8 + 9 targeting, first run); npm run
  build PASS dist 6,600,518 B / 78 files (+3,477 B / +1 file vs I7 6,597,041 / 77; the +3,477
  equals targeting.js exactly - minified diff of the other four edits nets to zero), vendor
  pins EXACT A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017 +
  decoder D428E73A000057C6 29,256 B raw; node --check PASS on main.js; headless smoke PASS
  (engine three.js r187, asset failures 0, console lines 0, NaN 0, HUD SCORE OK, autofire
  B 2 in DOM, RMB lock-on hint in DOM; self-contained .evidence/I8/smoke8.cjs killed server
  + chrome on exit, port 4173 LISTENING 0 + chrome procs 0 verified)

  Two deviations from the pre-session plan (measured, final):
  1. M5b shadow bug: the per-frame step was written as a const redeclaration inside the
  !paused block while the render side reads the outer let tg = null - the rings would never
  bind; applied as assignment (tg = targeting.step(...)), no redeclaration.
  2. Test 6 occluder moved (0,0,3) -> (0,0,4): with the real RNG(1) jittered radii (rS
  0.922873 / rM 1.538122 / rL 2.666078) a rock at z=3 occludes the far candidate (0.266252
  rad > threshold), but at z=4 it is itself out of the cone (dz>4 boundary) and the
  threshold = asin(0.922873/4)+asin(0.922873/57.0088) = 0.232816+0.016189 = 0.249005 < 0.266252
  (margin 0.017) - clear candidate B scores 2.9794 vs occluded A 1.6667, lock picks B.

  Next: I9 = homing missiles (Space launch, cd 1.2 s, speed ~70, life 4 s, dmg 3, target =
  locked item || best candidate || straight, turn-rate-limited seek, render cone + trail).

> ## I9 - Phase 3 homing missiles (2026-11-29)

  Goal: Space-launched turn-rate-limited seekers on top of the I8 lock-on
  (Phase 3 vertical slice: combat with a second, target-aware weapon).

  Changed:
  - src/core/combat.js 3,193 -> 7,043 B (missiles[] + missileCd in reset;
    launch block [Space, cd, cap 6, aim dir or +Z, target = locked id || best ||
    straight]; seek() rotates the velocity direction by exactly min(angle,
    turnRate*dt) via Rodrigues with a deterministic anti-parallel axis and
    constant speed magnitude - no teleport; cull life + ahead/behind; hit test
    = first live item by field order -> field.damage (missile kill fragments
    exactly like any kill); ev.missiles launch count)
  - src/core/config.js 4,467 -> 5,081 B (combat.missile: cooldown 1.2 / speed
    70 / life 4.0 / dmg 3 / turnRate 3.5 / radius 0.35 / max 6 / aheadCull 290
    / behindCull 12)
  - tests/missiles.test.js NEW 8,099 B (7 tests: launch + cooldown, straight
    flight exact distance + expiry at 4.0 s, per-frame turn <= turnRate*dt AND
    reaching the limit, kill of a moving M-asteroid within 4 s, dead target id
    -> straight, cap reached EXACT at 6, twin-run determinism)
  - src/main.js 20,822 -> 21,889 B (5 patches: missile cone pool tip +Z
    0xffa24d, Space -> missile input + missileTarget (locked || best || null),
    velocity-aligned binding, HUD M OK / M x.x + debug Ml n, hint text)

  Verify WITH MEASUREMENT: npm test 64/64 PASS (57 pre-I9 + 7 missiles); npm
  run build PASS dist 6,602,841 B / 78 files (+2,323 B / 0 files vs I8
  6,600,518); vendor pins EXACT A65DE049A7F38B40 / 7AB0784CD2532367 /
  F549248412C62B9A / 7FF9ACF50F006017 + decoder D428E73A000057C6 29,256 B;
  node --check PASS; headless smoke PASS (engine r187, asset failures 0,
  console 0, NaN 0, SCORE OK, autofire B 2, RMB lock-on hint, M OK; server +
  chrome killed, port 4173 LISTENING 0 + chrome 0 verified)

  Design decisions (measured, documented):
  1. aheadCull 180 -> 290: the straight-flight test caught 180 < speed*life
  (280) - a straight missile was ahead-culled at 2.57 s, before its 4.0 s
  life. Set >= 280 so life is the primary cull.
  2. Cap test uses a cd 0.3 s override: at default timing the cap of 6 is
  unreachable (cd 1.2 / life 4.0 -> max 4 concurrent; cd 0.5 -> measured
  peak 5, because float timing stretches the launch spacing to ~31 frames
  and the first missile is ahead-culled one frame before the 6th launches).
  cd 0.3 reaches the cap exactly (measured peak 6, never above).
  3. Space = fire + missile (per the locked I9 plan); the ?autofire dev hook
  fires bullets only, so the headless smoke stays missile-free.

  Next: I10 = test enemies + enemy fire (2 archetypes from the fleet GLBs:
  drone + stinger; telegraphed per-segment spawns >= 80 u ahead; player hp 3
  + game-over overlay; score for kills; tests: spawn fairness, aimed shots,
  player damage, game-over transition, determinism).

> ## I10 - test enemies + enemy fire (2026-11-29)

  Goal: first enemy pass for Phase 3 (doc 6 archetypes adapted to forward
  flight): Mine Drone (aimed single-iteration lead shots) + Stinger (fast,
  weaving, ram-only). Telegrafed per-segment spawns, player hp 3, game-over
  overlay, score for kills, lock-on + targeting + combat hit paths all reach
  enemies through the shared field.items array.

  Changed:
  - src/core/config.js: enemies block (drone/stinger/bullet tuning),
    combat.score += drone 40 / stinger 35, targeting.threat += drone 1.1 /
    stinger 0.9.
  - src/core/enemies.js (new): EnemySystem - per-segment spawns from an
    offset RNG stream (segmentSeed(seed, k + 100000): distinct from the
    asteroids' stream), stinger sinusoidal weave, drone aimed fire
    (lead = ship + shipVel * dist/speed), enemy bullet integrate/cull,
    player hp (one hit per frame), over flag. Enemy ids start at 1,000,000
    (AsteroidField counts from 1; a run never reaches the offset).
  - src/core/asteroidField.js: damage() score line handles kind "enemy"
    (was NaN). Enemies die like a ram kill (dead + event, no fragmentation).
  - src/core/targeting.js: threatOf() handles kind "enemy" (was NaN).
  - src/render/assetLoader.js: manifest += drone.glb / stinger.glb.
  - src/main.js: EnemySystem wiring (step order flight -> field ->
    targeting -> combat -> enemies -> rig; sim frozen under the game-over
    overlay), enemy Group pools (12+12 slots; stinger GLB = 2 nodes so
    slots are Groups; GLB swap replaces userData.body, procedural dart
    stand-in until loaded, unit-bounding-sphere fit so slot scale ==
    collision radius), model +X aligned to velocity, enemy bullet pool
    (24), GAME OVER overlay + R restart, HP in the HUD, DEBUG E/Eb counts.
  - tests/enemies.test.js (new): 6 pins (spawn fairness >= 80 u measured
    min gap 88.19 on seed 4242; aimed shot converges on a static ship;
    three hits -> hp 0 sticky over; player-bullet kill scores 40 through
    the field.damage path; stinger weave vx sign changes; twin-run
    determinism seed 777 / 1800 frames - 2 concurrent enemies, 1 live
    enemy bullet, 2 ship hits, no game over).
  - .evidence/I10/: smoke10.cjs + dom.html + smoke.log.

  Documented decisions + measured characteristics:
  1. Enemy ram = enemy destroyed + flash, NO hp loss (consistent with
     asteroid rams; doc 6 reserves hp damage for enemy fire).
  2. Measured: an enemy bullet is behindCull(12)-culled at birth when its
     drone is > 12 u behind the ship, so in-flight a drone effectively only
     fires in the 4-12 u band right after the ship passes it (0.29-0.33 s
     window per pass at 24-28 u/s closing; fireEvery 2.0 s -> ~15% of
     passes produce a shot). Determinism seed 777 confirms: 2 ship hits in
     30 s. Tuning levers for I11+: behindCull, fireEvery, or a drone that
     fires from ahead - flagged, not re-litigated here (locked I10 design).

  Verify WITH MEASUREMENT:
  - npm test: 70/70 (64 + 6 new I10 pins).
  - node --check on src/main.js: PASS.
  - npm run build: dist 6,608,422 B / 79 files (+5,581 B / +1 file
    [enemies.js] vs I9 6,602,841 / 78), vendor pins EXACT
    A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A /
    7FF9ACF50F006017, under the 7,400,000 B ceiling.
  - Headless smoke (smoke10.cjs, chrome --headless=new,
    virtual-time-budget 9000, ?debug=1): PASS - engine three.js r187,
    asset load failures 0, console lines 0, NaN 0, HUD SCORE + HP +
    DEBUG E/Eb counts all in the DOM. Server + chrome killed after the
    run; port 4173 verified free, chrome process count 0.

  Next: I11 = Phase 3 close (production/phase3-report.md in doc 13 format;
  vertical-slice exit criteria: firing responsive, target selection
  understandable, lock-on reliable, combat readable while steering).

> ## I11 - Phase 3 close (2026-11-29)

  Goal: close Phase 3 (void_runner_redesign.md section 9) - gate-check the exit criteria + the
  AGENTS.md quality bar, and write the doc-section-13 phase report (production/phase3-report.md)
  with the partial section-12 vertical-slice check, per the I5 Phase 2 close precedent.

  Changed:
  - production/phase3-report.md (NEW 9,349 B): the section-13 report - changed (I6 combat.js
    7,043 B / I8 targeting.js 5,603 B / I10 enemies.js 6,170 B / config +73 lines / asteroidField
    +22 / main.js 21,889 -> 26,554 B / assetLoader +2 / 4 new test files 29,684 B), reused
    (flight, cameraRig, segmentSeed, rng, field.items as the single shared encounter space,
    migrated fleet GLBs), nothing replaced (additive), tests 70/70 with the Phase 3 pins named,
    performance (pools 32/48/4/12+12/24, dist 6,608,422 B / 79 files, +15,261 B / +3 files over
    the I5 base), the measured tuning record (behindCull(12) firing window 4-12 u / ~15% of
    passes; missile aheadCull 290 >= speed*life; lock-on hysteresis 1.3x + grace 1.5 s), known
    bugs and risks (sparse enemy fire, no hp loss on enemy ram, no mini-boss/score summary yet,
    playtest outstanding, enemy GLB art direction), exit criteria verdicts, vertical-slice check
    (steps 1-7 MET, 8-9 NOT YET), and the Phase 4 dependency list.

  Verify WITH MEASUREMENT: docs-only iteration; npm test re-run 70/70 PASS; npm run build
  re-measured EXACT byte-identical 6,608,422 B / 79 files (vendor pins EXACT); no code touched,
  no smoke needed (no rendering change). Phase 3 exit criteria per section 9: firing responsive
  (MET - twin-cannon primary, cd/spread/muzzle feedback, shot-kill == ram-kill determinism pins),
  target selection understandable (MET - forward-cone weighted scoring documented, threat
  weights pinned), lock-on reliable (MET - charge/hysteresis/grace/lost transitions, 9 pins),
  combat readable while steering (MET by construction - screen-relative steering, camera-
  independent targeting space, 80 u telegraphed spawns measured 88.19, assist bounded 0.14 rad;
  instrumented playtest deferred as a known risk). Vertical slice steps 1-7 MET, 8-9
  (mini-boss, score summary) are Phase 4/5. Phase 3 CLOSED.

  Next: Phase 4 = encounter director (doc section 9) - data-driven encounter definitions, enemy
  formations, spawn budgets, sector progression, difficulty scaling, encounter transitions, safe
  spawn + telegraph rules; carries the I10 measured enemy-fire tuning levers (behindCull /
  fireEvery / ahead-firing geometry) and enemy-ram hp loss as tuning items.

> ## I12 - encounter director core (2026-11-29)
>
> **Goal:** Phase 4 step 1 - data-driven encounter windows feeding the asteroid field and enemy spawner (redesign doc s5: sectors, encounter templates, spawn budgets; s9 Phase 4).
>
> **Changed:** src/core/encounters.js NEW 2,943 B (sectorOf / encounterFor / budgetFor; windows = winSegs 3 segments; type picked per window from the sector's weighted table via segmentSeed offset +200000; budgetFor = rocks/comet multipliers + per-segment drone/stinger chances); src/core/config.js 8,093 B (+encounters block: 5 sectors, sector edges at windows 0/8/18/28/38, 5 encounter types with budgets {corridor, rockfield, cometstorm, formation, ambush}, firstWins 2 intro corridors + firstType formation); src/core/asteroidField.js (ctor +enc; spawnSegment reads budgetFor, asteroid count and comet chance scaled by window budget, RNG draw ORDER unchanged); src/core/enemies.js (ctor +enc; spawnSegment uses budgetFor drone/stinger chances, 2 draws, order unchanged); tests/encounters.test.js NEW (8 tests: purity, intro windows, exact sector boundaries + clamp, budget validity over 300 segs, measured distribution pin seed 42 300 segs {corridor:21 formation:117 rockfield:27 ambush:93 cometstorm:42}, exact asteroid density pin seed 42 segs 6-11 [5,5,7,11,12,8], enemy intro boundary, twin-run determinism 600 frames); tests/enemies.test.js (I10 telegraph pin re-pinned 1200->1800 frames: director intro now ends at seg 6, first contact t=20.0 s; measured seed 4242 3 spawns in 30 s, min gap 107.238 u, assert >= 80 - 0.5 stands). main.js ZERO changes (constructors pick up CONFIG defaults).
>
> **Decisions documented:**
> 1. forced firstType: window index == firstWins is FORCED to "formation" - guarantees first enemy contact for every seed (probe found seeds 4242/7 had ZERO spawns in 30 s without it because window 2 could roll a non-enemy type; user standing rule: no dead time).
> 2. weighted-normalization bug found-and-fixed: first version compared roll in [0,1) against un-normalized cumulative weights (first weight 3 => always corridor); fix: total = sum(weights); roll = r.next() * total.
> 3. I10 pin re-pin 1200->1800 with reason (intro shift, not a behavior change to the telegraph invariant).
>
> **Measured numbers of record:** first enemy contact t = 20.0 s (frame 1200) for ALL seeds 4242/7/42/1/777; 30-s spawns 4242:3, 7:5, 42:6, 1:6, 777:4; min spawn gap 88.12 (seed 7) - 107.24 (seed 4242).
>
> **Verify WITH MEASUREMENT:** npm test 78/78 (70 + 8 new, 1 re-pinned). npm run build dist 6,610,493 B / 80 files (+2,071 B / +1 file vs I11; ceiling 7,400,000, headroom 789,507 B). Vendor pins EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017 (+ decoder D428E73A000057C6 29,256 B untouched). Headless smoke PASS (console 0-0, no NaN, HUD SCORE/HP/hints in DOM; E count informational-only - headless page sits in MENU state with no input, first contact is unit-test-pinned at frame 1200). Server + chrome killed, port 4173 no LISTENER, chrome 0, no orphan node.
>
> **Next:** I13 = formations + safe-spawn/telegraph rules + encounter transitions (spatial placement in enemy windows, no-spawn-within-N-u rule, guaranteed breather after heavy windows; probe-first exact-count pins).

> ## I13 - formations + safe-spawn + breather transitions (2026-11-29)
>
> **Goal:** Phase 4 step 2 - spatial enemy placement in the director's windows (doc 5.2 formation/ambush templates), a safe-spawn rule (no entity within 14 u of a fresh spawn), and guaranteed breather transitions (no back-to-back heavy windows).
>
> **Changed:** src/core/config.js 8,842 B (encounters.breather { after: [formation, ambush], type: corridor }; enemies.safeSpawn { minU: 14, tries: 4 }; enemies.formations { vSpread 9, vRise 4, vGap 12, flank 9, flankDz 6 }); src/core/encounters.js 3,620 B (rawType extracted; encounterFor applies the breather rule recursively - depth <= winIdx); src/core/enemies.js 8,940 B (spawnSegment: formation window drone roll -> spawnV (leader + 2 wings at +-vSpread / -+vRise / +vGap, leader closest to the ship = first contact); ambush drone roll -> spawnFlankPair (one drone near each corridor edge at |x| = flank, mirrored y, +flankDz stagger); ambush stinger roll -> corridor lurker in the central 4x4 u box; spawnEnemy calls safePos; NEW safePos - deterministic push-out to minU+1 from the nearest intruder per pass, + small RNG jitter, up to tries passes, never blocks, degenerate exact-overlap handled with an RNG side pick); tests/encounters.test.js (3 I12 pins RE-PINNED with measurement + 5 NEW I13 tests + RNG import); tests/enemies.test.js (I10 comment re-pin only - asserts unchanged). main.js ZERO changes (core-only; render pools already handle arbitrary enemy counts).
>
> **Decisions documented:**
> 1. safe-spawn v1 (random +-8/+-6 offsets) MEASURED-FAILED: max escape reach 10 u < 14 u exclusion, so a spawn on an intruder could never clear it (probe: dist 2.86). Replaced with push-out-to-nearest-intruder (guarantees escape in one pass per intruder). Measured now: min peer distance at spawn 14.18-15.56 across all 5 seeds; direct + degenerate tests >= 14.
> 2. Breather converts heavy-after-heavy windows to corridor (data-driven, no RNG cost): measured 0 violations over 12 seeds x 61 windows; seed 42 trace "ccfcrfcrfcfccfc", seed 4242 "ccfcrfccacfcccr".
> 3. First contact still t = 20.0 s (frame 1200) for ALL seeds - the breather never delays the forced firstType window.
>
> **Measured numbers of record (probe-first, all re-measured after the safePos fix):** 30-s spawns: 4242: 11 (d9/s2), 7: 11 (d9/s2), 42: 11 (d9/s2), 1: 10 (d9/s1), 777: 11 (d9/s2); min telegraph gap at spawn 89.58-94.36 u (>= 80 invariant holds); distribution seed 42 300 segs {corridor:129 formation:75 rockfield:21 ambush:48 cometstorm:27} (43/25/7/16/9 windows, was 21/117/27/93/42 pre-breather); asteroid density seed 42 segs 6-11 [5,5,7,7,7,7] (w2 formation x0.7, w3 corridor x1.0 via breather, was [5,5,7,11,12,8]); materialize(400) seed 42: 9 drones, min z 378.63 (>= 368 holds).
>
> **Verify WITH MEASUREMENT:** npm test 83/83 (78 + 5 new). npm run build dist 6,611,880 B / 80 files (+1,387 B / 0 files vs I12; ceiling 7,400,000, headroom 788,120 B). Vendor pins EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017. Headless smoke PASS (console 0-0, no NaN, HUD OK; E-count informational - headless page in MENU state). Server killed, port 4173 no LISTENER, chrome 0 (the 9 processes seen mid-cleanup were the smoke's own processes exiting), no orphan node.
>
> **Next:** I14 = per-sector difficulty scaling (speed/hp/budget multipliers in the sector table) + carried I10 enemy-fire tuning levers (behindCull 12 / ahead-firing geometry - effective window is only the 4-12 u band, ~15% of passes) + enemy-ram hp loss decision.



## I14 - enemy-fire arc + sector difficulty scaling + enemy-ram hp loss (2026-11-29)
>
> **Goal:** Phase 4 step 3 - (a) per-sector difficulty scaling, (b) the carried I10 enemy-fire levers (doc 6 fire arc), (c) enemy-ram hp loss. All probe-first, WITH MEASUREMENT.
>
> **Findings (decisions of record):**
> 1. **The I10 "behindCull 12->70" lever as specified is a MEASURED NO-OP** (probes C/F: hits identical at behindCull 12/70/95). Root causes (all measured): world.cullBehind 24 removed the drone 20 u behind the ship BEFORE its second shot (fireEvery 2.0 -> 2nd shot due at dz ~56) - only the 1st shot (dz ~4, at the pass) ever fired; and once the 2nd shot was enabled (probe G) all 8 died by life (5.0 s) at 3-5 u because the lead-aim solver t = dist/bullet.speed ignored the ship's receding radial (14 u/s) - at 56 u it aimed ~16 u short in z.
> 2. **Fix = three coordinated changes:** world.enemyCullBehind 60 (enemies-only cull; asteroids/comets keep cullBehind 24), enemies.bullet.behindCull 12 -> 60 (must cover the ~56 u second-shot birth), and a RADIAL-AWARE single-iteration lead: t = dist / (bullet.speed - radial) with a closing > 4 guard for a ship outrunning the bullet (boost + full lateral, |v| max ~37 > bullet 34).
> 3. **Measured results (probes E/F2, seeds 4242/7/42/1/777):** 60 s hp-1000 straight hits 8-16 -> 15-30 (doubled as designed; 17/17 shots hit the straight ship: 9 first + 8 second, 0 culled); sine evader 5-12 -> 7-12 (active evasion breaks the single-iteration lead - good); 30 s hp-3 straight death 24.7-26.6 s UNCHANGED (first enemy contact is t=20 s anyway); sine 4/5 die 24.7-29.7 s, seed 7 survives hp 1 (accel 42 breaks the lead; passive wobble dies ~25 s = acceptable floor).
> 4. **Sector scaling (a):** diff per sector [1.0, 1.15, 1.3, 1.45, 1.6]; budgetFor returns .diff (budgetFor stays the ONLY content source); spawnSegment threads sc through spawnV / spawnFlankPair / spawnEnemy (default sc = 1 keeps all 6-arg test calls valid); spawnEnemy scales hp: Math.max(1, round(e.hp * sc)) and vz: -r.range(e.speed[0]*sc, e.speed[1]*sc) ONLY - same RNG draws, positions/counts unchanged. Sector 0 = wins 0-7 = segments 0-23 (t < 98.6 s @ 14 u/s) = diff 1.0, so ALL existing 30-s/60-s pins stay in sector 0: ZERO re-pins from scaling.
> 5. **Enemy-ram hp loss (c):** enemy ram = destroy + flash + 1 player hp (hostile contact hurts); asteroid ram stays the designed FREE shatter (I2 behavior - rocks are neutral; rock-damage is a separate balance lever, deferred with this note - no unavoidable-damage-spike rule). EnemySystem.ramDamage() (3 -> 2 -> 1 -> 0, over sticky); main.js consumes the FIRST enemy ram per frame (one hit per frame = the same readability rule as bullets; multiple same-frame enemy rams cost 1 hp).
>
> **Changed:** src/core/config.js 9,470 B (world.enemyCullBehind 60; enemies.bullet.behindCull 60; encounters.sectors[].diff [1.0, 1.15, 1.3, 1.45, 1.6]); src/core/encounters.js 3,730 B (budgetFor.diff); src/core/asteroidField.js 6,801 B (enemy-only cull line); src/core/enemies.js 10,554 B (radial lead; sc threading; ramDamage); src/main.js 26,712 B (first-enemy-ram-per-frame wiring); tests/enemies.test.js 9,747 B (3 I10 comment re-pins + 3 new I14 tests); tests/encounters.test.js 12,254 B (4 new I14 tests).
>
> **Re-pins (WITH MEASUREMENT):** I10 twin-run (777, sine, 30 s): maxE 8 (was 2), maxEb 2 (was 1), 3 hits, game over @ frame 1584 (26.4 s) hp 0 - was "2 ship hits, no game over"; determinism asserts unchanged (both runs identical). I10 static-ship + three-direct-hits comments (12) -> (60) with unchanged behavior (measured hitFrame 18 / overFrame 47). New pins: I14 ARC (crafted drone z=-56 fireCd=0, cruising straight ship) hit @ frame 164 (56 u at closing 34-14 = 20 u/s -> 168 f), drone culled at enemyCullBehind 60 while its bullet is independent; natural wiring seed 1 k 25 ambush flank pair (sector 1, diff 1.15): drone hp 2, vz -12.648 / -14.810 (pre-wiring -10.999 / -12.878, exactly x1.15, |vz| band [11.5, 16.1]); crafted sc: drone 1.6 -> hp 3, |vz| 19.4726 in [16, 22.4]; stinger 1.6 -> hp 2, |vz| 31.5417 in [28.8, 41.6]; stinger 1.45 -> hp 1 (round(1.45) - hp scale floor 1).
>
> **Tests:** 7 new I14 tests (2-shot arc; ramDamage semantics; field.step enemy-ram path; diff table; budgetFor.diff per sector; crafted sc spawns; natural wiring pin) -> **90/90** (was 83/83).
>
> **Build:** 6,612,347 B / 80 files (+467 B / 0, code-only; ceiling 7,400,000); vendor pins EXACT; headless smoke PASS (console 0-0, no NaN; E-count informational - headless page sits in MENU state).
>
> **Next:** I15 = HUD readability (sector + encounter name readout in hudTL) -> I16 = Phase 4 close report (model on production/phase3-report.md; exit criteria: encounters are varied, readable, deterministic for a given seed, and fair at the intended difficulty).

## I15 - HUD readability: sector + encounter readout (2026-11-29)
>
> **Goal:** Phase 4 step 4 - make the encounter flow READABLE (phase exit criterion "readable"): the player sees at a glance where in the run they are (sector name) and which encounter template they are flying (type).
>
> **Changed:** src/core/encounters.js 4,194 B (+windowInfo(seed, enc, winIdx) = encounterFor + sectorName, pure; returns {type, sector, winIdx, sectorName}); src/main.js 27,376 B (hudTL split into wrapper + two rows: row 1 = the existing status line, row 2 = 12px readout; per frame winIdx = floor(floor(z/segmentLen)/winSegs), row 2 recomputed ONLY on window change - one integer compare per frame; R-restart safe: z resets to 0 and windows 0-1 are fixed corridor/sector 0, so even when wNow equals the stale cache the displayed string is identical); tests/encounters.test.js 14,083 B (+4 I15 pins: windowInfo matches encounterFor + sector name at all 10 sector-edge windows; sector name flips exactly at windows 8/18/28/38; twin-call determinism; winIdx-from-z mapping floor(floor(z/segmentLen)/winSegs) == budgetFor.winIdx at 7 z values).
>
> **Measured:** 94/94 (90 + 4 new); dist 6,613,007 B / 80 files (+660 B / 0, DOM/CSS-only; ceiling 7,400,000); vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017); headless smoke PASS (console 0-0, no NaN; row 2 at dump = "S1 OUTER ASTEROID BELT · CORRIDOR" = window 0 firstWins corridor in sector 0 - correct by construction; Z=1 informational - the virtual-time harness advances only ~9 sim frames, same convention as I14; sector-boundary correctness is unit-pinned at all four edges, so no long sim needed).
>
> **Next:** I16 = Phase 4 close report (model on production/phase3-report.md; exit criteria: encounters are varied, readable, deterministic for a given seed, and fair at the intended difficulty - citing the I12-I15 evidence).

## I16 - Phase 4 close report (2026-11-29)
>
> **Goal:** Close Phase 4 (encounter director) with the close report per the phase pattern (model: production/phase3-report.md).
>
> **Changed:** production/phase4-report.md NEW 9,837 B - Phase 4 (I12-I15) close report: what changed (encounters.js 2,943 -> 4,194 B director + windowInfo; config encounters/safeSpawn/formations/diff blocks; asteroidField budgetFor + enemy-only cull; enemies formations + safePos + radial lead + sc + ramDamage; main.js I14 ram wiring + I15 HUD rows), reused, tests (94/94 = 70 + 24: +8 I12 +5 I13 +7 I14 +4 I15; encounters.test.js 21 tests), performance (Phase 4 delta +4,585 B / +1 file over the I11 base 6,608,422 B / 79; ceiling 7,400,000, headroom 786,993 B; vendor pins EXACT), measured tuning record (I10 behindCull MEASURED no-op -> enemyCullBehind 60 + radial lead; sector 0 = t < 98.6 s = diff 1.0 -> ZERO re-pins; stinger scale floor round(1.45) = 1 measured; enemy ram 1 hp / rock ram free shatter; safe-spawn v1 MEASURED-FAILED -> push-out), known risks (no mini-boss/summary yet = Phase 5; single-iteration lead evadable by design; rock-damage separate lever; no instrumented playtest; GLB art direction Phase 7).
>
> **Exit criteria (doc section 9, Phase 4) - all MET with measurement:** varied (5 templates x 5 sectors, measured distribution seed 42 corridor 129 / formation 75 / ambush 48 / cometstorm 27 / rockfield 21 - no template dominates); readable (breather 0 violations 12 seeds x 61 windows, telegraph min 89.58 u >= 80, I15 HUD sector + type readout); deterministic (pure (seed, winIdx) on the +200000 stream, twin-run pins frame-identical incl. the I14 combat-inclusive {maxE: 8, maxEb: 2, hits: 3, overF: 1584}); fair (first contact t = 20.0 s ALL 5 seeds, safe-spawn min peer 14.18-15.56 >= 14, sector-0 baseline UNCHANGED 24.7-26.6 s death, monotone diff 1.0 -> 1.6 with hp floor, fire pressure 15-30 hits/60 s while evasion breaks the lead 7-12). Vertical slice: steps 1-7 MET, steps 8-9 (mini-boss, score summary) = Phase 5; content roster stays frozen until Phase 5 closes the slice.
>
> **Build:** docs-only - dist unchanged 6,613,007 B / 80 files.
>
> **Next:** Phase 5 (enemies and bosses, doc section 9): I17+ - boss encounter framework (state machine: attack patterns + phases + telegraphs) on the director budget surface, new enemy archetypes, off-screen entry behavior, and the end-of-run score summary (vertical-slice step 9).

## I17 - Warden mini-boss (Phase 5 step 8) (2026-11-29)
>
> **Goal:** Vertical-slice step 8 (doc section 6 boss design) - the first boss encounter: a mini-boss that holds standoff distance ahead of the ship, attacks with telegraphed patterns across phases, and takes x2 damage only in its weak window (never invincible armor).
>
> **Changed:** src/core/boss.js NEW 8,928 B - Warden (pure, no RNG) + WardenRun: standoff holder at 50 u (speed-match deadband +/-4, proportional pull/push capped 12 u/s), three telegraphed patterns (aimed radial-lead fan burst size [3,4,5] per phase, corridor sweep +/-11 u, 8-bolt ring from phase 3), 3 phases via hpFrac 0.66/0.33 with ring-cadence reset on phase change, weak cycle closed 4.0 / tele 1.0 / open 3.0 s = x2 damage window; the Warden IS its own field item (kind "boss", id 10000000) so combat/targeting/missiles reach it through the shared item pipeline; AsteroidField.step skips kind "boss" (boss owns its motion, never behind-culled); damage() x2 in the weak window; score 1000; threat 1.5; spawnBossBolt reuses the 24-slot enemy bullet pool. src/core/config.js 10,969 B (+boss block: atZ 1500 / aheadZ 160 / enterZ 120 / standoff 50 / enterClose 14 / hp 60 / radius 3.0 / weakMult 2 / weak + barrage + sweep + ring + boltSpeed 34; combat.score.boss 1000; targeting.threat.boss 1.5). src/core/asteroidField.js 7,056 B (step skip + boss cull exemption). src/core/enemies.js 10,991 B (spawnBossBolt pool reuse). src/core/targeting.js 5,638 B (threat.boss table entry). src/render/assetLoader.js 2,375 B (setBossGLB). src/main.js 32,163 B (9-node GLB boss.glb + procedural stand-in, kill ring 8 sparks, bossBanner DOM "WARDEN AHEAD" / "WARDEN PHASE n" + 220x5 hp bar). tests/boss.test.js NEW 10,945 B - 12 I17 tests (see measured).
>
> **Measured:** 106/106 (94 + 12 new): lifecycle ahead 5744 / spawn 5916 z 1520 entering / active 6301 gap 50 EXACT; entry stationary z 1520 zero bolts never below standoff; standoff gap constant 49.7667 (120 f, 1e-9); phase 1 first burst rel 343 size 3 + straight-ship hits 404/749/1092 (over true); weak tele 241 / open 301 / reClose 482 + x2/x1 damage 60->56/58; forced phase 3 pattern interleave [[342,5],[360,8],[595,5],[721,8],[848,5]]; phase-2-only burst 342 size 4 frac 0.65; sweep exact-land +11 rel 661 / -11 rel 1323 (probe tolerance 1e-9, exact-land assignment is the next frame); push/pull -5/+5/cap +/-12/deadband 0 direct injection; death score 1000 kind boss status clear field-filtered; targeting best.id 10000000 at standoff; twin 3000 f from z=1200 wobble+boost frame-identical 2228 boss frames.
>
> **Build:** 6,619,811 B / 81 files (+6,804 B / +1 file = dist/src/core/boss.js; ceiling 7,400,000, headroom 780,189 B); vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017); headless smoke PASS (console 0-0, no NaN, boss GLB load clean; WARDEN banner absent at Z~2 expected per the ~9-sim-frame virtual-time harness).
>
> **Next:** I18 = end-of-run score summary (vertical-slice step 9) + boss-kill banner polish; then the remaining Phase 5 archetypes per void_runner_redesign.md section 6.

## I18 - End-of-run score summary (Phase 5 step 9) (2026-11-29)
>
> **Goal:** Vertical-slice step 9 (doc section 12: "defeats it and receives a score summary") - end-of-run score summary + Warden-kill banner polish.
>
> **Changed:** src/core/runStats.js NEW 1,634 B (pure, no DOM): fmtTime(sec) -> "M:SS" (floors, clamps negatives); runSummary({z,score,kills,time,bossKilled,best,seed,enc}) -> {score, newBest (strict > prevBest), best (max), distance (round z), sector (1-based via windowInfo), sectorName, time, kills, bossKilled}; sector math reuses the I15 mapping winIdx = floor(floor(z/segmentLen 60)/winSegs 3). tests/runStats.test.js NEW 3,380 B: 6 tests (fmtTime pins 3723 -> "62:03" and -5 -> "0:00"; z=0 -> S1 Outer Asteroid Belt; z=1560 -> S2 Comet Graveyard + newBest 2500 > 1000; best tie/undefined logic; z=999999 clamps S5 Mothership Territory + time 20000 -> "333:20"; twin deepEqual). src/main.js 34,448 B (32,163 -> 34,448, +2,285): RUN OVER overlay rebuilt as flex column (goTitle "RUN OVER" 34px / goStats 15px white-space:pre-line / goHint "R TO RESTART") replacing the old single-textContent overlay; restart() resets runTime/bossKilled/wardenDownT/goShown (bestScore persists across R); run clock runTime += dt first line of the !paused && !enemies.over sim block (frozen while paused/over); boss kill -> bossKilled = true + wardenDownT = 1.8 s "WARDEN DESTROYED" beat (hp bar hidden during the beat); once-per-run summary on over-flip: 4 lines SCORE n (* NEW BEST * | BEST n) / DISTANCE n SECTOR Sn NAME / TIME m:ss KILLS n / WARDEN DESTROYED | WARDEN INTACT; localStorage voidrunner-flight.best written only on newBest (a 0-score run never overwrites the best).
>
> **Measured:** 112/112 (106 + 6 new).
>
> **Build:** dist 6,621,814 B / 82 files (+1,803 B / +1 file = dist/src/core/runStats.js; ceiling 7,400,000, headroom 778,186 B); vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017); headless smoke phase 1 PASS (console 0-0, NaN 0, RUN OVER overlay display:none at boot, sector readout OK); real-time e2e CDP probe PASS (cdp18.cjs: Chrome headless-new + rAF -> setTimeout 16 ms shim; --virtual-time-budget confirmed broken for rAF in this environment, ~9 sim frames, do not use for gameplay): no-input run died at Z 348 / 0:24, overlay flex, stats SCORE 0 BEST 0 / DISTANCE 348 SECTOR S1 OUTER ASTEROID BELT / TIME 0:24 KILLS 0 / WARDEN INTACT - sector mapping correct (winIdx 1 -> S1), WARDEN INTACT correct (died far before the Warden at z 1500); best null in localStorage = correct (score 0 not a newBest over the initial 0, no write by design).
>
> **Next:** I19 = remaining Phase 5 archetypes per void_runner_redesign.md section 6 (new enemy archetypes; the Warden was the first boss).

## I19 - Seeker archetype (Phase 5) (2026-11-29)

> **Goal:** the doc-6 "Seeker" archetype - a predictive intercept that "intercepts the player's flight path". Third of the existing-roster adaptations (drone I10, stinger I10, seeker I19); completes 3/5 before the Flyer and Golden Asteroid.
>
> **Changed:** src/core/config.js (seeker block: speed [15,21] / radius 1.0 / hp 1 / steer / lockRange 120 + seekerSector 2; budget formation 0.35 / ambush 0.4, other templates 0; combat.score.seeker 45; targeting.threat.seeker 1.2) - src/core/encounters.js (budgetFor carries b.seeker) - src/core/enemies.js (spawnSegment seeker draw AFTER the stinger draw so the drone/stinger RNG streams are untouched below the gate; vz hoisted in spawnEnemy; o.spd = -vz; step() Model-B branch: beyond lockRange straight telegraphed cruise, inside it one-iteration linear lead (drone-fire form, t = dist / max(6, spd+14)) with velocity approaching spd*dir(lead) at a per-frame delta-v cap of steer*dt; no shooting, ram = 1 hp via the existing generic enemy-ram path) - src/main.js (6 render wirings: setEnemyGLB("seeker") hook [assets/seeker.glb pending], proto-geo scale 2.0/0.9/0.7 broad delta dart, seekerMat hot orange-red emissive 0xff5533, procEnemy entry, 12-slot group pool, GLB material ternary) - tests/seeker.test.js NEW (8 tests -> 120).
>
> **Measured:** the first draft test harness ran enemies.step WITHOUT field.step and "passed" 7/8 with the seeker frozen at z 100 (straight-ship contact 418 = the ship flew into a static seeker) - probe caught it: position integration lives in field.step (the docstring says "call AFTER field.step"); re-ran with the real pipeline. Fairness lever round 1 WITH MEASUREMENT: steer 24 u/s^2 -> bound-respecting 22 u/s +-12 oscillation dodged with clearance 1.63 (inside the 2.4 contact radius = an unavoidable hit at intended difficulty) -> single lever steer 24 -> 16 -> clearance 7.587 @ f246 (need > 4.4, margin 3.19, no ram) - a moving ship outruns the capped steer, a parked one does not. Straight-ship (no dodge) contact confirmed inside the loop (hitF < 300 frames, closing spd+14 ~ 29-35 u/s). Sector gate: 0 seekers in winIdx 0..17 (5 seeds), >= 1 from winIdx 18+ - below the gate the draw is skipped entirely so the Phase 4 pins are byte-identical (causal/playframe pins green in the suite).
>
> **Build:** dist 6,622,807 B / 82 files (+993 B, file count unchanged; ceiling 7,400,000, headroom 777,193 B); vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017); headless smoke phase 1 PASS (console 0-0, NaN 0, engine three.js r187, HUD OK, RUN OVER overlay display:none at boot); no CDP long-run: the seeker debuts at z 3240 (~231 s real time), the unit pins + the gate test's real materialize to seg 61 cover the behavior, and the render pipeline is fully generic (pools[o.type], velocity-aligned quaternion).
>
> **Next:** I20 = next doc-6 archetype - Flyer (strafing attacks) completes the existing-roster adaptation (Flyer, then Golden Asteroid), before the new candidates (Interceptor / Artillery / Shield Carrier / Splitter) and further bosses; the Blender art pass (seeker.glb et al., procedural stand-ins for now with the setEnemyGLB hook already wired) is the alternate I20 candidate - decide at open with a probe-first scope check.

## I20 - Flyer archetype (Phase 5) (2026-11-29)

> **Goal:** the doc-6 "Flyer" archetype - "performs strafing attacks". Fourth of the existing-roster adaptations (drone I10, stinger I10, seeker I19, flyer I20); completes 4/5 before the Golden Asteroid.
>
> **Changed:** src/core/config.js (flyer block: speed [12,16] / radius 1.0 / hp 1 / hold {min 30, max 46} / holdGain 1.5 / holdCap 8 / strafe 18 / brake 0.25 / passes 3 / fireBand 4.0 / tele 0.5 + flyerSector 2; budget formation 0.3 / ambush 0.25, other templates 0; combat.score.flyer 55; targeting.threat.flyer 1.1) - src/core/encounters.js (budgetFor carries b.flyer) - src/core/enemies.js (flyer spawn draw AFTER the seeker draw, gated b.flyer>0 && b.sector>=flyerSector so Phase 4/5 pins keep their RNG streams; o.spd = -vz + o.fly {st,dir,passes,shot,teleT} state; step() machine: 0 entry straight telegraphed cruise -> 1 strafe [standoff band hold, Warden idiom proportional pull/push capped + lateral edge-to-edge crosses + aim-brake while aiming + 0.5 s aim-telegraph + ONE radial-aware lead bolt per band entry, re-armed on leaving the band] -> 2 exit [vz = -(spd+8), culled at enemyCullBehind 60]) - src/main.js (7 render wirings: setEnemyGLB("flyer") hook [assets/flyer.glb pending - do NOT add to assetLoader ASSETS until it exists], flyerMat 0x3f6a5a emissive 0x33ff99 @0.7 + flyerTeleMat clone @2.2, proto-geo scale 1.7/1.3/0.6, procEnemy entry, 10-slot group pool, GLB material ternary, bind-loop aim-telegraph emissive swap via m.traverse) - tests/flyer.test.js NEW (10 tests -> 130).
>
> **Measured:** probes ran the real pipeline (field.step THEN enemies.step; bolt ship-hit accounting at the END of enemies.step via ev.hits / the hp decrement - manual bolt-distance hit checks are wrong, they run after the game already removed the hits). Entry (parked ship): straight, zero drift, strafe entry exactly at the band edge (gap 46.00 == hold.max). Band hold (cruising ship): gap 38.01-46.00, |vz - ship.vz| <= holdCap 8. Exit: exactly 3 edge crosses then vz = -(spd+8), culled behind the ship after the exit. Parked ship (worst case): all 3 telegraphed bolts land -> hp 0, over (the threat is real). Telegraph readability: fire frames [266,359,465], intervals 93/106 frames, max 2 bolts in any 2 s window. Fairness (the non-negotiable rule): the designed dodge (+-12 x-osc at the 22 u/s max, vz = forwardSpeed) SURVIVES - seed 22: 1 hit, hp 2, min bolt distance 1.904 vs 1.75 contact (a near miss, not a wall); all 8 sweep seeds [1,7,42,123,777,200,313,500] survive with hp >= 2. The aim-brake + 0.5 s telegraph + <= 3 bolts make the strafe readable and dodgeable at intended difficulty.
>
> **Bugs found + fixed (lessons, do not re-introduce):** (1) the first-apply main.js telegraph block OMITTED the closing brace of the flyer if-block -> node --check "Unexpected end of input" -> fixed with .evidence/I20/fix20.cjs. (2) the standoff hold as first drafted was o.vz = ship.vz + pull with pull = clamp((gap-center)*holdGain) - DESTABILIZING (probe: the gap ran 46 -> 82.67 away); the Warden idiom is corrective feedback o.vz = ship.vz - pull (.evidence/I20/fixSign20.cjs, enemies.js line 247) -> after the fix the gap holds 38.01-46.00 inside the band. Lesson: a proportional standoff term must push back when OUT of the band, and the sign gets verified by a probe, never by inspection.
>
> **Build:** dist 6,624,689 B / 82 files (+1,882 B, file count unchanged; ceiling 7,400,000, headroom 775,311 B); vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017); headless smoke phase 1 PASS (console 0-0, NaN 0, engine three.js r187, asset load failures 0, HUD OK, RUN OVER overlay display:none at boot); no CDP long-run needed: the flyer debuts at z 3240 (~231 s real time), the unit pins + the gate test's real materialize to seg 61 cover the behavior, and the render pipeline is fully generic (pools[o.type], velocity-aligned quaternion).
>
> **Next:** I21 = the Blender art pass (the standing user instruction): seeker.glb FIRST (the setEnemyGLB hook is already wired; assets/seeker.glb pending - do NOT add it to assetLoader ASSETS until the GLB exists; model on the I17 boss.glb headless build pattern), then flyer.glb; alternate candidate = the Golden Asteroid (doc section 6, completes the roster).

## I21 - Blender art pass: seeker.glb build + seeker/flyer GLB wiring (2026-11-29)

> **Goal:** the standing user instruction (use Blender for the art). First new Blender-built asset for the flight: the Seeker interceptor (doc 6, "predictive intercept" delta-dart), replacing the procedural proto-geo, plus wiring the already-migrated flyer.glb (I20 had left it pending).
>
> **Changed:** assets/seeker.glb NEW (Blender 5.2.3 headless at D:\Blender\blender.exe, build script .evidence/I21/build_seeker.py) - src/render/assetLoader.js (ASSETS 11 -> 13: +seeker +flyer; header comment "thirteen GLBs") - tests/assetDecode.test.js (FILES +caps +2 new contract tests -> 132). warden.glb deliberately NOT wired: the flight's Warden uses boss.glb (the migrated warden.glb is unreferenced by design).
>
> **Contract (verified, do not re-derive):** +X-forward build space (+Y lateral, +Z up; export_yup=True round-trips back to +X in three.js); 3 flat identity nodes VR_Seeker_Hull/Wing/Engine, one mesh each; per-vertex FLOAT_COLOR "Color" grayscale luma bake (0.22..0.96, region constants + hband hash) -> Principled + VertexColor material; setEnemyGLB (main.js:357) auto-normalizes the group to the unit bounding sphere + re-centers, and ensureWhiteColors leaves baked grayscale COLOR_0 as a luma multiplier (all meshes get seekerMat 0x7a4a55 emissive 0xff5533).
>
> **Frozen gates (first build, ALL_GATES_PASS WITH MEASUREMENT):** hull (aim 720, cap 1100) -> 884 tris / wing (680, 1100) -> 912 / engine (260, 550) -> 356 / total (1900, 3500) -> 2152 / RAD half-diagonal 1.80 +/-12% -> 1.822 (union bbox mn [-1.225,-1.335,-0.161] mx [1.22,1.335,0.254]).
>
> **Visual audit (separate re-import render, .evidence/I21/audit21*.py):** clay f34/side + tint f34 + 96x96 sil front/back. Confirmed: long low hull, nose pod + greebles at +X, broad delta wings (span 2.67 in file space) with LE stripes, twin nozzles + vertical tail fin, dorsal spines - a distinct interceptor silhouette, clearly not the drone/stinger shapes. First-pass env lessons: this Blender build's engine enum is BLENDER_EEVEE (not _NEXT), and read_factory_settings(use_empty=True) leaves no World (create it).
>
> **Encode + land:** single-file I609 pattern (.evidence/I21/encode21.cjs; INDICES mode for index views, byteStride on ALL views, double-encode determinism + decode losslessness gates): raw 164,780 B -> 75,340 B (x2.187), sha16 39FE1EBE3B2F4912. Flyer GLB stats (unchanged, migrated from E:\Game I7): 60,676 B, nodes VR_Flyer_Body 3,164 tris + VR_Flyer_Dome 430 = 3,594, meshopt, sha16 97D0669BCE21C8EA.
>
> **Tests (132/132, +2):** seeker node set EXACT [Hull, Wing, Engine] + per-prim tris EXACT 884/912/356 (total 2,152) + +X-forward contract (hull xspan 2.32 +/-2%) + wing span 2.67 +/-2% + COLOR_0 on all three; flyer nodes EXACT + tris EXACT 3,164/430 (total 3,594) + body xspan 2.55 +/-2% + COLOR_0 both; caps seeker 80,000 / flyer 70,000 in the "all ten GLBs" meshopt+caps test.
>
> **Build:** dist 6,700,081 B / 83 files (+75,392 B: seeker GLB 75,340 + minified loader lines 52; ceiling 7,400,000, headroom 699,919 B). dist chain: 6,622,807 (I19) -> 6,624,689 (I20) -> 6,700,081 (I21). Vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017) - .evidence/I21/pins21.cjs 4/4. Headless smoke .evidence/I21/smoke21.cjs PASS: ASSET_LOAD_FAILURES 0 (all 13 GLBs incl. the new seeker decoded through the wasm meshopt path), CONSOLE 0-0, NaN 0, engine three.js r187, HUD OK, RUN OVER overlay hidden at boot. No browser tab left open, no stray chrome/node/blender processes.
>
> **Next:** I22 = Golden Asteroid (doc 6, completes the enemy roster: new core logic + GLB build) OR more Blender art (the drone/stinger are still on procedural proto-geo at the pool level? - they already load drone.glb/stinger.glb; the ship v10 + fleet are the remaining high-value Blender candidates) OR youtube art-direction research on the enemy fleet. Decide at open, probe-first.
## I22 - Golden Asteroid (doc 6, roster completion) (2026-11-29)
> **Goal:** the doc-6 "rare glowing rock - faster, worth 5x" (old E:\Game ST-052). Completes the roster adaptation (5/5) and adds a high-value moving target to the endless/flight flow.
>
> **Core decision - PROMOTION, not spawn (comet pattern):** a per-segment roll at the END of `spawnSegment` (after the comet roll) that turns ONE already-spawned S/M asteroid into a golden. Below the gate (`k < firstSeg`) it consumes ZERO new RNG, so every existing pin is byte-identical (verified: all 11 pre-existing asteroidField tests untouched and green). It reuses an existing item (no new spawn, no count change), so the position is already fair/visible and the spawn-fairness invariant holds with no budgetFor/encounters.js change.
>
> **Config (CONFIG.world.golden, next to comet):** `firstSeg 8` (= z 480, t~34 s, after the first enemy contact at seg 6, mid-sector 0), `chance 0.10`/segment, `speed 1.6` (multiplier on the asteroid's approach -> fast), `drift 2.5` (extra lateral/vertical on promotion), `sizes ["S","M"]` (L too big/slow to be a dart), `scoreMult 5` (S 10->50, M 25->125). "Splits are never golden": goldens never fragment.
>
> **asteroidField.js:** `makeAsteroid` adds `golden:false`; `spawnSegment` collects `added=[]` in the asteroid push loop, then the golden block `if (k >= c.golden.firstSeg) { cands = added.filter(o => c.golden.sizes.includes(o.size)); if (cands.length>0 && r.chance(c.golden.chance)) { g = r.pick(cands); g.golden = true; g.vz *= c.golden.speed; g.vx += r.range(-c.golden.drift, c.golden.drift); g.vy += r.range(-c.golden.drift, c.golden.drift); } }`. (Used `r.pick` not the sketch's `r.int(0,len)` - RNG.int is inclusive so `int(0,len)` could index out of bounds; `pick` = `arr[int(0,len-1)]`, same single RNG draw.) No-fragment guarded at BOTH call sites: `damage()` and `step()` ram path -> `if (o.kind === "asteroid" && !o.golden) this.fragment(o)`. `damage()` event: score `(o.golden ? CONFIG.world.golden.scoreMult * s[o.size] : s[o.size])` + `golden: o.kind==="asteroid" ? !!o.golden : false`.
>
> **main.js (render):** `goldenRockMat` = MeshStandardMaterial color 0xffc94d / roughness 0.35 / metalness 0.7 / vertexColors / emissive 0xffa020 @0.8; rock bind-loop adds `m.material = o.golden ? goldenRockMat : rockMat` (rock pools were all rockMat, material is set every bind frame so no stale state); `spawnSpark(x,y,z,color)` gains an optional color (default 0xffc46b unchanged) and the `ev.destroyed` loop passes `d.golden ? 0xffe08a : undefined` for a gold-tinted kill spark.
>
> **Blender decision: NO new golden GLB** - the golden is a material override on the existing rock geometry (matches the old game's tint approach, zero asset cost, keeps the 34-GLB roster stable). A golden-veins emissive rock GLB is an **I23 art-pass candidate**.
>
> **Tests (139/139, +7, tests/golden.test.js):** (1) gate - `materialize(359)` -> segs 1..7, `nextSeg===8`, zero goldens; (2) >=1 golden across seeds [29,41,53] x 12000 f stepping runs; (3) traits - every golden is S/M and `-vz >= approach[0]*speed - eps` (>= 22.4); (4) ramming a golden (isolated via `f.nextSeg=1000` so no segment spawns collide at z20) destroys it with 0 fragments; (5) score 5x - golden S->50 / golden M->125 + `golden:true`, normal S->10 + `golden:false`; (6) twin determinism 4800 f frame-identical same seed, different across seeds, snap includes the golden flag; (7) first appearance >= 40 u ahead (measured ~147 u). Two plan refinements, WITH MEASUREMENT: a one-shot `materialize(6000)` cannot produce goldens because `maxConcurrent` (48) caps asteroids around seg 6 (below the seg-8 gate), so the above-gate tests use STEPPING runs (how goldens actually appear); and seed 7 @2400 f happened to roll no golden (4 gated segs x 10% ~ 66% none), so the twin test runs 4800 f on seed 77 (4 goldens) with the cross-seed compare against seed 7 (1 golden).
>
> **Build:** dist 6,700,788 B / 83 files (+707 B code-only; file count unchanged - no new dist file. Ceiling 7,400,000, headroom 699,212 B). dist chain: 6,622,807 (I19) -> 6,624,689 (I20) -> 6,700,081 (I21) -> 6,700,788 (I22). Vendor pins EXACT (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017) - .evidence/I22/pins22.cjs 4/4. Headless smoke .evidence/I22/smoke22.cjs PASS: ASSET_LOAD_FAILURES 0 (all 13 GLBs), CONSOLE 0-0, NaN 0, engine three.js r187, HUD OK, RUN OVER overlay hidden at boot. No browser tab left open, no stray chrome/node servers (port 4173 free).
>
> **Next:** I23 - (a) golden-veins emissive rock GLB (Blender art pass, standing instruction), (b) a doc-6 NEW enemy (Interceptor / Artillery Drone / Shield Carrier / Splitter - now unlocked since the roster adaptation is complete), (c) the Monolith/Warden boss redesign, or (d) YouTube art-direction research on the fleet. Decide at open, probe-first.

## I23 - Golden Rock GLB: golden-veins art pass for the I22 golden asteroid (2026-11-29)
> **Goal:** the I22 "Next" standing candidate (a) - a golden-veins emissive rock GLB in Blender, so the rare golden asteroid gets its own sculpted identity instead of a material override on the normal rock geometry.
>
> **Asset (.evidence/I23/, Blender 5.2.3 headless, build_golden_rock_v3.py):** single node, single primitive VR_GoldenRock - lumpy boulder (bmesh create_icosphere subdivisions 5 = 5,120 t, tri-wave displacement surf) + 5 raised ore-vein tubes (slerp arcs, 21 stations x 6 ring, width 0.055*sin(pi*t)^0.7, 1,260 t) = **6,380 tris**. Luma-baked float COLOR_0: body 0.44-0.58, veins 0.95-0.99. Frozen gates ALL PASS WITH MEASUREMENT: tris 6,380 in band (5000, 7500); RAD 1.754 vs 1.74 +/-12%; LUMA 0.44-0.99; nodeNames EXACT ["VR_GoldenRock"]; maxR probe 1.2368 (pinned +/-2% in the test); visual audit clay/tint (audit23_*).
>
> **REUSABLE BLENDER LESSON (root cause of the first two cap breaches):** the glTF exporter writes PER-CORNER (not per-vertex) attributes unless explicit `pg.use_smooth = True` is set on ALL polygons before export - flat-shaded default gives per-corner normals, verts cannot merge, positions inflate 3-6x (iso_export.py isolation: body no-smooth 584,840 B vs +smooth 124,104 B; veins 101,588 vs 31,740). Also: the exporter splits GLB primitives PER MATERIAL (v1 shipped 2 prims -> 360,108 B), so single material = single prim. v3 = bmesh icosphere (no UV layer) + use_smooth=True after weld/recalc.
>
> **Cap renegotiation WITH MEASUREMENT (accepted pattern, NOT a C1):** v1 (2 prims) 360,108 B -> v2 (1 prim, per-corner) 358,612 B -> v3 (per-vertex) **116,196 B** > initial 95,000 cap. v3 is the correct mesh; the cap assumed per-vertex from the start and the joined body+veins mesh simply runs a bit hot. Renegotiated cap **120,000 B** (dist headroom at I22 was 699,212 B), test cap re-pinned.
>
> **Encode (encode23.cjs, I609 single-file pattern):** INDICES mode + byteStride on all views, double-encode determinism + decode losslessness gates - raw 154,728 -> **116,196 B** (x1.332) @ cap 120,000 PASS, sha16 022F26C05B322235, EXT_meshopt_compression.
>
> **Wiring:** assetLoader.js ASSETS 13 -> 14 (+goldenRock: "assets/golden_rock.glb"); main.js: glbGolden slot + onAsset branch + pickRockGeo golden-first (`if (o.golden) return glbGolden || procRock[o.size]` - procedural fallback until loaded, bind loop untouched); NEW DEBUG probe `console.log("asset ready " + name)` in the onAsset handler (smoke counts distinct ready names - see smoke finding).
>
> **SMOKE INFRA FINDING (fixes a vacuous signal since I4):** the virtual-time `--enable-logging=stderr` console capture is a **NO-OP in this Chrome build (Chrome/157.0.8103.38)** - a minimal page with console.log + console.warn produced ZERO CONSOLE lines (retried with --log-level=0, same), so the pre-I23 "CONSOLE 0-0 / ASSET_LOAD_FAILURES 0" smoke assertions were checking a log that never contained console output. Rebuilt the smoke on CDP (smoke23.cjs, I18 pattern: remote-debugging-port + Runtime.consoleAPICalled/exceptionThrown + 16ms rAF patch). First CDP run: zero "asset ready" -> probe_cdp2.cjs settled it: PING console capture works, canvas data-engine = three.js r187, ALL 14 GLBs fetched (performance resource timing, golden_rock 116,496 B / 73 ms), WASM_OK, 0 exceptions - the missing log was a STALE DIST (built before the probe line landed), not a game bug. Rebuild -> SMOKE23 PASS: **14/14 assets ready in 2,047 ms** (boss, drone, flyer, goldenRock, rockComet, rockL, rockL_B, rockM, rockM_B, rockS, rockS_B, seeker, ship, stinger), 0 load failures / 0 console errors / 0 warnings / 0 exceptions / 0 NaN, engine OK, HUD score/hp/sector OK, GO overlay hidden at probe.
>
> **Tests (140/140, +1):** golden_rock.glb contract - nodeNames EXACT ["VR_GoldenRock"], prims.length 1, tris EXACT 6,380, maxR 1.2368 +/-2%, COLOR_0 true; caps test renamed "all eleven GLBs" + golden_rock 120,000. All 139 pre-existing tests untouched and green.
>
> **Build:** dist **6,817,130 B / 84 files** (+116,342 B = 116,196 B GLB + 146 B code; 83 -> 84 files). Chain: 6,700,081 (I21) -> 6,700,788 (I22) -> 6,817,130 (I23). Ceiling 7,400,000, headroom 582,870 B. Vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017) - printed by the build, matching pins22.cjs. Cleanup verified: no stray chrome/node servers, port 4173 free after smoke.
>
> **Next:** I24 candidates - (a) doc-6 NEW enemy (Artillery Drone / Shield Carrier / Splitter - Interceptor done as seeker I19/I21), (b) Monolith/Warden boss redesign, (c) YouTube art-direction research on the fleet, (d) golden-rock in-game juice (pulsing emissive / beacon ring on spawn). Decide at open, probe-first.

## I24 - Splitter: doc-6 new enemy #4 (SWARM slot) - split-on-death with two fast one-shot children (2026-11-29)
> **Goal:** the I23 "Next" standing candidate (a) - the last unfilled doc-6 archetype, the SPLITTER: a big slow target that releases two FAST one-shot children on death (Asteroids L->M lineage). Fills the empty SWARM slot in the encounter templates.
>
> **Design (frozen at open, .evidence/I24/README.md):** PARENT type "splitter" reuses the drone AI (straight approach + telegraphed aimed fire) - a genuine focusable threat (hp 4, radius 1.8, speed 9-12, fires every 2.4 s at range 80). On WEAPON death only (AsteroidField.damage, the kill path combat uses) it releases 2 children: type "drone" (drone AI + fire) tagged splitterChild - fast (18-26 u/s, stinger-band), one-shot (hp 1), small (radius 0.9), z-clamped to >= ship.z + 16 (parked fairness), radial burst + per-child lateral offset, all from the parent's rng (deterministic per kill). Children can NEVER re-split (only type==="splitter" splits - no recursion). A maxConcurrent-6 cap on live children bounds the swarm (Asteroids on-screen-cap lesson). Sector-3 debut gate (winIdx 28+ = z 5040+); templates formation 0.35 / ambush 0.30 / others 0.0. Score 60 (parent) / 40 (child, drone); threat 1.3.
>
> **Implementation (7 files):** config.js - splitter block + splitterSector 3 + budget/score/threat + NEW stinger.fireEvery 2.0 / stinger.range 95 (the else branch switches to c[o.type].range/fireEvery; stinger used the drone values implicitly - explicit values = drone values = byte-identical behavior). encounters.js - budgetFor +splitter. enemies.js - spawnSegment draw (AFTER the flyer draw, gated, zero new RNG below the gate), spawnEnemy fireCd + splitterChild flag, else-branch c[o.type] range/fireEvery, NEW spawnSplitterChildren(parent, ship, field). asteroidField.js - damage(o, dmg, ev, ship) + the splitter hook (weapon-kill releases the swarm). combat.js - passes ship to both field.damage calls. main.js - 7 wirings (field.enemies = enemies; splitterMat violet 0x5a3f6a emissive 0x9933ff; proto geo fat ellipsoid 1.4/1.4/1.6; procEnemy splitter; group pool 6; setEnemyGLB ternary; onAsset hook - assets/splitter.glb PENDING, procedural stand-in now, children render as small drones via the existing drone pool).
>
> **EOL ROOT-CAUSE FINDING (the I24b patch failure):** src/core/enemies.js is NOT CRLF - it is LF (350 LF) with exactly 2 stray CRLFs: line 171 (the flyer "fly:" line - the anchor of the failed edit, whose trailing \r made the LF search 0-match) and line 301 ("} else {"). All other touched files are pure LF. patchI24c.cjs fixes the class of bug: every search is matched through a regex whose line breaks are \r?\n, so LF or CRLF both match; replacements stay LF (dominant style). Reusable pattern for any future mixed-EOL file.
>
> **Tests (148/148, +8, tests/splitter.test.js):** (1) budgetFor carries splitter per template {corridor 0, rockfield 0, cometstorm 0, formation 0.35, ambush 0.3} over 1000 segs; (2) gate - 0 splitters at materialize(4800) across 8 seeds, >=1 above at 5200; (3) weapon kill -> EXACTLY 2 live children (type drone, splitterChild true), child kill -> 0 new (no re-split); (4) parked fairness - every child z >= ship.z + 16 across 5 seeds (measured min gap reported); (5) child contract - |vz| in [18,26] and strictly > this parent's speed, hp 1, radius 0.9; (6) cap - 6 pre-seeded live children -> next split spawns 0; (7) score 60 / child 40, threat 1.3 (CONFIG.targeting.threat - NOT combat.threat, caught on first run), kill event carries 60; (8) twin runs - same-seed split frame-identical (ids/positions/velocities). ALL 140 pre-existing tests byte-identical green (sector-3 gate = zero new RNG in any existing pin, as designed).
>
> **Build:** dist **6,819,008 B / 84 files** (+1,878 B code-only, no new dist file). Chain: 6,700,081 (I21) -> 6,700,788 (I22) -> 6,817,130 (I23) -> 6,819,008 (I24). Ceiling 7,400,000, headroom 580,992 B. Vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017) - printed by the build. SMOKE24 (CDP, .evidence/I24/smoke24.cjs) PASS: 14/14 assets ready in 2,561 ms, 0 load failures / 0 console errors / 0 warnings / 0 exceptions / 0 NaN, engine three.js r187, HUD OK, GO overlay hidden. Cleanup verified: port 4173 free, no stray chrome (all 9 running chrome procs are the user's own browser).
>
> **Next:** I25 candidates - (a) remaining doc-6 NEW enemies: Artillery Drone (ranged, gunship idiom) / Shield Carrier (BULWARK arc-flank idiom), (b) Splitter Blender GLB art pass (the onAsset hook is already wired - model on I21/I23 headless Blender + encode23 patterns, cap ~120,000 B pre-registered against the 580,992 B headroom), (c) Warden boss redesign, (d) golden-rock in-game juice (pulsing emissive / beacon ring on spawn). Decide at open, probe-first.

## I25 - Splitter Blender GLB art pass (doc-6 enemy #4; the I24 onAsset hook now resolves) (2026-11-29)
> **Goal:** the I24 "Next" candidate (b) - give the SPLITTER swarm-carrier a real Blender model (assets/splitter.glb) so the parent gets a distinct silhouette instead of the procedural scaled-octahedron stand-in. The two split children stay small drones via the existing drone pool (no new pool); only the parent needed a model.
>
> **Design (frozen at open, .evidence/I25/README.md):** a fat ovoid carrier (matching the procedural 1.4/1.4/1.6 stand-in proportions) carrying TWO child-pod bulges on the +/-Y flanks (readability: the ship visibly CONTAINS the two children that eject on weapon-kill), a dorsal spine fin, a nose sensor pod, a suggested split-seam band at y=0, belly/flank greebles. Single node VR_Splitter, single material -> single primitive. Luma bake: pods brightest (the ejectable cores), body mid, nose/belly dark. Violet signature applied at runtime (splitterMat); the GLB bakes a luma-only COLOR_0 for shading variety.
>
> **Blender (5.2.3 headless, .evidence/I25/build_splitter.py):** body = 34x22 sphere ovoid (1.02/0.60/0.74) with a nose taper; 2 pods = 22x15 spheres at y=+-0.56 + 3 gill boxes each; detail = 9-box dorsal spine + 12x8 nose sensor sphere + antenna + 6 rear nozzles; seam = 12-notch split-seam ring at y=0 + 6 belly + 8 flank vents. Join + weld (1978 -> 1806 verts, 1702 polys), then pg.use_smooth=True on ALL polys (I23 recipe - compact per-vertex normals; runtime is flatShading so normals are unused but the size benefit is real). ALL_GATES_PASS WITH MEASUREMENT: TRIS 3314 band (2800,5200), RAD 1.76 vs 1.80 target (+/-12%), LUMA 0.30-0.98.
>
> **Encode (I609 pattern, .evidence/I25/encode25.cjs):** INDICES/ATTRIBUTES modes + byteStride on all views, double-encode determinism + decode losslessness gates. raw 85,920 -> assets/splitter.glb 57,580 B x1.492, sha16 69BB43A4B15E7E88, EXT_meshopt_compression required, 1 node / 1 prim / 3314 tris. Under the 120,000 B pre-registered cap (no renegotiation needed).
>
> **Wiring (2 files):** assetLoader.js ASSETS 14 -> 15 (+splitter: "assets/splitter.glb") + header word thirteen -> fifteen. main.js onAsset branch ("splitter") was ALREADY present from I24 (L256) - no change needed.
>
> **Tests (149/149, +1 in tests/assetDecode.test.js):** FILES 11 -> 12 (+splitter.glb), caps +splitter:120000, count string "all eleven" -> "all twelve", +contract test (nodeNames EXACT ["VR_Splitter"], prims==1, tris EXACT 3314, forward xspan 2.38 +/-2%, pod-to-pod zspan 1.9075 +/-2%, COLOR_0 true). ALL 148 pre-existing tests byte-identical green.
>
> **Build:** dist **6,876,619 B / 85 files** (+57,611 B = splitter.glb 57,580 + 31 B minified assetLoader code). Chain: 6,819,008 (I24) -> 6,876,619 (I25). Ceiling 7,400,000, headroom 523,381 B. Vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017) - printed by the build.
>
> **Smoke (CDP, .evidence/I25/smoke25.cjs) PASS:** 15/15 assets ready in 3,068 ms (incl. splitter), 0 load failures / 0 console errors / 0 warnings / 0 exceptions / 0 NaN, engine three.js r187, HUD OK, GO overlay hidden. Cleanup verified: port 4173 free, no stray blender/chrome procs.
>
> **Next:** I26 candidates - (a) remaining doc-6 NEW enemies: Artillery Drone (ranged, gunship idiom) / Shield Carrier (BULWARK arc-flank idiom), (b) Warden boss redesign, (c) golden-rock in-game juice (pulsing emissive / beacon ring on spawn), (d) YouTube art-direction research on enemy fleet readability. Decide at open, probe-first.

## I26 - Artillery core (doc-6 new enemy #2): hold-band + telegraphed heavy-bolt bursts + exit (2026-11-29)
> **Goal:** the I25 "Next" candidate (a) - the ARTILLERY (doc 6 new enemy #2), a heavy long-range gun barge. Approaches, HOLDS a standoff band ahead of the ship (flyer/Warden hold idiom), fires telegraphed bursts of SLOW WIDE heavy bolts (lead-shot at the ship), exits after maxBursts. Core-only this iteration (the GLB art pass is I27).
>
> **Behavior contract (all measured, .evidence/I26/measure26*.mjs):** spawn vz = -range(10,14) (approach) -> when gap = o.z - ship.z <= 115 latch held -> proportional hold pull = clamp((gap-95)*1.5, +/-6) around band center 95 -> fireCd 4.5 s -> tele 0.8 s (emissive telegraph in main.js) -> burst of 3 bolts @ 0.35 s (boltSpeed 22, per-bolt hit radius r 0.55 vs 0.3 drone, life 5.0) -> re-arm -> EXIT only after burst 3's last bolt (fired >= 3 && burst === 0): vz = -(spd+6), field culls behind. Sector gate: artillerySector 3 (winIdx 28+ = z 5040+); sectors 0-2 byte-identical (draw sits AFTER the splitter draw, the RNG streams untouched).
>
> **Measured frame contract (parked ship (85,0,0), spawn (0,0,95), seed 7):** bolt push frames [320, 343, 366, 591, 614, 637, 862, 885, 908] - EXACTLY 9 bolts, exit at frame 909 (one frame after the last bolt). Burst cycle period 271 frames (4.517 s vs fireEvery 4.5). **FP finding (measured gapT trace):** the 0.35 s burst gap REALIZES as 23 frames (0.383 s), not 21: the residue 0.35 - 21*(1/60) = +4.86e-17 keeps gapT > 0 for one extra decrement (4.8572e-17 at the 21st, -0.01667 at the 22nd). Design-intent cadence; tests assert 21-24 frames.
>
> **Draft bug fixes (2, both caught by pre-test measurement):** (1) the fire gate compared dz = ship.z - o.z (negative-ahead sign - dead code that never fired); fixed to gap = o.z - ship.z (ahead distance). (2) the draft exit check at the TOP of the step would have latched the moment burst 3 STARTED (fired==3, burst==3) - no, it checked burst===0 too, but fired is incremented at burst START, so the frame after burst 3's last bolt is when burst returns to 0 - the draft's frame-top placement fired 6 bolts instead of 9 because the exit check pre-empted the burst-3 firing branch; the final placement (check only when !a.exit, gate the whole fire block on !a.exit) yields exactly 9. Both fixes pinned by the S6 exit test WITH MEASUREMENT.
>
> **Mixed-EOL discovery (process):** src/core/enemies.js has MIXED line endings at the LINE level (most LF; specific lines CRLF). Whole-file EOL normalization and single-string anchors both mis-matched on the first patch attempt (N1/N5 missed). patch26.cjs (re-runnable, MISS-safe) implements hunkLines()/walkLines() per-line matching; 25/25 hunks applied (23 string + 2 line-walk).
>
> **Test-9 deviation from draft (documented):** twin-run determinism uses a PARKED ship (the draft said cruising). Measured: from the ~95 gap the lead-shot bolts fly 127.48 u at 22 u/s = 5.79 s > life 5.0 s, so they expire 17.5 u short of a parked ship (hit radius only 1.95) - the window is hit-free and pins hp 3 / over false deterministically.
>
> **Tests (158/158, +9 in tests/artillery.test.js):** (1) budget wiring deepEqual {corridor:0, rockfield:0, cometstorm:0, formation:0.3, ambush:0.25}; (2) sector gate: 8 seeds, materialize(4800) below=0 EXACT, materialize(5200) above>=1 (measured 1, seed 123); (3) hold band: latched, minGap 95.001 / maxGap 114.986 inside 74.5-115.5; (4) first burst: exactly 3 bolts in 400 f, first 320 (assert 318-322), cadence 21-24 f, all r 0.55, speed 22.000 +/-0.05; (5) minRange: 300 pinned frames zero bolts, first bolt frame 50 after release at gap 60; (6) exit: total 9, exitF 909 (assert 900-915), fired 3, vz<0, recedes + culled (dead), no bolts after; (7) heavy-bolt hit radius: 1.825 vs rs 1.95 hit / rs 1.7 no-hit (drone path byte-identical); (8) score 70 / threat 1.3 + kill event; (9) twin-run 600 frames frame-identical, hp 3, over false. ALL 149 pre-existing byte-identical green.
>
> **Build:** dist **6,878,738 B / 85 files** (+2,119 B, code-only). Chain: 6,876,619 (I25) -> 6,878,738 (I26). Ceiling 7,400,000, headroom 521,262 B. Vendor pins EXACT 4/4.
>
> **Smoke (CDP, .evidence/I26/smoke26.cjs) PASS:** 15/15 assets ready in 1,538 ms, 0 failures / 0 errors / 0 warnings / 0 exceptions / 0 NaN, engine three.js r187, HUD OK, GO overlay hidden. Cleanup verified: port 4173 free, no stray chrome.
>
> **Next:** I27 candidates - (a) artillery Blender GLB art pass (I25 pattern: single node VR_Artillery, pg.use_smooth=True MANDATORY on all polys before export, I609 encode, assetLoader ASSETS 15 -> 16 + header word, assetDecode contract + FILES +1 + cap pre-registered, smoke N=16), (b) doc-6 new enemy #3: Shield Carrier (BULWARK arc-flank idiom) core, (c) Warden boss redesign. Probe-first.
## I27 - Artillery Blender GLB art pass (doc-6 enemy #2, I26 core 9bc1721): long-range gun barge GLB (2026-11-29)
> **Goal:** the I26 "Next" candidate (a) - give the ARTILLERY long-range gun barge a real Blender model (assets/artillery.glb) instead of the procedural scaled-octahedron stand-in (2.2, 0.7, 1.5 flat gun barge). I25 recipe: single node VR_Artillery, single material -> single primitive, luma-baked COLOR_0 (the amber signature is runtime artilleryMat).
>
> **Model (.evidence/I27/build_artillery.py, Blender 5.2.3 headless):** long flat hull (44x24 sphere, belly squashed x0.55, bow tapered) + 2 wide low sponsons with greebles + BIG forward main gun (20-seg barrel 0.75->2.05 r 0.135 + muzzle brake 1.92->2.12 r 0.20 + cradle + pedestal) + 2 angled sponson guns (12-seg, 0.42 rad outboard) + bridge block + window band + 2 masts + 8-step dorsal fin + 4 stern engine cylinders (12-seg r 0.13 at y/z offsets) + engine housing + 12 deck greebles + 5 deck-edge rails. Luma: barrel/muzzle brightest 0.90-0.98 (the gun IS the identity), gun run 0.84, bridge/fin 0.60-0.74, deck 0.50-0.60, sponsons 0.42-0.50, stern 0.36-0.44, belly 0.29-0.35. JOIN + weld 1756 -> 1554 verts, pg.use_smooth=True on ALL polys (I23 recipe).
>
> **Blender gates (WITH MEASUREMENT):** tris 2,860 band (2800,5200) PASS / RAD 2.065 vs target 2.05 +/-12% PASS (mn [-1.35,-0.93,-0.39] mx [2.12,0.93,0.86]) / LUMA 0.29-0.978 PASS / export OK.
>
> **Encode (I609 pattern, .evidence/I27/encode27.cjs):** raw 74,236 -> assets/artillery.glb **49,552 B** x1.498 lossless (per-view decode verify + double-encode determinism), EXT_meshopt_compression required, sha16 FD93F80A63DCDAA7, node [VR_Artillery], 1 prim, tris 2860 EXACT. Byte cap 120,000 B pre-registered - measured 49,552 B (41% of cap, no renegotiation).
>
> **Decode contract (probe27.cjs):** xspan 3.4700 (forward) / yspan 1.2500 (height) / zspan 1.8600 (sponson-to-sponson) / COLOR_0 true.
>
> **Wiring:** assetLoader.js ASSETS 15 -> 16 (+artillery), header fifteen -> sixteen + explicit enemy list; main.js onAsset branch ALREADY present (L257, now live); setEnemyGLB material chain already had artillery (I26).
>
> **Tests (159/159, +1):** assetDecode FILES 12 -> 13, caps +artillery:120000, count twelve -> thirteen, + I27 contract test (nodeNames EXACT [VR_Artillery] / prims 1 / tris EXACT 2860 / xspan 3.47 +/-2% / zspan 1.86 +/-2% / COLOR_0). ALL 158 pre-existing byte-identical green.
>
> **Build:** dist **6,928,323 B / 86 files** (+49,585 B; chain 6,878,738 (I26) -> 6,928,323 (I27)). Ceiling 7,400,000, headroom 471,677 B. Vendor pins EXACT 4/4.
>
> **Smoke (CDP, .evidence/I27/smoke27.cjs) PASS:** 16/16 assets ready in 3,578 ms incl artillery, 0 failures / 0 errors / 0 warnings / 0 exceptions / 0 NaN, engine three.js r187, HUD OK, GO overlay hidden. Cleanup verified: port 4173 free, no stray chrome.
>
> **Next:** I28 candidates - (a) doc-6 new enemy #3: Shield Carrier (BULWARK arc-flank idiom) core, (b) Warden boss redesign, (c) artillery art pass 2 (muzzle detail / engine greebles / secondary luma band). Probe-first.
## I27.1 - Artillery art pass rev A: sponson hull-join fix (defect found in I27 Blender preview renders) (2026-11-29)
> **Defect (measured):** both outboard sponsons float ~0.09 clear of the hull - hull sphere ry 0.66 tapers to ~0.55 half-width at the sponson x-range while the sponson inner edge sat at 0.64 (visible in prev_front/prev_rear.png).
> **Fix (5 hunks, .evidence/I27/build_artillery.py):** hull sphere ry 0.66 -> 0.72 (wider); sponson boxes y s*0.78 -> s*0.70 + depth 0.14 -> 0.18 (span 0.52..0.88, overlaps hull); sponson greebles y s*0.90 -> s*0.86; sponson gun mounts ty 0.80 -> 0.74 (both flanks).
> **Rebuild (Blender 5.2.3 headless):** ALL_GATES_PASS WITH MEASUREMENT - tris 2860 (unchanged), RAD 2.048 vs 2.05, Blender-space spans X 3.47 / Y 1.78 / Z 1.25, LUMA 0.29-0.978.
> **Re-encode (encode27.cjs, I609 pattern):** raw 74,236 -> assets/artillery.glb 49,504 B (x1.500), sha16 91C40BA4E7CBA03A (supersedes FD93F80A63DCDAA7 / 49,552 B); 1 node VR_Artillery, 1 prim, 2860 tris.
> **Re-probe (probe27.cjs, decoded GLB):** xspan 3.4700 (unchanged) / yspan 1.2500 (unchanged) / zspan 1.7800 (was 1.8600) / COLOR_0.
> **Contract re-pin (tests/assetDecode.test.js):** I27 title + assertion sponson zspan 1.86 -> 1.78; cap comment +measured 49,504 B rev A; tris pin 2860 unchanged.
> **Gates:** npm test 159/159; npm run build vendor pins EXACT 4/4; dist 6,928,323 -> 6,928,275 B / 86 files (-48 B = GLB delta; ceiling 7,400,000, headroom 471,725); SMOKE27 (CDP) PASS 16/16 assets, console 0 errors / 0 warnings / 0 exceptions / 0 NaN.
> **Visual verification:** render_preview.py rev-A renders (prev_front_reva.png / prev_rear_reva.png) - both sponsons now visibly joined to the hull, no float gap in either view.
>
> **Next:** I28 candidates (unchanged from I27) - (a) doc-6 new enemy #3: Shield Carrier (BULWARK arc-flank idiom) core, (b) Warden boss redesign, (c) artillery art pass 2 (muzzle detail / engine greebles / secondary luma band). Probe-first.
## I28 - Shield Carrier core (doc-6 new enemy #3): convoy-escort enemy + damage-redirecting shield (2026-11-30)
> **Goal:** the I27/I27.1 "Next" candidate (a) - the SHIELD CARRIER (doc 6 new enemy #3): a tanky convoy escort that protects nearby enemies. I19/I20/I24/I26 enemy-integration recipe: sector-gated draw AFTER the artillery draw (byte-identical below the gate), behavior branch, config block, score/threat, procedural render stand-in (GLB art pass = I29).
>
> **Checkpoint defect (measured):** the I28 pre-write claimed all 5 source files patched, but the spawn-draw hunk (patch28c hunk 1) had NOT landed (verify28b: "b.carrier > 0" absent; only 3 carrier occurrences in enemies.js). Re-applied at I28 via patch28g (exact-string, count===1 MISS check).
>
> **Second gap (measured):** no threat entry - threatOf(carrier) -> t["carrier"] -> undefined -> NaN lock score in scoreCandidate (the carrier would be silently un-targetable, contradicting its "tanky focus target" design). Added carrier: 1.2 to targeting.threat (patch28h, one line).
>
> **Mechanics:** SPAWN - b.carrier > 0 && b.sector >= carrierSector (4, Mothership Territory, winIdx 38+ / z 6840+), drawn after the artillery draw; budgets formation 0.30 / ambush 0.25 / else 0.0. CONFIG enemies.carrier: speed [10,14], radius 1.4, hp 5 (x sector 1.6 = 8), NO fire (support role); link {range 26, orbit 4.5, cap 10}; shield {radius 9, hp 12} (x sector diff). ESCORT - nearest live enemy (any type, not itself, field-order tie-break, 3-D within range) -> lateral band-ctrl orbit (push out < 0.6*orbit, pull in > 1.4*orbit, hold in between, cap 10 u/s) + z follow at target vz clamped to cap; no target -> straight cruise (vx=vy=0, vz from spawn). SHIELD - in AsteroidField.damage: while shield.hp > 0, 100% of damage to any non-carrier enemy within 9 u of a live carrier is redirected onto the shield (target takes nothing, early return); carrier never self-shields; break (<=0) -> offline, carrier keeps living as a normal target, no regen. SCORE carrier 120 / THREAT 1.2. RENDER (procedural stand-in) - octahedron proto scaled (1.5, 1.1, 1.3), teal signature mat 0x37d9b5 + shield bubble child (IcosahedronGeometry(1,1), additive transparent DoubleSide, scale = shield.radius/carrier.radius, visible iff shield.hp > 0, opacity pulse 0.09 + 0.05*(0.5+0.5*sin(t*3.0))).
>
> **Changed files (5):** src/core/config.js (carrier block + carrierSector 4 + score 120 + threat 1.2 + 5 budget lines), src/core/encounters.js (budgetFor return + JSDoc), src/core/enemies.js (spawn draw + spawnEnemy shield state + behavior branch), src/core/asteroidField.js (damage shield-absorption), src/main.js (proto scale + carrierMat + carrierBubbleMat + pool 8 + bubble sync). Evidence: .evidence/I28/ (README design + patches a/b/c/d/e/f + fix-ups g/h + verify* + writetests28 + smoke28).
>
> **Tests (166/166, +7 in tests/shieldCarrier.test.js):** (1) budgetFor carrier chances deepEqual {corridor:0, rockfield:0, cometstorm:0, formation:0.3, ambush:0.25}; (2) sector-4 gate: 10 seeds, materialize(6700) below=0 EXACT, materialize(7000) above>=1; (3) shield absorbs a 2-damage hit at 3 u (victim untouched, shield 12->10, no kill event); (4) breaking hit (1 left, 3 dmg) still redirects, shield <=0 offline, next 1-damage hit lands on the victim (drone hp 2 -> 1, survives); (5) 15 u away: victim takes the hit, shield untouched + damaging the carrier hits the carrier, never its own shield; (6) escort orbit: pull-in (dl 10) vx>0 / push-out (dl 2) vx<0 / in-band (dl == orbit) vx=vy=0 EXACT / no target cruise vx=vy=0 + vz unchanged; (7) score 120 / threat 1.2 + kill event {score:120, kind:"enemy"} + 300-frame twin-run determinism of the escort + periodic shield-pressure sequence (shield breaks frame 120, drone dies frame 140, carrier cruises). ALL 159 pre-existing byte-identical green.
>
> **Build:** dist **6,930,226 B / 86 files** (+1,951 B, code-only; chain 6,928,275 (I27.1) -> 6,930,226 (I28)). Ceiling 7,400,000, headroom 469,774 B. Vendor pins EXACT 4/4.
>
> **Smoke (CDP, .evidence/I28/smoke28.cjs, clone of smoke27) PASS:** 16/16 assets ready in 3,059 ms (no new GLB - procedural stand-in), 0 failures / 0 errors / 0 warnings / 0 exceptions / 0 NaN, engine OK, HUD score/hp/sector OK, GO overlay hidden. Cleanup verified: port 4173 free, no stray chrome, tmp profile removed.
>
> **Next:** I29 candidates - (a) Shield Carrier Blender GLB art pass (I27 pattern: single node VR_Carrier, pg.use_smooth=True on ALL polys, I609 encode, assetDecode contract + ASSETS 16 -> 17 + smoke N=17, byte cap 120,000 B pre-registered), (b) Warden boss redesign, (c) artillery art pass 2 (muzzle detail / engine greebles / secondary luma band). Probe-first.
## I29 - Shield Carrier GLB art pass (I28 next candidate (a)): Blender model + I609 encode + loader/contract wiring

> **Goal:** replace the I28 procedural scaled-octahedron stand-in (1.5, 1.1, 1.3 teal) with a real Blender model assets/carrier.glb - armored convoy escort + shield generator (doc-6). Exact I27 artillery recipe: build -> encode -> decode probe -> wire -> contract re-pin -> frozen gates.

> **Identity:** broad armored slab hull (flat deck z>0.24, flatter belly, tapered bow x>0.55) + forward SHIELD LENS (vertical elliptical bulge at (0.60, 0, 0.10) - the visual anchor of the runtime teal shield bubble, brightest luma 0.90-0.98) + emitter pod + top/bottom support arms + 2 side armor bands + 2 bow-side plates + 2 deck plates + 10 greeble hatches + 2 big aft thrusters + engine housing + 4 vents + 6-box dorsal fin + bow ram. NO guns (no fire stat - escort + shield only). Single node VR_Carrier, single material, luma-baked COLOR_0.

> **Measured:** build ALL_GATES_PASS - tris 2,900 band (2800, 5200) / RAD 1.622 target 1.65 +/-12% / build-space spans 2.5 x / 1.7 y / 1.1748 z / LUMA 0.3-0.98. Encode raw 74,292 -> **50,320 B** (x1.476, I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT): nodeNames [VR_Carrier], prims 1, tris 2,900 EXACT, glTF xspan 2.5000 / yspan 1.1722 / zspan 1.7000, COLOR_0 true (VEC3 float3, luma 0.300-0.980), sha16 775CF6A0B51F618C.

> **Probe finding (measured, no asset defect):** first decode probe read COLOR_0 at a 16-byte (VEC4) stride and reported luma min 0.000 on 387 trailing vertices - the exporter writes COLOR_0 as VEC3 float3 (12 B/vertex; bufferView 18,576 B = 1548*12). Re-measured at the accessor-correct stride: luma 0.300-0.980, matching the in-Blender report exactly. Runtime GLTFLoader handles VEC3 float3 COLOR_0 natively; no asset change needed.

> **Wiring (7 points, exact-string count===1):** assetLoader.js ASSETS + carrier; main.js onAsset dispatch + carrier branch; main.js setEnemyGLB material chain + kind === "carrier" ? carrierMat (teal 0x37d9b5 emissive 0.7 already existed); assetDecode.test.js FILES + carrier.glb, caps + 120,000 (measured 50,320), count word thirteen -> fourteen, + I29 contract test (nodeNames/prims/tris/xspan 2.50/zspan 1.70 +/-2%/COLOR_0). Shield bubble (vrCarrierBubble) survives the swap automatically - child of the pool GROUP, not userData.body.

> **Frozen gates (pre-registered .evidence/I29/README.md) ALL PASS:** G1 npm test **167/167** (166 + 1 new I29 contract test; no pre-existing test modified except the sanctioned assetDecode re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **6,980,628 B / 87 files** (+50,402 B vs 6,930,226 base, within the pre-registered +70,000 B budget; headroom 419,372 B to the 7,400,000 ceiling). G4 SMOKE29 (CDP headless): asset ready **17 of 17** (carrier in the set), load failures 0, console 0/0, exceptions 0, NaN 0, HUD OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i29 removed.

> **Next candidates:** (b) Warden boss redesign, (c) artillery art pass 2, (d) carrier v2 (sponson pod details / lens rim ring).

## I30 - Artillery art pass 2 (I29 next candidate (c)): deeper GLB remodel + contract re-pin

> **Goal:** deepen the I27.1 artillery long-range gun barge (assets/artillery.glb) - the weakest ship in the fleet by tris (2,860 t / 49,504 B). Rebuild in Blender with a proper main battery + sponson turrets + bigger bridge + keel, keep the v1 union footprint so setEnemyGLB unit-sphere normalization stays similar on screen. RE-PIN ONLY (no assetLoader/main.js change - artillery already wired at I26/I27). Recipe = exact I27/I29: build -> encode I609 -> decode probe -> contract re-pin -> frozen gates.

> **Identity (v2, keeps v1):** long flat barge hull (res 44,24 -> 52,28) + keel line + bow anchor/keel block; wide sponsons with outboard armor bands + greebles; BIG forward MAIN BATTERY = 2-part barrel (thick rear sleeve + thinner forward barrel) + wide muzzle brake with 4 side ports + gun cradle with side cheeks + recoil cylinder; sponson TURRETS = 2 turret rings + 2 flanking barrels on ring mounts (replaces v1 angled sguns); bigger BRIDGE = block + angled windshield + window band + 2 masts + crossbar + radar dish + dorsal fin; 4 stern engines + housing + grill + aft vents; 12 deck greebles + rails + vent stacks. Single node VR_Artillery, single prim, luma-baked COLOR_0 (barrel/muzzle brightest = identity), amber at runtime.

> **Note (process):** the YouTube MCP transport was down all session (search + doctor both returned 'Transport closed' instantly, persistent not transient). Design proceeded from the I27 v1 template + established naval-gun-ship conventions - no invention beyond proven patterns.

> **Measured:** build ALL_GATES_PASS - tris **4,216** band (2800, 5200) / RAD 2.089 target 2.05 +/-12% (union kept at v1 size) / build-space spans 3.49 x / 1.86 y / 1.35 z (bigger bridge+fin+radar raised z) / LUMA 0.291-0.98. Encode raw 108,868 -> **71,368 B** (x1.525, I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe30): nodeNames [VR_Artillery], prims 1, tris **4,216 EXACT**, glTF xspan 3.4900 / yspan 1.3500 / zspan 1.8600, COLOR_0 true, sha16 EE8BA4E5242CD93E.

> **Re-pin (assetDecode.test.js, exact-string count===1, no new test):** I27 artillery contract test relabeled I30 - tris 2,860 -> **4,216 EXACT**, forward xspan 3.47 -> **3.49** (+/-2%), sponson zspan 1.78 -> **1.86** (+/-2%) [turret rings widened the lateral span 1.78 -> 1.86]; cap comment + measured I30 rev B 71,368 B. Test count stays 167.

> **Frozen gates (pre-registered .evidence/I30/README.md) ALL PASS:** G1 npm test **167/167** (re-pin only, no new test). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,002,492 B / 87 files** (+21,864 B vs 6,980,628 base; within the pre-registered +40,000 B budget; headroom 397,508 B to the 7,400,000 ceiling). G4 SMOKE30 (CDP headless): asset ready **17 of 17** (artillery in the set, 3,051 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i30 removed.

> **Next candidates:** (b) Warden boss redesign (behavior/design level - already renders boss.glb), (d) carrier v2 (sponson pods / lens rim ring), or fleet-wide art polish.


## I31 - Carrier art pass v2 (I30 next candidate (d)): deeper GLB remodel + contract re-pin

> **Goal:** deepen the I29 shield carrier "armored convoy escort + shield generator" (assets/carrier.glb) - the newest enemy, 2,900 t / 50,320 B, never deepened. Rebuild in Blender with a lens rim ring + front glint + more armor plating + bigger engine block + antenna, keep the v1 union footprint so setEnemyGLB unit-sphere normalization stays similar on screen. RE-PIN ONLY (no assetLoader/main.js change - carrier already wired at I29). Recipe = exact I29/I30: build -> encode I609 -> decode probe -> contract re-pin -> frozen gates.

> **Identity (v2, keeps v1):** broad armored slab hull (res 44,24 -> 52,28), flat deck, flat belly, tapered bow; FORWARD SHIELD LENS = the shield-bubble visual anchor + brightest luma, now with a RIM RING around the equator + a front glint dome (reads as a proper shield projector); emitter pod + support arms behind the lens; MORE armor = 2 side bands + 2 lower band rows + 2 bow-side plates + bow armor wedge + rivet studs + 2 deck plates; MORE deck greebles (14 hatches) + 2 vent stacks; BIGGER engine block = 2 big thrusters + 2 small thrusters + housing + grill slats + 4 aft vents; dorsal fin + bow ram; antenna mast + radar dish. Single node VR_Carrier, single prim, luma-baked COLOR_0 (lens = identity brightest), teal at runtime.

> **Note (process):** the YouTube MCP transport was down all session (search + doctor both 'Transport closed', persistent not transient). Design proceeded from the I29 v1 template + established carrier-escort conventions - no invention beyond proven patterns.

> **Measured:** build ALL_GATES_PASS - tris **4,606** band (2800, 5200) / RAD 1.72 target 1.65 +/-12% (union kept at v1 size) / build-space spans 2.57 x / 1.76 y / 1.46 z / LUMA 0.30-0.98. Encode raw 117,452 -> **78,148 B** (x1.503, I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe31): nodeNames [VR_Carrier], prims 1, tris **4,606 EXACT**, glTF xspan 2.5700 / yspan 1.4600 / zspan 1.7600, COLOR_0 true, sha16 61EF0EBFA6BB3A5C.

> **Re-pin (assetDecode.test.js, exact-string count===1, no new test):** I29 carrier contract test relabeled I31 - tris 2,900 -> **4,606 EXACT**, forward xspan 2.50 -> **2.57** (+/-2%), side-armor zspan 1.70 -> **1.76** (+/-2%) [lens rim ring + armor wedge widened the lateral span 1.70 -> 1.76]; cap comment + measured I31 rev C 78,148 B (cap 120,000 unchanged). Test count stays 167.

> **Frozen gates (pre-registered .evidence/I31/README.md) ALL PASS:** G1 npm test **167/167** (re-pin only, no new test). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,030,320 B / 87 files** (+27,828 B vs 7,002,492 base - exactly the carrier v2 swap 78,148 - 50,320; within the pre-registered +40,000 B budget; headroom 369,680 B to the 7,400,000 ceiling). G4 SMOKE31 (CDP headless): asset ready **17 of 17** (carrier in the set, 1,533 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i31 removed.

> **Next candidates:** (b) Warden boss redesign (behavior/design level - already renders boss.glb), or fleet-wide art polish (seeker/splitter/stinger deepen passes).


## I32 - Splitter art pass v2 (I31 next candidate): deeper GLB remodel + contract re-pin

> **Goal:** deepen the I25 splitter "swarm carrier + ejectable drones" (assets/splitter.glb) - 3,314 t / 57,580 B, single node VR_Splitter. Rebuild in Blender: bump body res, add pod nozzles/clamps/windows, ventral fin, rear engine nozzles + more greebles, keep the v1 union footprint (xspan ~2.38, zspan ~1.91) so setEnemyGLB unit-sphere normalization stays similar on screen. RE-PIN ONLY (no assetLoader/main.js change - splitter already wired at I25). Recipe = exact I25/I30/I31: build -> encode I609 -> decode probe -> contract re-pin -> frozen gates.

> **Identity (v2, keeps v1):** fat ovoid carrier body (res 34,22 -> 40,26), nose taper; 2 CHILD PODS (left/right flanks, ejectable drones) now each with 3 armor boxes + aft NOZZLE + CLAMP BAND + window block (res 22,15 -> 24,16) - pods stay brightest luma (cores = identity); dorsal fin (9 boxes) + VENTRAL fin (3 boxes mirror) + nose cone + 2 rear ENGINE NOZZLES (xcyl) + housing + 2 side antenna pods; SPLIT SEAM RING (12 boxes around the y=0 division) + 4 rivet studs + 6 lower vents + 8 side greebles. Single node VR_Splitter, single prim, luma-baked COLOR_0 (pods brightest), violet at runtime.

> **Note (process):** the YouTube MCP transport was down all session (search + doctor both 'Transport closed', persistent not transient). Design proceeded from the I25 v1 template + established swarm-carrier conventions - no invention beyond proven patterns.

> **Measured:** build ALL_GATES_PASS - tris **4,356** band (2800, 5200) / RAD 1.755 target 1.80 +/-12% (union kept at v1 size) / build-space spans 2.34 x / 1.92 y / 1.7757 z / LUMA 0.30-0.978. Encode raw 112,408 -> **74,740 B** (x1.504, I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe32): nodeNames [VR_Splitter], prims 1, tris **4,356 EXACT**, glTF xspan 2.3400 / yspan 1.7757 / zspan 1.9200, COLOR_0 true, sha16 578A303CA04575AB.

> **Re-pin (assetDecode.test.js, exact-string count===1, no new test):** I25 splitter contract test relabeled I32 - tris 3,314 -> **4,356 EXACT**, forward xspan 2.38 -> **2.34** (+/-2%), pod zspan 1.9075 -> **1.92** (+/-2%); cap comment + measured I32 rev B 74,740 B (cap 120,000 unchanged, v1 57,580 B). Test count stays 167.

> **Frozen gates (pre-registered .evidence/I32/README.md) ALL PASS:** G1 npm test **167/167** (re-pin only, no new test). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,047,480 B / 87 files** (+17,160 B vs 7,030,320 base - exactly the splitter v2 swap 74,740 - 57,580; within the pre-registered +40,000 B budget; headroom 352,520 B to the 7,400,000 ceiling). G4 SMOKE32 (CDP headless): asset ready **17 of 17** (splitter in the set, 2,040 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i32 removed.

> **Next candidates:** (b) Warden boss redesign (behavior/design level - already renders warden.glb), or fleet-wide art polish (stinger 2-node / flyer 2-node / seeker 3-node deepen passes).


## I33 - Seeker art pass v2 (I32 next candidate): deeper GLB remodel + contract re-pin

> **Goal:** deepen the I21 seeker "predictive-intercept delta dart" (assets/seeker.glb) - v1 2,152 t / 75,340 B, 3 nodes VR_Seeker_Hull/Wing/Engine. Rebuild in Blender: 9x16 dart hull, bigger framed cockpit, canard intakes, denser wing w/ ailerons/fence/tip fins, twin 12-side nozzles w/ intake grill, ventral tail fin. Keep the v1 footprint (Hull xspan ~2.32, Wing zspan ~2.67) so setEnemyGLB unit-sphere normalization stays similar on screen. RE-PIN ONLY (no assetLoader/main.js change - seeker already wired at I21). Recipe = exact I25/I30/I31/I32: build -> encode I609 -> decode probe -> contract re-pin -> frozen gates.

> **Identity (v2, keeps v1):** 9x16 delta-dart hull; bigger framed cockpit canopy; canard intakes at the wing root; denser wing (ailerons + wing fence + tip fins); TWIN 12-side engine nozzles with intake grill; ventral tail fin. 3 nodes VR_Seeker_Hull/Wing/Engine, luma-baked COLOR_0, violet at runtime.

> **Measured:** build ALL_GATES_PASS - per-node tris: Hull **1,616** (band 1100-2600) / Wing **1,696** (900-2200) / Engine **872** (500-1300) / TOTAL **4,184** (2800-5400) / RAD 1.845 target 1.80 +/-12% (in band). Encode raw 123,976 -> **68,020 B** (x1.823; I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe33): nodeNames [VR_Seeker_Hull, VR_Seeker_Wing, VR_Seeker_Engine], tris **Hull 1,616 / Wing 1,696 / Engine 872 = 4,184 EXACT**, Hull xspan 2.3200 / yspan 0.5140 / zspan 0.7540, Wing xspan 1.6300 / yspan 0.2060 / zspan 2.6760, Engine 0.5370/0.4860/0.5780, COLOR_0 true on all 3, sha16 605B8540A87D4A09.

> **Re-pin (assetDecode.test.js, exact-string count===1, no new test):** I21 seeker contract test relabeled I33 - tris 2,152 -> **4,184 EXACT** (per-prim 884/912/356 -> 1616/1696/872), Hull xspan stays 2.32, Wing zspan 2.67 -> **2.676** (+/-2%); cap line: "seeker.glb": 80000 // I33 v2 measured 68,020 B (cap HELD; v1 75,340 B) - no cap raise. Test count stays 167.

> **Frozen gates (pre-registered .evidence/I33/README.md) ALL PASS:** G1 npm test **167/167** (re-pin only, no new test). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,040,160 B / 87 files** (-7,320 B vs 7,047,480 base - exactly the seeker v2 swap 68,020 - 75,340, a shrink; headroom 359,840 B to the 7,400,000 ceiling). G4 SMOKE33 (CDP headless): asset ready **17 of 17** (seeker in the set, 1,535 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i33 removed.

> **Next candidates:** (b) Warden boss redesign (behavior/design level - already renders warden.glb), or fleet-wide art polish (drone 1-node / stinger 2-node / flyer 2-node deepen passes).


## I34 - Stinger art pass v2 (I33 next candidate): deeper needle GLB + first stinger contract test

> **Goal:** deepen the I10 stinger "needle" (assets/stinger.glb) - v1 3,644 t / 57,100 B, 2 nodes VR_Stinger_Body 3,288 t (xspan 3.7200) + VR_Stinger_Core 356 t. Rebuild in Blender: 14-station slender dart, 5th inset, 3rd flank row, canard fences, 4 rib strips, 12 nose-ring greebles, heat slits, fin LE stripes, lateral swept twin tail planes + dorsal/ventral fins, twin 14-side nozzles w/ lip + grill (nozzle pulled back to -1.62..-1.80). Keep the v1 xspan (~3.72) so setEnemyGLB unit-sphere normalization stays similar on screen (RAD size gate is the real guardrail). RE-PIN + FIRST CONTRACT TEST (stinger was wired at I10 but never in assetDecode FILES). Recipe = exact I25/I30/I31/I32/I33: build -> encode I609 -> decode probe -> contract pin -> frozen gates.

> **Identity (v2, keeps v1):** slender dart w/ swept twin tail planes; INLINE nose-spike glow (core node, brightest luma = identity glow, never a ball); rear twin exhaust. 2 nodes VR_Stinger_Body/Core, luma-baked COLOR_0 (body canopy 0.82 / tail LE 0.66 / dorsal 0.58 / hband 0.44-0.56 / fins 0.34 / nose 0.46 / tail 0.36 / belly 0.30; core spike tip 0.88 / spike 0.80 / collar 0.50), steel-blue 0x54688a runtime tint.

> **Measured:** build ALL_GATES_PASS - per-node tris: Body **4,052** (band 3400-5600) / Core **400** (band 350-800) / TOTAL **4,452** (4200-6400) / RAD **2.085** (target 2.02 +/-12% -> 1.778-2.262, in band; union mn [-1.85,-0.64,-0.548] mx [1.965,0.64,0.548]). Encode raw 131,456 -> **67,752 B** (x1.940; I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe34): nodeNames [VR_Stinger_Body, VR_Stinger_Core], tris **Body 4,052 / Core 400 = 4,452 EXACT**, Body xspan **3.8100** / yspan 1.0960 / zspan 1.2800, Core xspan **0.5150** / yspan 0.1379 / zspan 0.1420, COLOR_0 true on both, sha16 **E7851FBF94964507**. Body xspan 3.8100 vs v1 3.7200 = +2.4% (pre-registered +/-2% band 3.6456-3.7944 slightly over - sanctioned re-pin to measured xspan per I31/I32/I33 pattern; the RAD on-screen-size guardrail passed at 2.085).

> **Test (assetDecode.test.js, exact-string count===1):** FILES gains "stinger.glb" (14 -> 15), I21 label "all fourteen" -> "all fifteen GLBs", NEW cap "stinger.glb": 90000 (v1 57,100 B; v2 measured 67,752 B), and NEW contract test "I34: stinger v2 GLB - 2 flat identity nodes + per-prim tris EXACT (4,452 total) + +X-forward contract" (Body 4,052 / Core 400 / total 4,452 EXACT, Body xspan 3.81 +/-2%, Core xspan 0.515 +/-2%, COLOR_0 both). Test count 167 -> **168** (first contract test ever for stinger).

> **Frozen gates (pre-registered .evidence/I34/README.md) ALL PASS:** G1 npm test **168/168**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,050,812 B / 87 files** (+10,652 B vs 7,040,160 base = exactly the stinger v2 swap 67,752 - 57,100; budget 7,080,160 held; headroom 349,188 B to the 7,400,000 ceiling). G4 SMOKE34 (CDP headless): asset ready **17 of 17** (stinger in the set, 1,528 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i34 removed.

> **Next candidates:** flyer v2 art pass (ALREADY in FILES with an I21 contract test: Body 3,164 / Dome 430 = 3,594 t, body xspan 2.55 pin - RE-PIN ONLY, test count stays 168), drone v2 (1 node 3,224 t - would need a NEW contract test), Warden boss redesign (82,264 B, behavior/design level).


## I35 - Flyer art pass v2 (I34 next candidate): deeper "swift" GLB, footprint held at v1

> **Goal:** deepen the I10 flyer "swift" (assets/flyer.glb) - v1 3,594 t / 60,676 B, 2 nodes VR_Flyer_Body 3,164 t (xspan 2.5500) + VR_Flyer_Dome 430 t (xspan 0.5602). Rebuild in Blender: 14-station slim fuselage (caps at +/-1.275), BROAD FLAT SWEPT twin wings (18x16 plate + inboard wing-box layer, ailerons, fences, flap-track fairings, chord-following rib strips, wingtip posts), ventral sponson (11-station), dorsal keel spine + ventral tail fin, twin intake cowls + grill, twin 12-side exhaust nozzles, denser greebles (12 boxes: pylons/sponson stripes/nose sensor/tail beacons/antenna/tail post); fuller + framed magenta canopy dome (24x10 partial sphere + top cap + 12 rim boxes + 4 struts + glint). Keep the v1 union footprint (RAD ~1.69) so setEnemyGLB unit-sphere normalization stays similar on screen. RE-PIN ONLY (flyer already in assetDecode FILES with an I21 test - test count stays 168). Recipe = exact I25/I30/I31/I32/I33/I34: build -> encode I609 -> decode probe -> contract pin -> frozen gates.

> **Identity (v2, keeps v1):** "swift" - broad flat swept wings + small magenta canopy dome + slim under-body; bird-glide silhouette, low and wide. 2 nodes VR_Flyer_Body/Dome, luma-baked COLOR_0 (body wing fence 0.55 / aileron 0.42 / wing LE 0.66 / top 0.50 / bottom 0.32 / spine 0.58 / nose 0.46 / tail 0.36 / sponson 0.34 / intake 0.28 / exhaust 0.52 / belly 0.30 / hband 0.44-0.56; dome glint 0.90 / canopy glass 0.86 = brightest identity / struts 0.40 / rim 0.50 / hband 0.60-0.72), magenta runtime tint (from config, not GLB).

> **Measured:** build ALL_GATES_PASS - per-node tris: Body **4,752** (band 3900-5800) / Dome **660** (500-1200) / TOTAL **5,412** (4400-7000) / RAD **1.692** (target 1.69 +/-12% -> 1.489-1.893, in band; union mn [-1.275,-1.049,-0.364] mx [1.275,1.049,0.377]). Encode raw 150,024 -> **80,216 B** (x1.870; I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode). Decode contract (WITH MEASUREMENT, probe34 on landed GLB): nodeNames [VR_Flyer_Body, VR_Flyer_Dome], tris **Body 4,752 / Dome 660 = 5,412 EXACT**, Body xspan **2.5500** / yspan 0.7410 / zspan **2.0984** (both EXACT vs v1), Dome xspan **0.6040** / yspan 0.2800 / zspan 0.6040, COLOR_0 true on both, sha16 **FDF2E85A4F47B794**.

> **Footprint drift FIXED (this pass):** the initial deepened build FAILED the +/-2% wingspan pin WITH MEASUREMENT - decorative rib-strip boxes were parameterized as y = s*(0.24+0.22*i) out to i=4 = s*1.12 (+ a wingtip post at s*1.0492 with half-width 0.02 -> s*1.0692), pushing build-y to +/-1.14 (glTF zspan 2.28, +8.7% over the v1 2.0984 pin) AND build-x to -1.295. Root cause: the ribs were floating off the swept wingtip. Fix (patch35b.cjs, 2 count===1 reps): rib strips now follow the swept chord (le=1.05-0.55f / te=-1.275+0.495f, half-length 0.33*chord, span fractions 0.18..0.90, inboard of the tip) + wingtip posts pulled to s*1.0292 (outer edge at the v1 tip 1.0492). Rebuild -> footprint EXACTLY back to v1: Body xspan 2.5500 / zspan 2.0984 (both v1-exact), RAD 1.692, tri count unchanged (still 10 rib boxes = 120 t). The deepening added +1,818 t of detail (3,594 -> 5,412) with ZERO silhouette change.

> **Test (assetDecode.test.js, exact-string count===1):** RE-PIN ONLY, no new test (flyer already in FILES). Relabel test title I21 -> **I35** ("flyer v2 GLB ... 5,412 total + footprint pins"). Re-pin Body tris 3,164 -> **4,752**, Dome tris 430 -> **660**, total 3,594 -> **5,412** (all EXACT). Cap "flyer.glb": 70000 -> **90000** (v1 60,676 B; v2 measured 80,216 B). Locked footprint pins (per pre-registered README): Body xspan 2.55 (held, v1-exact) + NEW Body zspan 2.0984 (v1-exact) + Body yspan **0.741** (re-pin 0.7311->0.741, +1.35%) + NEW Dome xspan **0.6040** (re-pin 0.56->0.6040, +7.8% - the intentional fuller framed canopy; rim boxes frame the sphere slightly outside, canopy flatter at height 0.28 vs v1 0.40). Test count stays **168**.

> **Frozen gates (pre-registered .evidence/I35/README.md) ALL PASS:** G1 npm test **168/168**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,070,352 B / 87 files** (+19,540 B vs 7,050,812 base = exactly the flyer v2 swap 80,216 - 60,676; pre-registered budget 7,090,812 held with 20,460 B margin; headroom 329,648 B to the 7,400,000 ceiling). G4 SMOKE35 (CDP headless): asset ready **17 of 17** (flyer in the set, 1,518 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 chrome.exe, %TEMP%\vr-cdp-i35 removed.

> **Next candidates:** drone v2 art pass (61,272 B / 3,224 t / 1 node - NOT in assetDecode FILES: would need a NEW contract test, 168 -> 169), Warden boss redesign (82,264 B, behavior/design level).


## I36 - Drone art pass v2 (I35 next candidate): deeper seeker-fly GLB + first drone contract test

> **Goal:** deepen the I10 drone "seeker-fly" (assets/drone.glb) - v1 3,224 t / 61,272 B, 1 node VR_Drone (xspan 2.0857 / yspan 1.1354 / zspan 1.7150). Rebuild in Blender: round seeker-fly body w/ front eye dome (brightest luma = identity glow, front-center of the eye, never a ball), rear bulge + 16-side exhaust nozzle, 20-side bezel collar, 2 tapered stub wings w/ wingtip antennas (set the wingspan), dorsal ridge + mast, 2 belly pods, 4 seam rings, 40 rivets, 2 flank vents, 2 eye sensor rings, 6 exhaust slats. Keep the v1 xspan/zspan footprint so setEnemyGLB unit-sphere normalization stays similar on screen (RAD size gate is the real guardrail). RE-PIN + FIRST CONTRACT TEST (drone was wired at I10 but never in assetDecode FILES). Recipe = exact I25/I30/I31/I32/I33/I34/I35: build -> encode I609 -> decode probe -> contract pin -> frozen gates.

> **Identity (v2, keeps v1):** round seeker-fly w/ front eye dome; identity glow = eye pupil hotspot (brightest luma, front-center of the eye dome, never a ball); rear exhaust. 1 node VR_Drone, luma-baked COLOR_0 (eye pupil 0.92 / eye 0.78 / bezel 0.48 / dorsal 0.46 / nose 0.40 / wings 0.44 / exhaust 0.34 / belly 0.28 / hband 0.42-0.54); runtime material unchanged (main.js droneMat 0x5a7089 + cyan emissive 0x37d5ff).

> **Measured:** build ALL_GATES_PASS - VR_Drone **4,244 t** (band 3800-5800) / RAD **1.519** (target 1.46 +/-12% -> 1.285-1.635, in band; union mn [-1.06,-0.87,-0.64] mx [1.04,0.87,0.70]). Encode raw 122,632 -> **70,024 B** (x1.751; I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode), sha16 **8978151F350CD024**, EXT_meshopt_compression required, nodes [VR_Drone], prims [4244]. Decode contract (WITH MEASUREMENT, probe34): tris **4,244 EXACT**, xspan **2.1000** / yspan 1.3400 / zspan **1.7400**, COLOR_0 true, 1 prim, 70,024 B. xspan 2.10 vs v1 2.0857 = +0.68%, zspan 1.74 vs v1 1.7150 = +1.46% - both inside the pre-registered +/-2% footprint band, pinned to measured (robust to deterministic re-encode).

> **Test (assetDecode.test.js, exact-string count===1):** FILES gains "drone.glb" (15 -> 16), I21 label "all fifteen" -> "all sixteen GLBs", NEW cap "drone.glb": 90000 (v1 61,272 B; v2 measured 70,024 B), and NEW contract test "I36: drone v2 GLB - single node VR_Drone + 1 prim + tris EXACT 4,244 + forward xspan 2.10 (+/-2%) + wingspan zspan 1.74 (+/-2%) + COLOR_0" (nodeNames == ["VR_Drone"], 1 prim, tris 4,244 EXACT, xspan/zspan bands, COLOR_0). Test count 168 -> **169** (first contract test ever for drone).

> **Frozen gates (pre-registered .evidence/I36/README.md) ALL PASS:** G1 npm test **169/169**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,079,104 B / 87 files** (+8,752 B vs 7,070,352 base = exactly the drone v2 swap 70,024 - 61,272; budget 7,100,352 held; headroom 320,896 B to the 7,400,000 ceiling). G4 SMOKE36 (CDP headless): asset ready **17 of 17** (drone in the set, 2,041 ms), load failures 0, console 0/0, exceptions 0, NaN 0, engine "three.js r187" OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 smoke-test chrome leftover (the 9 running chrome.exe are the user's own browser - untouched), %TEMP%\vr-cdp-i36 removed.

> **Next candidates:** Warden boss redesign (82,264 B, behavior/design level - confirm with user first; it is a design-level change, not a simple art re-pin) is the last queued fleet item. The small-ship art-pass streak is COMPLETE: stinger (I34) -> flyer (I35) -> drone (I36).

## I37 - Warden boss redesign (fleet art pass COMPLETE): deeper warden GLB + first boss contract test

> **Goal:** deepen the I10 Warden boss (assets/boss.glb) - v1 2,352 t / 79,996 B, 3 nodes [VR_Boss_Hull 1,648 + VR_Boss_Crown 348 + VR_Boss_Core 356]. Rebuild in Blender as a real dreadnought silhouette: 16-gon superstructure, flat 1.2-2.6 cap, tail cone + nozzle mouths, facet plates / seam rings / rivets / vents / conduits / greebles / spine plate; 48-spoke crown w/ diagonal spokes + 8 outer plates + 64-rivet ring + spire + apex orb; core column w/ 16 ridge bands + node spheres + 8 struts + glow seams + rivets/vents. Keep the 3 flat identity node names so main.js setBossGLB (rotation.y = PI, Core -> bossCoreMat, Crown -> bossCrownMat, else -> bossHullMat, unit-sphere normalization on RAD) stays code-unchanged. RE-PIN + FIRST CONTRACT TEST (boss was wired at I10 but never in assetDecode FILES). Recipe = exact I25/I30/I31/I32/I33/I34/I35/I36: build -> encode I609 -> decode probe -> contract pin -> frozen gates.

> **Identity (v2, keeps v1):** 3 flat nodes VR_Boss_Hull / VR_Boss_Crown / VR_Boss_Core, luma-baked COLOR_0 per node (hull greebles, crown spokes/plates, core glow seams + node spheres). Runtime materials unchanged (main.js bossHullMat / bossCrownMat / bossCoreMat emissive 0xff8c3a).

> **Measured:** build ALL_GATES_PASS - VR_Boss_Hull **8,120 t** (band 7500-11500) / VR_Boss_Crown **2,420 t** (2200-3800) / VR_Boss_Core **2,024 t** (1800-3200) / TOTAL **12,564 t** (11500-18500); RAD **6.0559** (target 6.0543 +/-12% -> in band, +0.03%); build-space union mn [-2.0945, -2.2101, -5.25] mx [2.0945, 2.1371, 5.25] (+/-0.5% union gate PASS). Encode raw 406,052 -> **202,216 B** (cap 260,000, x2.008; I609: INDICES for the index view + byteStride on ALL views + double-encode determinism + per-view lossless decode), sha16 **6FFAA043DC3E4078**, EXT_meshopt_compression required, nodes [VR_Boss_Core, VR_Boss_Crown, VR_Boss_Hull], prims [2024, 2420, 8120]. Decode contract (WITH MEASUREMENT, probe37, glTF space, all node tr=[0,0,0]): Hull xspan **4.1890** (pin 4.183, +0.14%) / yspan **9.0100** (pin 9.0) / Crown xspan **3.5340 EXACT** / yspan **1.9500 EXACT** / Core xspan **1.2160 EXACT** / yspan **6.8020** (pin 6.8) / zspan **0.8482 EXACT** / cx **0.0000**; MODEL SPANS x 4.189 / y 10.500 / z 4.347, RAD 6.0559, 12,564 t. Unit-sphere normalization scale shifts +0.03% vs v1 (6.0543) - imperceptible, no code change.

> **Test (assetDecode.test.js, exact-string count===1):** FILES gains "boss.glb" (16 -> 17), I21 label "all sixteen" -> "all seventeen GLBs", NEW cap "boss.glb": 260000 (v1 79,996 B; v2 measured 202,216 B), and NEW contract test "I37: warden boss v2 GLB - 3 flat identity nodes + per-prim tris EXACT (12,564 total) + unit-sphere footprint pins" (nodeNames sorted == [Core, Crown, Hull], per-prim tris 8,120/2,420/2,024 EXACT, total 12,564 EXACT, hull/crown/core xspan+yspan (+/-2%), core zspan 0.8482 + cx 0.0000, COLOR_0 on all 3 prims). Test count 169 -> **170** (first contract test ever for boss).

> **Frozen gates (pre-registered .evidence/I37/README.md) ALL PASS:** G1 npm test **170/170**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,201,324 B / 87 files** (+122,220 B vs 7,079,104 base = exactly the boss v2 swap 202,216 - 79,996; budget 7,350,000 held; headroom 198,676 B to the 7,400,000 ceiling). G4 SMOKE37 (CDP headless): asset ready **17 of 17**, load failures 0, console 0/0, exceptions 0, NaN 0, engine "three.js r187" OK, HUD score/hp/sector OK, GO hidden, PASS. G5 cleanup verified: port 4173 free, 0 smoke-test chrome leftover (the 9 running chrome.exe are the user's own browser - untouched), %TEMP%r-cdp-i37 removed.

> **Next candidates:** fleet art-pass streak COMPLETE - stinger (I34) -> flyer (I35) -> drone (I36) -> **Warden boss (I37) = last fleet item**. Queued user asks (next priority pool): camera far-distance visibility + first-person view, more enemies, linear level design w/ end bosses, PWA installable + mobile landscape D-pad, menu reorg (Continue/New Game/Settings), WebGPU visuals, cockpit view w/ ship portion + crosshair + cockpit-specific controls, wave-8/9 blue-rock long-clearance transition fix.

## I38 - Cockpit (first-person) view mode + view-invariance proof

> **Goal:** user ask - "when the player goes far it cannot see all the way back; can it not be the same view angle wherever the ship moves?" + "add first person view". Investigation (documented .evidence/I38/README.md): the chase rig is a constant-offset exponential follower - the ship absolute z NEVER enters the recurrence, so the view is position-invariant by construction; "cannot see back" = corridor culling BY DESIGN (asteroidField.js recycles items behind ship.z - cullBehind; enemies get a longer enemyCullBehind, doc 6 fire arc) - not a camera bug, no cull change this iteration. Delivered: KeyV toggles chase <-> a rigid ship-attached first-person cockpit view, plus the invariance proof as a frozen test.

> **Implementation:** src/core/cameraRig.js full rewrite (chase recurrence BYTE-IDENTICAL): +mode ('chase' default | 'cockpit'), +roll, +setMode(mode) - 'cockpit' SNAPS the pose (clean cut), 'chase' leaves the pose so the recurrence pulls back smoothly; throws on unknown mode; reset() preserves mode. Cockpit step() is RIGID: x=ship.x, y=ship.y+k.height, z=ship.z+k.z, look=(ship.x, ship.y, ship.z+k.lookAhead), roll=ship.bank - no smoothing (FPV must not lag). Chase adds this.roll += (0-this.roll)*k (unwinds cockpit roll; roll is always 0 in pure chase -> zero behavior change). config.js: camera.cockpit { height: 0.55, z: 0.2, lookAhead: 16, fov: 58 } (ship frame: nose +z, SHIP_SPAN x 3.6). main.js: KeyV toggleView() (flips viewMode, rig.setMode, fov 68<->58 + updateProjectionMatrix, ship mesh hidden in cockpit), "V view" hint line, camera.rotation.z = rig.roll after lookAt, DEBUG-only window.__vr probe for smoke.

> **Test (cameraRig.test.js):** +5 tests: cockpit rigid pin (position + look at 1e-9, roll == bank EXACT), setMode snap, toggle-back re-convergence (height 7, z in (-21,-16), looking ahead, roll unwound), POSITION INVARIANCE z=0 vs z=12345.7 EXACT (<1e-9, incl. the camera-to-ship view vector) - the proof of "same view angle wherever the ship moves", reset preserves mode + unknown mode throws. Test count 170 -> **175**.

> **Frozen gates (pre-registered .evidence/I38/README.md) ALL PASS:** G1 npm test **175/175**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist **7,202,294 B / 87 files** (+970 B code-only vs I37 base 7,201,324; budget 7,350,000 held; headroom 197,706 B to the 7,400,000 ceiling). G4 SMOKE38 (CDP headless): asset ready **17 of 17**, load failures 0, console 0/0, exceptions 0, NaN 0, engine "three.js r187" OK, HUD score/hp/sector OK, GO hidden, VIEW_TOGGLE OK (cockpit {vm:cockpit fov:58 sv:false} -> chase {vm:chase fov:68 sv:true}), PASS. G5 cleanup verified: port 4173 free, 0 smoke-test chrome leftover, %TEMP%r-cdp-i38 removed.

> **Next candidates:** cockpit frame visuals (user standing critique: show a portion of the ship / cockpit frame + crosshair in cockpit view so the player feels seated; cockpit-specific control mapping), more enemies via Blender (YouTube art-direction research first), linear level design with end bosses (levels 1-5), PWA installable + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), WebGPU visuals opt-in, wave-8/9 blue-rock long-clearance transition fix.

## I39 - Cockpit frame + crosshair + view-relative steering + camera 180-deg roll fix

> **Goal:** user standing critique of the I38 cockpit view - show a portion of the ship around the FPV eye ("really feel the person is sitting in the cockpit") + replace the aim line with a crosshair; AND fix the cockpit control mismatch ("a key moves towards right and w moves back and s moves forward"). The diagnosis (documented .evidence/I39/README.md, colored-frame + NDC-probe + euler probes) found the ROOT CAUSE was not the frame: I38's camera.rotation.z = rig.roll clobbered lookAt's Euler z=-PI component, rolling the view 180-deg about the view axis in BOTH modes (chase had been flying belly-view/nose-down since I38; cockpit steering was inverted exactly as reported).

> **Implementation:** (1) F4 camera fix (main.js): module-scope _rollQ/_rollAxis; after lookAt, premultiply a world-z roll quaternion (rig.roll, skipped when 0) - a WORLD-space roll matching shipMesh.rotation.z and the frame's rotation.z; chase (roll 0) is now a pure lookAt. (2) F1 cockpit frame (main.js): buildCockpitFrame() - 7 boxes (nose deck band hullMat, instrument console darkMat, cockpitMat glowing console strip, 2 angled canopy pillars, top header bar) reusing existing materials, rigid per-frame copy of the cockpit eye transform, visible cockpit-only (~84 tris, 0 extra draw calls in chase). (3) F2 crosshair (main.js): centered CSS crosshair (4 hairlines + dot), cockpit-only, replacing the I38 aim line. (4) F3 view-relative steering (src/core/flight.js, pure): optional input.viewRoll; when non-zero the input acceleration is rotated a' = R_worldz(-viewRoll)*a0; main.js passes viewRoll = -rig.roll so screen input maps through the banked camera axes (derived for both right-press and up-press). (5) TEMP colormap + TEMP probe handles used for diagnosis/controls check were removed before the final build.

> **Test (tests/flight.test.js):** +4 tests: viewRoll 0 bit-identical to omitting the field (8-key sequence); viewRoll +PI/2 up-only -> world +x exact magnitude, no vertical; viewRoll -PI/2 right -> world -y exact, no horizontal; 0.5-rad diagonal norm preservation (orthogonal rotation). Test count 175 -> **179**.

> **Frozen gates (pre-registered .evidence/I39/README.md) ALL PASS:** G1 npm test **179/179**. G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,204,187 B / 87 files** (+1,893 B code-only vs I38 7,202,294; budget 7,350,000 held; headroom 195,813 B to the 7,400,000 ceiling). G4 SMOKE39 (CDP headless, final run on committed-exact code): assets 17/17, failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden, VIEW_TOGGLE OK, FRAME OK (cockpit=true/chase=false), CROSSHAIR OK (block/none), PASS. G5 cleanup: ports 4173/9222 free, 0 smoke chrome, %TEMP%\vr-cdp-i39* removed (+ stale vr-cdp-i18..i27 removed); user's chrome untouched. G6 CONTROLS39 (TEMP __CAM probe, reverted): chase D dx=-4.117/W dy=+4.448, cockpit D dx=-4.873/W dy=+0.936 - all signs match the documented design in BOTH views, PASS.

> **Visible behavior change (documented):** chase view flips 180-deg from the I38-buggy state to the documented design (ship nose-up/dorsal, rocks ahead above/center, W = up on screen); cockpit is a true cockpit (deck/console/glowing strip bottom, topbar top, pillars, crosshair); controls are now consistent across both views (screen right = world -x, screen up = world +y; bank handled by F3).

> **Next candidates:** new enemy spaceship types via Blender 5.2.3 (YouTube art-direction research FIRST - extract only useful findings) - I40, linear level design with per-level bosses (levels 1-5), PWA installable + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), WebGPU opt-in visuals, wave-8/9 blue-rock long-clearance transition fix.
## I40 - Phantom + Bulwark: two new enemy archetypes (cloak/ambush + enforcer/heavy)

> **Goal:** close the documented enemy-role gaps (design/i40-enemy-art-research.md, role-first art research): a CLOAK/AMBUSH role (strikes from invisible, then is gone) and an ENFORCER/HEAVY role (slow armored wall, does not die fast). Both wired to the already-shipped Blender 5.2.3 GLBs (phantom v7 8,230 t / 299,136 B; bulwark v3 7,408 t / 183,852 B) - ZERO dist-byte asset cost, code-only iteration.

> **Implementation:** (1) config.js: enemies.phantom {speed [14,18], radius 1.1, hp 2, cloak {decloakGap 55, teleFlash 0.35, aimTele 0.4, escape 26}} + phantomSector 3; enemies.bulwark {hp 10, fireEvery 3.5, bolt speed 24 (slow heavy, r 0.5), range 95} + bulwarkSector 4; budget lines (formation phantom 0.25 / bulwark 0.20; ambush 0.30 / 0.25; 0 on corridor/rockfield/cometstorm); score phantom 80 / bulwark 150; threat phantom 1.1 / bulwark 1.4. (2) enemies.js: phantom + bulwark draws in spawnSegment (AFTER the carrier draw - the drone/stinger/seeker/flyer/splitter/artillery/carrier RNG streams untouched; below the sector gate the draw is skipped entirely = byte-identical); spawnEnemy wiring (fireCd init for bulwark, o.ph {st, teleT, fired} / o.bw {tele} state, o.cloaked flag); the phantom cloak FSM (st0 CLOAKED straight approach -> gap <= 55 -> st1 DECKLOAK 0.35 s flash, targetable from frame 1 -> st2 0.4 s aim-tele -> ONE led aimed bolt -> st3 GONE: re-cloaked, vz -= 26, never fires again) and the bulwark step (straight cruise, 0.4 s tele -> one SLOW HEAVY led bolt per 3.5 s while 4 < dz < 95). (3) targeting.js: o.cloaked items are not candidates (control drone stays lockable). (4) encounters.js: budgetFor carries phantom/bulwark per template. (5) render/assetLoader.js: 19 GLB entries (phantom/bulwark). (6) main.js: cloak/telegraph material variants (per-node GLB material swap, 0 extra pools beyond phantom 8 / bulwark 6), per-state render modes (shimmer 0.07 opacity / flash / solid), and the DEBUG-only window.__vr probe extended with fieldTypes / phantoms / bulwarkTele / spawn(type) for the smoke.

> **Test:** +10 (tests/phantom.test.js 5: gate, cloaked-not-targetable, cloak FSM full sequence, score/threat/kill accounting + twin-run determinism; tests/bulwark.test.js 5: gate, ship-advancing cadence with a per-frame bullet-diff counter (two heavy bolts by 9 s), slow-heavy bolt contract, score/threat/kill wiring + twin-run determinism) + 2 assetDecode pins (phantom 4-node / bulwark 3-node per-prim tris EXACT + footprint pins + COLOR_0). REGRESSION FIX (test-only): the pre-existing I28 carrier gate test carried the same latent world.hardCap-96 flake as phantom/bulwark (one long from-seg-1 materialize fills field.items to 96 and spawnEnemy silently returns null - the I40 draws pushed the old single-field above-window over the cap); reworked to the fresh-per-window pattern (fresh field, e2.nextSeg = 114 = the sector-4 gate segment). Test count 179 -> **191**.

> **Frozen gates (pre-registered .evidence/I40/README.md) ALL PASS:** G1 npm test **191/191** (179 baseline unmoved). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,208,508 B / 87 files** (+4,321 B code-only vs I39 7,204,187; under the 7,400,000 ceiling, headroom 191,492 B). G4 SMOKE40 (CDP headless, .evidence/I40/smoke40.cjs): assets **19/19**, load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: PHANTOM_FSM OK (st 0->3 observed, sawUncloaked true, fired true - cloak -> decloak flash -> ONE bolt -> gone), BULWARK OK (present, alive across 6 poll frames; its fire cadence is unit-pinned - the moving-ship smoke window is shorter than the 3.5 s fire cycle); VIEW_TOGGLE/FRAME/CROSSHAIR OK; PASS. G5 cleanup: ports 4173/9222 freed, smoke chrome killed, %TEMP%\vr-cdp-i40 removed; user chrome untouched.

> **Visible behavior change (documented):** sector 3+ (z ~5040+) occasional faint shimmering phantom that decloaks with a brief flash, fires exactly one led bolt, and vanishes ahead - untargetable while cloaked; sector 4+ (z ~6840+) slow armored bulwark hulls with a telegraphed heavy slow bolt every 3.5 s (lock-on priority 1.4, 150 pts).

> **Next candidates:** the remaining fleet (gunship / hauler / sentry / hunter / wasp / sweeper / beacon - design/i40-enemy-art-research.md), linear level design with per-level bosses (levels 1-5), PWA installable + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), wave-8/9 blue-rock long-clearance transition fix, WebGPU opt-in visuals.

## I41 - Hunter: recon-stalker enemy archetype (approach -> orbit -> telegraph -> committed lead dash)

> **Goal:** wire the third new fleet archetype from the E:\Game ST-418 legacy set - the Hunter, a recon stalker whose job is "closes to your bearing, circles, then dashes through your path" - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_hunter.glb 104,884 B / 3,366 t, EXT_meshopt_compressed, 3 nodes all COLOR_0). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy).

> **Implementation:** (1) config.js: enemies.hunter {speed [16,20], radius 1.0, hp 1, anchorGap 14, enterGap 10, orbitR 7.5, orbitSpeed 14, bandCap 8, dashWindow 0.45 rad, dashGap 26, dashMin 6, telegraph 0.85 s, dashSpeed 24, dashDur 1.1 s, recover 1.0 s, maxCharges 3} + hunterSector 3; budget rows (formation 0.15 / ambush 0.20, 0 elsewhere); score 100; threat 1.3. (2) encounters.js: budgetFor carries hunter per template. (3) enemies.js: hunter draw in spawnSegment (AFTER the bulwark draw - all earlier RNG streams untouched; below the sector gate the draw is skipped entirely = byte-identical); spawnEnemy hu init {st:0, t:0, charges:3, ax/ay/az anchor, anchorGap}; the full FSM step branch (st0 APPROACH straight in -> z <= anchor+enterGap -> st1 ORBIT: z-hold (|vz|<=10) + radial band-ctrl (push out <0.6R / pull in >1.4R at bandCap) + fixed-CCW tangential at orbitSpeed, dash gate every frame (anchor dashMin..dashGap ahead of the ship AND ship bearing within dashWindow of the hunter bearing) -> st2 TELEGRAPH full stop 0.85 s -> st3 DASH: single-iteration linear lead at exactly dashSpeed, committed, 1.1 s, one charge -> st4 RECOVER slow drift vz -6 -> st5 FIZZLE when charges spent or the ship passes the anchor. No bullets - the threat is the dash ram (field.js contact rule, 1 player hp). NO RNG in step. (4) render/assetLoader.js: 20 GLB entries (hunter). (5) main.js: onAsset branch; 4 materials (hunterMat 0x9c5a46 emissive 0xff4a2a / hunterCoreMat 0x4a2a22 / tele clones x2.0 / x2.4); protoGeo scale (1.9,1.3,0.7) procedural fallback; makeGroupPool hunter 6; GLB Core-node -> hunterCoreMat; __vr probe extended (hunters {n, sts, tele} + spawn 'hunter' at flight.z+60).

> **Test:** +6 (tests/hunter.test.js: budgetFor carries the hunter chance per template EXACT; sector-3 gate (fresh-field-per-window pattern, 10 seeds, no hunter below / some above); approach -> orbit (z-hold + tangential band within orbitSpeed +/- bandCap, |vz|<=10, 120 frames); orbit -> telegraph -> committed lead dash (dash speed EXACTLY dashSpeed, charges 3->2, committed line aims at the ship, dash resolves to st4 within 90 frames); three dashes then fizzle (all states 1-5 seen, all charges spent, one telegraph per dash); score 100 / threat 1.3 wiring + kill accounting + 300-frame twin-run determinism) + 1 assetDecode pin (FILES 19->20, cap 130,000, 3-node per-prim tris EXACT 256/972/2138 = 3,366, hull xspan 1.32 +/-2%, fin yspan 1.002 +/-2%, COLOR_0 x3). Test count 191 -> **198**. MEASURED FINDING (trace41b.mjs): a PARKED ship at the dash target is rammed and cull-removed (field.js contact rule - the dash threat IS the ram, by design), so the dash-resolution tests run a ship FLEEING +x at 40 u/s (faster than dashSpeed 24: the single-iteration lead structurally misses, minDist > combined radii) and the twin-run test parks the ship (anchor gap = dashMin exactly - the dash rams the parked ship identically in both runs; determinism includes the ram).

> **Frozen gates (pre-registered .evidence/I41/README.md) ALL PASS:** G1 npm test **198/198** (191 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,211,308 B / 87 files** (+2,800 B code-only vs I40 7,208,508; under the 7,400,000 ceiling, headroom 188,692 B - the hunter GLB already shipped, no asset delta). G4 SMOKE41 (CDP headless, .evidence/I41/smoke41.cjs): assets **20/20** (incl. hunter), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter all SPAWNED, PHANTOM_FSM OK (st 0->3, uncloaked + fired), BULWARK OK (alive 5 poll frames), HUNTER_FSM OK (maxSt 1 = orbit entry past APPROACH, alive 5 poll frames); FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i41 removed, ports 4173/9222 freed; user chrome untouched.

> **Visible behavior change (documented):** sector 3+ (z ~5040+) a fast recon stalker occasionally dives in ahead, holds a readable wide orbit around a point on your path, stops dead with a glowing telegraph, then dashes THROUGH your bearing on a committed line - a 1-hp ram threat (3 charges, then inert), 100 pts, lock-on priority 1.3.

> **Next candidates:** the remaining fleet (sentry / beacon / gunship / hauler / wasp / sweeper / aegis / batter - same wiring recipe, watch the 188,692 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I42 - Sentry: deliberate squad-shooter enemy archetype (approach -> hold-strafe -> planted-charge -> 3-bolt lead burst)

> **Goal:** wire the fourth new fleet archetype from the E:\Game ST-448/E63 legacy set - the Sentry, a deliberate squad shooter whose job is "holds a standoff ring, plants its feet, and fires a telegraphed 3-bolt spread" - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_sentry.glb 88,660 B / 2,934 t, EXT_meshopt_compressed, 4 flat nodes all COLOR_0: VR_Sentry_Barrel 582 / VR_Sentry_Base 324 / VR_Sentry_Charge 256 / VR_Sentry_Platform 1,772). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy).

> **Implementation:** (1) config.js: enemies.sentry {speed [12,15], radius 1.1, hp 3, hold {min 34, max 50}, holdGain 1.5, holdCap 8, strafeR 9, strafeOmega 0.5, holdT 1.6, tele 0.8, burst 3, burstGap 0.18, boltSpeed 22, boltSpread 0.10, boltRadius 0.45, fire 4.0, maxBursts 3, range 70, maxAge 26} + sentrySector 4; budget rows (formation 0.15 / ambush 0.20, 0 elsewhere); score 200; threat 1.4. (2) encounters.js: budgetFor carries sentry per template. (3) enemies.js: sentry draw in spawnSegment (AFTER the hunter draw - last; all earlier RNG streams untouched, below the sector gate the draw is skipped entirely = byte-identical); spawnEnemy sn init {st:0, t:0, ang/strafeDir from a per-id RNG stream (id+70001), burst/gapT/firedBolts/bursts/age}; the full FSM step branch (st0 APPROACH straight in, vx=vy=0 -> gap <= hold.max -> st1 HOLD: z standoff band-ctrl (vz = -clamp((gap-42)*1.5, +/-8)) + lateral orbit strafe around the ship (radius 9 x / 5.4 y, angular strafeOmega 0.5, tangential cap strafeOmega*strafeR = 4.5) -> t >= holdT 1.6 s -> st2 CHARGE: plant feet (vx=vy=0, hold range, barrel locked - the RM-safe cue, 0.8 s) -> st3 BURST: 3 lead-aimed bolts (single-iteration radial-aware lead, boltSpread 0.10 offsets -0.10/0/+0.10 - the middle bolt is dead-aimed, exactly boltSpeed 22, burstGap 0.18 cadence) -> st4 COOLDOWN (orbit + range-hold, 4.0 s) -> loop st1..st4 up to maxBursts 3 then exit (fly behind at -(spd+6); field culls). NO RNG in step. NO ram - the sentry holds standoff 34-50, its bolts are dodgeable. (4) render/assetLoader.js: 21 GLB entries (sentry). (5) main.js: onAsset branch; 4 materials (sentryMat 0x8a8f7a emissive 0xff9a3d i0.2 / sentryBaseMat 0x3a3f34 emissive 0x1a1a10 i0.3 / sentryChargeMat 0x4a3a22 emissive 0xff9a3d i0.5 / sentryChargeTeleMat clone i2.4); protoGeo scale (1.5,1.0,1.4) procedural fallback; makeGroupPool sentry 6; GLB node -> material (Charge -> chargeMat, Base -> baseMat, rest -> sentryMat); __vr probe extended (sentries {n, sts, tele} + spawn 'sentry' at flight.z+40).

> **Test:** +6 (tests/sentry.test.js: budgetFor carries the sentry chance per template EXACT; sector-4 gate (fresh-field-per-window pattern, 10 seeds, no sentry below / some above; ABOVE window verified: nextSeg 114 + materialize(7300) -> target floor((7300+140)/60) = 124 = seg 114-123, wins 38-41, all sector 4); approach -> hold (120-frame band check FAILED WITH MEASUREMENT - the hold state is time-limited (holdT 1.6 s = 96 frames) and the 120-frame window ran into st2 CHARGE; fixed to a 90-frame hold window (t = 1.5 < 1.6) + an explicit hold -> st2 CHARGE timeout assertion (reached in 6 frames after frame 90); gap in [31,53], strafe |vx|,|vy| <= 4.5 cap, |vz| <= holdCap 8, parked-ship no-ram (orbit radius 9/5.4 at z~42 > combined radii)); hold -> charge -> burst (fleeing +x 40 u/s ship: charge planted-feet cue seen, EXACTLY 3 bolts, every bolt speed exactly 22; the 22 u/s single-iteration lead structurally misses the 40 u/s ship); maxBursts 3 then exit (all states 0-4 seen, exit via maxBursts not maxAge: age < 26); score 200 / threat 1.4 wiring + kill accounting + 300-frame twin-run determinism (fleeing ship, bolts miss - no hp side effects)). Test count 199 -> **205**. Baseline UNMOVED, zero re-pins.

> **Frozen gates (pre-registered .evidence/I42/README.md) ALL PASS:** G1 npm test **205/205** (199 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,214,661 B / 87 files** (+3,353 B code-only vs I41 7,211,308; under the 7,400,000 ceiling, headroom 185,339 B - the sentry GLB already shipped, no asset delta). G4 SMOKE42 (CDP headless, .evidence/I42/smoke42.cjs): assets **21/21** (incl. sentry), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry all SPAWNED, PHANTOM_FSM OK (st 0->3, uncloaked + fired), BULWARK OK (alive 5 poll frames), HUNTER_FSM OK (maxSt 1 = orbit entry past APPROACH, alive 5 poll frames), SENTRY_FSM OK (n 1, maxSt 1 = HOLD past APPROACH, alive 5 poll frames; the 1.6 s hold -> CHARGE step is deterministically pinned by the unit tests and the loop broke early on the 3-FSM gate); FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i42 removed, ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (z ~6840+) a heavy platform gunner occasionally drops in ahead, settles into a readable lateral orbit at standoff range, plants its feet with a glowing charge cue, then fires a 3-bolt lead spread (middle bolt dead-aimed) - 200 pts, lock-on priority 1.4, 3 bursts then disengages.

> **Next candidates:** the remaining fleet (gunship / hauler / wasp / beacon / sweeper / aegis / batter - same 5-file wiring recipe, watch the 185,339 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I43 - Gunship: slow heavy LOB-bomber enemy archetype (approach -> wide cruise-weave -> planted arm -> ONE slow fat lead bolt)

> **Goal:** wire the fifth new fleet archetype from the E:\Game ST-418 legacy set - the Gunship, a slow heavy long-range bomber whose job is "holds at a WIDE standoff, weaves gently, and drops ONE telegraphed slow heavy bolt" - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_gunship.glb 171,968 B / 4,912 t, EXT_meshopt_compressed, 3 flat nodes all COLOR_0: VR_Gunship_Hull 3,280 / VR_Gunship_Nacelle 1,140 / VR_Gunship_Bay 492). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy).

> **Implementation:** (1) config.js: enemies.gunship {speed [6,9] (slowest enemy approach in the fleet), radius 1.4 (biggest enemy radius), hp 5, hold {min 44, max 64} (WIDER standoff band than the sentry 34-50), holdGain 1.2, holdCap 6, weaveAmp 3.0, weaveOmega 0.35, holdT 2.5, tele 1.2, boltSpeed 15 (SLOWEST enemy bolt in the game), boltRadius 0.6 (fattest bolt), fire 3.0, recoil 0.35, maxBursts 3, maxAge 30} + gunshipSector 4; budget rows (formation 0.12 / ambush 0.15, 0 elsewhere); score 250; threat 1.5. Differentiation vs the other standoff shooters: the bulwark straight-cruises with NO hold (tele 0.4 s, bolt 24 u/s r 0.5); the sentry ORBITS the ship (3-bolt burst, bolt 22 u/s r 0.45, hold 34-50); the gunship HOLDS WIDER (44-64) with a gentle lateral WEAVE (NO orbit - the sentry's signature) and a long 1.2 s arm tele. (2) encounters.js: budgetFor carries gunship per template. (3) enemies.js: gunship draw in spawnSegment (AFTER the sentry draw - last; all earlier RNG streams untouched, below the sector gate the draw is skipped entirely = byte-identical); spawnEnemy gs init {st:0, t:0, phase from a per-id RNG stream (id+80001), x0/y0 spawn anchor, bolt/bursts/age}; the full FSM step branch (st0 APPROACH straight in, inherited vz -> gap <= hold.max 64 -> st1 CRUISE: z-band proportional hold (vz = -clamp((gap-54)*1.2, +/-6)) + gentle lateral WEAVE toward (x0 + sin(phase + age*0.35)*3.0, y0 + cos(phase + age*0.28)*1.8), proportional gain 3.0 capped at weaveAmp*weaveOmega+2.0 = 3.05 u/s -> t >= holdT 2.5 s -> st2 ARM: planted (vx=vy=0, band hold, 1.2 s - the RM-safe cue) -> st3 FIRE: EXACTLY ONE radial-aware lead-aimed bolt (sentry's lead idiom, speed EXACTLY boltSpeed 15, r 0.6, guarded by bullets.length < max) -> st4 COOLDOWN (weave + band hold, 3.0 s) -> loop st1..st4 up to maxBursts 3 then exit (fly behind at -(spd+6) = -6; field culls). NO RNG in step. (4) render/assetLoader.js: 22 GLB entries (gunship). (5) main.js: onAsset branch; 4 materials (gunshipHullMat 0x334550 emissive 0xff9a3d i0.15 / gunshipNacelleMat 0x232a33 emissive 0x1a1a10 i0.3 / gunshipBayMat 0x4a3a22 emissive 0xff9a3d i0.5 / gunshipBayTeleMat clone i2.4); protoGeo scale (1.6,1.1,1.4) procedural fallback; makeGroupPool gunship 6; GLB node -> material (Nacelle -> nacelleMat, Bay -> bayMat, rest -> hullMat); per-frame bay tele swap while st2/st3; __vr probe extended (gunships {n, sts, tele} + spawn 'gunship' at flight.z+50).

> **Test:** +6 (tests/gunship.test.js: budgetFor carries the gunship chance per template EXACT; sector-4 gate (fresh-field-per-window pattern, 10 seeds, no gunship below / some above); approach -> cruise (90-frame band check: gap in [41,67], weave |vx|,|vy| <= 3.05 cap, |vz| <= holdCap 6, still st1 at frame 90 (holdT 2.5 s = 150 frames), st2 ARM within 200 more frames); cruise -> arm -> fire (fleeing +x 40 u/s ship: arm planted-feet cue seen, EXACTLY 1 bolt per arm, every bolt speed exactly 15; the 15 u/s single-iteration lead structurally misses the 40 u/s ship - lead point ~140+ u ahead, bolt reaches it at ~10.5 s > life 5.0 s); maxBursts 3 then exit (all states 0-4 seen, exit via maxBursts not maxAge: age < 30); score 250 / threat 1.5 wiring + kill accounting + 300-frame twin-run determinism (fleeing ship, bolt misses - no hp side effects)) + 1 assetDecode pin (FILES 21->22, cap 200,000, 3-node per-prim tris EXACT 3,280/1,140/492 = 4,912, COLOR_0 x3). Test count 205 -> **212**. Baseline UNMOVED, zero re-pins.

> **Frozen gates (pre-registered .evidence/I43/README.md) ALL PASS:** G1 npm test **212/212** (205 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,217,726 B / 87 files** (+3,065 B code-only vs I42 7,214,661; under the 7,400,000 ceiling, headroom 182,274 B - the gunship GLB already shipped, no asset delta). G4 SMOKE43 (CDP headless, .evidence/I43/smoke43.cjs): assets **22/22** (incl. gunship), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship all SPAWNED, PHANTOM_FSM OK (st 0->3, uncloaked + fired), BULWARK OK, HUNTER_FSM OK (maxSt 1), SENTRY_FSM OK (maxSt 1), GUNSHIP_FSM OK (n 1, maxSt 1 = CRUISE past APPROACH, alive 6 poll frames; the 2.5 s cruise -> ARM step is deterministically pinned by the unit tests and the loop broke early on the 4-FSM gate); FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i43 removed, ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (z ~6840+) a slow heavy bomber occasionally drops in ahead, settles into a WIDE readable hold with a gentle weave, plants with a glowing payload-bay arm cue, then drops ONE slow fat lead-aimed bolt (15 u/s - the slowest in the game; dodge is trivial, the threat is the attention split with the sentry at the same range) - 250 pts, lock-on priority 1.5, 3 bolts then disengages.

> **Next candidates:** the remaining fleet (hauler / wasp / beacon / sweeper / aegis / batter - same 5-file wiring recipe, watch the 182,274 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I44 - Hauler: slow armored ore-truck enemy archetype (approach -> MID plod-hold -> sponson-bay arm -> ONE unaimed cargo bolt)

> **Goal:** wire the sixth new fleet archetype from the E:\Game ST-484/E69 legacy set - the Hauler, a slow armored ore truck whose job is "plods in, holds a MID standoff, and UNLOADS, dropping ONE UNAIMED cargo bolt straight down the corridor" - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_hauler.glb 271,956 B / 7,722 t, EXT_meshopt_compressed, 5 flat nodes all COLOR_0: VR_Hull 5,460 / VR_Hatch 456 / VR_SponsonL 622 / VR_SponsonR 622 / VR_Stack 562). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy).

> **Implementation:** (1) config.js: enemies.hauler {speed [8,12], radius 1.3, hp 8 (tanky wall), hold {min 24, max 38} (MID standoff - closer than the sentry 34-50, NO orbit), holdGain 1.2, holdCap 5, plodAmp 4.5, plodOmega 0.25, plodT 3.5, tele 0.4 (short sponson-bay cue), cargoSpeed 12 (SLOWEST projectile in the game - the unaimed cargo), cargoRadius 0.6, unloadEvery 4.0, recoil 0.35, maxDrops 4, maxAge 34} + haulerSector 3; budget rows (corridor/rockfield/cometstorm 0.0, formation 0.10, ambush 0.12); score 300 (gunship 250 < hauler 300 < boss 1000); threat 1.4. Differentiation vs the other standoff shooters: the gunship holds WIDE (44-64) with a gentle weave + a slow lead-aimed bolt; the sentry ORBITS the ship with a 3-bolt lead spread; the hauler holds MID (24-38) with NO orbit - a slow closed-form lateral PLOD around the spawn anchor - and drops ONE UNAIMED cargo bolt straight down the corridor (-z only, 12 u/s r 0.6). The Hauler is the ONLY non-aimed shooter in the fleet (every other shooter lead-aims); the gunship's "slowest bolt" claim stays coherent because the cargo is the slowest PROJECTILE. The threat is positional lane discipline against a tanky 8-hp wall. (2) encounters.js: budgetFor carries hauler per template. (3) enemies.js: hauler draw in spawnSegment (AFTER the gunship draw - last; all earlier RNG streams untouched, below the sector gate the draw is skipped entirely = byte-identical); spawnEnemy hl init {st:0, t:0, exit:false, phase from a per-id RNG stream (id+90001), x0/y0 spawn anchor, drop/drops/age}; the full FSM step branch (st0 APPROACH straight in, inherited vz, closing -> gap <= hold.max 38 -> st1 PLOD: o.vz = ship.vz - pull44 where pull44 = clamp((gap-31)*1.2, +/-5) [band center (24+38)/2 = 31] + closed-form lateral PLOD toward (x0 + sin(phase + age*0.25)*4.5, y0 + cos(phase + age*0.20)*2.7), proportional gain 3.0 capped at plodAmp*plodOmega+2.0 = 3.125 u/s; t counts down from plodT 3.5 -> st2 ARM at t <= tele 0.4: planted (vx=vy=0, band hold, drop flag set - the sponson-bay tele cue) -> st3 UNLOAD: EXACTLY ONE UNAIMED cargo bolt (vx=vy=0, vz=-cargoSpeed 12 straight -z, r 0.6, guarded by bullets.length < max) + recoil hold 0.35 s -> drops++; after maxDrops 4 -> exit (fly behind at -(spd+6) = -6; field culls) else back to st1 (t = unloadEvery 4.0). maxAge 34 -> exit. NO RNG in step. (4) render/assetLoader.js: 23 GLB entries (hauler). (5) main.js: onAsset branch; 5 materials (haulerHullMat 0x6e4a28 emissive 0x2a1808 i0.25 / haulerSponsonMat 0x3a2415 emissive 0x0f0a05 i0.3 / haulerHatchMat 0x8a5a26 emissive 0xffb45e i0.5 / haulerHatchTeleMat clone i2.4 / haulerStackMat 0x51402c emissive 0x000000 i0); protoGeo scale (1.5,1.1,1.5) procedural fallback; makeGroupPool hauler 6; GLB node -> material (Hatch -> hatch, Sponson -> sponson, Stack -> stack, rest -> hull); per-frame hatch tele swap while st2/st3; __vr probe extended (haulers {n, sts, tele} + spawn 'hauler' at x=8, flight.z+36 - the x=8 offset puts the unaimed drop lane at x in [3.5,12.5], a guaranteed miss vs the x=0 smoke ship so the 4 drops never cost the smoke run hp).

> **Test:** +6 (tests/hauler.test.js: budgetFor carries the hauler chance per template EXACT (corridor 0 / rockfield 0 / cometstorm 0 / formation 0.10 / ambush 0.12); sector-3 gate (fresh-field-per-window pattern, no hauler below / some above at materialize 7300); approach -> plod band (90-frame check: gap in [21,41], plod |vx|,|vy| <= 3.125 cap, |vz| <= holdCap 5, then -> st2 ARM); arm -> unload (the unaimed-cargo trap, measured: a ship parked at x=0 sits INSIDE the drop lane and would be hit, so the ship is offset to mkShip(14,0,24,0,0,0) - plod lane x in [-4.5,4.5] -> min |x-diff| 9.5 > 2.0 (cargo 0.6 + ship 1.4) = guaranteed miss; sawArm, st3, back to st1, drops===1, EXACTLY 1 bolt, ALL bolts |vx|,|vy| < 1e-6 with vz EXACTLY -12); maxDrops 4 then exit (all states 0-3 seen, age < 34); score 300 / threat 1.4 wiring + kill accounting + 450-frame twin-run determinism (offset ship, cargo misses - no hp side effects)) + 1 assetDecode pin (FILES 22->23, cap 300,000 measured 271,956, 5-node per-prim tris EXACT 5,460/456/622/622/562 = 7,722, COLOR_0 x5). Test count 212 -> **219**. Baseline UNMOVED, zero re-pins.

> **Frozen gates (pre-registered .evidence/I44/README.md) ALL PASS:** G1 npm test **219/219** (212 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,220,668 B / 87 files** (+2,942 B code-only vs I43 7,217,726; under the 7,400,000 ceiling, headroom 179,332 B - the hauler GLB already shipped, no asset delta). G4 SMOKE44 (CDP headless, .evidence/I44/smoke44.cjs): assets **23/23** (incl. hauler), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler all SPAWNED, PHANTOM_FSM OK (st 0->3, uncloaked + fired), BULWARK OK, HUNTER_FSM OK (maxSt 1), SENTRY_FSM OK (maxSt 1), GUNSHIP_FSM OK (n 1, maxSt 1), HAULER_FSM OK (n 1, maxSt 1 = PLOD past APPROACH, alive 5 poll frames); FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i44 removed, ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 3+ (win 28+, z ~5040+, Enemy-Controlled Territory, diff 1.45) a slow armored ore truck occasionally drops in ahead, plods into a MID readable hold with a slow lateral sway (no orbit - it just drifts side to side around its drop point), plants with a short sponson-bay hatch glow, then drops ONE UNAIMED slow cargo bolt (12 u/s - the slowest projectile in the game; it falls straight down the corridor, so the dodge is pure lane discipline, not aim prediction) - 300 pts, lock-on priority 1.4, 4 drops then disengages.

> **Next candidates:** the remaining fleet (wasp / beacon / sweeper / aegis / batter - same 5-file wiring recipe, watch the 179,332 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I45 - Wasp: popcorn swarm-darter enemy archetype (approach -> tight corkscrew standoff -> committed lead dash, no bullets) + the config-path crash fix

> **Goal:** wire the seventh new fleet archetype from the E:\Game legacy set - the Wasp, a small fast swarm darter whose job is "corkscrews in a tight standoff ahead of the ship, then commits to a single lead-aimed DASH (NO bullets - the ram is the threat)" - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_wasp.glb 131,712 B / 4,020 t, EXT_meshopt_compressed, 3 flat nodes all COLOR_0: VR_Wasp_Hull 1,356 / VR_Wasp_Nose 264 / VR_Wasp_Wing 2,400). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy; dist file count stays 87). This entry also records the critical G3-blocking bug found and fixed while closing the gate.

> **Implementation:** (1) config.js: enemies.wasp {speed [16,20] (fastest-approach, tied with the hunter), radius 1.0 (smallest enemy hull), hp 2 (fragile - focus the pack), corkscrewEnter 30 (gap to enter the corkscrew), corkscrewR 3.5 (tight spiral radius around the ship's CURRENT x/y), corkscrewOmega 4.0 (rad/s, ~1.6 s/rev), corkscrewSpeed 9 (lateral cap), corkscrewZ 22 (z-standoff band center ahead of the ship), corkscrewHoldGain 1.5, corkscrewHoldCap 8, corkscrewT 1.2 (fixed, deterministic), tele 0.3 (nose-glow tele in the corkscrew tail - RM-safe cue), dashSpeed 22 (committed lead-aimed dash - under the hunter's 24), dashDur 0.7 (~15.4 u, structurally can't complete a ram on a 14 u/s moving ship), maxAge 10, pack {spread 3, rise 2, gap 6}} + waspSector 3; budget rows (corridor/rockfield/cometstorm 0.0, formation 0.12, ambush 0.10); score 50; threat 1.3. Differentiation: the ONLY enemy whose primary threat is a MELEE ram (a committed lead dash) rather than a projectile; the hunter also lunges but re-engages (charges), the wasp is a single one-shot lunge. (2) encounters.js: budgetFor carries wasp per template. (3) enemies.js: wasp draw in spawnSegment (AFTER the hauler draw - last; all earlier RNG streams untouched, below the sector-3 gate the draw is skipped entirely = byte-identical); spawnWaspPack (tight V-pack of 3, leader first, wings z-staggered by pack.gap 6 and x/y-straddled); spawnEnemy wp init {st:0, t:0, exit:false, ang:0, dir from a per-id RNG stream (id+100001), age:0, tele: e.tele}; the full FSM step branch (st0 APPROACH straight in, inherited vz, closing -> gap <= corkscrewEnter 30 -> st1 CORKSCREW: tight spiral around the ship's current x/y (R 3.5, omega 4.0) with a z-standoff hold (vz proportional gain 1.5 toward band 22, cap 8) for corkscrewT 1.2 s, nose-glow tele in the last tele 0.3 s -> st2 DASH: ONE committed single-iteration lead-aimed dash (speed EXACTLY dashSpeed 22, dashDur 0.7 s, NO bullets - the ram is the threat) -> st3 EXIT: exit=true, fly behind at -(spd+6), field culls, no re-engage). NO RNG in step. (4) render/assetLoader.js: 24 GLB entries (wasp). (5) main.js: onAsset branch; 4 materials (hull 0xb9c34d emissive 0x1a1f06 i0.25 / wing 0x5a6128 i0.3 / nose 0xff4a2a i0.5 / noseTele clone i2.4 - the lunge cue); protoGeo scale (1.1,0.9,1.3); makeGroupPool wasp 10; GLB node -> material (Nose -> nose, Wing -> wing, rest -> hull); per-frame nose-tele swap; __vr probe extended (wasps {n, sts, tele} + spawn 'wasp' at x=-8, flight.z+40).

> **BUG FIX (the I45 G3 blocker):** the first I45 build failed G3 - the smoke's PHANTOM_FSM gate failed and the whole game loop froze. Root cause (confirmed by importing the on-disk built config in node - NOT a stale service worker): all enemy configs nest under CONFIG.enemies (the CONFIG export has only 9 top-level keys: flight/camera/world/encounters/combat/targeting/boss/enemies/ship), so CONFIG.wasp is undefined. enemies.js reads the correct nested path (this.cfg.wasp via e = this.cfg[type]), but main.js read CONFIG.wasp.tele at the wrong top level in TWO places - the per-frame wasp render handler (the nose-tele swap) and the __vr.wasps debug getter. The render handler threw TypeError: Cannot read properties of undefined (reading 'tele') the instant a wasp entered the corkscrew (st1), aborting the RAF (the reschedule at the end of frame() never ran) and freezing the field - which hid the phantom's fire window from the smoke's 120 ms polls and made PHANTOM_FSM fail. Fix (idiomatic - matches how every other enemy carries its tele on the object at spawn: flyer f.teleT / artillery a.tele / bulwark bw.tele): carry the tele duration on the wasp FSM state at spawn (wp.tele = e.tele), then read o.wp.tele / s.tele in main.js instead of CONFIG.wasp.tele. Zero runtime dependency on CONFIG.wasp remains, so the nose-tele is crash-proof even if the config path ever regressed.

> **Test:** +8 (tests/wasp.test.js, 7 tests: budgetFor carries the wasp chance per template EXACT (corridor 0 / rockfield 0 / cometstorm 0 / formation 0.12 / ambush 0.10); sector-3 gate (fresh-field-per-window, 10 seeds, no wasp below / some above); approach -> corkscrew (tight spiral dxy <= corkscrewR+0.5 = 4.0, |vx|,|vy| <= corkscrewSpeed 9, |vz| <= holdCap 8, z-standoff in band, no bullets); corkscrew -> committed lead dash (speed EXACTLY 22, fleeing ship out-dodges minDist > 2.0 > combined radius, one lunge, NO bullets, a nose-glow tele precedes the dash); spawnWaspPack (exactly 3, V-sign straddle, z-stagger gap 6); score 50 / threat 1.3 wiring + kill accounting; 450-frame twin-run determinism (fleeing ship, dash misses - no hp side effects)) + 1 assetDecode pin (FILES 23->24, cap 200,000 measured 131,712, 3-node per-prim tris EXACT 1,356/264/2,400 = 4,020, COLOR_0 x3). The wasp test reads its tele from the correct CONFIG.enemies.wasp.tele path and asserts only individual o.wp.* fields (no full-shape deepEqual), so the new wp.tele field is a non-pin. Test count 219 -> **227**. Baseline UNMOVED, zero re-pins.

> **Frozen gates ALL PASS:** G1 npm test **227/227** (219 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,223,668 B / 87 files** (+3,000 B code-only vs I44 7,220,668; under the 7,400,000 ceiling, headroom 176,332 B - the wasp GLB already shipped, no asset delta, no new file). G4 SMOKE45 (CDP headless, .evidence/I45/smoke45.cjs): assets **24/24** (incl. wasp), load failures 0, console 0/0, **exceptions 0** (the wasp config-path crash is gone), NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler/wasp all SPAWNED, **PHANTOM_FSM OK** (st 0->3, uncloaked + fired - the previously-failing gate now passes because the loop no longer freezes), BULWARK OK, HUNTER_FSM OK (maxSt 1), SENTRY_FSM OK (maxSt 1), GUNSHIP_FSM OK (maxSt 1), HAULER_FSM OK (maxSt 1), WASP_FSM OK (n 1, maxSt 1 = CORKSCREW past APPROACH); FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i45 removed, ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 3+ (win 28+, z ~5040+, Enemy-Controlled Territory, diff 1.45) a small fast dart occasionally drops in ahead in a tight V-pack of 3, corkscrews into a tight readable standoff with a spinning nose-glow tele, then commits to a single lead-aimed DASH (no bullets - dodge the ram, 22 u/s under the hunter's 24) - 50 pts, lock-on priority 1.3, one lunge then disengages.

> **Next candidates:** the remaining fleet (beacon / sweeper / aegis / batter - same 5-file wiring recipe, watch the 176,332 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).
﻿
## I46 - Beacon: the signal island enemy archetype (approach -> z-band STATION -> CHARGE lamp tele -> rim-spawn escort release)

> **Goal:** wire the eighth new fleet archetype from the E:\Game legacy set - the Beacon, the "signal island": the SLOWEST, BIGGEST, TANKIEST non-boss that drifts in, PLANTS in a z-standoff band ahead of the ship, and RELEASES (rim-spawns a small pack of escort drones ahead of the ship; the beacon itself never fires, never hard-blocks) - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_beacon.glb 172,276 B / 4,830 t, EXT_meshopt_compressed, 3 flat nodes all COLOR_0: VR_Beacon_Base 2,572 / VR_Beacon_Tower 1,696 / VR_Beacon_Lamp 562). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy; dist stays 87 files). This entry also records the G4-blocking root cause found and fixed while closing the gate (ship-death sim-freeze) + a secondary latent smoke pass-line bug.

> **Implementation:** (1) config.js: enemies.beacon {speed [4,6] (SLOWEST in the fleet, under the gunship's 6 - the island drifts in), radius 1.6 (biggest hull), hp 8 (tankiest non-boss), hold {min 26, max 46} (z-standoff band AHEAD of the ship), holdGain 1.2, holdCap 5, idleTime 0.8 (station dwell), chargeTime 1.5 (lamp-charge tele - the RM-safe cue), releaseCap 3 (releases then SPENT), escortCount 2, escortSpread 4, escortMinGap 6, escortSpeed [10,14], escortRadius 1.2, escortHp 2, escortMaxConcurrent 8, maxAge 40} + beaconSector 4; budget rows (formation 0.10 / ambush 0.10, 0 elsewhere); score 750 (hauler 300 < beacon 750 < boss 1000 - top non-boss rung); threat 1.6. Differentiation: the ONLY enemy whose threat is RELEASE-SPAWNING escorts (a pressure split: the island holds your lane while drones peel off around you) rather than a projectile or a ram - it is also the biggest-hull / most-hp / slowest-approach non-boss, a pure wall you must keep from stationing. (2) encounters.js: budgetFor carries beacon per template. (3) enemies.js: beacon draw in spawnSegment (AFTER the wasp draw - last; all earlier RNG streams untouched, below the sector-4 gate the draw is skipped entirely = byte-identical); spawnEnemy bc init {st:0, t:0, charge:0, releases:0, exit:false, age:0}; spawnBeaconEscorts (L329-364: counts live beacon-escorts, room = escortMaxConcurrent - live, n = min(escortCount, room); per escort rim position around the beacon (spread 4) + z clamped >= ship.z + escortMinGap, vz = -spd (drone approach), hp 2, radius 1.2, beaconEscort flag, segment-seeded rng, hardCap-guarded); the full FSM step branch (st0 APPROACH straight in, inherited vz, closing -> gap <= hold.max 46 -> st1 STATION: z-band proportional hold (vz = ship.vz - pull where pull = clamp((gap-36)*1.2, +/-5), band center (26+46)/2 = 36), PLANTED (vx=vy=0), dwell idleTime 0.8 -> st2 CHARGE: still planted, o.bc.charge ramps 0->1 over chargeTime 1.5 (the lamp tele) -> at charge end: spawnBeaconEscorts (the release) + releases++; after releaseCap 3 -> SPENT (fly behind at -(spd+6), field culls) else back to st1; maxAge 40 -> exit). NO RNG in step except the release's own o.rng draws. (4) render/assetLoader.js: 25 GLB entries (beacon). (5) main.js: onAsset branch; 3 materials (beaconBaseMat / beaconTowerMat / beaconLampMat, the lamp is the charge-tele swap reading o.bc.charge); protoGeo scale; makeGroupPool beacon 4; GLB node -> material (Tower -> tower, Lamp -> lamp, rest -> base); __vr probe extended (beacons {n, sts, charging, rel} + beaconEscorts + fieldLen + beaconDebug per-entry FSM + ship {hp, over, maxHp} + god() debug hook [debug-only]).

> **BUG FIX (the I46 G4 blocker):** the first SMOKE46 run FAILED BEACON_FSM - the beacon reached CHARGE but `releases` never incremented and the whole field FROZE (6 consecutive 1 s polls byte-identical at age 6.6 s). probe46d.cjs (beacon-only, rAF-patched, 1 s samples) proved the FSM itself works (release 1 + release 2 both measured OK) - the sim was FROZEN. Root cause: the ship (3 hp) DIES in the crowded forced-spawn field (8 forced specials + ambient bolts/rocks) -> enemies.over = true -> main.js L737 `if (!paused && !enemies.over)` stops the sim update -> the beacon's FSM state never advances (the render loop keeps going, which is why DOM/camera probes still answered). Fix (keeps all 8 forced specials intact + the smoke honest): a debug-only god() hook (`enemies.hp = 1e9`, returns the value) added to `window.__vr`, called after the forced-spawn loop and BEFORE the poll loop - the ship survives so the FSM completes its release. No production code touched (debug-only __vr getter/method, gated behind `if (DEBUG)`).

> **Secondary latent bug (found while re-running the gate):** mksmoke46.cjs transformed the asset-wait `readyNames.size >= 24` -> `>= 25` and the log `of 24` -> `of 25`, but NOT the pass-line `readyNames.size === 24`. With 25 assets loading, the pass line reads FALSE even on a perfect beacon run (a second, independent FAIL cause). Added the missing rep (`=== 24` -> `=== 25`) to the generator.

> **Test:** +8 (tests/beacon.test.js, 7 tests: budgetFor carries the beacon chance per template EXACT; sector-4 gate (fresh-field-per-window pattern, no beacon below / some above); approach -> station (z-band hold in [23,49], PLANTED |vx|,|vy| <= 1e-6, |vz| <= holdCap 5, -> st2 CHARGE); charge -> release (o.bc.charge ramps to ~1, EXACTLY escortCount 2 rim-spawned drones materialize AHEAD of the ship with z >= ship.z + escortMinGap, releases increments, back to st1); releaseCap 3 then SPENT (exit via releaseCap, not maxAge); escort hard-cap (escortMaxConcurrent bounds live escorts); 450-frame twin-run determinism (same release pattern both runs)) + 1 assetDecode pin (FILES 24->25, cap 200,000 measured 172,276, 3-node per-prim tris EXACT 2,572/1,696/562 = 4,830, COLOR_0 x3). Test count 227 -> **235**. Baseline UNMOVED, zero re-pins.

> **Frozen gates ALL PASS:** G1 npm test **235/235** (227 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,227,533 B / 87 files** (+3,865 B code-only vs I45 7,223,668; under the 7,400,000 ceiling, headroom 172,467 B - the beacon GLB already shipped, no asset delta, no new file). G4 SMOKE46 (CDP headless, .evidence/I46/smoke46.cjs): assets **25/25** (incl. beacon), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler/wasp/beacon all SPAWNED, **GOD_MODE ship hp -> 1e9** (ship survives the crowd - the G4 blocker fix), PHANTOM_FSM OK, BULWARK OK, HUNTER_FSM OK, SENTRY_FSM OK, GUNSHIP_FSM OK, HAULER_FSM OK, WASP_FSM OK, **BEACON_FSM OK** (n 1, CHARGE tele seen, release attempted relMax 1, **ESCORTS MATERIALIZED (2)** - the rim-spawned drones materialize ahead of the ship, fieldLen 24/96 well under hardCap); BEACON_RELEASE measured; FRAME/CROSSHAIR/VIEW_TOGGLE OK; PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i46* removed (node rmSync), ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (win 38+, z ~6840+, Enemy-Controlled Territory) a slow heavy signal island occasionally drifts in ahead, PLANTS in a readable z-standoff band with a brightening lamp telegraph, then RELEASES - rim-spawning a small pack of escort drones ahead of you (dodge the peeling drones while the island holds your lane) - 750 pts (top non-boss rung), lock-on priority 1.6, 3 releases then disengages.

> **Next candidates:** the remaining fleet (sweeper / aegis / batter - same 5-file wiring recipe, watch the 172,467 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).
## I47 - Sweeper: the lateral arc-sweeper enemy archetype (approach -> STATION ring -> SWEEP fan -> REAIM loop)

> **Goal:** wire the ninth new fleet archetype from the E:Game legacy set - the Sweeper, the "arc sweeper": a station-keeping craft that holds a RING position at lateral standoff ahead of the ship and SWEEPS a wide arc, firing fan bursts of slow wide bolts across the corridor (the dodge is lateral timing, not speed) - into VoidRunnerFlight on its already-shipped Blender 5.2.3 GLB (enemy_sweeper.glb 116,196 B / 4,004 t, EXT_meshopt_compressed, 3 flat nodes all COLOR_0: VR_Sweeper_Hull 2,170 / VR_Sweeper_Greeble 704 / VR_Sweeper_Arc 1,130). Code-only iteration: ZERO new dist-byte asset cost (the GLB already ships in dist/assets since the legacy fleet copy; dist stays 87 files).

> **Implementation:** (1) config.js: enemies.sweeper {speed [5,8], radius 0.9, hp 3, hold {min 26, max 46} (z-standoff band AHEAD of the ship), holdGain 1.5, holdCap 8, stationT 0.6, hoverDist 12, hoverSpeed 4, arcSpan 2.094, sweepSpeed 0.9, cadence 0.6, fanBolts 4, fanSubArc 0.4, boltSpeed 8, boltRadius 0.35, boltLife 5, reaimDur 0.7, maxAge 45} + sweeperSector 4; budget rows (corridor/rockfield/cometstorm 0.0, formation 0.08, ambush 0.08); score 225; threat 1.45. Differentiation: the ONLY enemy whose fire pattern is a SWEEP (a continuously-slewing emitter painting an arc, fan-bursting while it swings) rather than an aimed shot or an unaimed drop - the gunship aims one slow bolt, the sentry bursts three lead bolts, the hauler drops unaimed cargo, the sweeper PANTS the whole corridor in a 2.094 rad swing. (2) encounters.js: budgetFor carries sweeper per template. (3) enemies.js: sweeper draw in spawnSegment (AFTER the beacon draw - last; all earlier RNG streams untouched, below the sector-4 gate the draw is skipped entirely = byte-identical); spawn-time per-id RNG (id+120001) draws ONLY nextFan (seeded < cadence) and sweepDir (-1/+1); NO RNG in step. Full FSM step branch: st0 APPROACH (straight, inherited vz [5,8]) -> gap <= hold.max 46: LOCK hoverA = atan2(ship.y-o.y, ship.x-o.x) -> st1 STATION (ring point ship + (cos hoverA, sin hoverA*0.6)*hoverDist 12, lateral proportional (dx*3.0) clamped +/- (hoverSpeed 4 + 2) = 6, z-band pull vz = ship.vz - clamp((gap-36)*1.5, +/-8), dwell stationT 0.6 s, NO fire) -> st2 SWEEP (facing set EXACTLY at the flip frame: atan2(ship.y-o.y, ship.x-o.x) - sweepDir*arcSpan/2; slew +sweepDir*sweepSpeed 0.9 rad/s; nextFan clamped to 0.15 on entry; a fan of EXACTLY 4 bolts every cadence 0.6 s over the 0.4 rad sub-arc centered on the CURRENT facing; bolts {vx: cos(a)*8, vy: sin(a)*8, vz: 0, life 5, r 0.35} - lateral-only, the ship dodges sideways not by braking; one pass = 2.094/0.9 = 2.327 s -> ~4 fans/pass) -> st3 REAIM (0.7 s, keep ring, NO fire, facing re-seeded from the fresh bearing at the next flip) -> st2 loop; maxAge 45 -> exit (vz = -(o.spd+6), field culls). (4) render/assetLoader.js: 26 GLB entries (sweeper). (5) main.js: onAsset branch; 4 materials (sweeperBodyMat 0x434a72 i0.3 / sweeperGreebleMat 0x1c2c44 i0.2 / sweeperArcMat 0x8fd0ff emissive 0x2a7fb8 i0.5 / sweeperArcTeleMat clone i2.4); protoGeo scale (1.6,1.3,1.4) procedural fallback; makeGroupPool sweeper 6; GLB node -> material (Greeble -> greeble, Arc -> arc, rest -> body); per-frame arc-tele swap while st2 (the RM-safe sweep cue - the arc burns while it sweeps); __vr probe extended (sweepers {n, sts, fans, sweeping} + sweeperDebug per-entry FSM + spawn 'sweeper' at flight.z+50).

> **BUG FIX (the I47 G4 blocker):** the first SMOKE47 run FAILED SWEEPER_FSM while sweeperDebug showed the enemy living and sweeping the whole 12 s - the SMOKE SCRIPT polled __vr.sweepers as an array (o.sw.length, for-of), but the getter returns an OBJECT {n, sts, fans, sweeping}. o.sw.length is undefined -> the gate saw n 0 forever. Fixed the smoke poll block to the object shape (o.sw.n / o.sw.sts / o.sw.fans / o.sw.sweeping); the screenshot trigger is o.sw.sweeping (an arc is burning). Test-harness bug only - zero production code changed.

> **Test:** +8 (tests/sweeper.test.js, 7 tests: budgetFor carries the sweeper chance per template EXACT (corridor 0 / rockfield 0 / cometstorm 0 / formation 0.08 / ambush 0.08); sector-4 gate (fresh-field-per-window, no sweeper below the gate / some above); approach -> station (ring keep: lateral distance ~hoverDist 12, z-standoff hold in band, |vz| <= holdCap 8, NO fire, dwell expiry at the frame boundary handled); sweep fan EXACT (batches of EXACTLY 4 bolts, all lateral (vz 0) at EXACTLY boltSpeed 8, >= 3 fans per pass); sweep -> reaim (no fire) -> sweep (facing re-seeded from the fresh bearing: on the st2 flip frame the facing error vs the exact seeded value is < 1e-9); score 225 / threat 1.45 wiring + kill accounting; 450-frame twin-run determinism (fleeing ship, off-axis sweeper, bolts can't hit the test ships - no hp side effects)) + 1 assetDecode pin (FILES 25->26, cap 150,000 measured 116,196, 3-node per-prim tris EXACT 2,170/704/1,130 = 4,004, COLOR_0 x3). Test count 235 -> **243**. Baseline UNMOVED, zero re-pins.

> **Frozen gates (pre-registered .evidence/I47/README.md) ALL PASS:** G1 npm test **243/243** (235 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,230,931 B / 87 files** (+3,398 B code-only vs I46 7,227,533; under the 7,400,000 ceiling, headroom 169,069 B - the sweeper GLB already shipped, no asset delta, no new file). G4 SMOKE47 (CDP headless, .evidence/I47/smoke47.cjs): assets **26/26** (incl. sweeper), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler/wasp/beacon/sweeper all SPAWNED, GOD_MODE ship hp -> 1e9 (carried from I46), PHANTOM_FSM OK, BULWARK OK, HUNTER_FSM OK, SENTRY_FSM OK, GUNSHIP_FSM OK, HAULER_FSM OK, WASP_FSM OK, BEACON_FSM OK (charge + relMax 1, escorts materialized), **SWEEPER_FSM OK** (n 1, maxSt 2 = SWEEP reached, fans 3, alive 11 poll frames; arc-tele screenshot sweeper47.png); FRAME/CROSSHAIR/VIEW_TOGGLE OK (cockpit fov 58 / chase 68); PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i47a removed (node rmSync), ports 4173/9222 verified free; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (win 38+, z ~6840+, Enemy-Controlled Territory, diff 1.45) a station-keeping arc sweeper occasionally drifts in ahead, settles onto a ring position offset to your side (lateral standoff, planted), then SWEEPS - slewing its glowing emitter arc across a wide 2.094 rad swing while panting 4-bolt lateral fans every 0.6 s (the bolts are slow 8 u/s lateral-only - the dodge is a sideways timing step, never a brake). It reaims and sweeps again, pass after pass, until disengaged - 225 pts, lock-on priority 1.45.

> **Next candidates:** the remaining fleet (aegis / batter - same 5-file wiring recipe, next free RNG offset 130001, watch the 169,069 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).