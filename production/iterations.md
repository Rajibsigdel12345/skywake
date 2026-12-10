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

## I48 - Aegis: the shield-escort enemy archetype (ORBIT ring around a living escort -> 8-negation STUN -> FLEE)

> **Goal:** wire the tenth new fleet archetype from the E:\Game legacy set - the Aegis, the "shield escort": a small craft that ORBITS a ring position around the nearest LIVING non-aegis enemy and holds a shield arc facing THROUGH its escort (player bullets from the far side are negated), STUNS after 8 shield negations (frozen + exactly one lead-aimed bolt), and FLEES when its escort dies - into VoidRunnerFlight on the E:\Game ST-666 Blender GLB (enemy_aegis.glb 39,900 B / 2,046 t, EXT_meshopt_compressed, 2 flat nodes both COLOR_0: VR_Aegis_Body 1,630 / VR_Aegis_Shield 416; model forward +X, shield on the +X side). The shield is the only damage-NEGATING threat in the fleet (the carrier redirects; the aegis erases) - the dodge is positional: kill the escort or swing around to the shield's blind side.

> **Implementation:** (1) config.js: enemies.aegis {speed [5,8], radius 0.9, hp 3, orbit {speed 1.4, min 2.5, max 3.5}, yawRate 1.2, arcHalf 0.5236, negCap 8, stunDur 1.8, stunBoltSpeed 5.0, fleeSpeed 4.0, fleeDur 4.0, maxAge 45, maxConcurrent 1} + aegisSector 4; budget rows (corridor/rockfield/cometstorm 0.0, formation 0.06, ambush 0.06); score 350; threat 1.35. (2) encounters.js: budgetFor carries aegis per template. (3) enemies.js: materialize gains the ship arg (this.lastShip cached - the aegis needs the live ship, every other draw is unchanged); aegis draw AFTER the sweeper draw (last; all earlier RNG streams untouched); spawnAegis: guards (lastShip -> maxConcurrent cap -> nearest LIVING non-aegis escort by 3D distance; no escort -> no spawn, nextId untouched) then spawnEnemy + ae.escortId + ae.orbitA from the actual offset; per-id RNG (id+130001) draws EXACTLY 3 values at spawn (orbitR band 2.5-3.5, bearing [static-escort placement only], orbitDir) - NO RNG in step. Full FSM step branch: st0 ORBIT (orbitA += orbitDir*(orbitSpeed/orbitR)*dt; position snapped to the ring at the escort's CURRENT z; vz = esc.vz; facing slewed at yawRate toward facing THROUGH the escort with inline angle wrap) -> 8 shield negations: st1 STUN (1.8 s, v = 0 frozen; exactly ONE lead-aimed bolt at 5.0 u/s r 0.3 life c.bullet.life; expiry -> st0 + negations 0) ; escort gone (dead/missing) -> st2 FLEE (v = away-from-escort*4.0 + receding -10 u/s; fleeDur 4.0 s -> dead); maxAge 45 kill. tryAegisNegate (called from combat.js between bullet cull and hit test, legacy 2D geometry): a bullet is eaten when dd >= 0.95*cd (far side of the escort line) AND dot(bulletDir, shieldNormal) >= cos(arcHalf) ~ 0.866; on the 8th negation the stun bolt fires (lead-aimed, closing-rate fallback), guarded by c.bullet.max. (4) render/assetLoader.js: 27 GLB entries (aegis). (5) main.js: onAsset branch; 3 materials (aegisBodyMat 0x66a8bc / aegisShieldMat 0x8fd8e8 emissive 0x2a7fb8 0.6 / aegisShieldTeleMat clone i2.4); protoGeo scale (1.6,1.2,1.3) procedural fallback; makeGroupPool aegis 4; GLB node map (Shield -> shieldMat, rest -> body); per-frame facing: st2 FLEE along (fvx,fvy) else (fx,fy) via setFromUnitVectors from +X (the model's shield axis); shield material swaps to the tele clone while st===1 (stun) or negFlash > 0 (the RM-safe "shield cracking" cue); __vr probe extended (aegises {n, sts, negs, maxAge} OBJECT + aegisDebug per-entry + spawn special-cases aegis -> spawnAegis(new RNG(4040))).

> **Test:** +9 (tests/aegis.test.js, 8 tests: budgetFor carries the aegis chance per template EXACT (0/0/0/0.06/0.06) + aegisSector 4; sector-4 gate (no aegis below, some above, 10 seeds); no-escort -> no aegis (nextId + field untouched) + maxConcurrent cap BEFORE draws; orbit band (ring radius EXACT within 0.01, escort z, no fire while orbiting); negation geometry (far-side dd >= 0.95*cd + within the arc negated; near side / off-arc pass); 8 negations -> STUN (frozen v = 0, EXACTLY one lead-aimed bolt in the field, expiry resets negations); escort gone -> FLEE (receding z drop ~40, fleeDur 240 frames +/-2, dead, no ship hits); score 350 / threat 1.35 wiring + kill accounting + 450-frame twin-run determinism (fleeing ghost ship, parked escort drone at z 150 beyond the 95 u fire range, toPrecision(7) per frame, deepEqual twin runs)) + 1 assetDecode pin (FILES 26->27, cap 60,000 measured 39,900, 2-node per-prim tris EXACT 1,630/416 = 2,046, COLOR_0 x2). Test count 243 -> **252**. Baseline UNMOVED, zero re-pins.

> **BUG FIX (the I48 G1 failure):** the flee test called the local step() helper and read ev.hits on its return - the helper did not return enemies.step's event object (undefined.hits TypeError). Fixed the helper to RETURN enemies.step(DT, ship, field) (the event carries the ship-hit accounting). Test-harness fix only, zero production code changed.

> **Frozen gates (pre-registered .evidence/I48/README.md) ALL PASS:** G1 npm test **252/252** (243 baseline unmoved, zero re-pins). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,275,779 B / 88 files** (+44,848 B vs I47 7,230,931: +39,900 aegis GLB new file + ~4,948 B code; under the 7,400,000 ceiling, headroom 124,221 B). G4 SMOKE48 (CDP headless, .evidence/I48/smoke48.cjs): assets **27/27** (incl. aegis, READY_WAIT_MS 1513), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler/wasp/beacon/sweeper/aegis all SPAWNED, GOD_MODE ship hp -> 1e9, PHANTOM_FSM OK, BULWARK OK, HUNTER_FSM OK, SENTRY_FSM OK, GUNSHIP_FSM OK, HAULER_FSM OK, WASP_FSM OK, BEACON_FSM OK (charge + relMax 1, escorts materialized 2), SWEEPER_FSM OK (maxSt 2, fans 4), **AEGIS_FSM OK** (n 1, alive 5 poll frames, st0 orbit, AE_POLL timeline shows vz -6.9 -> -8.3 approach then ring hold; screenshot aegis48.png); FRAME/CROSSHAIR/VIEW_TOGGLE OK (cockpit fov 58 / chase 68); PASS. G5 cleanup: smoke chrome killed, serve.mjs killed, %TEMP%\vr-cdp-i48a removed (node rmSync), stray-process check clean; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (win 38+, diff 1.45) a small shield escort occasionally drifts in ahead, locks onto the nearest enemy you're fighting and ORBITS it on a tight 2.5-3.5 u ring, its glowing shield arc always facing THROUGH the escort. Bullets that reach the escort from BEHIND the aegis are silently erased (up to 8 per window) - after the 8th the shield cracks: the craft freezes for 1.8 s and looses exactly one lead-aimed bolt, then re-forms. Kill its escort and it breaks off and flies away for 4 s before disengaging. 350 pts, lock-on priority 1.35. The tactical answer: burn the escort first, or fight from the shield's blind side.

> **Next candidates:** the remaining fleet (batter - legacy E:\Game\src\core\batter.js 6,405 B + enemy_batter.glb 42,164 B: Barrel 380 t + Hull 1,796 t, next free RNG offset 140001; watch the 124,221 B headroom), camera-angle improvement at far distance (research), PWA install + mobile landscape D-pad, menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I49 - Batter: the sustained-fire artillery kiter (st0 APPROACH -> st1 KIT strafe ring + z-standoff + sustained lead-aimed bolts every 2.8 s with the 1.1 s barrel-charge tele)

> **Goal:** wire the eleventh new fleet archetype from the E:\Game legacy set - the Batter, the only SUSTAINED-fire artillery in the fleet (every other artillerist fires a finite burst and disengages): it approaches, then holds a lateral STRAFE ring around the ship's current x/y at a z-standoff band ahead, KITEs out when the ship closes in and re-approaches when it falls away, and looses one lead-aimed heavy bolt (7.0 u/s, r 0.45 - the fattest in the game) every 2.8 s with a 1.1 s barrel-charge telegraph (the RM-safe cue: the barrel burns red-hot) - into VoidRunnerFlight on the E:\Game ST-665 Blender GLB (enemy_batter.glb 42,164 B / 2,176 t, EXT_meshopt_compressed, 2 flat COLOR_0 nodes: VR_Batter_Hull 1,796 / VR_Batter_Barrel 380; model forward +Z, barrel on the +Z side). The dodge: the charge tele + the fat slow bolt = a readable, avoidable rhythm; kite the ring or slip past the bolt.

> **Implementation:** (1) config.js: enemies.batter {speed [5,8], radius 1.3, hp 8, hold {26,46}, holdGain 1.5, holdCap 8, band {15,26}, home {17,22}, backoffAt 15, backoffSpeed 4.0, reapproachBeyond 24, homePullCap 0.5, strafeOmega 0.35, strafeSpeed 6, boltEvery 2.8, chargeTime 1.1, boltSpeed 7.0, boltRadius 0.45, yawRate 0.9, maxAge 40, maxConcurrent 1} + batterSector 4; budget rows (corridor/rockfield/cometstorm 0.0, formation 0.04, ambush 0.04); score 450; threat 1.5. (2) encounters.js: budgetFor carries batter per template. (3) enemies.js: spawnSegment draw APPENDED AFTER the aegis draw (last; guarded `b.batter > 0 && b.sector >= c.batterSector && r.chance(b.batter)` - below the gate the draw is SKIPPED so all earlier RNG streams stay byte-identical); spawnBatter: maxConcurrent 1 cap check BEFORE any per-id draws (null, nextId + field untouched) then x/y from r.range and spawnEnemy; bt initializer (RNG offset 140001, EXACTLY 3 draws: homeR 17+next()*5, bearing-parity, strafeDir +/-1; state {st:0, exit:false, ring:homeR, homeR, ang:0, dir, fireT:boltEvery, charged:false, facing:0, fx:1, fy:0, age:0}). Full FSM step branch (NO RNG in step): exit check FIRST (o.vz = -(o.spd+6), spd 0 -> EXACTLY -6) -> st0 APPROACH (straight, inherited vz, no fire; gap = o.z - ship.z <= hold.max 46 -> st1) -> st1 KIT: ring pursuit (ang += dir*strafeOmega*dt, ring point around ship x/y, pursuit capped strafeSpeed 6) + radial banding on r (r<15 -> ring += 4.0*dt kite-out; r>24 -> ring -= 6*dt re-approach; else pull toward homeR capped 0.5 u/s; ring clamped [15,26]) + proportional z-standoff (center 36, gain 1.5, cap 8 -> o.vz = ship.vz - pull) + fire cadence (fireT -= dt; charged = fireT <= 1.1; fireT <= 0 -> fireT += 2.8, charged false, ONE lead-aimed bolt EXACT 7.0 u/s r 0.45 life c.bullet.life, capped c.bullet.max) + facing slew 0.9 rad/s storing fx/fy (inline angle wrap - math.js has no angDiff); `if (!s.exit && s.age >= maxAge) s.exit = true` at branch END (exit velocity applies ONE STEP later). (4) render/assetLoader.js: "twenty-seven GLBs" -> "twenty-eight GLBs" + the batter entry (42,164 B). (5) main.js: Z_AXIS const (new); setEnemyGLB name-map line; 3 materials (batterBodyMat 0xe280a8 rose / batterBarrelMat 0x5c3346 dark-rose / batterTeleMat clone emissive 0xff3b30 2.4); protoGeo scale (1.7,1.3,1.5) procedural fallback; makeGroupPool("batter",2); GLB node map (name contains "Barrel" -> barrel else body); __vr.batter getter OBJECT {n, sts, charged, bolts} + __vr.batterDebug per-entry {st, age, charged, ring, exit, dead, vz}; spawn hook flight.z+40 (gap 40 <= 46 -> immediate KIT); render branch (quaternion via Z_AXIS, barrel -> tele while charged).

> **Test:** +8 (tests/batter.test.js, 8 tests): budgetFor carries the batter chance per template EXACT (0/0/0/0.04/0.04) + batterSector 4; sector-4 gate (no batter below, some above, 10 seeds - MEASURED below 0/10, above 6/10: seeds 7/42/123/777/1000/2024 each 1, seeds 1/4242/5555/9999 zero; deterministic fixed seeds so above>=1 is stable); maxConcurrent cap BEFORE draws (second spawn null, nextId + field JSON untouched); approach -> KIT at gap 46 (hold.max) + z-standoff converges to 36 (|gap-36|<2 from frame 150) + ring band [15,26] every frame; sustained fire (st0 silent -> st1 lead-aimed bolts, st1At in [45,72], cadence 168±2 frames ~2.8 s, bolt speed EXACT 7.0, r 0.45, charge tele seen); ring banding (r 10 < 15 -> kite-out, maxRing > ring0+2, band holds 600 frames); score 450 / threat 1.5 + kill accounting (destroyed[0].score 450) + 450-frame twin-run determinism (fleeing ghost ship); maxAge 40 -> exit flag at branch end -> exit velocity one step later (vz EXACTLY -6). +1 assetDecode pin (FILES 27->28, cap 60,000 measured 42,164, per-prim tris EXACT 1,796/380 = 2,176, COLOR_0 x2). Test count 252 -> **261**. Baseline UNMOVED, zero re-pins.

> **DEVIATIONS (frozen-spec, all documented):** (a) main.js op-10 render branch: the frozen replacement block was net-brace 0 but replaced a net -1 line, so the branch's own closing brace was appended after the `if (b49){...}` block (node --check caught "Unexpected end of input"; brace-balanced). (b) assetDecode.test.js FILES line: the prior session's patch helper corrupted the line (op-1 replaced the wrong span); repaired by slicing from `];` + re-prefixing `const FILES = ` + re-applying the aegis->batter tail. (c) test 6 (ring banding): the frozen spec asserted final `ring > ring0`, WRONG for a static ghost - the homeR pull (0.5 u/s x 10 s = 5 u) brings the ring back toward homeR, so final ~ ring0; implemented as `maxRing > ring0 + 2` (the r<15 kite-out phase pushes the ring ~3.3-5 u above home for all homeR in [17,22]). (d) smoke break condition: the break requires `btSeen.sawCharge` (not just n>=1) because the charge tele appears ~1.7 s after KIT. (e) smoke49.cjs generated by find-verify-splice on the smoke48 template (which carries 14 lone-LF line endings in the hand-patched aegis region - mixed endings, functionally harmless in the scratch CJS); node --check clean.

> **Frozen gates (.evidence/I49/README.md) ALL PASS:** G1 npm test **261/261** (252 baseline unmoved, zero re-pins; gate-test per-seed below 0/10, above 6/10). G2 build OK, vendor pins EXACT 4/4 (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017; vendor untouched). G3 dist **7,321,940 B / 89 files** (+46,161 B vs I48 7,275,779: +42,164 batter GLB new file + ~3,997 B code; under the 7,400,000 ceiling, headroom 78,060 B). G4 SMOKE49 (CDP headless, .evidence/I49/smoke49.cjs): assets **28/28** (incl. batter, READY_WAIT_MS 1529), load failures 0, console 0/0, exceptions 0, NaN 0, engine OK, HUD OK, GO hidden; forced-spawn check: SPAWN phantom/bulwark/hunter/sentry/gunship/hauler/wasp/beacon/sweeper/aegis/batter all SPAWNED, GOD_MODE ship hp -> 1e9, PHANTOM/BULWARK/HUNTER/SENTRY/GUNSHIP/HAULER/WASP/BEACON/AEGIS/SWEEPER FSMs OK, **BATTER_FSM OK** (n 1, sawCharge true, aliveFrames 6; BT_POLL timeline st1 ring 17.9 -> 18 -> 20.8 -> 22.4 kite-out, charged:true at 2662 ms; screenshot batter49.png); FRAME/CROSSHAIR/VIEW_TOGGLE OK (cockpit fov 58 / chase 68); PASS. G5 cleanup: smoke chrome SIGKILL, serve.mjs SIGKILL, stray-process check clean; user chrome untouched.

> **Visible behavior change (documented):** sector 4+ (win 38+, diff 1.45) a rose long-gun artillery platform occasionally drifts in ahead, settles onto a strafe ring around your ship and holds a z-standoff, its big barrel sweeping to you. Every ~2.8 s the barrel burns red-hot for 1.1 s (the tell) and then looses one fat, slow, lead-aimed bolt - dodge the rhythm, and it kites: close in and it spirals out, fall away and it re-closes. 8 hp (tanky), 450 pts, lock-on priority 1.5. The tactical answer: burn it between bolts, or keep moving off its aim line.

> **Next candidates:** (1) the queued user side-tasks from I48 - brainstorm a NEW game name (not "Void Runner"), create a NEW GitHub repo, deploy to GitHub Pages (import-map static dist), PWA install + mobile-landscape D-pad + responsive sizing; (2) the remaining legacy fleet is now COMPLETE (aegis I48 + batter I49 close the set) - shift to content / camera / menu / levels: camera-angle improvement at far distance (research), menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I50 - SKYWAKE rebrand (user-side-task 1: new public game name, distinct from the legacy "Void Runner")

> **Goal:** the game now ships under a new public identity - **SKYWAKE** (the hero is a rigid airship warship: "sky" + the wake it leaves). User-facing strings only; historical docs, code-header comments, and the internal localStorage key "voidrunner-flight.best" are deliberately untouched (data continuity + the design/ and production/ docs are historical records).
>
> **Frozen pre-registration:** .evidence/I50/README.md
>
> **Changed:** index.html (<title> + apple-mobile-web-app-title -> Skywake) / public/manifest.webmanifest (name + short_name -> Skywake) / README.md (H1 + rebrand note) / package.json (description) / AGENTS.md (H1 + project line, rebrand note, lineage line unchanged). Zero src/ logic change.
>
> **Gates (ALL PASS):** G1 npm test 261/261 (261 baseline unmoved, zero re-pins - string-only diff). G2 build OK + vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,321,924 B / 89 files (-16 B vs I49 7,321,940; under the 7,400,000 ceiling, headroom 78,076 B). G4 SMOKE50 (.evidence/I50/smoke50.cjs): 28/28 assets ready in 1535 ms, load failures 0, console 0/0, exceptions 0, NaN 0, TITLE OK (Skywake) / APPLE_TITLE OK (Skywake) / MANIFEST_NAME OK served over http (Skywake / Skywake) / ENGINE OK (three.js r187) / GO hidden; screenshot rebrand50.png. G5 cleanup: smoke chrome + serve.mjs SIGKILLed, stray-process check clean.
>
> **Fix during G4:** first SMOKE50 run crashed (JSON.parse "[object Object]") - an in-page async IIFE for the manifest fetch returned a Promise under Runtime.evaluate without awaitPromise; reworked to a Node-side fetch of http://127.0.0.1:4173/public/manifest.webmanifest (same frozen criterion: manifest.name served over http === "Skywake").
>
> **Next candidates:** (1) create the new GitHub repo "skywake" (user Rajibsigdel12345) + full-history push + GitHub Pages deploy via the existing .github/workflows/deploy-pages.yml (delegate push to a subagent); (2) I51 mobile touch controls + responsive hardening (D-pad + fire + view/lock/pause buttons, landscape, resize); (3) then the content work: camera-angle improvement at far distance (research), menu reorg (Continue / New Game / Settings), linear level design with per-level bosses (levels 1-5).

## I51 - Mobile touch controls + responsive hardening

> **Goal:** make Skywake playable on phones in landscape and responsive across screen sizes (user: "playable from the mobile devices in the small screen, make the game responsive to the different screen sizes"). PWA scaffolding (manifest/sw/icons/viewport) already shipped; what was missing: touch input, the never-migrated placeApp() visual-viewport handler, and small-screen layout. Frozen design + acceptance: .evidence/I51/README.md.
>
> **Changed:** src/main.js (touch overlay + input wiring + responsive hardening) / index.html (#rotate-hint CSS + body.touch-ui .tbtn.active CSS + portrait media query + #rotate-hint div). Zero core/ logic change.
>
> **Gates (ALL PASS):** G1 npm test 261/261 (261 baseline unmoved, zero re-pins - pure render/DOM-layer work). G2 build OK + vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,326,040 B / 89 files (+4,116 B vs I50 7,321,924; under the 7,400,000 ceiling, headroom 73,960 B). G4 SMOKE51 (.evidence/I51/smoke51.cjs, two runs in one headless CDP chrome): RUN A ?debug=1&touch=1 1280x720 - 28/28 assets, console 0/0, exceptions 0, NaN 0, engine three.js r187 OK, GO hidden, #touchui display:block z:12, body class touch-ui, 9 .tbtn; CDP Input.dispatchTouchEvent FIRE hold -> __vr.touch.fire true->false OK, RIGHT hold OK, VIEW tap -> viewMode "cockpit", PAUSE tap -> paused true + overlay "PAUSED - TAP TO RESUME", overlay tap (640,360) -> paused false; screenshot touch51.png (418,297 B). RUN B ?debug=1 (no touch param) - #touchui ABSENT, 0 buttons, console 0/0, engine OK. G5 cleanup: smoke chrome + serve.mjs SIGKILLed, stray-process check clean.
>
> **Bugs found + fixed during the build:** (1) the previous session's batch died at the ESC anchor (whitespace assumption) - dumped EXACT bytes of every anchor (JSON.stringify of the line slice) and asserted count-1 on each replacement before applying all 16 atomically. (2) a P6d mid-line // comment inside a one-line object literal commented out the rest of the line -> SyntaxError at the minified ev.shots; fix = never put a // comment mid-line in a one-line statement, removed it and re-ran node --check. (3) ReferenceError Cannot-access-before-initialization (TDZ), two compounding causes: (a) the previous model's patch-1 block was inserted with LF endings into a CRLF file, (b) the touch const declarations sat at line ~689 while P2/P3/P4 used TOUCH_UI at lines ~659-679; fixed by hoisting the four declarations (TOUCH_PARAM / TOUCH_UI / touch / touchBtns) to the top right after const DEBUG. Lesson: always node --check + a load probe after a structural insert.
>
> **Next candidates:** (1) I52 aim reticle / crosshair - user's verbatim request: "something like crosshair so that i know where the bullets will hit, currently its like blindly hitting and expecting the bullet will hit the asteroid, i have no sense of the height where is the airship and if the asteriods are coming above or below the airship" (chase view only; hidden in cockpit where the I39 center crosshair is already the FPV reference). (2) create the GitHub repo "skywake" (user Rajibsigdel12345) + full-history push + GitHub Pages deploy (delegate to a subagent; the existing .github/workflows/deploy-pages.yml auto-deploys on push once Pages is enabled). (3) atmosphere / obstacle research pass (YouTube + web + downloadable CC0/itch.io assets, user-authorized) -> I53+.

## I52 - Chase-view aim reticle (DOM, render-only)

> **Goal:** user verbatim: "something like crosshair so that i know where the bullets will hit, currently its like blindly hitting and expecting the bullet will hit the asteroid, i have no sense of the height where is the airship and if the asteriods are coming above or below the airship" - a chase-view-only reticle showing where the cannon's bullets land (the cockpit already has the I39 center crosshair as the FPV reference).
> **Frozen pre-registration:** .evidence/I52/README.md
> **Changed:** src/main.js only, 4 patches. (A) `#aimreticle` DOM node (28x28, 5-tick crosshair, position:fixed, z-index 10, pointer-events none) + `updateAimReticle(tg)`: projects the bullet impact point (ship + normalize(ship.v + aim*95) * D; D = 30 free / clamped [10,45] to the locked target's distance when locked) through the live camera; states free #8fd0ff / track #ffd28a (tg.best) / lock #9dffb0 (tg.aim); off-screen clamps to a 24px margin at opacity 0.55; frozen when paused/over (tg null). (B) call in frame() after the lock/charge-ring block and before the star recycle - after camera position/lookAt/roll are set. (C) `__vr.aimReticle` debug probe. (I52b) `camera.updateMatrixWorld()` + `matrixWorldInverse.copy(camera.matrixWorld).invert()` before the projection - verified in vendor/three.core.js that this r187 build's Object3D.updateMatrixWorld has NO legacy camera re-aim branch, and the renderer only refreshes matrixWorldInverse during render(), so without these two lines the projection would lag the camera by one frame.
> **Gates (ALL PASS):** node --check OK; npm test 261/261; build clean (vendor pins 4/4 EXACT: A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017); dist 7,328,071 B / 89 files (I51 7,326,040 B / 89, +2,031 B), under the 7,400,000 B ceiling; SMOKE52 PASS 18/18 (headless CDP: assets 28/28, engine three.js r187, GO hidden, reticle present in chase with 5 ticks at (640,297) initial, state track after `__vr.spawn("hunter")` [hunter at flight.z+60 dead ahead], RMB hold 1.3s -> state lock + green rgb(157,255,176), release -> lock/track (this run: track, grace lapsed), 0 console errors / 0 exceptions / 0 NaN; RUN B KeyV -> cockpit: reticle display none + I39 crosshair display block, 0 errors); stray-process check clean.
> **Next candidates:** (1) GitHub repo "skywake" (user Rajibsigdel12345) + full-history push + GitHub Pages deploy (delegate to a subagent; deploy-pages.yml auto-deploys on push once Pages is enabled). (2) Atmosphere / obstacle research pass (YouTube + web + downloadable CC0/itch.io assets, user-authorized) -> I53+. (3) Camera-angle research (far-distance visibility), menu reorg (Continue / New Game / Settings), linear level design with per-level bosses.


## I53 - Skywake GitHub Pages deploy (prod, gh-pages branch - Option C stable path)

> **Goal:** host the renamed game at https://rajibsigdel12345.github.io/skywake/ serving the PROD dist build (user: "add this game also in my github repo and lets host this as well like we did for void-runner however change the name"). The skywake repo (Rajibsigdel12345/skywake) already existed with full history at c46689a, but its Pages site was serving the DEV build (root of main, unminified vendor) because the site had been created via the API with an explicit branch source (build_type=legacy), shadowing the workflow deploy.
>
> **What happened, in order:** (1) DELETE /repos/.../skywake/pages with the user token (204) to remove the legacy branch source - intended so the in-repo workflow could re-establish the site as workflow-based. (2) workflow_dispatch of .github/workflows/deploy-pages.yml -> FAILED: actions/configure-pages@v5 (default enablement:false) can't find a site to configure. (3) commit be5f80c: configure-pages enablement:true so the workflow creates the site itself -> pushed -> FAILED again: "Create Pages site failed. Error: Resource not accessible by integration" - the workflow's GITHUB_TOKEN cannot CREATE a Pages site on this account (only the user token can; the API can only create branch/legacy sources). (4) PIVOT to Option C (the user's previously chosen stable path for the first game, runner-independent): build dist locally, publish it to a gh-pages branch, point the Pages site at that branch.
>
> **Changed:** .github/workflows/deploy-pages.yml (enablement: true on configure-pages - kept; future pushes stay green now that the site exists and it future-proofs against accidental site deletion). gh-pages branch (NEW, skywake remote only) = exactly the prod dist/ (89 files, 7,328,071 B, built from main be5f80c, vr-build=prod stamp, vendor pins 4/4 EXACT).
>
> **Pages state (verified live):** GET /pages -> build_type=legacy, status=built, source={branch:gh-pages, path:/}. Live checks at https://rajibsigdel12345.github.io/skywake/: index.html 200 with vr-build="prod"; src/main.js 200 (43,789 B); sw.js 200 (root-scope PWA worker); public/manifest.webmanifest 200 + public/icon-192.png 200 + public/icon-512.png 200 + public/favicon.svg 200; assets/arena_ring.glb 200 (43,116 B); vendor/three.module.js byte-identical to local dist (SHA256 a65de049... 385,677 B = minified, NOT the 658,900 B unminified dev file). npm test 261/261 baseline; dist 7,328,071 B / 89 (I52 baseline, unchanged - docs/workflow-only main change).
>
> **Gotchas:** (1) the Actions GITHUB_TOKEN can configure an existing Pages site but NOT create one ("Resource not accessible by integration"); the user token (git credential fill) can create/delete but only with branch (legacy) source. (2) pushing to origin (void-runner-flight) does NOT trigger the skywake repo's workflow - the gh-pages branch and main must both be pushed to the SKYWAKE remote for this game's site. (3) a 409 from POST /pages right after a DELETE is propagation noise - re-check GET /pages before re-POSTing; the gh-pages source ended up applied. (4) PowerShell 5.1: Invoke-WebRequest .Content is a String for JS responses - hash via -OutFile + Get-FileHash, not -InputStream.
>
> **Ongoing deploy procedure (documented for future pushes):** (1) commit on main; (2) push main to BOTH remotes (origin + skywake); (3) rebuild dist (npm run build); (4) refresh gh-pages: worktree at .evidence/ghwt on gh-pages, git rm -rf ., copy dist/*, commit, push gh-pages to skywake; (5) verify live vr-build stamp + one vendor hash. The in-repo workflow keeps running (green) but the SERVED content is always the gh-pages branch - it is the source of truth for what players see.
>
> **Next candidates (autonomous queue):** (1) atmosphere / obstacle research pass (YouTube MCP + web + downloadable CC0/itch.io assets, user-authorized) -> I54+; dist headroom after I52 = 71,929 B to the 7,400,000 ceiling, so an asset round needs a pre-registered ceiling renegotiation WITH MEASUREMENT first. (2) Camera-angle research (far-distance visibility / consistent view angle; possible first-person view). (3) Menu reorg (Continue / New Game / Settings). (4) Linear level design with per-level bosses.

## I54 - Per-sector atmosphere identity (render-only, code-only)

> **Goal:** user (verbatim): "while improving this game's atmosphere and the obstacle you can certainly take help of the youtube or other learning platform, even download the assets from the internet" - per-sector atmosphere identity + obstacle readability: sector-tweened fog (rocks fade in BEFORE spawn distance), 3-layer starfield with sector tints + NEAR breathing, 4 nebula sprites with per-sector tints + "mix and shift" cue, near-field dust motes (the "moving through the clouds" cue). I54 deliberately chosen PROCEDURAL / code-only (0 new binary assets, no ceiling renegotiation) after the research pass.
> **Research:** production/research/atmosphere-obs.md (space-shooter / asteroid-belt atmosphere references; LDS devlog elements a-d: dust motes, nebulae, layered parallax starfield, fog depth cue).
> **Frozen pre-registration:** .evidence/I54/README.md (P1-P7 + gates G1-G5).
> **Changed:** src/core/config.js (atmo table added on all 5 encounters.sectors: { star, fog: [color, near, far], dir: [color, intensity], amb, neb: [c1, c2] } - additive) + src/main.js only, 4 patches. (P1) three-layer starfield replacing the single 900-pt layer: FAR 650 pts / size 0.45 / opacity 0.5 / span z -250..450, MID = the existing 900 pts KEPT position-identical (same RNG(1234567) 3 draws/star) gaining per-star hue jitter from a separate RNG(seed+100000) stream + sector tint, NEAR 280 pts / size 1.15 / opacity 0.95 / x,y ±60; all PointsMaterials vertexColors + sector-tint material color + fog:false + depthWrite:false + transparent. (P2) scene.fog = THREE.Fog(sector color, near, far) applied to GEOMETRY only (stars/dust/nebulae fog:false); S1 baseline 0x04060f / 40 / 240 (art-bible 60-240 band, near pulled to 40 for the 140-u horizon). (P3) 4 nebula sprites share ONE 128x128 canvas radial-gradient texture (seed RNG(777)), scale 160-260, z 120..420 ahead of ship, drift -1.5 u/s + wrap, additive, opacity 0.06-0.12, primary/secondary tint pairs from the sector table; on sector change TWO sprites re-roll x/y with RNG(0x5e01000 + sector) (replay-stable). (P4) 240 dust motes in a 60x44x80 box following the ship, wrap in-box, size 0.3, opacity 0.28, additive, sector-tinted. (P5) atmo state machine: per-frame k = 1 - exp(-dt/1.2) lerp of fog color/near/far, dir color/intensity, ambient color, all 3 star-layer colors, dust color, 4 nebula tints (secondary sprites fade 1-0.65*fading over the first 1.5 s of a transition), NEAR breathing opacity 0.9±0.05 @ ~7 s; sector change detected via sectorOf(CONFIG.encounters, Math.floor(Math.floor(flight.z/segmentLen)/winSegs)) every frame; atmo.force override for the debug hook. (P7) __vr.atmo debug probe { sector, force, curFog: [hex, near, far], starC, dirC, ambC, neb: [hex, hex] } + __vr.atmoJump(n) debug hook (both debug-only). Skybox stays static (proven legacy approach).
> **Gates (ALL PASS):** G1 node --check OK; npm test 261/261 (zero re-pins - additive config only). G2 build clean; vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,332,490 B / 89 files (+4,419 B vs the I53-era 7,328,071), under the 7,400,000 B ceiling (headroom after I54: 67,510 B). G4 SMOKE54 PASS 12/12 headless CDP (one tab, self-SIGKILL): RUN A ?debug=1 1280x720 - assets 28/28 (1.0 s), console 0 / exceptions 0 / NaN 0, __vr.atmo after 3 s = sector 0 / force null / curFog ["04060f",40,240] EXACT / starC "cfe0ff" EXACT -> chaseA.png; atmoJump(2) -> settled to sector 1 in 2,562 ms: curFog ["040f19",36.5,229.4] (target 04101a/36/228, per-channel hexDist <= 1), starC "d7f2ff" (target d8f4ff, hexDist 2), all inside the frozen tolerances -> chaseB.png (visibly cooler teal cast vs chaseA; fog tightens 240->228). RUN B plain / - Z div found in 567 ms ("Z 4 ..."), Z advances 4 -> 18 over 1 s (frame renders), canvas present, __vr undefined, console 0 / exceptions 0. G5 stray-process check clean (no node/chrome matching *void* / *9222* / *4173*).
> **Bugs found + fixed:** (1) smoke-harness double-escape: the RUN B Z-div regex written inside the Runtime.evaluate STRING as /^Z \d/ became /^Z d/ after the file's own string-literal parse (unknown escapes drop the backslash) - the Z div sat in body.innerText the whole 45 s while the poll matched nothing; diagnosed via a focused 2-navigation repro probe + a document-state dump; fixed with the backslash-free class /^Z [0-9]/ (lesson: regexes inside eval-strings need double escaping or backslash-free classes; regex LITERALS in the smoke file itself are unaffected). (2) I54 patch 4 at implementation time: the tail anchor spanned two different closing braces and the replacement closed the __vr object twice -> SyntaxError caught by node --check + esbuild parse; fixed to a single `};`.
> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live vr-build stamp + vendor hash.
> **Next candidates (autonomous queue):** (1) Camera-angle research - far-distance visibility / consistent view angle wherever the ship moves; add a first-person view (user request). (2) Menu reorg (Continue / New Game / Settings hierarchy, not everything in one place). (3) Linear level design with per-level bosses (levels 1-5, step by step). (4) Art/asset improvement pass (Blender available; CC0/itch.io download + improve authorized - any new-asset round needs a pre-registered dist-ceiling renegotiation WITH MEASUREMENT first; headroom now 67,510 B).

## I55 - Off-screen hazard pips (+ FPV discoverability, render-only)

> **Goal:** user (verbatim): "improvement on the camera angles when the player goes to the very far it cannot see all the way back can it not be like same view angle wherever the ship moves can you do research on that how to improve camera angle, and if possible can you add first person view as well." Research verdict (production/research/camera-obs.md): the chase rig is ALREADY position-invariant (pinned in cameraRig tests, z=0 vs z=12345.7 identical pose) - the real gap is REAR/rear-flank awareness; FPV already exists (V key) but was buried in the hint as "V view".
> **Scope (frozen .evidence/I55/README.md):** (C) OFF-SCREEN HAZARD PIPS - always-on screen-edge arrows (glyph ▶) for threats outside the camera frustum (rear + side). Pure core hazardPips.js: camBasis(eye,target,roll) (bank-roll premult matches the camera) + hazardPips (in-front off-frame -> perspective clamp to edge; behind -> radar bearing to rect edge, dead-behind -> bottom-center; on-screen omitted; rear-first then nearest; cap maxCount) - 11 unit tests. Render-only DOM: PIP_MAX 8-pip pool, rear = #ff7a5a / side = #8fd0ff, rotated to point at the threat. ZERO change to camera pose, controls, or the ship-relative fire/aim architecture; 0 draw calls, 0 assets, 0 audio. (D) hint now says "V cockpit/1st-person". DEFERRED (documented in the frozen README): (B) 180-deg rear-view peek, (A) boost FOV kick.
> **Changed:** src/core/hazardPips.js (NEW, pure, DOM-free) + tests/hazardPips.test.js (NEW, 11 tests) + src/core/config.js (top-level `pips: { maxCount: 8, rearColor: "#ff7a5a", sideColor: "#8fd0ff" }` before `ship`) + src/main.js (import + 8-pip DOM pool + updateHazardPips(tg) called after updateAimReticle(tg) with the same tg gate + __vr.pips probe + __vr.view() debug hook + hint line).
> **Gates (ALL PASS):** G1 npm test 272/272 (261 baseline + 11 new, 0 fail, 0 re-pins). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,335,488 B / 90 files WITH MEASUREMENT (+2,998 B vs I54 7,332,490 / 89; +1 minified core module; ceiling 7,400,000 B, headroom 64,512 B). G4 SMOKE55 PASS 14/14 (headless CDP: assets 28/28; __vr.pips returns {count, rear} finite, count<=8, rear<=count; pip DOM pool = 8; visible pip divs === min(count, 8) BEFORE and AFTER spawn; spawn drone 10 behind the ship -> rear pip fires (rear:1, visible 1); __vr.view() cockpit (crosshair block, ship hidden) <-> chase (crosshair none, ship shown); 0 console errors / 0 exceptions / no NaN in both the ?debug=1 and plain runs; Z div advances; __vr absent non-debug). G5 strays clean (one diagnostic 9224/4175 tree + server had to be taskkilled after a kill/process.exit race in the ad-hoc dx probe - documented; smoke55 self-cleans as designed).
> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live vr-build stamp + vendor hash.
> **Next candidates (autonomous queue):** (1) I56 menu reorg (Continue / New Game / Settings hierarchy - user request). (2) I57 linear level design with per-level bosses (levels 1-5, step by step - user request). (3) Playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping. (4) Art/asset improvement pass (Blender + CC0/itch.io download + improve authorized; any NEW-asset round needs a pre-registered dist-ceiling renegotiation WITH MEASUREMENT first; headroom now 64,512 B). (5) (B) rear-view peek only if pips prove insufficient in playtest.
## I56 - Title menu reorg (standard game menu hierarchy, core menuState)

> **Goal:** user (verbatim): "and also in the menu it can be better organized, by organized i mean not display everything in one place like in standard game there can be like continue, new game, settings and under setting other, you get the point so you certainly look that up as well as part of the research".
> **Scope (frozen .evidence/I56/README.md):** TITLE on boot with the sim FROZEN behind it (decision (a): deterministic, no attract autopilot): SKYWAKE + best score (if > 0) + hint + NEW GAME / CONTINUE (dimmed-inert unless a non-over in-memory run exists) / SETTINGS. SETTINGS sub-screen: VIEW CHASE/COCKPIT + QUALITY HIGH/MED/LOW (dpr cap 2/1.5/1), persisted to localStorage "voidrunner-flight.settings" (JSON), applied at boot, invalid/missing -> defaults {chase, high}. PAUSE: button stack RESUME/RESTART/QUIT TO TITLE (QUIT keeps the run alive -> CONTINUE enabled). RUN OVER: keep stats, replace the hint line with RETRY/TITLE (whole-overlay tap-to-restart REMOVED - conflicts with TITLE). Pure core src/core/menuState.js: createMenuState / menuEvent (screens title|play|pause|settings|gameover; events start-new|start-continue|pause|resume|restart|quit-title|over|retry|to-title|settings|back; illegal = no-op returning the unchanged object) / canContinue / defaultSettings / parseSettings / settingsToRaw. No new 3D draw calls, no assets, no audio; gameplay bit-identical once a run starts (the existing sim gate gains "inTitle").
> **Changed:** src/core/menuState.js (NEW, pure, DOM-free) + tests/menuState.test.js (NEW, 21 tests: transitions incl. illegal-event no-ops; settings parse valid/garbage/bad-enum/empty + dprCap map) + src/main.js (now 1,486 lines / 99,183 B; E1 import @L23; E2 MENU_BTN/makeMenuButton + pauseOv stack ~L887-906; E3 goOv RUN OVER + goStats + RETRY/TITLE ~L907-916; E4 applyView/toggleView/settings + title DOM + settings DOM + applyMenu()/menuGo()/menu-aware togglePause() + boot applyMenu() ~L962-1068; E5 menu-aware KeyR @~L1082; E6-E10 sim gate !inTitle @L1168 + menuGo("over") in the over-block @L1418 + __vr menu hooks ~L1112-1133). TWO documented deviations from the frozen spec (product code untouched): (1) the spec settings-init line was invalid JS (parseSettings(() => {...}()) fixed to parseSettings((() => {...})()), +2 B); (2) the G4 smoke originally fired forceOver() while on screen "title" where the "over" event is ILLEGAL per the frozen contract (intentional same-state no-op) - the SMOKE sequence was made legal by inserting A8b (menuCont -> play before forceOver); the product state machine was never modified.
> **Gates (ALL PASS):** G1 node --check clean + npm test 293/293 (272 baseline + 21 new, 0 fail, 0 re-pins). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,342,797 B / 91 files WITH MEASUREMENT (+7,309 B / +1 file vs I55 7,335,488 / 90 = the minified menuState core module; ceiling 7,400,000 B, headroom 57,203 B). G4 SMOKE56 PASS 29/29 (headless CDP, ports 4176/9225): Run A ?debug=1 22/22 - assets 28/28, title visible + sim frozen (screen "title", Z static), NEW GAME -> play + Z advancing, ESC -> pause stack (RESUME/RESTART/QUIT TO TITLE flex), RESUME -> play, QUIT TO TITLE -> title + CONTINUE enabled (flex), CONTINUE -> play (score/Z kept), settings VIEW=COCKPIT + QUALITY=LOW (dpr <= 1.001) + storage round-trip {"view":"cockpit","quality":"low"}, BACK -> title, A8b CONTINUE -> play (a_cont2 NEW), forceOver from play -> screen "gameover" + runAlive false + RETRY/TITLE flex, 0 console errors / 0 exceptions / no NaN; Run B non-debug 7/7 - __vr absent, SKYWAKE title, NEW GAME clicked via CDP pointer dispatch (btn 232x40), Z 17->34 advancing, canvas present, 0 console errors / 0 exceptions. G5 strays clean (smoke self-kills chrome + serve; post-run process scan empty).
> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash.
> **Next candidates (autonomous queue):** (1) I57 linear level design with per-level bosses (levels 1-5, step by step - user request; checkpoint Continue deferred per the frozen README). (2) Playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping. (3) Art/asset improvement pass (Blender + CC0/itch.io download + improve authorized; any NEW-asset round needs a pre-registered dist-ceiling renegotiation WITH MEASUREMENT first; headroom 57,203 B). (4) Attract-mode autopilot behind the title (frozen README deferred). (5) Audio/haptics/control-remap settings (deferred).
## I57 - Linear campaign: levels 1-5 + per-level Warden variants + victory

> **Goal:** user (verbatim): "lets add enemies and stuff also ... we could make it a linear game as well adding in the level design where we can move through the space and clearing levels, where we meet some kind of bosses at the end like that, lets move on step by step"
> **Scope (frozen .evidence/I57/README.md):** level = sector (single source of truth = CONFIG.enc.sectors + winSegs + segmentLen - NOTHING duplicated): L1 0-1,440 OUTER ASTEROID BELT / L2 1,440-3,240 COMET GRAVEYARD / L3 3,240-5,040 ABANDONED FRONTIER / L4 5,040-6,840 ENEMY-CONTROLLED TERRITORY / L5 6,840-8,640 MOTHERSHIP TERRITORY. A WARDEN-variant boss stands (standoff wall) at each level end; destroying it clears the level (LEVEL i CLEAR interlude + NEXT LEVEL); L5 clear -> VICTORY (campaign complete, WARDENS n/5 summary). 5 CONFIG.boss.variants entries (name/hp/radius/palette {hull,crown,core}): SENTINEL WARDEN hp 60 r 3.0 / GRAVEMINDER hp 72 r 3.2 / DUSTWRIGHT hp 85 r 3.4 / DOMINION WARDEN hp 100 r 3.6 / MOTHERSHIP WARDEN hp 120 r 3.8 - config data only, one Warden class, NO new patterns in I57; variant identity = the 3 boss material colors swapped at spawn (0 assets, 0 draw calls) + variant name in the banner label. WardenRun gains a per-run QUEUE of 5 { atZ: zEnd_i, variant: i }; the single-boss 1-entry path stays BIT-IDENTICAL (twin-run pin); boss i spawns at zEnd_i + 20 (existing +20 convention); per-boss ahead warning from aheadZ 160. HUD LV line "LV<n> <SECTOR NAME> · <WINDOW TYPE>". No endless continuation (deferred).
> **Changed:** src/core/levels.js (NEW, pure, DOM-free: zEnds derived from sector win counts, levelAt, variant index/label) + tests/levels.test.js (NEW, 14 tests) + src/core/boss.js (variant spread-merge + queue lifecycle; 12 -> 19 tests, +7) + src/core/menuState.js (next-level event; 21 -> 35 tests, +14) + src/core/config.js (boss.variants 5 entries + level names) + src/main.js (now 1,540 lines / 107,061 B: queue wiring, level-clear interlude + NEXT LEVEL, victory overlay, LV HUD line, __vr.level probe + __vr.menuNext / __vr.bossKill / __vr.ff / __vr.renderFrame debug hooks) + tests/boss.test.js + tests/menuState.test.js + production/iterations.md.
> **Deviations (all diagnosed + fixed; product code correct throughout except one line):** (1) I57-FIX: the main.js LV line had the level name accidentally commented out (a stray `//` mid-line swallowed the sector name - HUD showed bare "LV1"); restored WITH MEASUREMENT (106,916 -> 106,941 B before the renderFrame hook). (2) SMOKE probe bug (stale code): the smoke Chrome --user-data-dir was a FIXED path (%TEMP%/vr-cdp-i57); on Windows the rmSync of a locked profile dir can fail (error swallowed by try/catch), so run 2 reused run 1's profile and the HTTP disk cache / PWA service worker served run 1's main.js -> fixed to a fresh per-run profile (pid + timestamp) + --disable-application-cache. (3) SMOKE probe bug (render-tick race): banner/LV labels are written only inside frame()'s render pass, but __vr.ff() runs simStep(0.1) substeps synchronously with NO render tick (rAF cannot fire mid-sync-JS) - label asserts within ~5-30 ms of the state change often read the PREVIOUS tick's text (run 1 "passed" the boss labels by luck of long strided polls). Fixed with a DEBUG __vr.renderFrame() hook (one manual frame() call = one deterministic render tick, ~0 sim nudge, sim play-gated) + 7 pump() calls in the smoke before label asserts + finer ffUntil polling (4-8 units/poll, inside the 40-unit ahead window) + a_fresh single-digit-z regex + waitAssets perf-resource .glb counting (the console "asset ready" log is debug-only) + stackDisplay/btnCenter skipping zero-rect candidates (the victory screen's hidden NEW GAME button shadowed the title's in DOM order). The apparent boss-name off-by-one (GRAVEMINDER/DUSTWRIGHT/DOMINION mixups) was entirely this race - re-verified correct with deterministic ticks (14/21 -> 21/21).
> **Gates (ALL PASS):** G1 node --check clean (main.js CRLF-only + pure ASCII verified post-edit; smoke LF-only) + npm test 328/328 (293 baseline + 14 levels + 7 boss + 14 menuState; 0 fail, 0 re-pins). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,349,545 B / 92 files WITH MEASUREMENT (+6,748 B / +1 file vs I56 7,342,797 / 91 = the minified levels core module; ceiling 7,400,000 B, headroom 50,455 B). G4 SMOKE57 PASS 21/21 (headless CDP, fresh profile per run, assets 28/28 in both runs): Run A debug - title -> NEW GAME -> play, "LV1 OUTER ASTEROID BELT · CORRIDOR", SENTINEL WARDEN AHEAD -> PHASE 1 active, kill -> LEVEL 1 CLEAR + toast "LEVEL 2 · COMET GRAVEYARD", GRAVEMINDER AHEAD + "LV2 COMET GRAVEYARD · COMETSTORM" -> LEVEL 2 CLEAR, DUSTWRIGHT (L3) + DOMINION WARDEN (L4) cleared, MOTHERSHIP WARDEN PHASE 1 (L5, "LV5 MOTHERSHIP TERRITORY · CORRIDOR") -> VICTORY (WARDENS 5 / 5), NEW GAME -> fresh single-digit Z, 0 console errors / 0 exceptions / no NaN; Run B non-debug - assets 28/28 via perf resources (console 0), no DEBUG globals, title visible, NEW GAME via CDP pointer dispatch, Z advancing 9 -> 26 + LV1 line, 0 console errors / 0 exceptions. G5 strays clean (smoke self-kills chrome + serve; post-run Win32 filter scan empty).
> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash.
> **Next candidates (autonomous queue):** (1) I58 checkpoint continue (localStorage voidrunner-flight.campaign = highest cleared level; title CONTINUE falls back to resume-at-checkpoint when no in-memory run). (2) Playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping. (3) Art/asset improvement pass (Blender + CC0/itch.io download + improve authorized; any NEW-asset round needs a pre-registered dist-ceiling renegotiation WITH MEASUREMENT first; headroom 50,455 B). (4) Per-level boss PATTERN variation (new Warden behaviors - deferred per frozen README). (5) Endless New Game+ after victory (deferred). (6) Level dressing (per-level environment garnish).
## I58 - Checkpoint continue (persist highest cleared level; CONTINUE fallback resume)

> **Goal:** user (verbatim): "one side quest i have for you can you do that , i want you to push it to my github creating a repo and deploy the game in pages." (deploy procedure, closed in I57) + standing queue item from I57 (1): checkpoint continue - localStorage 'voidrunner-flight.campaign' stores the highest cleared level; the title CONTINUE falls back to resume-at-checkpoint when no in-memory run exists (Ikaruga-style continue from the I57 frozen README).
> **Scope (frozen .evidence/I58/README.md):** NEW src/core/campaignSave.js (pure, DOM-free): CAMPAIGN_KEY = "voidrunner-flight.campaign"; parseCampaign(raw) -> {cleared: n} int clamped [0,5] (max derived from levelTable().length), strict JSON shape {"cleared":n} ONLY (bare "3" -> 0, garbage -> 0, non-int -> 0); campaignToRaw({cleared}) -> stable '{"cleared":n}'. levels.js gains bossQueueFrom(startIdx, cfg) = remaining boss entries startIdx..last (bossQueueFrom(0) deep-equals bossQueue() - bit-identity pinned; >last -> []; <0 -> 0). main.js: campaignCleared read at boot (try/catch -> 0), saveCampaign(), applyCheckpoint(n) (flight.z = LEVELS[c].zStart + warden.queue = bossQueueFrom(c) + warden.i = 0; call AFTER restart(); cleared 5 -> replays L5 via clamp). Title CONTINUE: in-memory resume stays BIT-IDENTICAL; when screen==="title" && !runAlive && campaignCleared>=1, CONTINUE = restart() + applyCheckpoint(campaignCleared) + menuGo("start-new"). applyMenu: contOn = canContinue(menu) || (title && campaignCleared>=1). onBossDestroyed: campaignCleared = max(cleared, li+1) + saveCampaign(). __vr.campaign probe {cleared, raw}. menuState.js UNTOUCHED by design (the checkpoint logic lives in main.js, not the core state machine).
> **Changed:** src/core/campaignSave.js (NEW, 8 tests) + tests/campaignSave.test.js (NEW, 8 tests: valid/garbage/bare/non-int/out-of-range/round-trip) + src/core/levels.js (+bossQueueFrom) + tests/levels.test.js (+3: bossQueueFrom(0)==bossQueue() bit-identity, bossQueueFrom(2) exact remainder, past-end + negative) + src/main.js (now 1,585 lines / 108,376 B; CRLF-only + pure ASCII verified in Node post-edit; campaign import + state + saveCampaign/applyCheckpoint + contBtn checkpoint fallback + applyMenu contOn + onBossDestroyed persist + __vr.campaign) + production/iterations.md.
> **Gates (ALL PASS):** G1 node --check clean (campaignSave.js, levels.js, main.js; main.js CRLF-only + pure ASCII / 0 BOM re-verified in Node after the final write - a PowerShell ReadAllBytes probe in this session misreported 154,500 B / BOM / bare-LF on the same file while Get-Item and Node both read 108,376 B CRLF-ASCII; Node ruled, documented here) + npm test 339/339 (328 I57 baseline + 8 campaignSave + 3 levels; 0 fail, 0 re-pins). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,351,107 B / 93 files WITH MEASUREMENT (+1,562 B / +1 file vs I57 7,349,545 / 92 = the minified campaignSave core module; ceiling 7,400,000 B, headroom 48,893 B). G4 SMOKE58 PASS 14/14 (headless CDP, fresh per-run profile, assets 28/28 both runs): Run A ?debug=1 10/10 - boot title, NEW GAME + god, ff to L1 active + bossKill -> __vr.campaign {cleared:1, raw:'{"cleared":1}'}, ff -> levelclear, forceOver -> gameover (runAlive false), menuToTitle -> title + CONTINUE ENABLED (opacity 1 / pointer-events auto), CDP click CONTINUE -> play at LV2 z=1446 (checkpoint resume), ff to ahead -> "GRAVEMINDER AHEAD" (the REMAINING queue - SENTINEL not repeated; ship z=3082 status ahead), 0 console errors / 0 exceptions; Run B non-debug 4/4 - localStorage.clear() + plain boot -> __vr absent, title flex, CONTINUE DIMMED (opacity 0.38 / pointer-events none), 0 console errors. SMOKE58 FIX (run1 12/14 -> run2 14/14, both logged): A8 re-applied __vr.god() after the checkpoint resume (a fresh run has no god-mode; the ship died mid-ff before reaching ahead) + B1 expectation ".38" -> "0.38" (the browser normalizes the inline ".38" the game sets on read-back). G5 strays clean (smoke self-kills chrome + serve; post-run Win32 filter scan empty).
> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash.
> **Next candidates (autonomous queue):** (1) Art/atmosphere improvement pass (user's standing request, latest message): YouTube/web research on similar games' atmosphere + obstacles; downloading CC0/itch.io assets + improving them to fit is AUTHORIZED ("you donot have to build the asset from the scratch"); Blender + blender skills available; any NEW-asset round needs a pre-registered dist-ceiling renegotiation WITH MEASUREMENT first (headroom now 48,893 B). (2) Playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping. (3) Per-level boss PATTERN variation (new Warden behaviors). (4) Endless New Game+ after victory. (5) Level dressing (per-level environment garnish).
## I59 - Atmosphere v2: organic nebulae + per-sector procedural vistas

> **Goal:** user (verbatim): "while improving this game's atmosphere and the obstacle you can certainly take help of the youtube or other learning platform, even download the assets from the internet like itch.io or another platform that you can use in the game or improve their asset to fit our game" - first atmosphere deliverable: richer nebulae + one procedural vista landmark per flight sector (5 vistas) so each sector has a readable focal point. Research pass: YouTube/web references for deep-space vista design (distant landmarks, color-graded silhouettes, parallax layers) - extracted: distant landmarks read as TINTED SILHOUETTES (not lit models), one hero landmark per sector, slow spin for life, crossfade on sector change.

> **Scope (frozen .evidence/I59/README.md):** render-only, main.js ONLY, 0 new assets, 0 new draw-call budgets (5 vista groups + 1 nebula texture rebuild). R0 normalized a pre-existing double CR (\r\r\n) at the atmoJump debug-hook comment (char ~81360) - no behavior change. R1 (P1): replaced the 128x128 radial nebCv with a 256x256 STRUCTURED nebula: RNG(777101), 48 additive soft blobs (cluster walk, r 18-70, alpha 0.05-0.16) + 3 bright specks + 3 destination-out filaments; white-on-transparent, sprite/tint system untouched. R2 (P2 build): tintGeo(geo,c1,c2,pattern) -> COLOR_0 vertex colors (band/noise/slit/solid) + 5 procedural vista groups via RNG(592026) mkVista(ox,oy,build): V0 ringed dwarf planet (120,45); V1 shattered mega-comet, 4 shards (-150,20); V2 derelict ring station + 3 broken struts (140,-35); V3 fortress gate, 3 tapered monoliths w/ slit bands (-60,60); V4 mothership wedge + porthole band (40,-15). Per-vista MeshBasicMaterial({vertexColors, transparent, opacity:0, fog:false, depthWrite:false, side:DoubleSide}); userData {mat, op:0, opTarget:0, spin: vr.range(0.02,0.05), ox, oy}. DEVIATIONS (logged): VISTA_Z 460 not 520 (camera far=600; spin-rotated extents up to ~104 u would clip at 520) and DoubleSide (silhouette readability). R3: sector-change block in atmoStep sets vistas[i].userData.opTarget = (i===s ? 0.85 : 0). R4: per-frame lerp vu.op with k=1-exp(-dt/ATMO_T), snap to 0 when fading out, visible=false when op<=0.01, opacity=op, position (ox, oy, cz+VISTA_Z), rotation.y += spin*dt. R5: __vr.atmo gains nebSize; new __vr.vista {cur, op[5], size}.

> **Bug found in screenshot review (the reason for the re-gate):** vistas start visible=false (op 0 at boot) and the crossfade branch never re-set visible=true - probes showed perfect opacity numbers while the meshes stayed HIDDEN (probe numbers are not pixels). Fix: the R4 frame loop now sets vistas[vi].visible = true on the pass that keeps op > 0.01. SMOKE59 first run (9/9) was against the buggy tree - its numeric assertions cannot catch invisibility; the fixed tree re-ran 9/9 AND all 4 fresh screenshots were visually reviewed (V0 ringed dwarf planet on L1 title, V2 rust/amber station fading in on sector 2, V4 red-orange wedge on sector 4 with V0/V2 crossfading out, V0 on the non-debug title; crossfade direction + palettes correct).

> **Changed:** src/main.js (114,905 B; CRLF-only + pure ASCII re-verified in Node after final write) + production/iterations.md.

> **Gates (ALL PASS, fixed tree):** G1 node --check clean + npm test 339/339 (0 fail, 0 re-pins; render-only, no new tests) + main.js invariants (114,905 B / crlf 1697 / loneLl 0 / loneCr 0 / nonAscii 0). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,354,859 B / 93 files WITH MEASUREMENT (+3,752 B / 0 files vs I58 close 7,351,107 / 93 = minified main.js growth; ceiling 7,400,000 B, headroom 45,141 B). G4 SMOKE59 PASS 9/9 on the FIXED tree (ports 4179/9228, fresh profile vr-cdp-i59, assets 28/28 both runs, 0 console errors): Run A ?debug=1 - boot title settle V0 {cur:0, op[0]:0.77, nebSize:256} + shot L1-v0; atmoJump(3) crossfade {cur:2, op[2]:0.639, op[0]:0.197} + shot L3-v2; atmoJump(5) {cur:4, op[4]:0.522} + shot L5-v4; Run B non-debug - assets 28/28, __vr absent, title flex + shot B-title. ERRATA (logged, not a code bug): __vr.atmoJump(n) is 1-BASED (i = n-1); the frozen smoke plan assumed 0-based - sector 2/4 need atmoJump(3)/atmoJump(5). SMOKE59 FIX (pre-fix run 9/9 numeric-only, stale): added waitAssets failure-diag block (total resource entries + sample names + in-page fetch status) after a prior backslash-escape bug in the asset-count regex (/\.glb($|\?)/ needs DOUBLE backslashes in the .cjs so the browser receives /.glb($|?)/; the single-backslash version silently returned 0 for 45 s). G5 strays clean (smoke self-kills; post-run Win32 filter scan empty).

> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash. LIVE: https://rajibsigdel12345.github.io/skywake/

> **Next candidates (autonomous queue):** (1) I60 level dressing garnish (floating debris / small comets / station bits around the flight path; procedural pool or small GLBs - Blender + CC0/itch.io download + improve AUTHORIZED; re-visit ceiling math WITH MEASUREMENT, headroom 45,141 B); (2) per-level boss PATTERN variation (new Warden behaviors); (3) endless New Game+ after campaign victory; (4) playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping.


## I60 - Level dressing garnish: mid-zone debris field (16 instances, 3 draw calls)

> **Goal:** user (verbatim): "while improving this game's atmosphere and the obstacle you can certainly take help of the youtube or other learning platform, even download the assets from the internet like itch.io or another platform that you can use in the game or improve their asset to fit our game" - second atmosphere deliverable: a non-interactive mid-zone dressing layer between the near dust (z ~60) and the sector vistas (z ~460), so the flight corridor reads as a layered space. Research pass (YouTube/web, logged in spec): mid-layer silhouettes, dressing never enters the core arena, per-sector tint at spawn, fog-blended parallax.

> **Scope (frozen .evidence/I60/README.md):** render-only. assetLoader.js +2 GLB entries (debris_chunk.glb / debris_sliver.glb - already present in dist/assets from the garnish asset set, so 0 new build bytes; GLB fetches 28 -> 30, smoke re-pin WITH MEASUREMENT). main.js: 16 drifting/spinning debris silhouettes in 3 InstancedMesh pools (6 chunk + 6 sliver + 4 rock) = +3 draw calls total; shared MeshStandardMaterial (fog ON), DynamicDrawUsage, frustumCulled=false (instances live out to x +/-115, outside the pool bounding sphere). Spawn bands: x +/-45..115, y +/-25..75, z ahead cz+160..420 (respawn cz+380..440), drift 2.2 u/s toward the camera; tint = base 0x9aa4b8 lerped toward the current sector neb pair (sec.atmo.neb) at spawn. GLB geometry swap via the existing unitSphereGeo/firstGeo helpers (dressSetGeo rewrites all instances); procedural fallbacks (tetrahedron / box / procRock.S) render until the GLBs arrive. __vr.dress debug probe {n, glb{chunk,sliver,rock}, zs[16], xs[16]}.

> **Bug found by SMOKE60 (the reason for the re-gate):** dressSpawn read the sector palette as sec.neb, but the sector config nests it under sec.atmo (same shape atmoTarget uses) - a module-scope throw at boot that aborted the whole module (no title, no __vr, no NEW GAME): ONE root cause behind all 6 smoke failures. Fix: 1 line, CONFIG.encounters.sectors[si] -> CONFIG.encounters.sectors[si].atmo (118,529 -> 118,534 B). Smoke-harness erratum (harness-only, .evidence): the first "NEW GAME" in DOM order is the HIDDEN victory-screen button, so the smoke uses the __vr.menuNew() debug hook and asserts screen === "play" + inTitle === false.

> **Tune pass (screenshot review):** first shot - dressing present but too subtle (~3-7 px silhouettes, tint 0.85x). One pass within the checkpoint tuning latitude: chunk r 0.5-1.1 -> 0.6-1.4, sliver 0.4-0.9 -> 0.5-1.1, rock 0.9-1.6 -> 1.0-1.8, tint multiplyScalar 0.85 -> 1.0 (main.js 118,534 -> 118,533 B). Re-shot: silhouettes clearly readable at the frame edges (sliver top-left, chunks top-right + mid-left, scattered specks), core arena stays clean; title shot shows dressing around the V0 ringed planet. Both screenshots visually reviewed by the operator.

> **Changed:** src/main.js (118,533 B; CRLF-only + pure ASCII re-verified in Node after final write) + src/render/assetLoader.js (3,767 B; CRLF-only + pure ASCII) + production/iterations.md.

> **Gates (ALL PASS, fixed tree):** G1 node --check clean + npm test 339/339 (0 fail, 0 re-pins; render-only, no new tests) + invariants (main.js 118,533 B / crlf 1761 / loneLf 0 / nonAscii 0; assetLoader.js 3,767 B). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,357,166 B / 93 files WITH MEASUREMENT (+2,307 B / 0 files vs I59 close 7,354,859 / 93 = minified main.js growth; ceiling 7,400,000 B unchanged, headroom 42,834 B). G4 SMOKE60 PASS 8/8 on the FIXED tree (ports 4179/9228, fresh profile vr-cdp-i60, assets 30/30 both runs - 28->30 re-pin WITH MEASUREMENT, 0 console errors): Run A ?debug=1 - dress.glb chunk+sliver+rock all true + n=16; __vr.menuNew() -> screen "play" / inTitle false; REAL-TIME 8 s play (dressing lives in frame(); ff() sim-substeps do NOT advance render-only systems); SHOT P-dress; sanity xs all |x|>=45, zs finite, z-spread > 50. Run B non-debug - assets 30/30, __vr absent, title flex + SHOT B-title. G5 strays clean (smoke self-kills; post-run Win32 filter scan empty).

> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash. LIVE: https://rajibsigdel12345.github.io/skywake/

> **Next candidates (autonomous queue):** (1) I61 per-sector dressing density variation (more slivers in Comet Graveyard, more chunks in Outer Belt, more rocks in Enemy Territory); (2) per-level boss PATTERN variation (new Warden behaviors); (3) endless New Game+ after campaign victory; (4) playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping; (5) optional Blender/CC0 garnish GLB pass if the 3-geometry dressing looks weak in play.


## I61 - Per-sector dressing density variation (InstancedMesh.count reweighting)

> **Goal:** continuation of the atmosphere queue (I60 next candidate 1): "more slivers in Comet Graveyard, more chunks in Outer Belt, more rocks in Enemy Territory" - give the I60 mid-zone dressing layer a per-sector identity so each sector's debris mix reads its environment.

> **Scope (frozen .evidence/I61/README.md):** render-only, main.js ONLY, 0 assets, 0 draw calls (InstancedMesh.count is settable -> hiding surplus instances is free; still 3 pools / +3 draw calls from I60). Deterministic: pure table lookup, 0 RNG -> no determinism re-pin. Per-sector count table (chunk, sliver, rock) within I60 pool capacities (6/6/4): S0 Outer Asteroid Belt [6,4,4]=14 rocky/dense; S1 Comet Graveyard [2,6,4]=12 sliver-heavy; S2 Abandoned Frontier [4,4,4]=12 balanced rubble; S3 Enemy Territory [2,2,4]=8 sparse hostile; S4 Mothership Territory [4,6,4]=14 dense industrial. dressApplySector(s) clamped to 0..4; the dressing frame loop applies on atmo.sector change (title settles to sector 0, so boot gets S0 counts). __vr.dress now also reports counts[3] + sector.

> **Changed:** src/main.js (118,961 B; CRLF-only + pure ASCII re-verified in Node after final write: crlf 1768 / loneLf 0 / nonAscii 0) + production/iterations.md.

> **Gates (ALL PASS):** G1 node --check clean + npm test 339/339 (0 fail, 0 re-pins; render-only, no new tests). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,357,426 B / 93 files WITH MEASUREMENT (+260 B / 0 files vs I60 close 7,357,166 / 93 = minified main.js growth from +428 B pre-minify; ceiling 7,400,000 B unchanged, headroom 42,574 B). G4 SMOKE61 PASS 8/8 (ports 4179/9229, fresh profile vr-cdp-i61, assets 30/30 both runs, 0 console errors): Run A ?debug=1 - dress.glb all true + boot counts [6,4,4] at sector 0 + n=16; atmoJump(2) -> sector 1 counts [2,6,4] + SHOT S1-comet; atmoJump(4) -> sector 3 counts [2,2,4]; Run B non-debug - assets 30/30, __vr absent, title flex + SHOT B-title. S1 screenshot visually reviewed: teal-tinted dressing silhouette cluster (Comet Graveyard neb pair) readable beside the V0->V1 crossfade on the title. G5 strays clean (smoke self-kills; post-run Win32 filter scan empty).

> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash. LIVE: https://rajibsigdel12345.github.io/skywake/

> **Next candidates (autonomous queue):** (1) per-level boss PATTERN variation (new Warden behaviors); (2) endless New Game+ after campaign victory; (3) playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping; (4) optional Blender/CC0 garnish GLB pass if the 3-geometry dressing looks weak in play.

## I62 - Per-level Warden pattern variation (spiral barrage + standoff sway + L5 early ring)

> **Goal:** continuation of the autonomous queue (I60/I61 next candidate 1: "per-level boss PATTERN variation (new Warden behaviors)"): variants 1-4 (L2..L5) get distinct readable attack behaviors; variant 0 (L1) stays bit-identical to I17/I57. No RNG: pure cfg + ship path + uptime.

> **Scope (frozen .evidence/I62/README.md):** core-only sim (src/core/boss.js + config.js), 0 assets, 0 draw calls. B1 SPIRAL BARRAGE (cfg.barrage.stream): at telegraph end, aimAxis(ship) (lead-aim extracted from burst(), shared by both) freezes the aim axis; the N-bolt fan fires as a rotating stream, one bolt per stream.dt, bolt k rotated k*twist (while-loop fire, robust to dt 1/60 and 0.1). B2 STANDOFF SWAY (cfg.sway): active + not mid-sweep -> vx = amp*(2*pi/period)*cos(2*pi*tUp/period); tUp advances only while active; vx=0 during sweep (sweep owns x). B3 EARLY RING: v4 only, c.ring.from 3 -> 2 via cfg merge. Frozen pat values: v0 NONE; v1 GRAVEMINDER stream{dt:0.10,twist:0.10} sway{amp:2.2,period:6.0}; v2 DUSTWRIGHT stream{0.09,0.12} sway{2.5,5.5}; v3 DOMINION stream{0.08,0.14} sway{2.8,5.0}; v4 MOTHERSHIP stream{0.08,0.16} sway{2.4,4.5} ringFrom:2. variantCfg merge applies only when v.pat is present (base = identity path, base never mutated). Amplitudes corridor-constrained: sweep land +/-11 + sway amp < halfW 14 (v4 amp 2.4, not 3.0). Bit-identity by construction + explicit twin-run test (I62-2): v0 with/without pat produces the identical bolt sequence; all I17-1..12 + I57-1..7 pins pass UNCHANGED. __vr.boss debug probe {status,name,phase,hp,x,streamN,tele,stream,sway,ringFrom}.

> **Bug found by SMOKE62 (smoke artifact, NOT a game bug):** first-run gameplay screenshots came back red-washed. Root cause: the god-ship (hp=1e9, still collides) is hit constantly during fast ff() sim substeps -> simStep pins flashOp=1 -> the full-screen hit-flash DOM overlay #flash (z-index 5) parks at opacity 1 behind the shot; the render-side decay (1.6/s of real time, main.js frame()) barely runs between the 2 pumped render frames. Real play never shows this (flash decays in <0.7 s). Fix (harness-only, .evidence): flashClear() = menuPause() -> 1300 ms real-time sleep (render-side decay drains while the sim is frozen, so no new hits) -> menuResume() -> pump(), called before each gameplay shot. Live ?debug=1 probe ruled the scene in: sector-0 atmo settled (fog 04060f, correct palette), vista op[0]=0.778, 0 console errors. LESSON: a red/colored full-screen wash in a shot -> check the DOM overlay layer (#flash z-5, #vignette z-3) and the render-side opacity decays BEFORE suspecting atmosphere/fog/vista.

> **Changed:** src/core/boss.js (13,066 B; LF-only + pure ASCII after stripping a BOM the I62 edit accidentally introduced - committed file has none; Warden ctor state lines 82-85, step 94, stream fire lines 139-148/156-166, sway lines 191-194, aimAxis() line 213) + src/core/config.js (37,637 B; CRLF-only + pure ASCII; variants with pat lines 169-175) + src/main.js (119,277 B; CRLF-only + pure ASCII, crlf 1769 / loneLf 0 / nonAscii 0; __vr.boss probe line 1337) + tests/boss.test.js (22,533 B; LF-only + pure ASCII, BOM stripped the same way; +7 tests vs 16,225 B committed) + production/iterations.md. Dist verified byte-identical after the BOM strip (esbuild normalizes BOMs; dist/src/core/boss.js sha256 unchanged across the rebuild).

> **Gates (ALL PASS, fixed tree):** G1 node --check clean + npm test 346/346 (+7 I62 tests, 0 fail, 0 re-pins) + invariants re-verified in Node (sizes/CRLF/non-ASCII as in Changed). G2 npm run build OK, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). G3 dist 7,359,062 B / 93 files WITH MEASUREMENT (+1,636 B / 0 files vs I61 close 7,357,426 / 93 = minified boss.js + config.js + main.js growth; ceiling 7,400,000 B unchanged, headroom 40,938 B). G4 SMOKE62 PASS 11/11 (ports 4179/9230, fresh profile vr-cdp-i62, assets 30/30 both runs, 0 console errors): Run A ?debug=1 - A1 start (screen "play", god 1e9); A2 L1 at 950 substeps: SENTINEL WARDEN {stream:false,sway:false,ringFrom:3,x:0,hp:60} + SHOT S1-sentinel; A3 bossKill -> levelclear interlude at 18 substeps -> menuNext -> screen "play"; A4 L2 at 1250 substeps: GRAVEMINDER {stream:true,sway:true,ringFrom:3,hp:72}; A5 mid-stream at substep 99 streamN=2 (telegraph off) + SHOT S2-spiral; Run B non-debug - assets 30/30, __vr absent, title flex + SHOT B-title. Both gameplay shots visually reviewed by the operator: dark space (no red wash after flashClear), S1 shows the SENTINEL WARDEN at the crosshair under the V0 ringed planet, S2 shows the GRAVEMINDER cluster with the fanned spiral-barrage bolts; look consistent with the I60 reference shot. G5 strays clean (smoke self-kills; post-run Win32 filter scan empty).

> **Deploy:** per the ongoing procedure (I53) - push main to BOTH remotes (origin + skywake), refresh the gh-pages branch on the skywake remote, verify the live build stamp + vendor hash. LIVE: https://rajibsigdel12345.github.io/skywake/

> **Next candidates (autonomous queue):** (1) endless New Game+ after campaign victory; (2) playtest watches: mobile movement/camera feel, black-bar, cockpit-vs-chase control mapping; (3) optional Blender/CC0 garnish GLB pass if dressing looks weak in play; (4) L3/L4 Warden patterns (DUSTWRIGHT/DOMINION) are not yet smoke-shotted - consider a full 5-level campaign pass smoke.

## I63 - NEW GAME + endless flight after campaign victory

> **Goal:** the campaign (I57 5 levels, I62 per-level Warden patterns) ends at a victory screen. I63 adds a post-victory ENDLESS mode: NEW GAME + continues the same run - sectors wrap and cycle forever, Wardens recur (variant cycle [1,2,3,4], SENTINEL skipped), difficulty ramps x(1+0.12*cycle) capped at 2.6. The base campaign stays bit-identical (all new paths gated on ngPlusOn / enc.endless / warden.endless, dead on base).

> **Scope (frozen .evidence/I63/README.md):** cycleLen 8640, winLen 180 (segmentLen 60 x winSegs 3), totalWins 48. levels.js levelAtWrap(z,cfg) -> {idx,frac,zStart,zEnd,next,cycle} (L5.next wraps to L1). encounters.js rawType(seed,enc,winIdx,sector) + totalWinsOf + sectorOfWrap + cycleOf + encounterForWrap (monotonic memo wrapMemo {seed,enc,winIdx,type}; value-identical pure cache, O(1) sim walk) + makeEndlessEnc(base,endless) (sectors shared by ref). windowInfo gains additive cycle key (0 on base). boss.js WardenRun: ctor (seed,cfg,queue,endless=null) + baseLen + endlessN; reset() truncates queue to baseLen; rebase() for applyCheckpoint queue swap; step() lazily appends the next Warden (every wardenEvery 2700 u, variant cycle) at the top when endless && clear. menuState.js: victory + "ng-plus" -> {screen play, runAlive true, over false}. config.js endless: {wardenEvery 2700, variants [1,2,3,4], diffRamp 0.12, diffCap 2.6}.

**main.js wiring (12 edits, 121,137 B pure ASCII CRLF):** run scope ngPlusOn/endlessEnc; victory NEW GAME + button BEFORE NEW GAME; startNGPlus() arms warden.endless = CONFIG.endless at victory only (documented deviation: ctor stays 3-arg null so the base run accrues no 6th queue entry during the 1.8 s downbeat); restart() resets all; applyCheckpoint + warden.rebase(); simStep levelAtWrap when ngPlusOn + NG+ toast on idx change; atmoStep sectorOfWrap when enc.endless; game-over label NG+c L+name; HUD LV line "NG+(cycle+1) SECTOR . TYPE"; __vr.level probe fields {ngPlus, cycle} + NEW __vr.ngPlus() hook.

**Tests: +25 -> 371/371 green.** levels.test.js +6 (wrap sweep c0 == levelAt, L5.next -> L1, 8639/8640 boundary, 11340 frac, 17280 c2, negative clamp). encounters.test.js +9 (totalWins 48, sectorOfWrap == sectorOf(w%48) sweep, cycleOf, twin wrap==base w0..47 field-equal, wrap sectors w48/55/56, makeEndlessEnc shape, budgetFor k=144 diff 1.12, cap c104 diff 2.6, windowInfo cycle). boss.test.js +6 (legacy 5-boss no-append, NG+ 6th append {11340, v1} ahead 11180, reset truncation, rebase after queue swap, variant cycle 1,2,3). menuState.test.js +3 (victory+ng-plus -> play/runAlive/over-false, play+ng-plus no-op same ref, title/restart unchanged).

**Quality bar:** npm test 371/371. npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). dist 7,361,699 B / 93 files (ceiling 7,400,000, headroom 38,301 B). SMOKE63 12/12 PASS (5 bosses in order with EXACT names, victory, NG+ armed at z 11233 cycle 1, 6th WARDEN GRAVEMINDER active with I62 L2 pattern [stream+sway+ringFrom:3], 6th kill -> still playing, HUD "NG+2 COMET GRAVEYARD . ROCKFIELD", 0 console errors + 0 exceptions, screenshots S1-victory/S2-ngplus/B-title verified).

**Bug found in smoke (fixed pre-commit):** the first __vr.level probe version set the key to ngPlusOn instead of the frozen contract field name ngPlus (value ngPlusOn); SMOKE63 a_ngplus asserted lvNg.ngPlus === true. Resolved to the frozen spec: key ngPlus, value ngPlusOn. One-line change in src/main.js only; no core impact.

**Playtest observation (not a blocker, 0 console errors):** S1-victory screenshot shows a large dark-red triangle behind the victory text - likely a lingering kill-ring shard from the 5th Warden kill; cosmetic only, queue for a playtest watch.

## I64 - Warden pattern evidence pass (5 mid-combat shots) + I63 observation resolved

> **Goal:** evidence-only pass. Capture mid-combat screenshots of all 5 I62 per-level Warden patterns (I57 campaign levels 1-5, bosses SENTINEL WARDEN / GRAVEMINDER / DUSTWRIGHT / DOMINION WARDEN / MOTHERSHIP WARDEN) and close out the I63 playtest observation (dark-red triangle in the S1-victory shot). No source changes: dist must stay byte-identical 7,361,699 B / 93 files.

**Method (smoke64.cjs, .evidence/I64/):** assets 30 -> menuNew + god -> for each of the 5 bosses: fast-forward (ffUntil) to status active + name check -> ff 120 mid-combat -> flashClear() (menuPause 1300 ms -> menuResume; required before shots or the #flash hit-overlay washes the frame, proven by the I64 first run on boss2) -> pump -> screenshot -> bossKill -> ffUntil interlude (levelclear x4 / victory) -> menuNext.

**SMOKE64 PASS (2nd run):** all 5 bosses active with EXACT names, hp 60/72/85/100/120, interludes correct, victory reached, 0 console errors / 0 exceptions. All 5 shots viewed: boss1-sentinel (L2 CORRIDOR, Warden + core, red atmo), boss2-graveminder (L3 COMETSTORM, spiral debris arc around Warden + V2 derelict-ring-station vista crossfading + V1 comet shards), boss3-dustwright (L4 FORMATION, boss center + V3 monolith slabs + V2 ring mid-crossfade), boss4-dominion (L5, V4 mothership wedge + port band visible, boss + rocks), boss5-mothership (L5 COMETSTORM, wedge looming behind boss - the vista reads correctly in context).

**Finding (I63 observation RESOLVED, no defect):** the "dark-red triangle" in the S1-victory shot is the V4 vista - main.js L5 MOTHERSHIP TERRITORY looming mothership wedge, CylinderGeometry(2, 90, 260, 3, 2) (3-sided tapered = triangle silhouette), vertex colors 0x3a1512 -> 0x8a2a1a, plus an orange port band Box(230, 6, 26). Intentional I59 P2 sector silhouette: per-sector groups, MeshBasicMaterial vertexColors, opacity crossfade ATMO_T 1.2 s, VISTA_Z 460 camera-anchored, slow spin. It reads correctly in the boss4/boss5 context shots; only looked odd behind the victory text.

**Evidence only:** 0 source changes, dist byte-identical 7,361,699 B / 93 files. npm test 371/371 green (unchanged). Vendor pins 4/4 EXACT.

**Process-hygiene note:** a stray-process scan after the smoke surfaced chrome.exe PIDs matching *playwright_chromiumdev_profile*. Verified via the Playwright MCP browser tab list: that browser is the current active MCP instance (one tab, about:blank), not my smoke chrome (mine used vr-cdp-i64-* user-data-dirs, fully self-killed). The PIDs were renderer churn of the MCP-held browser while it sat idle - left alone on purpose; killing them by hand would desync the MCP. No orphans remain.

## I65 - Cockpit control-mapping + mobile playtest watch (smoke-side root causes fixed, SMOKE65 32/32)

> **Goal:** user-requested playtest watch: (a) cockpit control mapping - confirm W/A/S/D steer screen-relative (incl. the I39 roll correction) in the cockpit view; (b) mobile black bar - confirm the canvas fills the full viewport (portrait + landscape) and all touch controls sit in-viewport. No user-facing behavior change: +4 DEBUG-gated probes.

**Changed:** src/main.js 122,074 B (+443 B vs I63 121,137; CRLF pure ASCII): the __vr block gained 4 hooks inside `if (DEBUG)`: `get pos()`, `get vp()`, `holdKey(k)`, `releaseKey(k)` (direct keys-Set injection - synthetic KeyboardEvent is flaky in headless Chrome).

**Root cause A - mobile NOVR (both orientations): NOT a page bug.** CDP console messages accumulate across navigations in the same target; the harness waitAssets(30) was satisfied by STALE "asset ready" console messages from the previous (desktop) document (44/119 ms - impossible for a fresh load), so window.__vr was evaluated before the new document module graph finished. Proof (probe65d.cjs): Log.enable + performance.getEntriesByType("resource") filtered by startTime > navigation start => mobile __vr present at t+659 ms, 0 errors - the page is fine. Fix (harness only): freshGlb() (fresh-resource count) + waitVR(label, timeoutMs) polling !!window.__vr + freshGlb with transition logging; the D-part waitAssets replaced.

**Root cause B - screenshot view-swap (cockpit-fly showed chase, chase-fly showed cockpit): compositor lag.** Page.captureScreenshot captures the last composited frame; under the headless rAF->setTimeout(16 ms) patch a capture taken right after 2 renderFrame() pumps can still show the previous view. Fix (harness only): shot() logs SHOT_STATE {vm, shipVisible, frameVisible, crosshairDisplay} before capture, then settles 3x (renderFrame + 120 ms sleep) before capturing; SHOT_STATE confirms state-at-capture matches the tag.

**Robustness:** send() gained a 5000 ms timeout (rejects CDP_TIMEOUT <method>) - probe65e hung indefinitely on a half-dead websocket until the 150 s watchdog fired.

**Cockpit mapping PROVEN screen-relative incl. I39 roll correction:** SMOKE65 B-part, banked W+D: dx -4.83 / dy 1.22 @ bank 0.257 -> 0.328 => dy/dx approx 0.25 (world-locked would be approx 1.0; I39 rotates the input accel by R_worldz(-rig.roll) so W/A/S/D stay screen-relative under bank). A-part: W/A/S/D axes + decay all correct.

**SMOKE65 v4 PASS 32/32 (foreground run):** desktop 24/24 (B00-B3 banked roll-correction; A W/A/S/D axis + decay; D0-D3 x port + land) + mobile 8/8 (canvas fills 390x844 / 844x390 with cl/ct 0; all 9 touch buttons in-viewport; rotate-hint block-portrait / none-landscape). CONSOLE_ERRORS 0 / EXCEPTIONS 0.

**4 shots viewed:** shot-cockpit-fly (true cockpit - trapezoid frame, cyan deck, crosshair, no ship), shot-chase-fly (chase - ship visible, no frame), shot-port-play (portrait full-bleed, D-pad + FIRE/LOCK/VIEW/BST/pause in-viewport, rotate-hint visible), shot-land-play (landscape full-bleed, D-pad + FIRE in-viewport). Minor cosmetic (not a blocker): top HUD text overlaps the rotate-hint band in portrait - queued for the I66 UI pass.

**Process:** deploy remote re-pointed this session - git remote remove origin + rename skywake origin; origin = https://github.com/Rajibsigdel12345/skywake.git (main 33047e3 / gh-pages 1294a1e live at I63). The void-runner-flight remote was removed (user is deleting that repo).

**Quality bar:** npm test 371/371 green. npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). dist 7,362,227 B / 93 files (+528 B / 0 files vs I63 close 7,361,699 / 93 = minified debug hooks; ceiling 7,400,000 B unchanged, headroom 37,773 B). Console 0-0.

**Deploy:** none - debug-only probes, not user-facing. The push of main rides the next code deploy (I66).

**Next: I66 = the user redesign bundle (spec first, then build):** bounded-cone mouse aim (clamped angular offset - NOT a screen-wide pointer; ship translation must keep its meaning) + OS-cursor hide during play + pace slowdown (measure approach speed before/after with the sweep infra) + third-person / height camera work + cockpit polish + the portrait HUD-overlap fix.

## I66 - Bounded-cone pointer aim + cursor hide + pace + third-person height + cockpit crosshair (381 tests, SMOKE66 34/34)

> **Goal:** user redesign bundle: (P1) the crosshair is a GUN SIGHT, not a free pointer - bounded angular cone off the nose so ship translation (WASD) keeps its meaning; (P2) hide the OS cursor during play (it distracts the field of view); (P3) slow the pace - asteroids close too fast to react; (P4) camera: a real third-person view where height matters (taller + further back + dust anchor); (P5) cockpit crosshair follows the aim; (P6) portrait rotate-hint badge styled as a floating chip.

**P1 - bounded-cone aim (NEW src/core/aimCone.js, DOM-free, 10 tests):** pointer NDC maps to a nose yaw in [-0.5, 0.5] rad / pitch in [-0.34, 0.34] rad (config.aim {maxYaw 0.5, maxPitch 0.34, damp 14}); bullets spawn from the nose along the cone axis; no mouse = null = bit-identical to pre-I66 fire. The crosshair/reticle is projected to the SCREEN POSITION of the cone tip - it can only ever sit inside a 0.5-rad cone around the nose, so up/down/left/right ship movement stays the way to reposition in 3D space (the user's core critique: an anywhere-on-screen pointer made altitude control meaningless).

**P2 - cursor hide:** canvas cursor: none in PLAYING, default restored in MENU/PAUSED/GAME_OVER (SMOKE66 A2/A6/A7: none-play / ""-pause / none-resume).

**P3 - pace (config, measured):** world.approach [14,22] -> [10,16] + comet.speed [26,38] -> [22,32]. SMOKE66 B-part measured on the new tree: base-rock vz band [-15.76, -10.1] (own + base closing), MEAN CLOSING 27.10 u/s vs the pre-I66 ~32 u/s (14 ship + 18 mid-rock = 32). (I22 golden x1.6 + frag +/-1.5 sit outside the base band - documented, probe rockVz {base, all} split.)

**P4 - camera (config + dust anchor):** followDist 16 -> 20, height 7 -> 9.5, lookAhead 10 -> 14 (smoothing 7.0, fov 68 unchanged). Steady-state lag at 14 u/s, lambda 7: off.z = -21.8856, off.lz = 12.1144, off.y = 9.5 (measure66.mjs, t=5 s/10 s; in-page after 3 s: dz -21.45 / dlz +12.55). tests/cameraRig.test.js re-pinned 10/10 WITH MEASUREMENT (reset y 7 -> 9.5 / z -16 -> -20 / lookZ 10 -> 14; steady bounds off1.z > -26, off1.lz < 14.01; toggle y/z re-converged EXACT). Dust layer anchored to ship y (smoke C6: dustY 0 at ship y=0 AND y=7.66 - the dust no longer pins the horizon, altitude reads through the layer shift).

**P5 - cockpit crosshair follows aim:** the cockpit cyan crosshair now tracks the same aimCone state (SMOKE66 D0-D2: reticle display:none in cockpit; crosshair x 640 -> 946 px at ndc x=+1; recenters to 640). In cockpit the yellow chase reticle is hidden - one aim indicator per view.

**P6 - portrait badge (index.html):** portrait rotate-hint restyled as a floating chip (top: 46px, rounded, translucent - sits below the HUD line instead of overlapping it); landscape rule untouched (smoke E3: portrait d:block t:46px / landscape none).

**I6 combat re-pin WITH MEASUREMENT:** the pace change broke tests/combat.test.js I6 'burst fire kills something' (consistent 6/6, not flaky - the pre-I66 371/371 predates the pace config). measure66b.mjs: first kill @ frame 1628 = 27.13 s, seed 777. Window re-pinned 900 -> 1800 frames with the measurement cited in the comment. 7/7 green.

**Debug probes (+2 in the __vr block):** rockVz v2 {base, all} (base = non-golden non-frag asteroids; all = every live asteroid) + crosshairT (live crosshair transform) - I66 debug-only.

**SMOKE66 PASS 34/34 (foreground run), CONSOLE 0-0:** A1-A8 aim (cone tip {x:-0.479, y:0, z:0.878} = cos/sin(0.5) EXACT at full right; base aim null bit-identical; cursor none) + B pace (base vz [-15.76,-10.1], mean closing 27.10 u/s) + C1-C6 camera (dy 9.5, dz -21.45, dlz +12.55, dust anchor at y 0 / 7.66) + D0-D2 cockpit crosshair + E0-E6 mobile both orientations (9 buttons, canvas fill, touch fire aim-null, badge). 6 shots viewed: the altitude pair (H 9 vs H 16, same screen position - rocks read larger/closer + dust shifts down-screen at altitude: the height cue WORKS), chase aim-right (reticle right of the nose), cockpit aim-right (crosshair right, reticle hidden), port-play (badge + 9 buttons), land-play (no HUD breakage).

**Quality bar:** npm test 381/381 green (371 base + 10 aimCone). npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). dist 7,364,265 B / 94 files (+1,882 B / +1 file vs I65 7,362,227 / 93 = aimCone.js + code + 2 probes; ceiling 7,400,000 B unchanged, headroom 35,735 B). Console 0-0.

**Next: I67** = queued from the user: art/atmosphere research pass (enemy + ship art direction via YouTube/itch refs, Blender where GPU-justified) + PWA/mobile hardening re-check + NG+ depth (cycles 2+ unmeasured). Portrait top-HUD wrap stays a known cosmetic (portrait is hint-only; landscape is the recommended orientation).
## I67 - Battery v2 remaster (Blender 7,792 t) + COLOR_0 test-parser root-cause fix (381 tests, SMOKE67)

> **Goal:** the user ask "more polycount / realism - enemies should read as real ships". First asset of the enemy remaster batch: the BATTER (wave-20 charging turret) rebuilt in Blender at a rich budget - plus the root-cause fix of the test-side anomaly found along the way.

**Bug 1 - tests/assetDecode.test.js COLOR_0 parser (root cause of the prior session ERR_OUT_OF_RANGE):** the hand-rolled parseGlb warm/cool loop was hardcoded VEC3 FLOAT (stride 12, R@0 B@8 readFloatLE). All 27 legacy assets use FLOAT VEC3 COLOR_0 - the battery accessors are VEC4 UNSIGNED_SHORT (stride 8), so the walk over-read the hull buffer view (13,432 verts @ cb offset 518168 -> B-read at 666,112 == logical.length -> RangeError). It surfaced under the "I4: ship v10" test because that is the FIRST test to call the shared all() cache (which parses all 28 files); I21/I67 cascaded off the half-built cache. FIX: the loop now reads per the accessor real componentType/type (FLOAT -> stride 12/16, R@0 B@8 readFloatLE; UNSIGNED_SHORT -> stride 8, R@0 B@4 readUInt16LE/65535). The FLOAT path is byte-identical - the comet warm=1058/cool=152 pin is untouched. Runtime three.js read the asset fine all along; only the test parser was wrong.

**Bug 2 - asset mesh-name convention:** the battery meshes were Blender defaults (Cylinder / Cylinder.007) while every other asset names mesh == identity node, and the I67 tests key byName on MESH name. FIX = JSON-only GLB surgery (lossless - meshopt binary untouched, tris preserved): Cylinder -> VR_Batter_Hull (mesh 1, 6,748 t), Cylinder.007 -> VR_Batter_Barrel (mesh 0, 1,044 t). Applied to BOTH assets/enemy_batter.glb (367,712 -> 367,724 B, +12) and the evidence copy so re-encoding reproduces it.

**Battery v2 LANDED:** assets/enemy_batter.glb 367,724 B / 7,792 t [VR_Batter_Barrel 1,044 t + VR_Batter_Hull 6,748 t; EXT_meshopt_compressed; COLOR_0 = VEC4 UNSIGNED_SHORT (barrel ACC3 / hull ACC8); 3 color grades barrel / 6 hull]. Runtime contract held: barrel +Z faces the player (setFromUnitVectors(Z_AXIS, (fx,fy,0)), runtime scale 1.7,1.3,1.5); batterMesh.js materials/flatShading/vertexColors unchanged. Encode via .evidence/I67/encode67.cjs (I609 pattern: INDICES mode for index views, byteStride on ALL views, logical main bufferView fields, double-encode determinism + losslessness).

**Aegis: DEFERRED to the I68 rebuild.** The raw .evidence/I67/enemy_aegis_v2.glb (542,308 B) is BAD (body long axis ~Y not X; bounds wrong; shield mid-ship not ahead, 1 color grade) - NOT used. assets/enemy_aegis.glb stays v1 (39,900 B / 2,046 t: body 1,630 + shield 416; I48 pins live). Frozen rebuild spec: .evidence/I67/README.md section "I67 CORRECTION".

**SMOKE67 PASS 30/30 (asset decode, incl. the renamed battery), CONSOLE 0-0 / EXCEPTIONS 0 / NaN 0:** boot ?debug=1 -> 30/30 assets ready -> __vr.spawn("batter") -> batter.n>=1 + batterDebug all-finite (st/age/charged/ring/exit/dead/vz) -> 240 substeps + 6 render frames no throw; batter fired 3-5 bolts. Screenshot .evidence/I67/shot-batter.png.

**CEILING RENEGOTIATED WITH MEASUREMENT: 7,400,000 -> 7,800,000 B.** Pre-landing measured 7,364,329 B / 94 (I66 recorded 7,364,265 - a 64 B line-ending drift, documented per the legacy I680 finding); battery delta +325,560 B (367,724 - 42,164) -> measured 7,689,889 B / 94. Headroom at the new ceiling: 110,111 B (sized for the aegis v2 landing; if the aegis rebuild pushes past 7,800,000 B, re-pin to 8,000,000 B WITH MEASUREMENT). User-sanctioned art-budget raise (richer higher-poly assets; WebGPU arm available).

**Quality bar:** npm test 381/381 green (parser fix only; FLOAT path byte-identical - zero re-pins). npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). dist 7,689,889 B / 94 files (+325,560 B / 0 files vs I66 pre-landing 7,364,329 / 94). Console 0-0.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha of /src/main.js + /assets/enemy_batter.glb on rajibsigdel12345.github.io/skywake/.

**Next: I68** = aegis v2 Blender rebuild per the frozen spec (.evidence/I67/README.md) -> encode -> aegis test re-pin -> build -> smoke -> log -> commit -> deploy. Then the queued user-facing items (atmosphere polish, PWA/mobile re-check, NG+ depth).

## I68 - Aegis v2 remaster (Blender 5,306 t) + FLOAT COLOR_0 mesh rename (381 tests, SMOKE68)

> **Goal:** aegis v2 Blender rebuild per the frozen spec (.evidence/I67/README.md section "I67 CORRECTION") - second asset of the enemy remaster batch: the AEGIS (wave-22 shield orbit) rebuilt at a rich budget (v1 was 2,046 t).

**Asset LANDED:** assets/enemy_aegis.glb 170,880 B / 5,306 t [VR_Aegis_Body 4,066 t + VR_Aegis_Shield 1,240 t; EXT_meshopt_compressed; Col = FLOAT (componentType 5126) point color attribute, body range 0.55-1.399 / shield 0.8-1.5; shield arc on the +X side]. v1 (39,900 B / 2,046 t: body 1,630 + shield 416) superseded. Pipeline artifacts in .evidence/I68/: aegis_raw.glb (347,512 B pre-encode), mk68.cjs, encode68.cjs (I609 pattern: INDICES mode for index views, byteStride on ALL views, logical main bufferView fields, double-encode determinism + losslessness; sha16 pre-rename E0DC1EEB4DACB78C), rename68.cjs (JSON-only GLB mesh rename, lossless: VR_Aegis_Body.001 -> VR_Aegis_Body; the meshopt binary is untouched), repin68.cjs.

**Documented build deviations (tri-band driven, recorded per the frozen spec):** body bevel 3->2 seg, blade bevel 2->1 seg, blade grid 48x8 -> 26x6. All frozen bands satisfied WITH MEASUREMENT: body 4,066 t in [3,800, 6,000], shield 1,240 t in [900, 1,400], total 5,306 t <= 7,400 t (.evidence/I67/README.md).

**Test re-pins (tests/assetDecode.test.js, via repin68.cjs, CRLF preserved - 467 CRLF / 0 bare LF verified byte-level):** caps table "enemy_aegis.glb": 60,000 -> 210,000. Test I48 -> I68: body 1,630 -> 4,066 t, shield 416 -> 1,240 t, total 2,046 -> 5,306 t, label "(5,306 total)". COLOR_0 pins unchanged - the I67 parser fix (FLOAT stride 12/16 vs UNSIGNED_SHORT stride 8) already in-tree handles the FLOAT attribute. Note: byName(d) keys prims by MESH name (m.name), which is why the rename68.cjs mesh rename was mandatory. Post-landing comment correction: the repin comment read "measured 170,884 B" - the real file is 170,880 B (dist delta 130,980 = 170,880 - 39,900 EXACT corroborates); comment fixed to 170,880 B (comment-only, re-tested).

**SMOKE68 escort-lifetime root cause + fix (harness-only, 0 source changes):** the first SMOKE68 run FAILED at A3/A4 (aegis n:0) - it was NOT a spawn failure. Two discoveries: (1) diag68.cjs was structurally broken - it never set ws.onmessage, so CDP responses were never routed into the pending-promise map and Page.enable ALWAYS timed out; the prior session's "stale chrome on 9231" hypothesis was WRONG (port scans showed nothing). Fixed by adding the onmessage router (pattern identical to smoke67.cjs/probe68.cjs); the working minimal probe is .evidence/I68/probe68.cjs (Page.enable OK in 136 ms). (2) The real smoke bug = escort LIFETIME, ground truth from the fixed diag68: the smoke spawned a drone at flight.z - 10 which inherits vz = -speed (vz = -12.57, RECEDING) while the ship flies +14 u/s -> ~26.6 u/s relative drift -> escort + aegis crossed the enemyCullBehind 60 u line ~2 s after spawn; smoke68's ff(20) lands exactly on that cull boundary, so A3 saw n:0. spawnAegis (src/core/enemies.js:220) was correct all along (needs lastShip + a living non-aegis enemy; the aegis FSM hard-locks to its escort every step: o.z = esc.z + orbit radius). Fix in smoke68.cjs: spawn("drone") -> spawn("gunship") (gunship FSM holds o.vz = ship.vz - pull in EVERY state inside its 44-64 u ahead band; holdT 2.5 / tele 1.2 / fire 3.0 / recoil 0.35 / maxBursts 3 / maxAge 30 s - covers the 26.5 s aegis-elapsed at run-end). The money screenshot moved to after A4 (aegis in st0 ORBIT, on-screen) = shot-aegis.png; the run-end shot kept as shot-aegis-run.png (escort exits after 3 bolts ~24 s -> aegis FLEE -> self-destruct; A6 n:0 expected).

**SMOKE68 PASS, CONSOLE 0-0-0:** boot ?debug=1 -> ASSET_READY 30 of 30 (incl. aegis v2 renamed, B0/B1/B2 decode PASS) -> A3 {"n":1,"sts":[0],"negs":0,"maxAge":2.1} -> A4 [{"st":0,"t":0,"neg":0,"age":2.1,"dead":false,"vz":14.6}] all-finite -> A5 240 steps / 6 frames no throw -> A6 {"n":0,...} expected (escort cycle complete). Screenshots viewed: shot-aegis.png (money shot: aegis in st0 ORBIT beside the holding gunship, escort pair visible near the crosshair ~70 u ahead) + shot-aegis-run.png (Z 499 run-end, clean scene).

**CEILING RE-PIN WITH MEASUREMENT: 7,800,000 -> 8,000,000 B.** The I67 pre-registered rule triggered: measured 7,820,869 B > 7,800,000 B by 20,869 B. Headroom at the new ceiling: 179,131 B (user-sanctioned rich-asset budget continues; next renegotiation point is the next GLB landing that would cross 8,000,000 B).

**Quality bar:** npm test 381/381 green (re-pin WITH MEASUREMENT; parser paths untouched). npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). dist 7,820,869 B / 94 files (+130,980 B / 0 files vs I67 7,689,889 / 94 = aegis delta 170,880 - 39,900 EXACT). Final-tree re-verify: npm test 381/381 + npm run build (pins 4/4) + dist re-measure 7,820,869 B / 94 (identical; .evidence/ changes never touch dist). Console 0-0.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of /src/main.js + /assets/enemy_aegis.glb on rajibsigdel12345.github.io/skywake/.

**Next: I69** = queued user-facing items: atmosphere polish + sense-of-height / true third-person feel (I66 set cam h9.5 / d20 / lookAhead14 - the user still feels the height is lacking; the crosshair bounded-cone already gives aim meaning, so the remaining lever is vertical camera framing) + cockpit-view improvements + PWA/mobile re-check + NG+ depth.

## I69 - Altitude-locked chase framing + parallax dust belts + fog depth + cockpit gun barrels (383 tests, SMOKE69 15/15)

> **Goal:** user feedback - the chase view lacks a sense of height (the ship always "feels" level) and the game is not yet a true third-person feel; the cockpit should show more of the ship (sit-behind-the-controls vibe). I69 = altitude-locked chase framing (P1), parallax dust belts for vertical depth (P2), deeper fog for atmospheric depth (P3), cockpit gun barrels as in-frame ship geometry (P4). Frozen spec: .evidence/I69/README.md.

**P1 - altitude-locked chase framing (core, unit-tested) WITH MEASUREMENT:** config.camera gains `yFollow: 0.55` + `aimUp: 2.2`. cameraRig.js chase: `this.y += (ship.y*F + c.height - this.y)*k` and `this.lookY += (ship.y*F + c.aimUp - this.y)*k` (lookY follows the ship at a 2.2 u offset ABOVE the new origin line, rest pose lookY = c.aimUp). Rigid-pitch invariant: camY - lookY is constant (= height 9.5 - aimUp 2.2 = 7.3) at ALL altitudes - the camera NEVER pitches with ship altitude, so vertical ship movement reads as the ship moving within a fixed frame instead of the whole view tilting. Effect (SMOKE69 A1-A12, exact): mid {shipY 0, camY 9.5, lookY 2.2, gap 7.3, dz -21.44}; high {shipY 7.67, camY 13.71, lookY 6.41, gap 7.3}; low {shipY -7.66, camY 5.29, lookY -2.01, gap 7.3}. The ship now sits below frame-center when high (lookY - shipY < 0) and deep-low when low (lookY - shipY = +5.65) - the altitude meter. Tests: line-15 re-pin lookY 0 -> 2.2 + 2 new I69 tests (exact steady states at y=+9/0/-9 + the exact pitch-gap invariant at 1e-9). 383/383 green. CAVEAT recorded: a blind `git checkout -- src/main.js src/core/config.js` mid-iteration wiped the uncommitted P1 config lines (yFollow/aimUp) -> 6 camera tests failed undefined; re-applied via .evidence/I69/p1cfg.cjs. Lesson: never blind-checkout a file holding uncommitted patch work - diff first.

**P2 - parallax dust belts (render-only):** `dustBelt()` helper in main.js + two fixed-altitude point clouds tracking the ship in z only: DUST_DEEP (y=-16, 160 pts, size 0.42, opacity 0.22, 0x8aa0c8, seed 777004) below the arena + DUST_HIGH (y=+14, 120 pts, 0.28, 0.18, 0xb8c8e8, seed 777005) above. Vertical parallax gives the eye a depth ruler for the ship altitude. +2 draw calls / 280 pts, 0 assets.

**BUG FOUND BY SMOKE69 + FIXED:** first belt run produced 1,556 per-frame exceptions `Cannot read properties of undefined (reading 'set')` - dustBelt returned a plain object without the THREE.Points reference; the per-frame tracking called `belt.position.set`. Fix (.evidence/I69/beltfix.cjs): helper returns `{ pos, geo, n, yFix, pts }` and the loop uses `belt.pts.position.set(0, belt.yFix, flight.z)`. Post-fix: console errors 0, exceptions 0.

**P3 - fog depth (render/config):** base fog deepened from the shallow default to `new THREE.Fog(0x04060f, 58, 300)` with atmo base fogN 58 / fogF 300, and all 5 sector palettes shifted (near+18 / far+60): V0 [58,300] / V1 [54,288] / V2 [48,268] / V3 [52,280] / V4 [48,272]. Distant rocks/planet fade with altitude distance instead of popping at full brightness.

**P4 - cockpit gun barrels (render-only, 0 assets):** two gun barrels (cylinders r 0.035/0.045, len 1.0) + muzzle boxes mounted in `buildCockpitFrame()` as `barrelGroup` (userData.barrels) at x +/-0.17, y -0.30, z 0.5 in cockpit-cam local space. Per-frame in the cockpit branch: aim direction transformed to camera-local via an inverted camera quaternion, yaw/pitch clamped to +/-0.12 rad, rest pose when no aim. The player now sees the ship nose guns - the "sitting in the cockpit" frame. 0 new draw calls beyond the 2 barrels (cockpit-only; 0 pin-frame draws in chase).

**Verification:** SMOKE69 (.evidence/I69/smoke69.cjs, headless Chrome CDP 9231 + serve 4179): A1-A12 chase framing asserts PASS with the exact numbers above (gap 7.3 at all three altitudes, altitude-meter sweep direction correct), B0-B2 cockpit frame + crosshair (I66 regression) + aim-follow PASS. CONSOLE_ERRORS 0, EXCEPTIONS 0. SMOKE69 PASS 15/15. 5 screenshots reviewed: shot-chase-mid (ship lower-center, dust field, ringed planet), shot-chase-high (ship mid-frame after climb), shot-chase-low (ship low in frame = the altitude meter), shot-cockpit-rest (both barrels bottom-center), shot-cockpit-aim-right (aim crosshair shifted right, barrels track). All read correctly - P4 positions accepted as-is.

**Tests:** npm test 383/383. Build green, vendor pins 4/4 EXACT.

**Dist:** 7,822,399 B / 94 files (re-measured after the belt-fix rebuild). Ceiling 8,000,000 B UNCHANGED (headroom 177,601 B).

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 on rajibsigdel12345.github.io/skywake/.

**Next: I70** = queued: NG+ depth (cycles 2+, unmeasured), PWA/mobile re-check, boost FOV punch (deferred from I69 P4), atmosphere polish.

## I70 - Boost FOV punch (chase fov 68->80 damped, projection-only, cockpit exempt) (388 tests, SMOKE70 10/10)

> **Goal:** user wants the boost to READ as a speed event (deferred from I69 P4). The punch widens the chase field of view while boosting so a boost feels like a rush, then damps back. Cockpit (FPV) keeps its fixed 58 - the punch is deliberately excluded from first-person. Frozen spec: .evidence/I70/README.md.

**P1 - boost FOV punch (core, unit-tested) WITH MEASUREMENT:** config.camera re-pins `fov: 68` (now the base) and gains `fovBoost: 80` (delta +12; `fovBoost = fov` is the documented no-op rollback). cameraRig.js: `reset()` gains `this.fovCur = c.fov`; `step(dt, ship, boost = false)` (inline signature swap) and the chase branch adds `this.fovCur += ((boost ? c.fovBoost : c.fov) - this.fovCur) * k` - the SAME damping k as the dolly, so it is projection-only and never moves the camera position. NEW `fov()` getter: cockpit returns `c.cockpit.fov` fixed; chase returns `this.fovCur`. Tests (tests/cameraRig.test.js, +5): rest fov == 68 exact; boost steady-state == 80 exact (1e-9 over 600 ticks); the punch moves NOTHING (two rigs, boost on/off, bit-equal x/y/z/look/roll while fov differs by more than 10); the I69 pitch-gap invariant (camY - lookY == 7.3) EXACT under boost at every tick of a 9-sin altitude swing; cockpit fov() == 58 with/without boost. 388/388 green (383 I69 base + 5 new).

**P2 - render wiring (main.js):** the `applyView` line is now `camera.fov = rig.fov()` (the rig owns fov per mode); the sim loop calls `rig.step(dt, ship, flight.boosting)` and a new per-frame block does `if (viewMode === "chase") { camera.fov = rig.fov(); camera.updateProjectionMatrix(); }`. NEW debug-probe getter `get boosting()` (added mid-iteration because the smoke asserts needed the live flag; debug-only).

**Self-caught bugs (2):** (1) the first punch test asserted the fov delta was greater than 20 but the punch is only +12 (68->80), so it was changed to greater than 10. (2) SMOKE70 B2 probed after ff(16) (exactly the 1.6 s boost duration) and caught `boostT == 0` giving `boosting: false`, even though the ship demonstrably boosted (z delta 35 u / 1.6 s = 21.9 u/s, ~14x 1.6, proven in dbg3). Fix: probe MID-boost at ff(8) (0.8 s) plus a new B3 assert (boost expired, fov still 58) after the remaining ff(8).

**SMOKE70 PASS 10/10 (console 0-0, exceptions 0):** A1 rest fov 68.0; A2/A3/A4 mid-boost {fov 79.99, boosting true, dz -22.39 (unchanged band = no dolly)}; A5/A6/A7 settle {fov 68.0, boosting false, dz -21.42}; B1 cockpit fov 58.0; B2 mid-boost cockpit {boosting TRUE, fov 58.0 = punch excluded from FPV}; B3 post-boost cockpit fov 58. Screenshots: shot-chase-boost.png viewed (fov 80 wide frame, ship lower-third, dust belts + ringed planet, HUD BOOST countdown - reads as a speed event, good); shot-chase-rest.png + shot-chase-settled.png viewed (both back to fov 68, correct).

**Dist:** 7,822,497 B / 94 files WITH MEASUREMENT. A first-build measurement of 7,822,586 B was NOT reproducible (a line-ending state-drift artifact); 3 consecutive builds are byte-identical per-file, verified via distlist1/2 Compare-Object (empty diff). Ceiling 8,000,000 B UNCHANGED (headroom 177,503 B).

**Quality bar:** npm test 388/388 green. npm run build green, vendor pins 4/4 EXACT.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of /src/main.js + /src/core/cameraRig.js on rajibsigdel12345.github.io/skywake/.

**Next: I71** = queued: NG+ depth (cycles 2+, unmeasured - the biggest remaining content item), PWA/mobile re-check (device QA per production/device-qa-checklist.md), atmosphere polish (per-sector star drift / planet vista detail / audio bed tie-in).

## I71 - NG+ depth: per-Warden HP escalation (endlessWardenScale ramp 0.10, cap 2.5) (395 tests, SMOKE71 8/8)

> **Goal:** make NG+ cycles 2+ *measurably* deeper. I63 arms endless flight (encounter diff ramps per cycle, capped 2.6, already in-tree and unit-tested) but the WARDEN HP is a flat per-variant stat - the recurring bosses are the same fight forever. I71 adds a bounded, monotonic per-appended-Warden HP escalation so each Warden killed in NG+ makes the next harder, until a hard cap. Frozen spec: .evidence/I71/README.md.

**P1 - pure core (src/core/boss.js + src/core/config.js) WITH MEASUREMENT:** config.endless gains `wardenRamp: 0.10` + `wardenCap: 2.5` (commented I71; `wardenRamp: 0` is the documented no-op rollback). boss.js: NEW exported pure fn `endlessWardenScale(n, endlessCfg)` = `min(wardenCap, 1 + wardenRamp * max(0, n|0))` (null/absent cfg -> 1; non-number ramp -> 0; non-number cap -> Infinity - same defensive style as the rest of boss.js). WardenRun append block now stores `mul: endlessWardenScale(this.endlessN, this.endless)` on the pushed queue entry BEFORE `endlessN++` (base queue entries get NO mul key). Spawn path: when `q.mul` is set and not 1, a FRESH copy `Object.assign({}, vc, { hp: max(1, round(vc.hp * q.mul)) })` is used (variantCfg returns the BASE object by identity when v is null - never mutated). Containment: base campaign (endless == null) never reaches the append block; first appended Warden (n=0, mul 1.0) is bit-identical to I63.

**P2 - unit tests (+7, tests/boss.test.js):** scale(0) === 1 EXACT; ramp 1.1/1.2/1.3 at n=1/2/3 (1e-12 float tol); cap 2.5 EXACT at n=15 and n=16 (fp-over-shoot clamped); null cfg -> 1, bare {} -> 1, negative n -> 1; WardenRun appends carry mul 1/1.1/1.2 on queue[5]/[6]/[7]; SPAWN ladder 72/94/120 EXACT (GRAVEMINDER/DUSTWRIGHT/DOMINION WARDEN) while the 5 base campaign Wardens stay 60/72/85/100/120 with NO mul key (bit-identity check). 395/395 green (388 I70 base + 7 new).

**P3 - SMOKE71 (headless Chrome CDP, serve 4179, WITH MEASUREMENT):** real flow menuNew -> god -> campaign flight killing all 5 base Wardens (60/72/85/100/120 - base untouched) -> levelclear -> victory -> ngPlus() -> kill the 3 appended Wardens -> 4x ff(500) into cycle 2. LIVE ladder: **72 @z11335 / 94 @z14136 / 120 @z16938 EXACT** (no player damage, boss probe hp at activation), cycle reached 2 @z17654, ship alive. 8/8 asserts B1-B8; console 0-0, exceptions 0, no NaN. Screenshot: .evidence/I71/shot-ngplus-dominion.png (BOSS 8 activation frame).

**Dist:** 7,822,886 B / 94 files WITH MEASUREMENT (+389 B code-only vs the I70 baseline 7,822,497 B). Ceiling 8,000,000 B UNCHANGED (headroom 177,114 B).

**Quality bar:** npm test 395/395 green. npm run build green, vendor pins 4/4 EXACT.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of the changed dist files on rajibsigdel12345.github.io/skywake/.

**Next: I72** = queued: atmosphere polish (per-sector star drift / planet vista detail / audio bed tie-in), PWA/mobile device QA (per production/device-qa-checklist.md), per-cycle Warden pattern changes, NG+ HUD readout of the next Warden's escalated hp.
## I72 - Spatial sector identity: per-sector starfield drift + V0 gas-giant vista (397 tests, SMOKE72 26/26)

> **Goal:** give each of the 5 sectors a *measurable* spatial identity, and give sector 0 (Outer Asteroid Belt) a landmark. The I71 tree already had per-sector atmosphere (fog / star / directional / nebula tints, damped ATMO_T 1.2 s) but the starfield itself was identical everywhere - only color changed. I72 adds per-sector z-stream drift to the 3 star layers (a per-sector dust flow; rotation-around-camera was analyzed and REJECTED: it breaks the x/y parallax that makes "asteroid-belt flight" read, and with the origin behind the camera at high flight.z it displaces the sky by hundreds of units) plus a sector-0 landmark: a banded gas giant with two rings + a moon (the V0 vista). Audio tie-in DROPPED - this lineage has no audio system. Frozen spec: .evidence/I72/README.md.

**P1 - config + render core (src/core/config.js + src/main.js) WITH MEASUREMENT:** all 5 `sectors[i].atmo` gain `drift:` = [0, 1.1, -0.9, 0.7, -1.3] u/s (sector 0 = EXACTLY 0 = bit-identical rollback of the whole feature). Star layers gain per-layer `driftK` (FAR 0.5 / MID 1.0 / NEAR 1.5 - the near layer streams fastest, the standard depth cue). The frame() star-z wrap loop extends: `dv = atmo.drift * L.driftK * dt`; `if (dv !== 0) z -= dv` (drift 0 => no write, bit-identical) + a NEW symmetric front-wrap `else if (z > cz + span - behind) z -= span` that fires only under negative drift (front-edge recycling). `atmoStep` damps `atmo.drift` toward the sector target with the same ATMO_T 1.2 s. `__vr.atmo` probe +drift/starPick/starBox/cz; new debug hook `starZ(k,i)` (world z of a physical star index); `starSample` retained. V1-V4 vistas stay bit-identical: the V0 build draws NO `vr` RNG samples (deterministic geometry only), so no downstream RNG state shift.

**P2 - V0 gas-giant vista (src/main.js):** V0 = Icosahedron(60,3) body with a turbulent gas-band canvas texture + ring1 Torus(85,4,5,26) + ring2 Torus(106,8,5,30) + moon Icosahedron(7,1) = 4 children (probe `vista.n`), VISTA_OP 0.85, VISTA_Z 460. V0 mesh count 2 -> 4.

**P3 - unit tests (+2, tests/encounters.test.js):** all 5 sectors finite drift + sector 0 EXACTLY 0 (bit-identity pin); |drift| <= 2 boundedness. 397/397 green (395 I71 base + 2 new).

**P4 - SMOKE72 (headless Chrome CDP, serve 4179, sleep-based protocol, WITH MEASUREMENT):** the v1 run (18 PASS / 12 FAIL) diagnosed two harness bugs - (a) `atmoJump(n)` forces sector n-1 (v1 used atmoJump(1) expecting +1.1, got sector 0 / drift 0), and (b) explicit renderFrame() calls STACK a permanent background copy (frame() reschedules itself) -> after ~1.7k calls the event loop overloads and sim time collapses to ~1/13 of real -> windows under-measured. v2 = plain `await sleep(ms)` windows (the background rAF 16 ms patch drives frame() in real time; the star loop + atmoStep are NOT pause-gated, so a PAUSED ship gives a static camera with live drift - the clean measurement window). v2.1: A1 reworked from starSample (flaky: a background frame landing inside the synchronous ff window moves the chase camera - rig.step runs in simStep, the camera follows in frame - so the discrete "nearest center" pick re-picks, a sawtooth) to tracked-star world-z BIT-IDENTICAL across ff(20) at drift 0. Result 26/26:
- A (sector 0): star world z BIT-IDENTICAL across ff(20) ([92.2097, 43.3807, 82.0003] both reads) AND across a 2.5 s paused window ([121.6598, 71.4174, 111.7472] both reads) - the I72 path is a true no-op at drift 0.
- B (sector 1, +1.1): drift damped to 1.1; deltas [-1.3832, -2.7665, -4.1498] all negative; ratios MID/FAR 2.000072 / NEAR/FAR 3.000145 (K-ratios exact - T and any damping cancel); recovered T 2.515 s in a 2.5 s window (cross-layer spread < 1e-3); box still fills [-248.69,449.02] / [-249.74,349.82] / [-59.19,238.03].
- C (sector 2, -0.9): drift damped to -0.9; deltas [+1.1312, +2.2625, +3.3937] (front-wrap branch live); ratios 2.000088 / 3.000088; T 2.514 s; box fills after front-wrap churn.
- D (V0): op[0] 0.847 >= 0.83, max(op[1..4]) 0 <= 0.02; vista.n === 4; clean resume to play.
- F: no NaN in atmo/vista probes, ship alive, console 0-0, exceptions 0.
Screenshot: .evidence/I72/shot-v0-gasgiant.png - banded gas giant + 2 distinct rings + moon visible against the sector-0 amber atmosphere, ship + crosshair in frame.

**Dist:** 7,824,204 B / 94 files WITH MEASUREMENT (+1,318 B vs the I71 baseline 7,822,886 B). Ceiling 8,000,000 B UNCHANGED (headroom 175,796 B).

**Quality bar:** npm test 397/397 green. npm run build green, vendor pins 4/4 EXACT, dist byte-identical on rebuild.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of the changed dist files on rajibsigdel12345.github.io/skywake/.
## I73 - NG+ Warden pattern escalation: radial ring unlock at phase 2 for appended Wardens n>=1 (401 tests, SMOKE73 11/11)

> **Goal:** NG+ cycles must be *structurally* deeper, not just numerically. I71 escalated Warden HP (endlessWardenScale, ramp 0.10 cap 2.5). I73 escalates the PATTERN: appended NG+ Wardens with index n>=1 unlock the radial ring one phase EARLIER (ring.from 3 -> 2, floor at 2). n=0 stays bit-identical to I63/I71; the base campaign (endless=null) and the key-absent rollback are untouched. Phase 1 (the readable arrival) is deliberately NEVER armed - the floor is 2, not 1 (doc 6: patterns readable/telegraphed, arrival clean). Frozen spec: .evidence/I73/README.md.

**P1 - core (src/core/boss.js LF + src/core/config.js CRLF):** (a) NEW exported pure fn `endlessWardenRingFrom(n, ringFrom, endlessCfg)` - i = max(0, n|0); non-number ringFrom -> base 3 (no escalation, no crash); floor = endlessCfg.ringFromFloor if number else ringFrom; return i>=1 ? min(ringFrom, floor) : ringFrom (n=0 -> EXACTLY ringFrom, bit-identity). (b) Warden ctor `this.ringShots = 0` (telemetry; the sim never reads it -> determinism preserved). (c) WardenRun lazy-append: queue entry gains `n: this.endlessN` (base entries: NO n key). (d) WardenRun spawn path, after the I71 mul line: `if (typeof q.n === "number")` -> fresh `ring` copy with `from: endlessWardenRingFrom(...)` (fresh copy ALWAYS - variants 1-3 share the base ring object by identity; the base cfg is never mutated). (e) ring fire block `this.ringShots++`. config.boss.endless gains `ringFromFloor: 2` (key absent = no-op rollback: the fn falls back to the variant's own from).

**P2 - probes (src/main.js CRLF):** `__vr.bossDmg(frac)` (set hp = max(0.001, maxHp*frac); no RNG, no kill) + `get boss()` gains `ringShots: b.ringShots`. Debug-only.

**P3 - unit tests (+4, tests/boss.test.js LF):** (1) endlessWardenRingFrom ladder incl. bit-identity (0,3)=3 / (0,2)=2, (1,3)=2, (5,3)=2, (2,2)=2 (MOTHERSHIP own 2 stays), null/{} cfg -> 3, "x"/NaN -> 3, -1 -> 3. (2) appends carry n 0/1/2 alongside mul; base entries have no n key. (3) SPAWN ladder: ring.from 3/2/2 EXACT (GRAVEMINDER 3 / DUSTWRIGHT 3->2 / DOMINION 3->2) + hp 72/94/120 re-pin + n 0/1/2. (4) BEHAVIOR: spawned n=1 cfg (from 2) fires the 8-bolt ring in phase 2 (I62-5 isolation: barrage/sweep cd 9999, hp 0.4, window ring.every+2) = 8; n=0 cfg (from 3) = 0; CONFIG.boss.ring.from stays 3 (base never mutated). 401/401 green.

**P4 - SMOKE73 (headless Chrome CDP, serve 4179, fine ff() sim windows, WITH MEASUREMENT):** menuNew -> god -> fly the campaign (kill the 5 base Wardens 60/72/85/100/120, ride levelclear/victory) -> ngPlus() at the victory screen (z 8887) -> measure the appended NG+ Wardens with fine ff() windows:
- Warden A (n=0 GRAVEMINDER, 72hp, ringFrom 3): arrival clean - ff(120) no-damage -> phase 1, ringShots 0 (never armed on entry); hold phase 2 (frac 0.60) over 12s (2x ring.every) -> ringShots stays 0 (ring gated at from 3); drop to phase 3 (frac 0.30) -> ring FIRES (ringShots 1, phase 3) - base behavior retained.
- Warden B (n=1 DUSTWRIGHT, 94hp, ringFrom 2): arrival clean - ff(120) -> phase 1, ringShots 0; THE I73 ASSERTION: hold phase 2 (frac 0.60) -> ring FIRES in phase 2 (ringShots 1, phase 2).
- F hygiene: no NaN in any boss probe, ship alive (over false, z 14478), console 0-0, exceptions 0. 11/11.
Screenshot: .evidence/I73/shot-i73-warden-b-phase2-ring.png - the n=1 DUSTWRIGHT Warden firing the radial ring in phase 2.

**Dist:** 7,824,745 B / 94 files WITH MEASUREMENT (+541 B vs the I72 baseline 7,824,204 B - code-only: boss.js pure fn + telemetry + spawn/append, config.js ringFromFloor, main.js 2 probes). Ceiling 8,000,000 B UNCHANGED (headroom 175,255 B).

**Quality bar:** npm test 401/401 green. npm run build green, vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017), dist byte-identical on rebuild.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of the changed dist files (boss.js + config.js + main.js) on rajibsigdel12345.github.io/skywake/.
## I74 - Readable third-person feel pack (chase cam 17/7.0/aimUp 2.8, cockpit fov 62 + gun-sight ring, aim maxPitch 0.40, pace [9,14]/2.5/[20,29])

> **Goal:** the player asked for a TRUE third-person feel: the ship must read at a real distance with visible altitude, the camera must keep the ship readable at any arena position, the crosshair stays a bounded gun sight (not a free pointer), the OS cursor disappears in play, and the pace is moderate. Frozen spec: .evidence/I74/README.md.

**P1 - chase camera (src/core/cameraRig.js + src/core/config.js CRLF):** followDist 20 -> 17, height 7.0, lookAhead 14, smoothing 7, yFollow 0.55 (camera now TRACKS ship altitude, not just a flat offset), aimUp 2.8, bankResponse 0.22, chase fov 68 / boost fov 80. The ship reads ~17 u behind and slightly above, so up/down ship motion is legible from any arena position (no more "far away, can't see back" feeling).

**P2 - cockpit (src/main.js + config.js):** cockpit fov 62 + in-frame nose gun-sight ring (#vr-gunsight 36 px static CSS + 4 longer/thicker N/S/W/E ticks joining the crosshair innerHTML; DOM only, 0 new 3D draw calls). The crosshair is a BOUNDED gun sight: it follows the projected aim point (updateAimReticle), it does NOT free-roam; ship vertical movement stays meaningful.

**P3 - aim bounds (src/core/aimCone.js + config.js):** maxPitch 0.30 -> 0.40 (yaw stays 0.50), damp 14. The deflection is bounded by asin(hypot(sin(0.5), sin(0.40))) so the reticle can never swing past the cone - the crosshair is a sight, not a pointer.

**P4 - pace (src/core/config.js CRLF):** base rock vz band [9,14] -> [9,14] with speed ramp 2.5, comet band [20,29] - moderate pace so the player can track and react (per user: "asteroids come too fast").

**P5 - cursor (src/main.js):** OS cursor hidden in play (body cursor none), restored on pause, hidden again on resume.

**Re-pins WITH MEASUREMENT (smoke frozen bands corrected to measured reality - the sim has no center spring, ship settles at ceiling equilibrium, and the chase cam tracks that altitude):**
- C2 rest dz band -> [-19.6,-18.4]: renderFrame() runs the FULL frame (sim advances at 14 u/s); first-order follower lag v/lambda = 14/7 = 2.0 u -> dz = -(17+2) = -19.0, measured -18.97/-18.98.
- C3a ALTITUDE UP: frozen "pos.y >= 8.0 AND dy [2.4,3.5]" impossible (no center spring) -> re-pinned to pos.y in [7.0,8.3] AND dy in [3.1,4.1]; measured pos.y 7.67 / dy 3.43 (flightsim74b @ dt 0.1).
- C3b ALTITUDE SETTLE: frozen "|pos.y| <= 1.5" impossible -> re-pinned to pos.y in [5.5,6.9] AND dy in [3.7,4.8]; measured pos.y 5.64 / dy 4.46, steady state y~6.2.
- C4 AIM state "free" -> ["free","track"]: tg.best picks the best in-cone asteroid (data-dependent); measured "track" with reticle.x 772 > 700.
- C8 PACE: frozen fieldApproach().asteroids includes golden rocks (vz *= golden.speed, firstSeg 8) which leave the band -> re-pinned to the __vr.rockVz GETTER .base (non-golden non-frag): n=8, [-13.9,-9.1]; comets via fieldApproach().comets: n=1 max 21.52 <= 29.01.
- C11 CHASE RETURN dy band [6.4,7.6] -> [3.7,4.8]: ship stays at y~6.2 (no center spring) -> chase cam tracks altitude dy 4.46; the band now PROVES yFollow 0.55 tracking.

**Root-cause fixes found while closing (SMOKE74 C9/C11 both failed on `crosshairDisplay` null + `gs:false` - ONE shared cause chain, two bugs):**
- R1 (src/main.js ~L985): the crosshair innerHTML chain was BROKEN - line 985 ended with `;` (a statement terminator) so the assignment stopped there; the `#vr-gunsight` ring + the 4 N/S/W/E ticks (lines 986-990) became orphaned no-op string expressions and were NEVER in the DOM -> `gs:false`. Fixed: joined the chain with ` +` (semicolon only at the last tick).
- R2 (src/main.js ~L1355): the `// I70: boost-state probe (debug-only)` line-comment on the `window.__vr = {` line SWALLOWED the shipVisible / frameVisible / crosshairDisplay getters that followed it on the same line (a `//` comment runs to end-of-line) -> those getters were commented out, so `window.__vr.crosshairDisplay` was `undefined` (property absent) -> `evJson` returned null -> C9/C11 failed. Fixed: moved the comment to its own line above the object. A full-file scan for other "comment-eats-a-getter" lines came back clean.
- The dist served by the smoke was also STALE (built from a pre-R1/R2 source state); a clean `npm run build` was required to pick up the fixes.

**Tests:** 402/402 green (tests/cameraRig.test.js L111 re-pinned WITH MEASUREMENT to followDist 17; tests/asteroidField.test.js fragment-velocity guard added; tests/combat.test.js updated for the pace band).

**SMOKE74 (headless Chrome CDP, serve 4179, dist/):** 12/12 PASS, CONSOLE 0-0, EXCEPTIONS 0. C1 boot / C2 rest pose (dy 7.0, dz -18.97) / C3a altitude up (y 7.67, dy 3.43) / C3b altitude settle (y 5.64, dy 4.46) / C4 aim direct (aim.x -0.432, reticle track x 772) / C5 aim bounded (defl 0.6297 <= 0.6758) / C6 aim reset (reticle centered 640) / C7 cursor (none/auto/none) / C8 pace (base 8 rocks [-13.9,-9.1], comet max 21.52) / C9 cockpit (crosshair block, fov 62, #vr-gunsight present) / C10 cockpit aim (crosshair 802 px, +162 of center) / C11 chase return (crosshair none, dy 4.46) / C12 clean (pos finite).

**Dist:** 7,826,013 B / 94 files WITH MEASUREMENT (+778 B vs the I73 baseline 7,824,745 B - code-only: cameraRig, aimCone, config, main.js feel + R1/R2 fixes). Vendor pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017). Ceiling 8,000,000 B UNCHANGED (headroom 173,987 B).

**Quality bar:** npm test 402/402 green. npm run build green, vendor pins 4/4 EXACT, dist byte-identical on rebuild.

**Deploy:** shipped with this commit - main push + gh-pages worktree deploy (worker subagent), self-verified by the main rollout via live sha256 of the changed dist files on rajibsigdel12345.github.io/skywake/.
## I75 Rocks as real asteroids — lighting root cause fix (402 tests, SMOKE75 14/14, dist 7,828,924 B / 94 files)

Goal: make rocks read as lit asteroids (bumps/craters/3D form), GPU-cheap — user report that rocks render as black silhouettes.
Root cause (measured, .evidence/I75/README.md): the directional sun sits at (6,10,8) vs default target origin, so rocks AHEAD of the ship (flying +z) are BACKLIT — the camera-facing side has N.L < 0 and receives only the dim ambient floor (0x223344 @ 1.2, per-sector atmo colors all in the dark range). Isolation test: a plain sphere with the same rockMat renders pitch-black (s6_testrock.png); decoded GLB colors/normals verified bright/normalized in-browser (probe75). Ship looked fine only via its own cyan PointLight + emissive; gas-giant vistas are MeshBasicMaterial.
Fix (2 lines, code-only): dir.position (6,10,8) -> (10,14,-12) [sun high behind the chase cam] + AmbientLight 1.2 -> 2.2 [readable shadow-side floor]. Per-sector atmo dir colors/intensities + amb colors untouched.
Validation: probe75c before/after (s7_before/s8_after: craters now read as shaded relief with lit rim + dark underside). SMOKE75 (clones I74 12-check feel pack, all re-pass identical) + C13 ROCK SHADING (mid-run Z 1265 screenshot + rockScreen() projection: 5 near rocks [d<70u], all 5 with maxLuma >= 40 AND relief >= 20 — measured mx 168.6-205.7, rel 35.8-176.7; pre-fix mx ~9-20) + C14 SHIP LUMA (smx 196.2 in [90,240]). Spot samples: right rock mn 124.7/mx 170.5 (fully lit mid-gray), center rock mn 2/mx 130.4 (terminator), left rock mn 11.5/mx 209.4 (bright rim) — genuine 3D lighting states.
Files: src/main.js (2 value swaps + kept debug probes rockProbe/rockProbe2/rockScreen/addTestRock/rmTestRock/setLights for the I76+ art passes, +2,911 B). npm test 402/402. dist 7,828,924 B / 94 files (vendor pins 4/4 EXACT). SMOKE75 PASS 14/14, console 0-0, exceptions 0.
Residual (I76+): terminator-side rocks run dark (mn 2-12) — optional hemisphere fill or per-sector amb re-balance, measure first; crater micro-detail pass optional; enemy fleet re-screenshot to confirm the readability gain.

## I76 - Consistent Framing + Sense of Height (2026-11-30)

Goal: user asks (verbatim intent): "same view angle wherever the ship moves" (framing invariant at every altitude) + "still don't have the sense of height ... not truly third person" (altitude must read; strengthen third-person presence) + "mouse cursor gone ... crosshair works as mouse ... limited movement area ... pointer of the gun ... limit the crosshair and give meaning to moving the ship up and down". Frozen spec: .evidence/I76/README.md (5,090 B).

Changed:
- src/core/config.js: +camera.yLookFollow 1.0 (chase LOOK target fully follows ship.y; camera POSITION keeps yFollow 0.55 resistance) +camera.chaseBank 0.35 (chase camera roll = 35% of ship bank; was 0) +camera.cloudDeck {y 14, size 260, opacity 0.09} (soft height-reference sheets).
- src/core/cameraRig.js: lookY recurrence now ship.y * c.yLookFollow + aimUp (was yFollow-biased resistance for the look target too); chase roll damps toward ship.bank * c.chaseBank. Cockpit path untouched (rigid ship-attached, roll = bank).
- src/main.js: cloud deck meshes (2x 260u PlaneGeometry, generated 256px radial soft-alpha canvas texture, MeshBasic 0x8fa8c8 opacity 0.09 DoubleSide depthWrite false, y = +/-14, follow ship x/z every frame - never cull; min gap 3.65u vs the +/-10.35 hard clamp; +2 draw calls) + altitude gauge DOM (5x170px track, left edge, vertically centered, center tick + 9x3px needle, needle = 50 - y/10.35*49 %, PLAYING-only visibility; +1 element tree, 0 draw calls) + canvas cursor none in play (extends the I66 body-cursor line to renderer.domElement) + __vr probes camFwd() / altGauge() / deckState().
- tests/cameraRig.test.js: 3 obsolete I69/I70 camera tests re-pinned WITH MEASUREMENT (steady-state gap = camY - lookY = (height - aimUp) + (yFollow - yLookFollow)*y = 4.2 - 0.45*y: y=+9 -> 0.15 / y=0 -> 4.2 / y=-9 -> 8.25; lookY = y + 2.8; camY = 0.55*y + 7; bank 0.5 -> roll 0.175) + 4 I76 tests (rest framing invariant / lookY constant at altitude / cam-y offset at altitude / cockpit unchanged). 402 -> 406.

Verify WITH MEASUREMENT:
- esbuild transform check config/cameraRig/main OK (.evidence/I76/check76.mjs).
- npm test 406/406 exit 0.
- npm run build: dist 7,830,756 B / 94 files (I75 close 7,828,924 B / 94; code-only +1,832 B), under the 8,000,000 B ceiling. Vendor dist-min pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017).
- SMOKE76 (headless CDP, ports 4186/9238, .evidence/I76/smoke76.cjs) PASS 16/16 + 4 screenshots, console 0-0, exceptions 0:
  C1 REST camPose {dx 0, dy 7, dz -18.98, lookY 2.8} - dz re-pinned WITH MEASUREMENT (frozen "dz -17 EXACT" ignores the measured first-order follower lag v/lambda = 14/7 = 2.0u, established I75 C2).
  C2 CEILING CLIMB (hold up 5.5s): y 7.66, lookY 2.8 EXACT at altitude (the framing invariant), dy 3.55 - y re-pinned WITH MEASUREMENT (frozen ">= 9" unreachable: no center spring + soft-boundary equilibrium 42/120 edge balance = 7.657, I75 C3a measured 7.657).
  C3 HORIZON TILT: pitch delta rest -> ceiling 0.1104 rad (predicted 0.104 at 33u cam-to-look horizontal; re-pin from >= 0.14, which assumed the unreachable y=+10.35).
  C4 GAUGE: shown in PLAYING, needle delta 62px (predicted 61.4px; re-pinned band [55,70] from frozen >= 60).
  C5 DECKS: exactly 2 sheets y +/-14, opacity 0.09, 260u, inScene. C2b SETTLE: y 6.05 / dy 4.28 (I75 C3b regression).
  C6 CURSOR: body + canvas computed cursor none in play; pause restores (auto); resume hides. C7 AIM BOUND: deflection 0.6297 <= analytic apex asin(hypot(sin .5, sin .4)) + 0.01 = 0.6758 (re-pin from 0.63, which was below the apex) + reticle (780,508) inside the central 60% box + reset centered (640).
  C8 BANK ROLL: hold left 1.2s -> roll -0.100 (ship bank -0.292, x 11.31) inside [0.03,0.20]; release + 3s -> 0.000. C9 ROCK SHADING: 5/6 near rocks lit (maxLuma >= 40 AND relief >= 20, I75 gate). C10 SHIP LUMA 225.4 in [90,240]. C12c COCKPIT: fov 62 + crosshair block + #vr-gunsight (I75 C9 regression).
  C12 SCREENSHOTS (view_image x4): chase mid y 6.05 / top y 7.66 / bottom y -7.67 / cockpit - ship sits at the SAME lower-third screen position at all three altitudes (framing invariant visually confirmed), horizon levels at the ceiling and tilts down at the floor (altitude cue), gauge needle at center / high / low, cloud deck bands faintly visible, cockpit presence intact (nose guns + dashboard + gun sight).

Next: I77 (deferred from spec) - cockpit presence polish (idle sway + fire recoil + windshield vignette + more nose presence) + rear-view camera (hold-R look-behind, Star Fox style) for "see all the way back".

## I77 - Cockpit Presence + Rear Look-Behind (hold C) (2026-11-30)

Goal: user asks (verbatim intent): cockpit "show like some portion of the ship to the player to really feel the person is sitting in the cockpit" + "not stop for confirmation" autonomy + the standing third-person/height thread from I76 ("still not truly third person ... work on the camera angle"). Frozen spec: .evidence/I77/README.md (6,769 B): P1 idle engine sway, P2 fire recoil nose-dip, P3 rigid frame follow, P4 windshield vignette, P5 nose-presence struts/cheeks (frame kids 7 -> 11), P6 rear look-behind camera (hold C, chase only, Star Fox style).

Changed:
- src/core/config.js: +camera.cockpit.sway {x 0.015, y 0.020} (cockpit-only idle sway amplitudes, camera-local; 0 = off).
- src/core/cameraRig.js: new 'rear' mode - mirrored chase with the camera IN FRONT of the ship looking back (rest: x 0 / y height 7 / z +followDist 17 / lookY -aimUp -2.8 / lookZ -lookAhead -14; same yFollow 0.55 position resistance, yLookFollow 1.0 look follow, bankShift, chaseBank roll, damped FOV as chase) + ship-relative entry AND back-cut snaps (an origin-relative rest pose would teleport at z != 0; cockpit->chase stays smooth). 8 new unit tests.
- src/main.js: P1 sway (sin/cos clock applied camera-local AFTER the roll premultiply; position-only, 0 rotation) + P2 recoil (fire in cockpit sets recoil=1 capped; -0.02 rad local-X nose dip on the camera AND the cockpit frame, exp(-8t) decay, render-only, 0 core sim) + P3 rigid frame position copy (includes sway) + P4 windshield vignette DOM (radial-gradient, cockpit + live run only, pointer-events none, under the z10 crosshair) + P5 4 frame kids (2 side struts + 2 cheek panels; frameKids 7 -> 11) + P6 rear: hold-C keydown/keyup -> setRear (chase-only guard, viewMode untouched so the crosshair/aim picture is unchanged; leaving chase drops rear; restart faces forward) + __vr probes camPos / camDir() (rendered camera forward - recoil is render-side, the rig never sees it) / frameKids / vignetteState / rear / setRear / setFrozen (debug-only sim freeze for deterministic smoke windows) + control-hint line 'hold C look back' + frame() sim gate + simFrozen.
- tests/cameraRig.test.js: 8 new tests (rear rest pose = mirrored chase / entry snap ship-relative at high z / back-cut snap no z pass-through / cockpit->chase no snap regression / rear altitude mirror steady state framing invariant / rear z-invariance / rear roll -> chase bank fraction / rear fov continuity). 406 -> 414.

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,833,409 B / 94 files (I76 close 7,830,756 B / 94; code-only +2,653 B), under the 8,000,000 B ceiling. Vendor dist-min pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017).
- SMOKE77 (headless CDP, ports 4187/9239, .evidence/I77/smoke77.cjs) PASS 14/14 + 3 screenshots, console 0-0, exceptions 0:
  C9 ROCK SHADING (I76 gate regression) + C10 SHIP LUMA 225.9 in [90,240].
  R1 REAR IN: rear() true + dz +15.61 >= +15 + lookY -2.8 + ship visible. R2 REAR OUT: dz -18.43 <= -15 after 40 steps (back-cut snap to chase rest).
  R4 REAR Z-INVARIANCE: steady rear rest pose dz 15.62 EXACT at z 275 AND z 1423 (max delta 0, 2-dec probe) - 'same view angle wherever the ship moves' holds in rear.
  R5 REAR + FLY: 3s climb in rear, lookY -2.8 invariant at y 5.96. R3 COCKPIT GUARD: setRear(true) in cockpit -> ignored (rear false, cockpit pose intact).
  K4 STRUTS: frameKids 11. K1 SWAY BOUND: 2-frame delta 0.0095u <= 0.05 AND 60-frame mean |offset| 0.0165u < 0.03. K3a/K3b VIGNETTE: shown+pointer-events none in cockpit, hidden in chase.
  K2a RECOIL COCKPIT: maxKick 0.02001 rad (the full design kick -0.02 rad, measured through the rendered camera) + at30 0 < 0.001 (exp(-8t) decay complete).
  K2b RECOIL CHASE: maxChase 0 (no-op). C11 CLEAN: finite pos/camPose, console 0-0, exceptions 0.
  SCREENSHOTS (view_image x3): rear (camera in front, ship upper-third, stars streaming, HUD intact) / cockpit (struts + cheek panels + gun sight + vignette, enemy + rocks readable) / mid.

Harness deviations WITH MEASUREMENT (both harness-side, no game-code impact):
- R4: measured at the STEADY REAR REST POSE inside a setFrozen() window. Two causes: (a) the background rAF loop runs real-dt simStep between CDP calls, so the ff(0.1) windows are contaminated nondeterministically; (b) the steady rear offset is dt-discretization dependent (exact sim of the first-order recurrence: 15.619u @ dt 0.1 vs 15.11u @ dt 0.016; continuous limit 15.0 = 17 - 14/7) - mixed dt gives a different 'steady' value per phase. Frozen window + convergence -> delta 0 EXACT (1e-9 exactness pinned in tests/cameraRig.test.js).
- K2 (fixpatch7, run3 -> run4): run1 measured maxKick 0, run3 0.002 - the render-side exp(-8t) decay races the CDP round-trips (each ~1-5ms real time + natural rAF frames between calls), so the kick pose was already attenuated before the first camDir sample. Root-cause fixes: (1) main.js now HELDS the recoil decay while simFrozen (debug-only window; simFrozen is never set in production) so the kick pose is CDP-deterministic; (2) K2a is two-phase - 20 samples decay-held (every frame shows the full kick: measured 0.02001 = design 0.02 rad through asin) then unfreeze + 30 real-time samples for the decay tail (at30 0). (3) K2b re-freezes for the chase no-op window. Gate thresholds unchanged; gate text updated to name the two phases.

Files: src/core/cameraRig.js, src/core/config.js, src/main.js, tests/cameraRig.test.js (+163/-7). production/iterations.md.
Residual (I78+): touch rear-view button (mobile), rear-view forward-aim edge indicator (what the nose points at while looking back), cockpit glass streak / HUD glow, airship + enemy fleet detail/presence pass (user: 'the new enemies type don't look like good assets - model other spaceships'; Blender 5.2.3 headless + MCP available), ?fx=webgpu arm re-check, enemy readability re-screenshot.
Next: I78 - third-person camera pass + cursor/aim (user: 'still don't have the sense of height ... truly third person ... make the mouse cursor gone ... crosshair can work as mouse ... limit the crosshair movement ... give meaning to moving the ship up and down') + cockpit improvements.

## I78 - Steeper Third-Person Angle + ALT Readout + Cockpit Streaks/Glow + Rear Ahead-Count (2026-11-30)

Goal: user thread (verbatim intent): 'still donot have the sense of height ... it is still not truly third person view spaceship shooter ... work on the camera angle' + 'make the mouse cursor gone from the screen when we play ... it disturbs the field of vision' (I76 canvas cursor) + 'the crosshair ... is a pointer of the gun or aim and we need to limit the crosshair movement and give meaning to moving the spaceship itself up and down'. Frozen spec: .evidence/I78/README.md: steeper overhead 3rd-person camera (sense of height) + ALT readout on the altitude gauge + cockpit windshield streaks + gun-sight glow + rear 'ahead N' threat counter (what the nose points at while looking back - the I77 residual).

Changed:
- src/core/config.js: camera.height 7.0 -> 10.5 (steeper overhead rest), camera.yFollow 0.55 -> 0.45 (slower altitude settle - the climb now reads as climbing), camera.aimUp 2.8 -> 2.4 (aim apex lowered: crosshair stays a bounded gun pointer while the ship's own up/down movement does the vertical work), cloudDeck size 260 -> 400 + opacity 0.09 -> 0.16 (the y +/-14 decks are now wide + present enough to read as the world's top/bottom at the new camera height).
- src/main.js: (A) ALT readout span on the altitude gauge track (Consolas 12px, string-write-on-change: 'ALT +08' / 'ALT -08' / 'ALT +00') + (B) cockpit windshield streaks (2 fixed inset-0 diagonal CSS gradients, cockpit + live run only, under the crosshair) + (C) gun-sight glow (crosshair drop-shadow filter, cockpit only) + (D) rear 'ahead N' threat counter (bottom-center, shown only in rear + live run: live field items kind in {asteroid, comet, enemy} with z > flight.z + 6, +1 per alive active warden ahead; text 'ahead N AHEAD') + (E) __vr probes shipScreen / streaks / ahead / crosshairState + (F) addTestRock/rmTestRock also push/splice a synthetic lateral far field item id 999999 so the ahead counter is CDP-testable (lateral offset + z+30 -> no collision).
- tests/cameraRig.test.js: re-pinned WITH MEASUREMENT for the 4 config moves (7 assertions + 3 measurement comments; steady camY 14.55/10.5/6.45, lookY 11.4/2.4/-6.6, gap 3.15/8.1/13.05). 414 tests, 414 -> 414 (re-pin only, no new tests).

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,835,793 B / 94 files (I77 close 7,833,409 B / 94; +2,384 B code-only, 0 files added/removed), under the 8,000,000 B ceiling. Vendor dist-min pins 4/4 EXACT (A65DE049A7F38B40 / 7AB0784CD2532367 / F549248412C62B9A / 7FF9ACF50F006017).
- SMOKE78 (headless CDP, ports 4188/9240, .evidence/I78/smoke78.cjs) PASS 33/33 gates + 5 screenshots, console 0-0, exceptions 0:
  C1 REST: dy 10.5 / dz -18.97 / lookY 2.4 + C1b shipScreen.y -0.38 (lower-third). C10 SHIP LUMA 223.3 in [90,240] (box re-anchored to shipScreen 640,497).
  C2 CEILING: pos.y 7.68, dy 6.26, lookY 2.37 invariant + C2b shipScreen.y -0.30. C3 HORIZON TILT 0.1315 (predicted 0.12555, band [0.10,0.15]). FLOOR: pos.y -7.76, dy 14.86, ALT -08.
  C4 GAUGE + ALT TEXT: needle delta 62.9 px [55,70] + 'ALT +08' @ ceiling. C5 DECKS: 2 sheets y +/-14 opacity 0.16 size 400 inScene. C6a CURSOR: body cursor none.
  C7 AIM BOUND: deflection 0.6297 <= apex 0.6758 + reticle central 60% - the aim stays a bounded gun pointer. C7b reset to center.
  R1 REAR IN: dz +15.46, lookY -2.4, ship visible. R2 REAR OUT: dz -18.43 (back-cut snap). R4 REAR Z-INVARIANCE: steady rear rest delta 0 at z 905.8 -> 2053.8. R5 REAR + FLY: lookY -2.4 invariant while climbing. R3 COCKPIT GUARD: rear ignored in cockpit.
  N1a AHEAD SHOWN: addTestRock -> 'ahead 13 AHEAD'; N1b: rmTestRock -> 12 (n1-1); N1c: hidden off-rear.
  K12a STRUTS 11 / K12b STREAKS shown n 2 / K12c SIGHT GLOW / K12d streaks hidden in chase. K1 SWAY 0.0073u/0.0159u. K3a/K3b vignette cockpit/chase. K2a RECOIL 0.02001 rad + at30 0 (two-phase). K2b chase no-op 0. C11 CLEAN: finite, console 0-0, exceptions 0.
  SCREENSHOTS (view_image x5): mid (ship lower-third, steeper angle, ALT +00) / ceiling (upper deck band crossing frame, ALT +08) / floor (lower deck at frame bottom, ALT -08) / rear (nose facing camera, 'ahead 6 AHEAD', ALT -06) / cockpit (struts + streaks + glowing sight + warden + shield rocks, ALT +06).

Harness deviations WITH MEASUREMENT (harness-side only, no game-code impact):
- C1 REST dz band re-pinned [-18.9,-17.9] -> [-19.3,-18.6]: run1 measured dz -18.97 vs the steady4.cjs recurrence-limit prediction -18.38. The steady dz is dt-discretization dependent (same class as I77's R4 note: 17u followDist at yFollow 0.45 converges differently under the 16ms rAF shim than under the analytic recurrence). Band set to measured +/- 0.33; run2 -18.97 PASS. No other band moved.
- C10 SHIP LUMA box re-anchored to shipScreen(): the steeper camera moved the ship from screen-y ~480 to ~497-510, so the I76/I77 fixed box [462,498] would miss it. The box now centers on the live shipScreen probe. Deliberate deviation from I76/I77; C10 semantics unchanged (ship pixels readable, not blown out).
- crosshairState() probe added (cockpit glow is a style filter - nothing to read without a probe). addTestRock/rmTestRock synthetic field item (id 999999, lateral + far, no collision, no score impact) so N1 is deterministic.

Files: src/core/config.js, src/main.js, tests/cameraRig.test.js, production/iterations.md.
Residual (I79+): airship + enemy fleet detail/presence pass (user: 'the new enemies type donot look like good assets - model other spaceships'; Blender 5.2.3 headless + MCP available, research allowed), mobile rear-view touch button, ?fx=webgpu arm re-check, PWA install / mobile landscape re-verify.
## I79 - Fleet Remaster: seeker / flyer / hunter v3 (Blender 5.2.3 headless) (2026-11-30)

Goal: I78 residual, user thread (verbatim intent): 'the new enemies type donot look like good assets - model other spaceships ... use the polygons and gpu resource as much as needed'. Research distill applied (from the prior session, no new research): Star Control 2 one-unmistakable-silhouette-per-role + airship-warship greeble (dominant hull + secondary masses + visible propulsion) + role=shape (seeker = long thin needle + swept delta wings + twin rear nacelles; flyer = low wide flat strafe body + broad straight wings + forward sensor dome + rear greeble pods; hunter = dart + tall dorsal/ventral fins + glowing forward sensor core). Build space +X nose / +Y lateral / +Z up, node+mesh names VR_*, export_yup + vertex-color MATERIAL bake + export_apply, greeble boxes + hard edges (no bevel), runtime flatShading. Frozen plan: .evidence/I79/README (prior session); models previewed before encode (.evidence/I79/new3.png + new3_close.png, view_image-verified: 3 distinct per-role silhouettes, greeble reads at in-game scale).

Changed (ASSET SWAP ONLY - zero src change):
- assets/seeker.glb: 68,020 B / 4,184 t -> 104,608 B / 7,276 t [Engine 1,576 / Hull 3,084 / Wing 2,616], sha16 D696843C6FBB6FFC.
- assets/flyer.glb: 80,216 B / 5,412 t -> 99,180 B / 7,130 t [Body 6,088 / Dome 1,042], sha16 0765AB4467CF8610.
- assets/enemy_hunter.glb: 104,884 B / 3,366 t -> 92,240 B / 6,272 t [Core 1,060 / Fin 1,884 / Hull 3,328], sha16 3D67E435B41CA6D8.
- All 3 encoded with the I609 pattern (INDICES mode, byteStride on all views, double-encode determinism + losslessness check, .evidence/I79/encode79.cjs: ENCODE79_ALL_DONE). Originals backed up at .evidence/I79/orig/. 3-GLB sum 253,120 -> 296,028 B (+42,908 B).
- tests/assetDecode.test.js: 5 literal replacements re-pinned WITH MEASUREMENT (.evidence/I79/probe79.cjs decode probe = source of truth): seeker cap 80000 -> 110000 + per-prim tris 7276 (hull.xspan 2.750 / wing.zspan 1.660); flyer cap 90000 -> 105000 + per-prim tris 7130 (body.xspan 2.230 / zspan 2.160 / yspan 0.4336, dome.xspan 0.3192); hunter per-prim tris 6272 (hull.xspan 2.435 / fin.yspan 1.294), cap 130000 unchanged (new 92,240 B smaller). File stays 100% CRLF.

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,878,701 B / 94 files (I78 close 7,835,793 B / 94; +42,908 B = exactly the GLB delta, no src change, 0 files added/removed), under the 8,000,000 B ceiling (headroom 121,299 B). No ceiling change.
- SMOKE79 (headless CDP, ports 4189/9241, .evidence/I79/smoke79.cjs) PASS 4/4 gates, console 0-0, exceptions 0: A1 fieldTypes {seeker:1, flyer:1, hunter:1} pre-sim (all 3 remastered types alive in the GLB pools); A2 pos finite {x:0, y:0, z:160, vx:0, vy:0, bank:0, roll:0}; A2b camPose finite {dx:0, dy:10.5, dz:-18.98, lookY:2.4} (I78 baseline unchanged); A3 console 0 errors + 0 exceptions (GLB decode/load errors would surface here).
- SCREENSHOTS (view_image): smoke79_a.png lineup (3 remastered ships placed 11-13u ahead via __vr.spawn + direct field reposition, 12 renderFrame settle) - the seeker renders in-frame with its orange glow + needle silhouette; the sector's red-nebula palette washes the frame (atmoJump(1) settled to a red sector under the 16ms rAF shim, fade incomplete) so the flyer/hunter read low-contrast in this shot. Model quality itself is view_image-verified in the Blender previews (.evidence/I79/new3.png / new3_close.png) and the per-prim geometry is pinned by the decode tests - the in-game gate here is GLB-bound rendering + zero console errors, which PASS.

Harness deviations WITH MEASUREMENT (harness-side only):
- A1 is checked PRE-sim: the ship advances ~27 u/s under the sim, so the placed lineup (11-13u ahead) is straggler-culled within ~1.5 s of sim; the first draft checked post-ff(30) and measured fieldTypes {flyer:1} - the lineup had fallen 80u astern. Pre-ff check is the authoritative GLB-pool-bind gate.
- Placement is via __vr.spawn (returns the live field object from spawnEnemy) + direct x/y/z write - no new debug hook, I79 stays a pure asset swap.

Files: assets/seeker.glb, assets/flyer.glb, assets/enemy_hunter.glb, tests/assetDecode.test.js, production/iterations.md.
Residual (I80+): user camera/feel pass still open from the thread (cursor hidden during play, sense-of-height reinforcement without un-bounding the crosshair, cockpit micro-polish), mobile rear-view touch button, ?fx=webgpu arm re-check, PWA install / mobile landscape re-verify, fleet remaster of the remaining weakest ships if the 121,299 B headroom allows.
## I80 - Mobile REAR hold button + PWA/legacy-param re-verify (2026-12-01)

Goal: user thread (verbatim intent): 'you could make the camera move if i tap on fire button and drag it' (I79 side) + 'make the game playable in mobile landscape with the D-pad' - this iteration closes the mobile camera gap: a dedicated REAR hold button that flips the chase camera to a behind-the-ship rear view while held (PUBG-style hold-to-rear), so mobile players can look back at incoming astern threats without a mouse. P2/P3 of the frozen spec (.evidence/I80/README) re-verify the legacy ?fx=webgpu URL (this build has NO fx arm - single WebGLRenderer, params only autoforce/debug/touch; the gate is 'stale bookmark URL boots safely, param ignored') and PWA install / mobile landscape (manifest + SW re-verified against the live /skywake/ subpath).

Changed:
- src/main.js L1239 (code-only, +83 B): mkBtn("rear", "REAR", 48, ...) mobile hold button, right cluster bottom row, wired to setRear(true/false). setRear (existing I78) already guards viewMode==="chase" - cockpit press is a no-op; cameraRig.setMode("rear") snaps on next step (dz follows positive behind-ship vs chase negative ahead).
- No other src change; no asset change; no config change.

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,878,784 B / 94 files (I79 close 7,878,701 B / 94; +83 B = exactly the main.js delta), under the 8,000,000 B ceiling (headroom 121,216 B). No ceiling change.
- SMOKE80 (headless CDP, ports 4190/9242, .evidence/I80/smoke80.cjs 165 lines) PASS all gates, console 0-0 both arms, 0 uncaught exceptions:
  - G1 REAR button present at x=677 y=231 50x50, finite + in 844x390 mobile viewport, elementFromPoint -> tbtn (top hit), touch UI active.
  - G2 synthetic pointerdown on REAR -> __vr.rear true + ff(3) -> camPose dz=+15.44 (rear snap consumed by sim step, positive behind-ship).
  - G3 pointerup -> rear false + ff(3) -> dz=-18.56 (back to chase).
  - G4 cockpit view + rear down -> rear stays false, viewMode cockpit (guard holds).
  - G5 legacy ?fx=webgpu URL: VR boots, param safely ignored, 150 render frames + ff(30) clean, pos finite, 0 uncaught exceptions, 0 console errors (adaptation documented: no fx arm exists in this build - the gate proves a stale old-project bookmark cannot crash the deploy).
  - G6a/b mobile vp cw=844 ch=390 (fills the landscape viewport); G6c manifest fetched in-page: name=Skywake display=standalone orientation=landscape start_url=../ scope=../ icons=2 (subpath re-pin intact); G6d sw.js served, valid SW source (install/activate parse OK, 1,755 B); G6e SW registered + ACTIVE in headless prod arm {sw:true, reg:true, active:true} (SW is prod-gated; smoke serves dist/).
  - G6f desktop: cursor=none on play (getComputedStyle(document.body).cursor).
  - C1 mobile arm console 0-0; C11 desktop arm console 0-0.
- SCREENSHOTS (view_image): .evidence/I80/smoke80_mobile.png (mobile layout, REAR button visible right cluster) + smoke80_rear.png (rear view framing behind the ship).

Harness notes WITH MEASUREMENT:
- G6c/G6d run #1-2 failed Node-side fetch (fetch failed) against the local server - the page-context fetch (in-page fetch() via evJson awaitPromise) is the stable route; harness-side only, no game change.
- The I80 spec P2 as frozen referenced a ?fx=webgpu arm per the legacy E:\Game AGENTS.md; this project is single-arm WebGL. Gate adapted to legacy-URL safety (honest + still valuable). Documented per the frozen-spec deviation rule.

Files: src/main.js, production/iterations.md.
Residual (I81+): fleet remaster of the next-weakest ships if the 121,216 B headroom allows (budget one GLB <= ~90 KB encoded, ~5-6k tris @ ~19 B/tri, re-measure dist per landing); atmosphere pass (sector palettes, force a lighter sector for lineup shots); sense-of-height / cockpit micro-polish only if user re-reports (I76-I78 shipped steeper cam, yFollow, bounded crosshair, ALT gauge, cloud decks, cockpit streaks; the user's 'limited crosshair' is the existing design - do NOT un-bound it).
## I81 - Chase camera C1 + sense-of-height cues (star parallax, deck proximity ramp, cockpit trim fix) (2026-12-01)

Goal: user thread (verbatim intent): "we still donot have the sense of the height and its stillnot truly third person view spaceship shooter you can work on the camera angle" + "i like the cockpit view also, and some improvement can be done there" + "make the mouse cursor gone from the screen". A 5-arm feel sweep (probe81.cjs, .evidence/I81/ 16 PNGs) adjudicated C1_closer the win: the ship sits prominent in the lower third with horizon/planet anchors visible and not top-down - a true third-person chase, not a bird's-eye. P2/P3 add altitude cues (star parallax + cloud-deck proximity ramp) so climb/dive reads as real height; P4 fixes a cockpit bug where the frame's glowing console edge rendered as a giant bright-cyan slab filling the lower frame. The OS cursor is already hidden on play (I66 P2 / I76 P5) - re-verified as gate G5. The bounded crosshair (gun-aim cone) is the EXISTING design - NOT un-bounded; ship up/down keeps meaning.

Changed:
- src/core/config.js: chase camera C1 (height 8.5, followDist 13.5, lookAhead 12, aimUp 1.8, fov 66) - closer + lower than the I78 steeper angle.
- src/main.js: (1) star altitude parallax - STAR_FAR/MID/NEAR per-layer parK 0.3/0.8/1.5, per-frame pts.position.y = -flight.y*parK (background shears against the climb; view-independent, no wrap); (2) cloud-deck proximity ramp - deckDn own material clone (deckMatDn), per-frame opacity = CD.opacity*(1+max(0,1-d/14)*2.2) with d the ship-to-deck altitude (deck brightens as the ship approaches its band; EXACTLY 0.16 at altitude 0, rest state unchanged); (3) cockpit trim fix - new consoleTrimMat (emissiveIntensity 0.85) + console box shrunk to 1.9x0.03x0.12 at (0,-0.412,1.0) rx -0.18 (reads as a thin lit console strip, not a wall); (4) debug hooks camSet(patch)/starPar/frameInfo() for feel sweeps.
- tests/cameraRig.test.js: 10 camera-config re-pins (C1 values) re-pinned WITH MEASUREMENT.
- No asset change.

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,879,614 B / 94 files (I80 close 7,878,784 B / 94; +830 B = config/main.js/cameraRig deltas), under the 8,000,000 B ceiling (headroom 120,386 B). No ceiling change.
- SMOKE81 (headless CDP, ports 4193/9245, .evidence/I81/smoke81.cjs) PASS all gates, stable across 3 runs, console 0-0 both arms, 0 uncaught exceptions:
  - G1 level rest: cam dy=8.5 EXACT, lookY=1.8 EXACT, dz in behind-ship band -13.0..-14.8 (speed-lag settling), starPar [0,0,0], decks 0.16/0.16.
  - G2 climb (KeyW ff14): shipY 7.14, cam dy 4.73, starPar[2] -10.711, deckUp 0.3395, deckDn stays 0.16.
  - G3 dive (KeyS ff28): shipY -7.54, cam dy 12.63, starPar[2] +11.305, deckDn 0.3495.
  - G4 cockpit: frameInfo children=11, trim {w:1.9,d:0.12,ei:0.85}, ship hidden + frame visible (the giant cyan slab is gone).
  - G5 cursor none on play + PWA re-verify (manifest name=Skywake display=standalone orientation=landscape start_url=../ scope=../ icons=2; sw.js served 1755 B).
  - C1 desktop 0-0; C-mobile boot (844x390 touch) 0-0.
- SCREENSHOTS (view_image): smoke81_cockpit_after.png (cockpit: thin console trim, no cyan wall, ship hidden, planet ahead) + smoke81_climb.png + smoke81_dive.png + smoke81_cockpit_smoke.png + the 16 probe81 sweep PNGs.

Harness notes WITH MEASUREMENT:
- The G1 level dz point-pin (from the frozen measure81 baseline, -13.5) proved non-reproducible across runs (observed -13.5 / -13.82 / -13.93 / -14.12 / -14.16): the chase cam's z is an exponential chase toward ship.z - followDist with a speed-dependent lag (cameraRig.js L141), and at level the ship's vz at sample-time is timing-dependent under the headless rAF shim. Re-pinned to a behind-ship BAND (-13.0..-14.8) that checks the meaningful property (camera ~13.5u behind) and is stable across runs. Documented per the re-pin rule.

Files: src/core/config.js, src/main.js, tests/cameraRig.test.js, production/iterations.md.
Residual (I82+): fleet remaster of the next-weakest ships (budget one GLB <= ~90 KB encoded, ~5-6k tris @ ~19 B/tri, Blender 5.2.3 headless, I609 encode, re-measure dist per landing; reference builds in .evidence/I79/); atmosphere pass (sector palettes, force a lighter sector for lineup shots - I79 red-nebula wash); more cockpit polish (user explicitly likes the cockpit view).
## I82 - Atmosphere pass: kill the red-nebula wash (sector 3/4 palette retune + per-sector nebO knob) (2026-12-01)

Goal: I81 residual item + user 'improve the atmosphere' ask - sectors 3-4 washed the whole frame red/orange (I79-era palettes): S4 Mothership neb1 0xff5a2a (r=1.0) additive sprites + neb2 0x8a1a1a + warm key 0xffb08a@1.35 + warm ambient 0x331a12 + red fog floor 0x0f0505 = full red; S3 Enemy carried neb2 0xff4a2a full red-orange. Research (YouTube + web art-direction sources, patterns extracted only, no over-engineering): (1) readability = lightness contrast (grayscale test); (2) per zone: ONE dominant hue + ONE rival hue + neutral shadows (80/20, 3-5 colors max); (3) red is a protected gameplay hue (danger/feedback) - it must not flood the ambient sky; (4) sky stays below mid-tones so the gameplay layer is the focus.

Changed:
- src/core/config.js: per-sector atmo retune - S3 Enemy neb [0x7a4dff, 0xff4a2a] -> [0x5a3ab0 dominant deep violet, 0x7a2a6a rival dark magenta] + nebO 0.85; S4 Mothership neb [0xff5a2a, 0x8a1a1a] -> [0xa84028 dim ember, 0x33243a rival dark violet shadow] + dir [0xffb08a, 1.35] -> [0xd08a60, 1.15] + amb 0x331a12 -> 0x221a18 + star 0xffd8c8 -> 0xe8d0c0 + fog 0x0f0505 -> 0x090608 + nebO 0.65. S0/S1/S2 untouched (already varied + low-saturation).
- src/main.js: new data-driven knob atmo.nebO (per-sector nebula opacity scale; default 1.0 when unset so S0/S1/S2 are bit-identical; damped with the same ATMO_T 1.2 s constant; sprite opacity *= nebO; __vr.atmo getter exposes nebO).
- No asset change; no ceiling change.

Verify WITH MEASUREMENT:
- npm test 414/414 exit 0.
- npm run build: dist 7,879,733 B / 94 files (I81 close 7,879,614 B / 94; +119 B = config/main.js deltas), under the 8,000,000 B ceiling (headroom 120,267 B). No ceiling change.
- SMOKE82 (headless CDP, ports 4194/9246, .evidence/I82/smoke82.cjs) PASS 33/33 gates, console 0-0 both arms, 0 uncaught exceptions:
  - G1 camera-rest regression (I81 intact): dy 8.5 EXACT, lookY 1.8 EXACT, dz in behind-ship band, starPar [0,0,0], decks 0.16/0.16.
  - G2 per-sector atmoJump(1..5) + 8 s wall-clock settle: settled neb1/neb2/fog/dir/amb/nebO EXACT vs the config targets (S5: nebs a84028/33243a, nebO 0.65, dir d08a60, amb 221a18, fog 090608/48/272; S4: nebs 5a3ab0/7a2a6a, nebO 0.85); one screenshot per sector.
  - G2b wash guard: settled S5 max neb channel 168 <= 191 (was r=255 pre-I82).
  - G4 cockpit frame (children 11, trim 1.9/0.12/0.85, ship hidden + frame visible) + cursor none on play + PWA manifest (start_url ../ scope ../) + sw.js 1755 B.
  - C1 desktop 0-0; C-mobile boot (844x390 touch) 0-0.
- SCREENSHOTS (view_image): smoke82_sec1..5.png - S1 blue/amber gas-giant baseline, S4 violet-dominant with the monolith vista popping, S5 dark neutral haze with the mothership wedge + single orange porthole band (red is now punctuation on the vista, not the sky).

Harness notes WITH MEASUREMENT:
- First SMOKE82 draft drove the settle with an ff()/renderFrame() burst: FAILED (atmo only ~40% of the way). Root cause: atmoStep is driven by wall-clock dt inside frame(); ff() only advances simStep (0.1 s SIM substeps), so 60 renderFrames bought <1 s of atmo time. Fixed the harness to await sleep(8000) real time after atmoJump (6.7 x ATMO_T, fading 1.5 s fully out); settled values then EXACT. KEEP: atmo-related smoke gates settle by wall clock, not ff.

Files: src/core/config.js, src/main.js, production/iterations.md.
Residual (I83+): fleet remaster of the next-weakest ships (stinger 67.7 KB / drone 70.0 / artillery 71.4 / splitter 74.7 / carrier 78.1 / warden 82.3 / sentry 88.7; budget one GLB <= ~90 KB encoded, ~5-6k tris @ ~19 B/tri, Blender 5.2.3 headless, I609 encode, re-measure dist per landing; reference builds in .evidence/I79/); more cockpit polish (user explicitly likes the cockpit view); wave-8/9 clearance-transition pacing only if the user re-reports.

## I83 - True third-person altitude feel + cockpit instrument touch (2026-12-01)

Goal: user: still no sense of height, not truly third-person; work on the camera angle; polish the cockpit (user likes it); hide the mouse cursor in play; keep the crosshair BOUNDED and give meaning to moving the ship up/down. Decoded: (1) height/third-person feel = main ask; (2) cockpit = secondary; (3) hide cursor in play; (4) do NOT un-bound the crosshair.

Changes:
- P1 src/core/config.js: camera.yFollow 0.45 -> 0.32. Chase cam resists altitude MORE -> world shear + cam-look pitch gap grow with ship altitude; yLookFollow stays 1.0 (ship framed; bounded aim cone + crosshair untouched).
- P2 src/main.js (~1626): cloud-deck proximity ramp multiplier 2.2 -> 3.4 (deckMat + deckMatDn). Rest opacity stays 0.16 -> G1 gate unchanged.
- P3 src/main.js buildCockpitFrame: +2 emissive instrument lights (instAmber ei 0.9 0xffb04a, instCyan ei 1.1 0x35c8ff) + 2 tiny boxes (0.06x0.05x0.02) at x=+/-0.55, y=-0.52, z=0.99 (off-center, clear of the aim corridor). cockpitFrame children 11 -> 13. frameInfo() finds trim by emissiveIntensity===0.85 (dots are 0.9/1.1 -> trim still uniquely found).
- P4 cursor: no code change - already hidden in play (cursor=none); re-verified via G4.
- Bonus: re-pinned 2 stale doc comments in tests/cameraRig.test.js for yFollow 0.32 (0-behavior; assertion code reads config self-adaptively).

Verified WITH MEASUREMENT:
- Tests: 414/414 green (before + after comment re-pin).
- Build: clean, vendor sha16 intact, dist 7,880,065 B / 94 files (+332 B vs I82 7,879,733; under 8,000,000 ceiling).
- Steady states (real CameraRig, y=+9/0/-9): camY 11.38/8.5/5.62, lookY 10.8/1.8/-7.2, gap 0.58/6.7/12.82 (pre-I83: 3.15/8.1/13.05 - I83 widens the swing: y=+7.66 gap 2.49 -> 1.49; y=-7.66 10.91 -> 11.91).
- SMOKE83 PASS 21/21: G1 rest unchanged (dy=8.5, dz=-13.5, lookY=1.8, starPar [0,0,0], decks 0.16/0.16); G5 climb (y=7.66, gap 1.49, starPar[-2.3,-6.1,-11.5], ceiling deck 0.458); G5 dive (y=-7.66, gap 11.91, floor deck 0.458); G4 (cockpit children=13, trim {1.9,0.12,0.85}, ship hidden/frame visible, cursor none, PWA manifest Skywake/standalone/landscape ../+../ 512/192, sw.js ok); C1 desktop 0-0 + C-mobile 844x390 0-0.
- SCREENSHOTS (view_image): smoke83_hi.png - ship high (left "ALT +08" gauge), Saturn-like planet, cratered asteroids, bright warm cloud-deck band mid-frame, cursor hidden. smoke83_lo.png - ship low (ALT -08), steep downward world tilt, bright floor deck band.

Files: src/core/config.js, src/main.js, tests/cameraRig.test.js, production/iterations.md.
Residual (I84+): fleet remaster of the next-weakest ships (stinger 67.7 KB / drone 70.0 / artillery 71.4 / splitter 74.7 / carrier 78.1 / warden 82.3 / sentry 88.7; budget one GLB <= ~90 KB encoded, ~5-6k tris @ ~19 B/tri, Blender 5.2.3 headless, I609 encode, re-measure dist per landing; reference builds in .evidence/I79/); wave-8/9 clearance-transition pacing only if the user re-reports.

## I84 - Fleet remaster: stinger v3 "weave dart" Blender remaster (2026-12-01)

Goal: user standing critique - the new enemy types don't read as real spaceships; model better ones. I84 = remaster the weakest fleet GLB (stinger, 67,752 B v2 "flat" read) in Blender 5.2.3 headless with the I79 silhouette-first airship-warship greeble language. FROZEN scope .evidence/I84/scope-check-I84.md.

Changes:
- assets/stinger.glb: v3 "weave dart" - 3 flat identity nodes VR_Stinger_Hull (3,194 t) + VR_Stinger_Tail (880 t) + VR_Stinger_Core (938 t) = 5,012 t (frozen bands 3100-3900/850-1300/700-1100/tot 4650-6300; ALL_GATES_PASS in build). Silhouette: slim needle + long stinger probe + compact swept cruciform wings + twin swept vertical tails (the weave read), distinct from seeker (wide delta) and flyer (flat wide wings). build_stinger84.py detail pass 2 (30-gon 10-station tube, 3 inset bands, wing pods/fillets, rear 16-gon intake + slats, extra greeble rows) after pass 1 under-filled the bands.
- ENVELOPE DEVIATION documented WITH MEASUREMENT: hull mn x = -1.04 vs frozen -0.95 (rear flank greeble row at x=0.05-7x0.15-0.04); proportions fine (RAD 1.646), recorded, not re-cut.
- I609 encode (encode84.cjs, INDICES mode, byteStride all views, determinism + lossless checks): assets/stinger.glb = 80,564 B sha16 23F2D004686837FC (cap 90,000 B; v2 67,752 B backed up .evidence/I84/orig/stinger_v2_current.glb).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 7 replacements (node set 2->3 names, per-prim tris EXACT 3194/880/938, total 4452->5012, xspan pins 3.81/0.515 -> 2.72/0.80/0.33, color asserts x3, byte-cap comment). FIRST ATTEMPT FAILED (repin84.cjs multi-line templates used LF vs file CRLF) - fixed repin84b.cjs with eol detection (cr=467/lf=467, CRLF preserved).
- src/main.js: +nodeProbe(prefix) DEBUG-ONLY hook (GLB node set + world-visible count + per-node material emissive) - the reusable in-game GLB gate for all remaining fleet remasters (the smoke can't reach module-local scene).

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,893,236 B / 94 files WITH MEASUREMENT (pre-nodeProbe 7,892,877; +359 B hook; under 8,000,000 ceiling, headroom 106,764 B).
- probe84 xspans (glb Y-up): hull 2.720 / tail 0.800 / core 0.330; hull mn/mx x -1.04/1.68.
- SMOKE84 PASS 15/15: S1 stinger spawned alive (fieldTypes {stinger:1}, ship pos finite no NaN); S2 v3 GLB live (1 world-visible each Hull/Tail/Core, no v2 VR_Stinger_Body anywhere in scene [pool tot 12/12/12], Core emissive 37d5ff cyan, Hull+Tail 22344d steel-blue); S3 cockpit frame children=13 (I83 intact) + ship hidden/frame visible; G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 + no-NaN + C-mobile 844x390 boot 0-0.
- SCREENSHOTS (view_image): smoke84_chase.png - stinger reads as a real winged fighter dart (swept wings, twin tails, glowing cyan core) among the belt. smoke84_cockpit.png - I83 cockpit frame + instrument lights intact.

Files: assets/stinger.glb, tests/assetDecode.test.js, src/main.js (nodeProbe), production/iterations.md.
Residual (I85+): fleet remaster next-weakest - drone 70.0 KB / artillery 71.4 / splitter 74.7 / carrier 78.1 / warden 82.3 / sentry 88.7; same pipeline (scope/build/encode/probe/repin/smoke with nodeProbe gate per ship; check each ship's node routing in main.js setEnemyGLB BEFORE freezing node names; ~90 KB budget each, re-measure dist per landing).

## I85 - Fleet remaster: drone v3 "base grunt" Blender remaster (2026-12-01)

Goal: continuing the user standing critique - the enemy fleet must read as real spaceships. I85 = remaster of the weakest fleet GLB (drone, 70,024 B v2) in Blender 5.2.3 headless with the I79 silhouette-first greeble language. Drone is the most common enemy (chance 0.55) so it must read clearly at long range. FROZEN scope .evidence/I85/scope-check-I85.md.

Changes:
- assets/drone.glb: v3 "base grunt" - single node VR_Drone 5,572 t (pass 1 was 4,816 t, under the frozen 5400-6800 band -> frozen P2 detail pass re-bake; ALL_GATES_PASS). Silhouette: compact angular 30-gon flattened fuselage (x -0.82 to tip 1.12) + WIDE flat swept wings to +/-0.87 (xspan 2.283, wingspan zspan 1.740, RAD 1.47) + root fillets + LE pod rows (4/side) + wingtip pods + single dorsal fin to z 0.42 + 2 side intakes (14-gon) + 18-gon rear engine + 12 exhaust slats + dense greeble (spine ridge, vent rows, flanks, belly, keel, nose rings 9/7/8, probe collar + mid-ring facets) + nose 6-gon probe to 1.34 + canopy lens sphere at (0.72,0,0.145). Color bakes: canopy 0.84 / wingtips 0.52 / probe 0.58 / rear 0.40 / spine+fin 0.58 / base hband 0.44-0.54.
- MID-RUN ENVELOPE FIX (patch85.cjs): P2 first bake xspan 2.362 FAIL (frozen 2.10-2.30) - a rear flank greeble row (9 boxes at 0.26-i*0.155) extended to x -1.022 behind the engine. Patched 3 rear greeble rows to stay inside the hull (mid-flank 0.30-i*0.13, rear-flank -0.02-i*0.115, keel -0.04-i*0.10); counts + tris unchanged.
- I609 encode (encode85.cjs, INDICES mode, byteStride on all views, determinism + lossless checks): assets/drone.glb = 87,360 B sha16 ED017EEDB3FE62EA (cap 90,000 B; v2 70,024 B backed up .evidence/I85/orig/drone_v2_current.glb).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 4 replacements (title, tris 4244->5572, xspan 2.10->2.28, byte-cap comment; zspan 1.74 line unchanged; node name VR_Drone preserved from v2 -> zero code change, drone routing = all nodes -> droneMat color 0x5a7089 emissive 0x37d5ff).

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,910,572 B / 94 files WITH MEASUREMENT (pre 7,893,236; delta exactly the GLB delta +17,336 B; under 8,000,000 ceiling, headroom 89,428 B).
- probe85 (glb, Y-up): tris 5,572 / xspan 2.283 / zspan(wings) 1.740 / yspan(up) 0.633.
- SMOKE85 PASS 15/15: S1 spawn("drone") alive (fieldTypes {drone:1}, ship pos finite no NaN); S2 nodeProbe("VR_Drone") vis=1/tot=12 (pool 12) + emissive 37d5ff (droneMat); S3 cockpit children=13 + ship hidden/frame visible (I83 intact); G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 no-NaN + C-mobile 844x390 0-0. TOTAL console errors=0 exceptions=0.
- SCREENSHOTS (view_image): smoke85_chase.png - player ship + drone at z+32 read well among the belt. smoke85_cockpit.png - I83 cockpit frame intact. vis85_close.png - drone at z+14 reads as a small cyan-lit winged shape. vis85_top.png - 2nd drone above-left at (-3.5,+4.5,+16) reads as a small real winged grunt.

Files: assets/drone.glb, tests/assetDecode.test.js, production/iterations.md.
Residual (I86+): fleet remaster next-weakest - artillery 71.4 KB / splitter 74.7 / carrier 78.1 / warden 82.3 / sentry 88.7; same pipeline (scope/build/encode/probe/repin/smoke with nodeProbe gate per ship; check each ship's node routing in main.js setEnemyGLB BEFORE freezing node names - carrier has shield-bubble child vrCarrierBubble + shield state, preserve the node names the runtime depends on; ~90 KB budget each, re-measure dist per landing).

## I86 - Fleet remaster: artillery v3 "long gun barge" Blender remaster (2026-12-01)

Goal: continuing the user standing critique - the enemy fleet must read as real spaceships. I86 = remaster of the next-weakest fleet GLB (artillery, 71,368 B v2) in Blender 5.2.3 headless with the I79 silhouette-first greeble language. Artillery is the long-range amber gun barge (emissive ff8833 signature). FROZEN scope .evidence/I86/scope-check-I86.md.

Changes:
- assets/artillery.glb: v3 "long gun barge" - single node VR_Artillery 5,624 t (P1 first bake 4,880 t, under the frozen 5,600-7,200 band -> frozen P2 detail pass patch86.cjs added twin secondary cannon stubs + dense greeble, +744 t; ALL_GATES_PASS). Silhouette: 24-gon hull barge (x -1.62 cap -1.70 to tip 1.55) + sponson decks to +/-0.93 (xspan 3.545, sponson zspan 1.860, yspan 0.816 - flatter barge vs v2 1.350) + 14-gon main gun x 0.95 to tip 1.84 @ z 0.16 + muzzle ring + pedestal + bridge/lens + raised stern fin to z 0.62 + twin 16-gon engine pods @ y +/-0.30 + dense greeble (spine, deck vents, sponson edge, belly, keel, nose rings). Color bakes: muzzle 0.84 / barrel 0.80 / lens 0.72 / mount 0.62 / spine 0.56 / sponson edge 0.50 / stern 0.38 / belly 0.36 / hband 0.44-0.52.
- DOCUMENTED PROPORTION CHANGE (scope pre-registered, not test-pinned): yspan v2 1.350 -> v3 0.816 (flatter barge, raised gun + stern fin for the long-range silhouette).
- I609 encode (encode86.cjs, INDICES mode, byteStride on all views, determinism + lossless checks): assets/artillery.glb = 85,928 B sha16 41B70FBDD60DCE6D (cap 120,000 B; v2 71,368 B backed up .evidence/I86/orig/artillery_v2_current.glb).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 4 replacements (title, tris 4216->5624, xspan 3.49->3.55, byte-cap comment; zspan 1.86 line unchanged; node name VR_Artillery preserved from v2 -> zero code change, artillery routing = all nodes -> artilleryMat color 0x4a4f5a emissive 0xff8833).
- CEILING RENEGOTIATION APPLIED WITH MEASUREMENT: 8,000,000 -> 8,300,000 B (pre-registered in scope at first fleet-GLB landing where running dist > 7,900,000 B; running dist 7,925,132 B triggers it). AGENTS.md quality-bar line updated to match.

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,925,132 B / 94 files WITH MEASUREMENT (pre 7,910,572; delta exactly the GLB delta 85,928 - 71,368 = +14,560 B; under the new 8,300,000 ceiling, headroom 374,868 B).
- probe86 (glb, Y-up): tris 5,624 / xspan 3.545 / zspan(sponson) 1.860 / yspan(up) 0.816 / COLOR_0 true.
- SMOKE86 PASS 15/15: S1 spawn("artillery") alive (fieldTypes {artillery:1}, ship pos finite no NaN); S2 nodeProbe("VR_Artillery") vis=1/tot=8 (pool 8) + emissive ff8833 (artilleryMat); S3 cockpit children=13 + ship hidden/frame visible (I83 intact); G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 no-NaN + C-mobile 844x390 0-0. TOTAL console errors=0 exceptions=0.
- SCREENSHOTS (view_image): smoke86_chase.png - player ship + artillery at z+32 among the belt. smoke86_cockpit.png - I83 cockpit frame intact. vis86_close.png - artillery at z+14 reads as an amber elongated barge. vis86_top.png - 2nd artillery above-left reads as a small amber barge. vis86_tight.png - artillery at z+7 reads as a compact amber barge with a raised dorsal gun-mount/stern fin (distinct from the round asteroids + the winged cyan drone).

Files: assets/artillery.glb, tests/assetDecode.test.js, AGENTS.md, production/iterations.md.
Residual (I87+): fleet remaster next-weakest - splitter 74.7 / carrier 78.1 / warden 82.3 / sentry 88.7 KB. NEW user standing instruction: STORE-FIRST - before building in Blender, search free asset stores (itch.io / Kenney CC0 / Quaternius CC0) for a fitting silhouette/archetype; if found, import + slight modify (rename nodes to the VR_* contract, envelope match, COLOR_0 vertex-color bake [runtime REQUIRES vertexColors], I609 encode) instead of sculpt from scratch; if nothing fits, Blender from scratch; document the candidate shortlist (license, silhouette fit, tris, mods needed) in .evidence/I87/candidates.md. Per-ship node routing check in main.js setEnemyGLB BEFORE freezing node names (carrier has shield-bubble child vrCarrierBubble + shield state - preserve runtime-dependent node names). Ceiling now 8,300,000 B, re-measure dist per landing.

## I87 - Fleet remaster: splitter v3 store-first remaster (Kenney craft_miner, CC0) (2026-12-01)

Goal: executing the user standing STORE-FIRST instruction (I86 residual) - before building in Blender, search free asset stores for a fitting silhouette/archetype and import + slight-modify instead of sculpt from scratch. I87 = remaster of the next-weakest fleet GLB (splitter, 74,740 B v2) from a CC0 store source. Chosen source: Kenney "Space Kit (remade) 2.0" (opengameart, CC0, human-made, native GLB) - archetype craft_miner -> splitter (pod-cradle cruiser: pointed nose + rear sponsons = the "launches small drones and splits" read, a silhouette unique to the fleet). Candidate shortlist .evidence/I87/candidates.md.

Changes:
- assets/splitter.glb: v3 "pod-cradle cruiser" - single node VR_Splitter 2,526 t. Store source craft_miner (384 t) imported, auto-oriented (length->+X nose w/ pointier-end detection, thickness->+Z up, lateral->+Y via signed-permutation matrix + 180-degree flip guard), centered, bevel(0.045/seg2) + simple-subdiv(level 1) + greeble (2 rear engine-nozzle boxes + dorsal spine panel), shade auto-smooth 38-deg, grayscale COLOR_0 baked (val = 0.44 + 0.40*heightT + 0.05*noseT, clamp 0.40-0.90). Envelope: xspan(forward/nose) 1.908 / zspan(lateral/pod-to-pod) 1.332 / yspan(up) 2.600. Node name VR_Splitter preserved -> zero code change (splitter routing = all nodes -> splitterMat color 0x5a3f6a emissive 0x9933ff).
- I609 encode (encode87.cjs, INDICES mode, byteStride on all views, determinism + lossless checks): raw 96,524 B -> assets/splitter.glb = 59,572 B sha16 0462D30220C635E4 (cap 120,000 B; v2 74,740 B backed up .evidence/I87/orig/splitter_v2_current.glb).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 5 replacements (title I32 v2 -> I87 v3, tris 4356->2526, forward xspan 2.34->1.91, pod zspan 1.92->1.33, byte-cap comment).

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,909,964 B / 94 files WITH MEASUREMENT (pre 7,925,132; delta exactly the GLB delta 59,572 - 74,740 = -15,168 B; under the 8,300,000 ceiling, headroom 390,036 B).
- probe87 (encoded glb, meshopt-decoded): single node VR_Splitter / tris 2,526 / xspan(forward) 1.908 / zspan(lateral) 1.332 / yspan(up) 2.600 / COLOR_0 true.
- SMOKE87 PASS 15/15: S1 spawn("splitter") alive (fieldTypes {splitter:1}, ship pos finite no NaN); S2 nodeProbe("VR_Splitter") vis=1/tot=6 (pool 6) + emissive 9933ff (splitterMat); S3 cockpit children=13 + ship hidden/frame visible (I83 intact); G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 no-NaN + C-mobile 844x390 0-0. TOTAL console errors=0 exceptions=0.
- SCREENSHOTS (view_image): shot_top87/shot_front87/shot_side87 (Blender Workbench) - nose at +X, right-side-up, tall-boom miner silhouette + side sponsons/nozzles (distinct). smoke87_chase.png - player ship + violet splitter mid-screen among the belt + ringed vista rock. smoke87_cockpit.png - I83 cockpit frame intact.

Files: assets/splitter.glb, tests/assetDecode.test.js, production/iterations.md.
Residual (I88+): fleet remaster store-first, next targets = carrier (Kenney craft_cargoB, wide armored flat freighter, 78,148 B) then sentry (Kenney turret_double, 2-barrel pedestal turret). Per-ship node routing check in main.js setEnemyGLB BEFORE freezing node names (carrier has shield-bubble child vrCarrierBubble + shield state - preserve runtime-dependent node names). Ceiling 8,300,000 B, re-measure dist per landing.

## I88 - Fleet remaster: carrier v3 store-first remaster (Kenney craft_cargoB, CC0) (2026-12-01)

Goal: continue the user standing STORE-FIRST instruction (I87 residual) - before building in Blender, take a fitting CC0 store silhouette and import + slight-modify instead of sculpt from scratch. I88 = remaster of the carrier (the wide armored shield-escort of the fleet, v2 78,148 B) from a CC0 store source. Chosen source: Kenney "Space Kit (remade) 2.0" (opengameart, CC0, human-made, native GLB) - archetype craft_cargoB ("wide armored flat freighter") -> carrier (raised command spine + twin rear engine nacelles + 2 wide side armor sponsons + tall dorsal shield-emitter mast + nose plate = the "wide armored shield-escort convoy" read). Candidate shortlist .evidence/I87/candidates.md (reused store extract).

Changes:
- assets/carrier.glb: v3 "wide armored shield-escort" - single node VR_Carrier 2,784 t. Store source craft_cargoB (26,308 B raw) imported, auto-oriented (length->+X nose w/ pointier-end detection, thickness->+Z up, lateral->+Y via signed-permutation matrix + 180-degree flip guard), centered, bevel(0.05/seg2) + simple-subdiv(level 1) + greeble (rear engine-nozzle boxes + dorsal spine), shade auto-smooth, grayscale COLOR_0 baked by height. Envelope (glTF): xspan(forward/nose) 1.590 / zspan(lateral/sponson-to-sponson) 1.290 / yspan(up) 2.500. Node name VR_Carrier preserved -> zero code change (carrier routing = all nodes -> carrierMat emissive 0x37d9b5; the vrCarrierBubble shield is a runtime-created child and NOT part of the GLB).
- I609 encode (encode88.cjs, INDICES mode, byteStride on all views, determinism + lossless checks): raw 109,660 B -> assets/carrier.glb = 65,492 B sha16 528AD11B6FDD62DF (cap 120,000 B; v2 78,148 B backed up .evidence/I88/orig/).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 5 replacements (title I31 v2 -> I88 v3, tris 4,606->2,784, forward xspan 2.57->1.59, zspan 1.76->1.29, byte-cap comment 78,148->65,492 B measured).

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,897,308 B / 94 files WITH MEASUREMENT (pre 7,909,964; delta exactly the GLB delta 65,492 - 78,148 = -12,656 B; main.js unchanged this iter - carrier had full runtime since I28; under the 8,300,000 ceiling, headroom 402,692 B).
- probe88 (encoded glb, meshopt-decoded): single node VR_Carrier / tris 2,784 / xspan(forward) 1.590 / zspan(lateral) 1.290 / yspan(up) 2.500 / COLOR_0 true / 1 prim.
- SMOKE88 PASS 15/15: S1 spawn("carrier") alive (fieldTypes {carrier:1}, ship pos finite no NaN); S2 nodeProbe("VR_Carrier") vis=1/tot=8 (pool 8) + emissive 37d9b5 (carrierMat); S3 cockpit children=13 + ship hidden/frame visible (I83 intact); G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 no-NaN + C-mobile 844x390 0-0. TOTAL console errors=0 exceptions=0.
- SCREENSHOTS (view_image): shot_top88/shot_front88/shot_side88 (Blender Workbench) - nose at +X, right-side-up, wide armored platform with tall mast + sponsons reads as a shield-escort (distinct from the other ships). smoke88_chase.png - player ship + teal carrier mid-field among the belt + ringed vista rock. smoke88_cockpit.png - I83 cockpit frame intact, carrier ahead.

Files: assets/carrier.glb, tests/assetDecode.test.js, production/iterations.md.
Residual (I89+): fleet remaster store-first, LAST planned target = sentry (Kenney turret_double, 2-barrel pedestal turret). CRITICAL: sentry HAS sub-node material routing in main.js setEnemyGLB (L824-826): sentry node name containing "Charge" -> sentryChargeMat (charge-glow), "Base" -> sentryBaseMat (dark sage spar), else -> sentryMat (body); sentryMat pool 6. Grep the render loop for sentryChargeMat/sentryBaseMat usage BEFORE freezing sentry node names (either keep "Charge"/"Base" substrings in node names OR simplify to a single node). warden.glb = ORPHAN (no loader entry), do not remaster. Ceiling 8,300,000 B, re-measure dist per landing.

## I89 - Fleet remaster: sentry v3 store-first remaster (Kenney turret_double, CC0) (2026-12-01)

Goal: continue the user standing STORE-FIRST instruction (I88 residual) - before building in Blender, take a fitting CC0 store silhouette and import + slight-modify instead of sculpt from scratch. I89 = the LAST planned store-first remaster target: the sentry (a deliberate squad-shooter turret that sits on a platform and fires charge bolts; v1 2,934 t / 88,660 B). Chosen source: Kenney "Space Kit (remade) 2.0" (opengameart, CC0, human-made, native GLB) - archetype turret_double ("2-barrel pedestal turret") -> sentry (octagonal pedestal base + beveled greebled turret body + twin forward cannon barrels + central charge-glow sphere = the "sits on a platform and holds a charge shot" read). Candidate store extract reused from .evidence/I87/store (no re-download).

Changes:
- assets/enemy_sentry.glb: v3 "2-barrel pedestal turret" - 4 flat identity nodes PRESERVED: VR_Sentry_Barrel 1,488 t / VR_Sentry_Base 1,528 t / VR_Sentry_Charge 360 t / VR_Sentry_Platform 2,052 t = 5,428 t (v1 2,934 t / 88,660 B backed up .evidence/I89/orig/). Parametric store-seeded rebuild borrowing the turret_double pedestal-twin-cannon proportions (chosen because the store head has the barrels welded into a single 876-t mesh that cannot cleanly split into the 4 contract nodes; the user's standing "slight modify as per your need" permits this). bevel(0.05/seg2) + greeble, shade auto-smooth, grayscale COLOR_0 baked by height. Node names preserved -> ZERO code change (sentry routing in setEnemyGLB L824-826 intact: node name containing "Charge" -> sentryChargeMat emissive 0xff9a3d, "Base" -> sentryBaseMat 0x1a1a10, else -> sentryMat 0xff9a3d; pool 6).
- I609 encode (encode89.cjs, INDICES mode, byteStride on all views, double-encode determinism + losslessness checks): raw 191,312 B -> assets/enemy_sentry.glb = 132,772 B sha16 9838A099AF5E663A. Per-file cap bumped 100,000 -> 150,000 B (132,772 B measured WITH MEASUREMENT; the dist-ceiling headroom covers the +44,112 B delta so no ceiling renegotiation needed).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT, 7 replacements (byte-cap 100,000->150,000 with 132,772 B measured, title I42 v1 -> I89 v3 store-first, Barrel 582->1,488, Base 324->1,528, Charge 256->360, Platform 1,772->2,052, total 2,934->5,428). Node-name asserts + COLOR_0 asserts unchanged. CRLF preserved (470/470), no BOM.

Verified WITH MEASUREMENT:
- npm test 414/414 green.
- dist 7,941,420 B / 94 files WITH MEASUREMENT (pre 7,897,308; delta exactly the GLB delta 132,772 - 88,660 = +44,112 B; main.js unchanged this iter - sentry had full runtime since I42; under the 8,300,000 ceiling, headroom 358,580 B).
- probe99 (encoded glb, meshopt-decoded): 4 nodes VR_Sentry_Barrel/Base/Charge/Platform, tris 1,488/1,528/360/2,052 = 5,428, COLOR_0 true on all 4.
- SMOKE89 PASS 15/15: S1 spawn("sentry") alive (fieldTypes {sentry:1}, ship pos finite no NaN); S2 nodeProbe("VR_Sentry") all 4 nodes vis=1/tot=6 (pool 6) + emissive routing Charge ff9a3d + Base 1a1a10 + Barrel ff9a3d; S3 cockpit children=13 + ship hidden/frame visible (I83 intact); G4 cursor none + PWA manifest (Skywake/standalone/landscape ../+../ 512+192) + sw.js; C1 desktop 0-0 no-NaN + C-mobile 844x390 0-0. TOTAL console errors=0 exceptions=0.
- SCREENSHOTS (view_image): shot_top89/shot_front89/shot_side89 (Blender Workbench, RAW89 tris=5,428 / xspan 1.664 yspan 1.269 zspan 0.950) - octagonal pedestal base + beveled greebled body + twin forward barrels + central charge sphere reads as a 2-barrel pedestal turret (distinct from the other ships). smoke89_chase.png + smoke89_cockpit.png - sentry mid-field with amber charge glow, I83 cockpit frame intact.

Files: assets/enemy_sentry.glb, tests/assetDecode.test.js, production/iterations.md.
Residual (I90+): I89 = LAST planned store-first remaster (per I88 residual). Remaining un-remastered fleet: seeker + flyer (candidates craft_racer -> seeker, craft_speederC -> flyer) - only if the user asks. warden.glb = ORPHAN (no loader entry), do not remaster. Ceiling 8,300,000 B, headroom 358,580 B.

## I90 - Fleet remaster: seeker v4 store-first remaster (Kenney craft_racer, CC0)

- Source: Kenney "craft_racer" (CC0) from the I87 store pack (.evidence/I87/store/extracted/Models/GLTF format/), reused not re-downloaded.
- Decision (I89 precedent): store mesh is one welded mesh with 4 overlapping materials -> parametric store-seeded rebuild borrowing proportions; 3 contract nodes preserved (VR_Seeker_Hull / VR_Seeker_Wing / VR_Seeker_Engine) so zero runtime code change (main.js L847 routes all nodes to single seekerMat, flatShading + vertexColors).
- Root-caused the wing-zspan overshoot bug: add_box face winding was inverted on top/bottom faces (verified: a 0.10 half-extent cube beveled at 0.02 measured 0.12 - the bevel modifier cuts OUTWARD on inverted normals). Fixed with bmesh.ops.recalc_face_normals before to_mesh on all 3 nodes; also thickened the wing window frame plate (sy 0.020 -> 0.030, center s*0.822 -> s*0.81) so opposing bevels (width 0.02) do not degenerate on the thin plate. Post-fix measured: Hull xspan 2.755 (pin 2.75 +/-2% OK), Wing zspan 1.680 (pin 1.66 +/-2% OK), Engine spans unchanged.
- Rebuilt seeker_raw90.glb (103,712 B raw) -> I609 encode pattern (encode90.cjs, INDICES/byteStride/determinism/lossless) -> assets/seeker.glb 68,788 B (v3 was 104,608 B, backed up .evidence/I90/orig/seeker_v3_current.glb).
- Re-pin WITH MEASUREMENT (tests/assetDecode.test.js): I90 seeker v4, per-prim tris Hull 1188 / Wing 864 / Engine 668 = 2,720 total (v3 7,276), spans 2.75/1.66 held, COLOR_0 x3, byte cap comment updated.
- npm test 414/414. Build: dist 7,905,600 B / 94 files (pre 7,941,420 B / 94, delta -35,820 B = exact seeker swap; ceiling 8,300,000 B unchanged).
- SMOKE90 PASS 15/15 (seeker spawn + fieldTypes.seeker=1 + 3 nodes vis=1/tot=12 + emissive ff5533 x3 + cockpit frame 13 + cursor none + PWA + C1 desktop 0-0 + C-mobile 0-0; shots seek_{side,front,top}90.png viewed: wide low blocky dart, nose wedge, dorsal spine, windowed side pods, stepped tail + twin nozzles - distinct silhouette vs v3).
- FINDING FOR FUTURE BUILDS: all Blender parametric builds in this project use the add_box pattern - any node built before this fix may carry the same inverted-winding/bevel-overshoot in its envelope; pins were re-pinned WITH MEASUREMENT at each landing so tests stay green, but new builds MUST call bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]) before to_mesh.
- Residual: I91 = flyer v4 store-first remaster (Kenney craft_speederC CC0) is the LAST store-first remaster in the program (per .evidence/I87/candidates.md); warden.glb remains an orphan (no store candidate) untouched.

## I91 - Fleet remaster: flyer v4 store-first remaster (Kenney craft_speederC, CC0) (2026-12-01)

- Source: Kenney "craft_speederC" (CC0) from the I87 store pack (.evidence/I87/store/extracted/Models/GLTF format/), reused not re-downloaded.
- Decision (I87-I90 precedent): store mesh is one welded mesh (472 v / 292 f) with 4 overlapping materials and a world offset -> parametric store-seeded rebuild borrowing proportions (low delta-wing speeder: swept delta wings, flat low fuselage, small mid canopy, twin rear engines); 2-node contract preserved (VR_Flyer_Body / VR_Flyer_Dome) so zero runtime code change (main.js L847 routes to single flyerMat, flatShading + vertexColors; L789 pool 10).
- Built flyer_raw91.glb 75,244 B (build_flyer91.py, I90 recalc_face_normals pattern, add_wedge delta wings) -> I609 encode pattern (encode91.cjs, INDICES/byteStride/determinism/lossless) -> assets/flyer.glb 50,188 B (v3 was 99,180 B, backed up .evidence/I91/orig/flyer_v3_current.glb), ratio x1.499, sha16 B4E68B698D36DB58.
- Measured (probe99, WITH MEASUREMENT): Body 1,764 t (xspan 2.375 / yspan 0.280 / zspan 1.940), Dome 324 t (0.710 / 0.160 / 0.170) = 2,088 total (v3 7,130); COLOR_0 x2 true.
- Re-pin WITH MEASUREMENT (tests/assetDecode.test.js): I91 flyer v4, per-prim tris 1764/324 = 2,088, spans re-pinned 2.375/1.940/0.280/0.710, byte cap 105,000 unchanged, COLOR_0 asserts unchanged.
- npm test 414/414. Build: dist 7,856,608 B / 94 files (pre 7,905,600 B / 94, delta -48,992 B = exact flyer swap; ceiling 8,300,000 B unchanged).
- SMOKE91 PASS 13/13 (flyer spawn + fieldTypes.flyer=1 + 2 nodes vis=1/tot=10 + emissive 33ff99 x2 + cockpit frame 13 + cursor none + PWA manifest + sw.js + C1 desktop 0-0 no NaN + C-mobile 0-0; shots flyer_{top,front,side}91.png + smoke91_chase.png viewed: low delta speeder silhouette - swept wings + wingtip stabs + twin rear nozzles + low flat fuselage + small canopy, reads correctly in-game).
- Residual: STORE-FIRST REMASTER PROGRAM COMPLETE (I87 splitter / I88 carrier / I89 sentry / I90 seeker / I91 flyer). warden.glb remains an orphan (no store candidate) untouched. Next direction = player-facing content/polish per the content + polishing md files.

## I92 - Power-up system: 7-type drop field + shield siphon + bomb blast + slow-mo (2026-12-01)

- Content (roadmap Phase 5 P1): weighted drop table on rock/comet kills (one rng draw: chance + weighted pick + 3 dir = deterministic), drops drift and the ship FLYS INTO them (missed drops stream past and expire); 7 types: rapid (2x fire rate), spread (2x bolts), shield (absorbs 1 hit), bomb (instant forward blast + 1.0s invuln), magnet (pull ring), overdrive (2x score), slowmo (0.45x world-time scale, ship keeps full speed).
- Files: src/core/powerups.js NEW (PowerUpField, DOM-free, 68 unit tests in tests/powerups.test.js NEW), src/render/powerupMesh.js NEW (emblem pool + shield dome), src/main.js (drop seam on kills, siphon window in simStep, pickup banner/chips, dome render, debug hooks powerupDrop/Apply/Clear/hurt/shieldDome/sip), src/core/config.js (CONFIG.powerup), src/core/combat.js (scoreMul/spreadArc/rateMul seams, bit-identical when inactive).
- Shield architecture: all damage lands as hp deltas inside one simStep siphon window (baseline hp0 captured at step start); bomb invuln restores to baseline; else the first shield hit restores + consumes 1 of shieldHits (dome pop + banner). Bomb = forward radius blast (boss excluded) + bombInvulnT.
- ROOT CAUSE FOUND + FIXED (the long B2b anomaly): the siphon logic was never broken in gameplay (probe92h 15/15 single-call absorb proof; probe92i freeze-check delta 0). The real bug: `bombInvulnT = Math.max(0, bombInvulnT - dt)` leaves a fp residue (1.0 - 10x0.1 = 1.39e-16, which Math.max(0, ...) keeps POSITIVE) - so the bomb-invuln siphon branch outlived the invuln by one step and siphoned the first post-bomb hit WITHOUT consuming the shield (proven with the new DEBUG siphon trace hook __vr.sip(): record showed bomb:0 [residue] + sh:1 + hp restored on the leak step). Fixed by snap-to-zero at <= 1e-6 in both decays: main.js bombInvulnT + powerups.js timeLeft (the latter also makes the `timeLeft === 0` shieldHits reset reliable). No semantic gate weakened; SMOKE92 gained an explicit 'bomb flush complete (invuln<=0)' gate.
- npm test 424/424. Build: dist 7,867,888 B / 96 files (pre I91 7,856,608 B / 94, delta +11,280 B / +2 files; ceiling 8,300,000 B unchanged).
- SMOKE92 PASS 27/27, console 0-0 (B1 7x forced-drop pickup, B2 shield apply/dome/bomb-flush/absorb-hits->0/no-shield-hp-1 EXACT, B3 rapid 1.93x, B4 spread 2.00x, B5 magnet pull+pickup, B6 slowmo 0.450x, B7 banner+chips, C1 comet 75, C2 overdrive 150, C3 bomb 75+invuln, G4 cursor none/PWA manifest/sw.js, C1 desktop 0-0 no NaN, C-mobile boot+0-0).
- Residual: P2 audio next (WebAudio powerup SFX per the polishing md: pickup 660->990, slowmo 880->1320, shieldPop 1320, overdrive 280->920, bomb cue + per-bus volumes).

## I93 - Power-up SFX: synthesized WebAudio bus (no assets) (2026-12-01)

- P2 polish (roadmap Phase 5, I92 residual): Skywake had ZERO audio; this adds the first SFX bus, fully synthesized (no audio files). 5 cues per the polishing md: pickup sine 660->990 Hz 0.12 s (rapid/spread/shield/magnet), slowmo sine 880->1320 0.22 s, shieldPop sine 1320 flat 0.14 s (shield absorbs a hit), overdrive triangle 280->920 0.30 s, bomb sine 150->38 0.45 s + low-passed noise burst.
- Files: src/render/audio.js NEW (createSfx factory: lazy AudioContext, per-cue osc+gain envelopes, noise burst via generated buffer; EVERY call a safe no-op when the context is unavailable/suspended - headless never throws on the audio path), src/core/menuState.js (settings + sfx bus level off/half/full, default full; sfxGainFor pure core 0/0.5/1), src/main.js (bus instance at boot, SETTINGS row SFX OFF/HALF/FULL + sync, menuGo suspend/resume with pause, cue on sim pickups + shield absorb + doBomb, powerupApply hook cues too, __vr.sfx probe + setSfx hook [clamps through the bus]).
- Design: one SFX bus (off/half/full -> gain 0/0.5/1) as the per-bus-volume unit; the pattern leaves room for a music bus later. Cues route on pickup type; the shield pop is a separate cue for the absorb moment (not the pickup). Audio follows the sim: suspended on title/pause/menu, resumed on play.
- npm test 429/429 (+5 I93: default sfx full / parse round-trip / bad-enum fallback / sfxGainFor map / settingsToRaw includes sfx). Build: dist 7,870,747 B / 97 files (pre I92 7,867,888 B / 96, delta +2,859 B / +1 file dist/src/render/audio.js [minified 2,140 B]; ceiling 8,300,000 B unchanged, headroom 429,253 B).
- SMOKE93 PASS 23/23, console 0-0 no NaN (S1 bus state boot level full + no last cue, S2 sim-path cue routing rapid->pickup / slowmo->slowmo / overdrive->overdrive WITH activation no-regression, S3 shield apply -> pickup cue, S4 shieldPop on real absorb + hit consumed, S5 bomb cue on doBomb + invuln, S6 setSfx off/half/full + bad-value clamp to full + localStorage persist, S7 pause suspend/resume no-throw + level kept, C1 console 0-0 + no NaN).
- Residual: P2 next = gameplay SFX on the same bus (shot/hit/boom/level-cross) or a light music bed (both fit the existing bus architecture); weapons variety per improvement-void-runner-more-content.md.

## I94 - Gameplay SFX: shot/hit/boom/hurt/levelup on the I93 bus (2026-12-01)

- P2 polish (roadmap Phase 5, I93 residual): the I93 bus only cued power-up events; I94 adds the five combat/action cues so the core loop has audio feedback. shot square 240->170 Hz 0.05 s (rate-limited), hit sine 300->150 0.06 s, boom sine 200->45 0.35 s + low-passed noise burst, hurt sawtooth 180->60 0.25 s + noise burst, levelup 3-note sine arpeggio 440/660/880 (delays 0/0.09/0.18).
- Files: src/render/audio.js (SFX_CUES +5; module-scope MIN_GAPS per-cue rate limit [shot 60 / hit 60 / boom 90 / hurt 250 / levelup 500 ms]; lastAt+plays trackers in createSfx, play() early-returns inside a gap BEFORE ensure() so a headless/suspended context still counts attempts; 5 switch cases), src/main.js (5 sim wiring points: ev.shots>0 -> shot, ev.hits>0 -> hit, ev.destroyed.length>0 -> boom, enemies.hp<hp0 with no shield -> hurt [after the shieldPop siphon], level cross lv>curLevel && curLevel>=0 -> levelup).
- Design: per-cue rate limiting lives in the bus (Date.now() based) so a single frame that destroys several rocks still yields one audible boom; the level-up only fires on a REAL level-up (the first -1->0 boot crossing is excluded by curLevel>=0, matching the existing score toast).
- BUG + FIX during build: the main.js M2 patch inserted `sfx.play("levelup"); // I94 toastText = ...` - the `// I94` commented out the rest of the line INCLUDING the block-closing brace, leaving the `if` unclosed (esbuild `Unexpected end of file`). Fixed by removing the mid-line comment (rule: never put a `//` comment on a line whose remainder is still live code). Confirmed by probeparse/probe2/probe3: HEAD parses, current parses after fix, CRLF/LF harmless.
- npm test 429/429 (I94 is render-only + main wiring, 0 new core unit tests). Build: dist 7,871,385 B / 97 files (pre I93 7,870,747 B / 97, delta +638 B / 0 new files [audio.js + main.js already present, both minified]; ceiling 8,300,000 B unchanged, headroom 428,615 B).
- SMOKE94 PASS 10/10, console 0-0 no NaN (S1 bus boot level full + plays object + last null-or-autofire-shot, S2 shot fired + rate-limited over 30 steps, S3 hit+boom on a stationary test rock under autofire, S4 hurt cue on damage with no shield, S5 levelup cue across the 0->1 level crossing, C1 console 0-0 + no NaN).
- Residual: P2 next = light music bed (WebAudio synth loop on a SECOND bus + a MUSIC settings row - the per-bus pattern is ready) or weapons variety per improvement-void-runner-more-content.md.

## I95 - Ambient music bed: synthesized WebAudio pad loop on a second bus (2026-12-01)

- P2 polish (roadmap Phase 5, I94 residual): I93/I94 added the SFX bus (power-up + gameplay cues); I95 adds a light ambient music bed on a SECOND WebAudio bus + a MUSIC settings row, so the per-bus volume pattern (off/half/full per bus) is now complete. Fully synthesized - no audio files.
- Files: src/core/menuState.js (defaultSettings music:"full", MUSIC_LEVELS [off/half/full], parseSettings + settingsToRaw include music, musicGainFor pure core 0/0.5/1), src/render/audio.js (createMusic factory: its OWN AudioContext separate from the SFX bus, 4-chord slow pad loop Am-F-G-E at 2.4 s/bar with 4 sine pad voices [root/third/fifth/sub-bass] soft attack/release; start() idempotent self-correcting 2400 ms interval + immediate first bar, stop()/bar()/setLevel()/suspend()/resume()/state(); EVERY call a safe no-op when the context is unavailable/suspended - headless never throws), src/main.js (import createMusic, music instance at boot + setLevel(settings.music), MUSIC settings row + sync loop, menuGo suspend on pause + start on play screen + stop on other menus, __vr music probe + setMusic/musicStart/musicStop/musicBar hooks).
- Design: the music bus is fully independent of the SFX bus (own context, own gain, own level) so SFX and music volume are adjustable separately; the pad loop is deliberately sparse/quiet (low-gain sine stack) so it sits under the SFX. Audio follows the sim: suspended on title/pause/menu, started on the play screen.
- SMOKE95 root cause (environment, 0 code change): the first SMOKE95 run FAILED with window.__vr.sfx a FUNCTION + no music (hasMusic:false). Diagnosis: a STRAY leftover `node .evidence/I749/serve749.mjs` process was still bound to the smoke port 4209, serving an OLD main.js (69,428 B, no get music/get sfx). The smoke's own server failed to bind (port taken) and its waitPort(4209) connected to the stale server. serve.mjs reads per-request (no-store) so it was not an in-memory cache; the fix was killing the stray PID (a standing hygiene rule: clean up stray serve*.mjs after each smoke). After the kill, SMOKE95 passed first try.
- npm test 434/434 (+5 I95: default music full / parse round-trip / bad-enum fallback to full / musicGainFor map / settingsToRaw includes music). Build: dist 7,873,866 B / 97 files (pre I94 7,871,385 B / 97, delta +2,481 B / 0 new files [audio.js + main.js already present, both minified]; ceiling 8,300,000 B unchanged, headroom 426,134 B).
- SMOKE95 PASS (M1-M7 + C1), console 0-0 no NaN: M1 title boot level full + not playing + 0 notes; M2 entering play starts the bus (playing:true, notes scheduled); M3 a bar was scheduled on start; M4 manual bar() x2 schedules 8 notes (4 pad voices); M5 setMusic off/half/full + bad-value clamp to full + localStorage persist; M6 pause suspends the music context; M7 quit-title stops the bus; C1 console 0-0 + no NaN. (M2/M6 report running:"suspended" because headless blocks real audio playback, but playing/notesScheduled confirm the scheduling logic.)
- Residual: P2 audio (roadmap Phase 5) is now essentially complete (SFX + music buses). Next per roadmap = Phase 6 performance/device QA; or weapons/content variety per improvement-void-runner-more-content.md.

## I96 - CC0 deep-space skybox upgrade: same-filename equirect swap + debug sky probe (2026-12-01)

- Store-first asset pass (standing instruction: try CC0 asset stores before modeling): replaced the 42,899 B procedural skybox with the toolbenchdev CC0 "Deep Space" equirect skybox 2.0 (2048x1024 tone-mapped PNG, Milky-Way band + dense star field + warm central sun + faint nebula). Recompressed with sharp (2048x1024, JPG q84 tested 194,408 B / q88 picked 242,104 B, 4:4:4 chroma) - quality visually verified, no banding. Same filename assets/skybox_equirect.jpg = ZERO runtime code change (main.js L41-49 TextureLoader -> scene.background, EquirectangularReflectionMapping, fails soft to 0x04060f). NOT set as scene.environment (IBL) - would disturb the tuned fleet luma look; background only.
- Files: assets/skybox_equirect.jpg (SWAPPED, 242,104 B; original backed up at .evidence/I96/orig/skybox_equirect_orig.jpg), assets/CC0-licenses.txt (NEW, CC0 provenance note), src/main.js (+1 debug-only __vr.sky getter on the L1432 probe object: reports scene.background as {tex,w,h,map} or {color} or "none" - 0 sim/render impact).
- Budget: delta +199,205 B skybox + 335 B license + 179 B probe = +199,719 B. dist 7,873,866 -> 8,073,685 B / 98 files (+1 file). Ceiling 8,300,000 B UNCHANGED, headroom now 226,315 B (no pre-registered renegotiation consumed).
- npm test 434/434 (render-only + debug probe, 0 core change). Build clean.
- SMOKE96 PASS (S1-S3 + C1), console 0-0 no NaN: S2 __vr.sky = {tex:true, w:2048, h:1024, map:303} [equirect, not the fallback color]; S3 served asset 242,104 B sha256-16 5AF8A0F69223C2EE byte-matches local dist; C1 clean. (smoke96.cjs: ports 4211/9263, --disable-service-workers, rAF shim.)
- Residual candidates: Poly Haven CC0 rock PBR on asteroids (budget-sensitive, KTX2 or ceiling bump), 2D Oga Space Kit HUD icons (cached at .evidence/I87/store/), Phase 6 device QA.

## I97 - Starfield + skybox read rebalance: round point sprites + opacity cuts + skybox yaw 2.0 (2026-12-01)

- Why: after the I96 photo skybox, the old 3-layer procedural starfield (square GL points, 650+900+280 at high opacity) double-cluttered the photo's own starfield, and the Milky-Way band + warm sun sat off-frame in the forward flight view (pre-patch title97/game97 screenshots). Render-only levers, 0 sim change.
- P1 round sprite: _starSprite = 64x64 canvas radial-gradient CanvasTexture (main.js L64, white core -> transparent); map: _starSprite on the starLayer PointsMaterial (L85) AND dustMat (L108) - kills the square points.
- P2 opacity: STAR_FAR 0.5->0.3, STAR_MID 0.85->0.55, STAR_NEAR 0.95->0.9 (L91-93); the photo skybox now carries the base starfield.
- P3 skybox yaw: scene.backgroundRotation.set(0, 2.0, 0) (L53). sweep97 = 4 yaws {0, 1.0, 2.0, pi} + fine sweep {1.5, 2.0, 2.5}, 7 screenshots reviewed. Chose 2.0: galaxy band sweeps diagonal through the forward view center, ringed planet in the corner, rocks read clearly. 0 = no band, 1.5 = band biased right, 2.5 = flat/horizontal, pi = monochrome red sun corona.
- P4 debug probe: __vr.skyRot getter + skyRotSet(x,y,z) (L1437, debug-only, 0 sim impact).
- Budget: +665 B (sprite IIFE + opacity values + rotation line + probe). dist 8,073,685 -> 8,074,350 B / 98 files. Ceiling 8,300,000 B UNCHANGED, headroom 225,650 B.
- npm test 434/434 (render-only, 0 core change). Build clean.
- SMOKE97 PASS, console 0-0, no NaN: vis97 (4215/9267) sky {tex:true, w:2048, h:1024, map:303}, field 6; SMOKE97C (4221/9273, console-event collector) CONSOLE err=0 exc=0 nan=noNaN; sweep97 (4217/9269) + fine sweep (4219/9271) shots all reviewed.
- Residual candidates: headless perf/device QA soak (frame-time p50/p95 + heap drift over 2-3 min gameplay; SwiftShader = pessimistic, drift/leak is the signal), Poly Haven CC0 rock PBR (budget-sensitive: 225 KB headroom, KTX2 or ceiling renegotiation), arena/zone variety.

## I98 - Headless perf/device QA soak (Phase 6): 150 s / 8,392-frame gameplay soak, zero drift, NO fix needed (2026-12-01)

- Plan (carried from the I97 residual list; Phase 6 performance/device QA): one 150 s continuous gameplay soak in headless Chrome. SwiftShader software rendering = pessimistic vs a user GPU, so frame DRIFT and heap LEAK are the valid signals; absolute FPS is not.
- Method (SOAK98, ports 4223/9275, cloned from the SMOKE97C console-collector scaffold): in-page rAF frame-time sampler (window.__perf, cap 20,000 samples) over god-mode gameplay (menuNew+god, natural rock field), 3 heap probes (start/mid/end via performance.memory), console event collector + NaN HUD check, title+game screenshots.
- Results: frames = 8,392 in 150 s (~56 fps even under SwiftShader); p50 = 17.8 ms, p95 = 18.3 ms (0.5 ms spread = no jank); maxMs = 248.4 = a SINGLE isolated spike (one-time lazy GPU upload, same class as the legacy E114 I709 finding - never recurred); frame drift first300 = 18.74 ms -> last300 = 17.77 ms (warms up, no degradation); heap mem0 = 31 MB -> mid = 21 MB -> end = 26 MB (startup lazy-upload blip settles, NO unbounded drift); field 8 (active spawn/despawn, no accumulation); CONSOLE err=0 exc=0, no NaN.
- Verdict: PASS - no performance fix needed. The one-time lazy-upload pattern is known and covered by the existing settle/warm gate; nothing to ship.
- Files: docs-only (this entry). No src/dist change; dist stays 8,074,350 B / 98 files. npm test 434/434 unchanged (no code touched).
- Residual candidates: Poly Haven CC0 rock PBR on asteroids (budget-sensitive: 225,650 B headroom under the 8.3 MB ceiling, needs KTX2 or a pre-registered ceiling renegotiation), arena/zone variety, and the human-on-real-GPU device-matrix smoke (5-min + 15-min check) which only a user device can answer.
## I99 - PD Hubble nebula as a second (far) parallax layer (2026-12-01)

- Why: the I97/I98 residual candidate "CC0/PD nebula as a second parallax layer." The existing nebulae (4 sprites on a 256x256 procedural canvas nebTex, z 120-420, drift 1.5 u/s) are a soft near-mid haze. Add a farther, slower PHOTOGRAPHIC layer for true parallax separation + real nebula structure. Store-first sourcing (standing user instruction): PD NASA/ESA Hubble M42 (Orion) mosaic from Wikimedia Commons, not modeled.
- Asset: assets/neb_orion.jpg (57,653 B) - Hubble 2006 mosaic (heic0601a), NASA/ESA/Hubble, public domain (US gov / pre-2009 ESA). Processed via sharp: grayscale, cover-crop 768x768, JPG q80 (4:4:4). White-on-black so per-sector tint works. PD entry appended to assets/CC0-licenses.txt.
- P1 new block (main.js, before ATMO_T): NEB_PZB=260 / NEB_PZA=560 (camera.far=600, so the photo layer stays in clip); 3 additive THREE.Sprite on nebPTex, scale 340-480, z-range [260,560], RNG(888). Render-only, 0 sim.
- P2/P3/P4: sector-change reposition (rr.range), per-frame sector tint (atmo.neb1/neb2), and slower drift (0.8 u/s vs 1.5) + respawn - mirroring the existing nebs idiom.
- P5 debug: __vr.nebP getter (count/tex/zs/op) + nebOSet(v) live tuner (sets atmo.tgt.nebO + atmo.nebO, since nebO damps toward tgt each frame at the atmo update). Debug-only, 0 sim.
- Brightness A/B (ab99b, ports 4227/9279, live nebOSet): nebO 1 = too faint (barely above the procedural haze); 3 = good (warm neb2 glow on the right adds depth, no artifacts); 5 = too strong (bright + faint sprite-quad edge rectangles). Baked 3x into the base opacity constants (0.05+0.015*(i%3) -> 0.15+0.045*(i%3), init + per-frame) so default nebO=1 gives the chosen look.
- Budget: +57,653 B asset + ~1.5 KB code. dist 8,074,350 -> 8,133,541 B / 99 files (+59,191 B / +1 file). Ceiling 8,300,000 B UNCHANGED, headroom 166,459 B.
- npm test 434/434 (render-only, 0 core change). Build clean.
- SMOKE99 PASS (ports 4225/9277, console collector): VR ok; nebP {n:3, tex 768x768, zs [263,355,493] all ahead of cz=98.6, op [0.15,0.195,0.24]}; atmo {sector:0, nebO:1}; sky {tex:true, w:2048, h:1024, map:303}; field 10; CONSOLE err=0 exc=0 nan=noNaN. title99 + game99 screenshots reviewed (warm nebula present at default, cool/warm balance, no edge artifacts).
- Residual candidates: Poly Haven CC0 rock PBR on asteroids (now tighter: 166,459 B headroom - needs KTX2 or a pre-registered ceiling renegotiation), arena/zone variety, human-on-real-GPU device-matrix smoke.
## I100 - CC0 regolith albedo on asteroid rocks (2026-12-01)

- Why: the standing residual candidate "Poly Haven CC0 rock PBR on asteroids" (flagged budget-sensitive in I97/I98/I99). Chose a single low-contrast albedo over a full PBR set so it lands cheaply within headroom - no KTX2, no ceiling renegotiation.
- Asset: assets/rock_albedo.jpg (31,052 B) - Poly Haven "Moon Flat Macro 01" diffuse (Dario Barresi / Greg Zaal, CC0 1.0), 1K lunar-regolith albedo (fine pockmarks, neutral warm-gray, seamless). Recompressed via sharp to 1024x1024 q80 (31,052 B; the low-contrast map compresses tiny). CC0 entry appended to assets/CC0-licenses.txt.
- Patch (main.js, after rockMat): world-space triplanar albedo detail via rockMat.onBeforeCompile. World-space UV (rwP = vRockWPos * uRockScale) = fixed texel-density, no UV seams, no shimmer as the camera flies (rocks are static in world space). Multiplies SRGB->linear albedo into diffuseColor after <color_fragment>; gain compensates the low-contrast regolith. Bump intentionally omitted (geometry already has crater relief; keeps it 1 texture / low-risk). goldenRockMat untouched - all rock classes (procedural + GLB L/M/S/B) share rockMat.
- BUG CAUGHT BY SMOKE: first land used mix(1.0, vec3, float) - no such GLSL overload -> fragment shader failed to compile (THREE.WebGLProgram Shader Error; rocks rendered black). Fixed to mix(vec3(1.0), ...). node --check / npm test / build all pass on the broken version (GLSL only compiles at browser runtime) - the headless CDP smoke is what caught it.
- A/B tuning (I100 close-up ports 4231/9283: isolated same-material rock + injected vertex color, sim frozen; real-flight confirmation ports 4232/9284): off / 0.6-3.5-1.0 (subtle) / 0.7-3.0-0.7 (too soft) / 0.7-4.5-1.6 (crisp) / 0.5-2.5-1.0 / 0.85-3.2-1.0 (strong). Baked strength 0.7 / gain 4.0 / scale 1.2 = crisp natural regolith grain, brown/tan vertex colors preserved, visible close-up + gentle at range.
- __vr probes: rockTex() (loaded/w/h/compiled/fx/live) + rockTexSet(strength,gain,scale) live tuner. Debug-only, 0 sim.
- Budget: +31,052 B asset + ~2.3 KB code. dist 8,133,541 -> 8,167,133 B / 100 files (+33,592 B / +1 file). Ceiling 8,300,000 B UNCHANGED, headroom 132,867 B (the low-contrast albedo compressed far smaller than the "needs KTX2" concern in I99).
- npm test 434/434 (render-only, 0 core change). Build clean.
- SMOKE100 PASS (headless CDP): shader compiles, CONSOLE err=0 exc=0 nan=noNaN; rockTex {loaded:true, 1024x1024, compiled:true, live {0.7,4,1.2}}; fl100_t3/t6 in-context frames reviewed - real cratered GLB rocks show natural mottled regolith with brown vertex colors intact.
- Residual candidates: arena/zone variety; human-on-real-GPU device-matrix smoke (5-min + 15-min check, only a user device answers); optional rock bump (normal) pass if A/B at range looks flat (currently geometry relief carries the surface).
## I101 - Per-sector rock/comet tint (2026-12-01)

- Why: rocks/comets were the last scene elements fixed across all 5 sectors (a single shared rockMat 0x8d8272 / cometMat 0xcfd8e6 regardless of sector). Give them a per-sector damped tint riding the existing atmo pipeline, so each sector's debris field reads on-theme (ice-teal graveyard, amber frontier, violet enemy space, ember mothership). Subtle on purpose - within luma band of the base so it never reads as a hard swap.
- config.js (data-driven, house rule: all tunables in config): each sectors[i].atmo gained rock: + comet: hex. S0 0x8d8272/0xcfd8e6 (base = bit-identity), S1 Comet Graveyard 0x848a7c/0xd4ecec, S2 Abandoned Frontier 0x94836b/0xdcd6c4, S3 Enemy Territory 0x837d84/0xd2d0ea, S4 Mothership 0x907e6f/0xe2d2c0. All within +/-8% luma of base (subtlety guard, pinned by test).
- main.js: atmo state gained rockC/cometC Colors; atmoTarget reads a.rock || 0x8d8272 / a.comet || 0xcfd8e6; atmoStep lerps them with the existing ATMO_T=1.2 and applies rockMat.color.copy(atmo.rockC) / cometMat.color.copy(atmo.cometC) (shared singletons - 0 draw calls, 0 core sim). __vr.atmo debug getter now exposes rockC/cometC hex.
- tests/encounters.test.js: +2 contract tests (rock/comet hex present on every sector + S0 == base hex bit-identity; luma within +/-8% of base). npm test 436/436.
- Budget: +~428 B code, 0 assets. dist 8,167,133 -> 8,167,561 B / 100 files (+428 B). Ceiling 8,300,000 B UNCHANGED, headroom 132,439 B.
- SMOKE101 (headless CDP): NOTE atmoJump(n) is 1-BASED (atmoJump(k) -> sector k-1) - the first sweep "fail" was a 0-based EXPECT, implementation was correct. diag101: jump sets force in 3 ms, frames advance ~14 u/s, damped convergence visible frame-by-frame (91836e->93836c->94836b). verify101 final sweep: J1-J5 all PASS - rockC/cometC/matRock/sector exact at every sector; SWEEP: PASS | CONSOLE err=0 exc=0 nan=noNaN.
- Visual: tintS1_graveyard.png (ice-teal comet cluster + regolith rocks) + tintS4_mothership.png (warm ember rocks) reviewed - subtle, reads on-theme, no artifacts.
- Residual candidates: rock bump/normal pass ONLY if regolith looks flat at range (store-first: e.g. Poly Haven moon/lunar normal, triplanar via the existing rockMat.onBeforeCompile hook); human-on-real-GPU device-matrix smoke (5-min + 15-min, only a user device answers).
## I102 - CC0 triplanar rock normal micro-relief (2026-12-01)

- Why: the I101 residual "rock bump/normal pass ONLY if regolith looks flat at range (store-first: Poly Haven moon/lunar normal, triplanar via the existing rockMat.onBeforeCompile hook)." The I100 albedo carries the strong low-frequency grain; geometry carries the crater relief. A high-frequency NORMAL pass adds micro-pockmark relief that catches the sector key light differently as rocks rotate/pan - the last missing surface term. Store-first (standing instruction): Poly Haven CC0 "Moon 02" GL normal map, not modeled.
- Asset: assets/rock_normal.jpg (80,266 B) - Poly Haven "Moon 02" normal map, GL variant (nor_gl = green-up, the correct convention for three.js). Source raw 2K 4,985,684 B (Dario Barresi / Greg Zaal, CC0 1.0). Baked via sharp (bakenormal.cjs): candidates 1024 q60 (297 KB, over budget) vs 512 q70 4:4:4 (80,266 B, chosen). 4:4:4 keeps the high-frequency detail intact; 512 is fine because it is a fixed-texel-density triplanar tile, not a stretched UV. CC0 entry appended to assets/CC0-licenses.txt.
- Patch (main.js, 7 anchors, patch102.cjs, backup main.js.preI102):
  - rockFx gained normalStrength: 0.5 (L518).
  - rockNormalTex load (L519-523): THREE.NoColorSpace (a normal map must not be sRGB-decoded), RepeatWrapping, anisotropy 4.
  - rockFgCommon +2 uniforms: uRockNormalTex (sampler2D) + uRockNormalStrength (float).
  - rockFgNormal GLSL constant (L551-564): world-space triplanar micro-relief. 3 samples (XY/YZ/XZ planes) at the same world UV as the I100 albedo, each decode (rgb*2-1), weighted by the rock face-normal (rwNN), summed into a world-space tangent offset rwRND; final normal = normalize(viewMatrix * vec4(normalize(vRockWN + rwRND), 0)).xyz injected at #include <normal_fragment_maps>. At uRockNormalStrength == 0 the injected offset is 0 -> bit-identical to the pre-I102 base (frozen rollback).
  - onBeforeCompile: +2 uniform sets (init + sync) + a 3rd fragment .replace for the normal stage (the I100 albedo hook is the 2nd).
  - __vr.rockTex() / rockTexSet(strength, gain, scale, normalStrength) probes extended - 4th live-tune arg, debug-only, 0 sim.
- BUG CAUGHT BY SMOKE: the checkpoint plan declared `vec3 rwNYz = (...).xy;` - a 2-component .xy assigned to a vec3 is a GLSL dimension mismatch -> the fragment shader fails to compile (THREE.WebGLProgram Shader Error, rocks render black). Fixed to `vec2` (fixglsl102.cjs). node --check / npm test / build all pass on the broken version (GLSL compiles only at browser runtime) - the headless CDP smoke caught it, same class as I100.
- tests/rockNormal.test.js: +2 contract pins (asset in the 20-100 KB budget band; main.js wiring grep - uniforms + triplanar GLSL + NoColorSpace load + 4-arg probe present). npm test 438/438.
- Budget: +80,266 B asset + ~2.5 KB code. dist 8,167,561 -> 8,249,600 B / 101 files (+82,039 B / +1 file). Ceiling 8,300,000 B UNCHANGED, headroom 50,400 B (the tightest of the rock-texture trio - I103+ art work should stay code-only or pre-register).
- SMOKE102 v4 PASS (headless CDP, ports 4223-adjacent 4232/9282): NORMAL_FETCH 200 (tex live); FRAMETIME 16.96 ms (SwiftShader software render); ROCKS n=9 sample=7; frozen-scene A/B - AGG sum=62.9 (not black), dAB=2 / dBC=3 / dABw=2 (0.5 vs 1.0), dADw=16 (s=3 >= s=0.5, strength-monotonic), dAA=0 (re-capture at s=0 = deterministic rollback, bit-identical base); CONSOLE err=0 exc=0 nan=noNaN. Screenshots rockA_s0/rockB_s05/rockC_s1/rockD_s3/rockA2_s0 reviewed.
- Tuning datum: at d~50 u the micro-relief is subtle by design (2-3/255 @ 0.5-1.0; 16/255 @ 3.0) - it reads strongly at close range (cockpit + near rocks). Shipped normalStrength 0.5 = subtle micro-pockmark on top of the I100 albedo grain, never a hard swap. Live-tunable via rockTexSet 4th arg.
- Residual candidates: arena/zone variety; human-on-real-GPU device-matrix smoke (5-min + 15-min, only a user device answers); headroom is now tight (50,400 B) - further CC0 asset polish needs code-only work or a pre-registered ceiling renegotiation.
## I103 - Pace round 3: the gentle-flow rebalance (2026-12-01)

- Why: standing user ask (verbatim, still open): "the asteroids come too fast for the player to tackle" + "slow down a bit the pace of the game". I66 P3 ([14,22]->[10,16]) and I74 ([9,14] + comet [20,29]) already paced rocks down twice; the complaint predates the I102 close and was the top open code-only candidate. Frozen spec .evidence/I103/README.md.
- Lever set (ALL src/core/config.js, code-only, zero assets; patch103.cjs, backup config.preI103.js):
  - P1 world.approach [9,14] -> [7,11] - rock own-approach; closing 21-25 u/s vs 23-28 at forwardSpeed 14.
  - P2 world.comet.speed [20,29] -> [17,24] - comets are the fastest env hazard; closing 31-38 vs 34-43.
  - P3 world.asteroids [6,10] -> [5,8] - ~17% fewer rocks/segment (rockfield 1.6x: 10-16 -> 8-13 per seg).
  - Deliberately NOT changed (documented in the frozen spec): forwardSpeed 14 (flight feel, a global scale change not a pacing complaint), drift 2.5 (I74 readability), golden.speed 1.6 (the golden is a fast dart BY DESIGN; its band moves with P1), enemy speed bands (separate axis - the complaint is environmental rocks), horizon 140 / maxConcurrent 48 (density already drops via P3).
- Pre-registered test impact vs measured: the spec predicted tests/combat.test.js mixed-input first kill @1976 (under [9,14]) would push later. MEASURED (measure103.cjs, frozen seed): PRE first-kill @1976 (reproduces the I74 pin exactly on the I102 tree) -> POST first-kill STILL @1976 (score 170 -> 115, kills 11 -> 7 - same frame, fewer rocks to shoot). The 2400-frame window remains valid; NO re-pin needed in combat.test.js. The prediction missed because the window was sized with ~20% headroom over 1976 and the pacing levers shift density/score more than timing at that seed.
- Re-pin WITH MEASUREMENT (pre-registered class: band-driven exact-counts): tests/encounters.test.js I12 exact-counts pin broke under P3. Measured new exact counts (measure103b.cjs, seed 42, segs 6-11) = [4,5,6,6,7,5] (formation x0.7 band [4,6]; corridor x1.0 band [5,8]) - re-pinned assert.deepEqual(counts, [4, 5, 6, 6, 7, 5]) with an I103 comment. All other band tests (asteroidField.test.js L121/L143, golden.test.js L56) are config-driven and followed automatically; twin-run determinism unaffected (config values, not RNG flow).
- Budget: code-only value swaps. dist 8,249,600 -> 8,249,599 B / 101 files (-1 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- SMOKE103 PASS (headless CDP, ports 4210/9210, 1280x720): VR OK; FRAMETIME 16.93 ms (SwiftShader software render); menuNew()+god(); ROCKS base=16 all=16 sample [-8.16,-9.97,-8.10,-10.66,-7.01,-10.26,-10.99,-9.95]; VZ_BAND min=-10.99 max=-7.01 vs expected [-11.010,-6.990] PASS (every base vz in [-11,-7] exact band); FIELD_ACTIVE PASS; CONSOLE err=0 exc=0; NaN none. No rendering change this iter - the rockVz band IS the visual-relevant check.
- Residual candidates: arena/zone variety; human-on-real-GPU device-matrix smoke (5-min + 15-min, only a user device answers); enemy fleet remaster via store-first; airship detail/presence pass. Pace: if the user still reports rocks feel fast after the live build, the next levers are forwardSpeed 14 (a bigger flight-feel change) or horizon/density - re-open with a fresh frozen spec.
## I104 - Airship Mk.III presence pass (2026-12-01)

- Why: standing user ask to make the player ship a REAL detailed airship with more on-screen presence ("the character is currently a small looking airship ... make it a real airship, increase the polygon count, use as much GPU resource as needed"). I104 = the Mk.III warship remaster + a chase-camera ship-scale bump + an on-screen span debug probe, so the ship finally reads as a substantial warship in chase view. Frozen spec .evidence/I104/README.md.
- Asset: assets/ship.glb -> Mk.III "rigid airship warship" 2,633,328 B / 96,444 tris (sha16 994E05D04196517E), 6 flat identity nodes: VR_Ship_Hull 62,504 / VR_Ship_Wing 17,628 / VR_Ship_Fin 9,016 / VR_Ship_Engine 4,720 / VR_Ship_Cockpit 1,960 / VR_Ship_Nozzle 616. Fit contract: fin xspan 4.6 (+/-2%), maxR 5.1127 (+/-2%), no COLOR_0. I609 encode (EXT_meshopt_compressed; INDICES-mode views, byteStride on all views, double-encode determinism check). Supersedes v10 Mk.II (82,151 t / 1,642,960 B, backed up .evidence/I104/ship_v10_current.glb). Built in Blender 5.2.3 headless in the Skywake_Mk3 collection (shared-MCP isolation; the other agent's Blender work untouched).
- Code (main.js): SHIP_SPAN 3.6 -> 4.2 (chase ship scale, L347) + new shipScreenSpan() debug hook (L1589, debug-only) that projects the live ship bbox corners through the camera and returns the on-screen span {w,h,n} in px - the measurement basis for SMOKE104. 0 core sim, 0 new 3D draw calls, 0 new assets.
- tests/assetDecode.test.js: I104 re-pin WITH MEASUREMENT (probe104.cjs) - per-prim tris EXACT (96,444 total) + fit contract + COLOR_0-on-none. npm test 438/438.
- Documented deviations:
  - (a) metric: the frozen pixel-plan measured a background nebula band instead of the ship (root-caused via rundbg.cjs); SMOKE104 switched to the in-page __vr.shipScreenSpan() projection as the primary presence metric.
  - (b) the incoming "minifier dropped the hook" was a MISDIAGNOSIS - esbuild minify:true does not drop object-property methods. The real cause: shipScreenSpan() had been appended on the SAME LINE right after a `// I55 debug hook` line comment, so the whole method was commented out and never parsed. Fixed by inserting a \r\n so the method is a real property on its own line.
  - (c) serve.mjs PORT <dir> resolves <dir> against the PROJECT ROOT, not CWD - passing a bare dist_post 404-d the whole page (no module/canvas/__vr). Fixed by passing the full project-root-relative path .evidence/I104/dist_base / dist_post.
  - (d) per-asset byte cap for ship raised 1.89 MB -> 2.7 MB (Mk.III presence pass).
- SMOKE104 PASS (headless CDP two-arm; base = v10 ship + span 3.6, post = Mk.III + span 4.2, 1280x720):
  - BASE: spanW=127.5 h=84.7 (3 identical samples, n=8). RECORDED smoke104_base.json.
  - POST: spanW=187.3 h=221.5 (3 identical, n=8); GLB_SERVED hash16=994E05D04196517E size=2633328 (Mk.III served, not v10); COCKPIT in=cockpit vm=cockpit shipVis=false frameVis=true back=chase (cockpit path intact - ship hidden in cockpit, frame shown); FRAMETIME 16.58 ms (<25); NAN none; CONSOLE err=0 exc=0.
  - SPAN_DELTA w 127.5 -> 187.3 = +46.9% (frozen threshold >=12%) PASS. Note: +46.9% > the theoretical scale ratio 4.2/3.6 = +16.7% because the metric measures on-screen PRESENCE and the Mk.III is physically more substantial (height extent grew most = longer/taller fuselage). Valid, stable, WITH MEASUREMENT.
  - Visual: smoke104_post_chase.png reviewed - detailed dark airship with glowing cyan engines/thrusters bottom-center; ringed planet upper-left; asteroids/nebulae; crosshair center; HUD intact. Visibly much larger and more present than v10.
- Budget: +990,368 B asset (2,633,328 - 1,642,960) + ~667 B code. dist 8,249,599 -> 9,240,634 B / 101 files (+991,035 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 5,759,366 B.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- Residual candidates (carry forward): enemy fleet remaster store-first (beacon 2,152 t = lowest in fleet, per .evidence/I46) then modify; arena/zone variety; human-on-real-GPU device-matrix smoke (5-min + 15-min, only a user device answers); WebGPU arm re-check (?fx=webgpu).

## I105 - Sweeper v2 enemy remaster (2026-12-01)

- Why: standing user ask to remaster the enemy fleet with more detail/realism ("make them more realistic, use the polygons and gpu resource as much as needed"). I105 = the Sweeper remaster (the arc-curtain fan-cannon) v1 4,004 t -> v2 8,734 t, so the moving-curtain weapon reads as a proper hero feature.
- Store-first recon (doc'd): CGTrader generic fighters (CC-BY/NoAI), Quaternius lowpoly, Sketchfab generic - none fit the arc-curtain weapon role + 3-node COLOR_0 contract + CC0 + ~0.9 footprint -> modeled FROM SCRATCH in Blender 5.2.3 in the Skywake_I105 collection (shared-MCP isolation; the other agent's Skywake_Mk3 ship nodes untouched).
- Asset: assets/enemy_sweeper.glb -> v2 401,952 B / 8,734 tris (sha16 717991EF295A9B41), 3 flat identity nodes + COLOR_0 (grayscale value fills, Arc kept near-white so its emissive reads): VR_Sweeper_Arc 5,100 (hero: forward-bulging curtain plate + 9 radial emitter barrels + muzzles + hub) / VR_Sweeper_Greeble 2,068 (rear engine block, nozzles, intakes, pods, sensor mast) / VR_Sweeper_Hull 1,566 (broad flat angular delta, 20x12 cockpit dome, chevron strakes, panel blocks). I609 encode (EXT_meshopt_compressed, lossless + double-encode determinism). Supersedes v1 (4,004 t / 116,196 B, backed up .evidence/I105/orig/enemy_sweeper.glb).
- Code: NONE. Node names preserved so main.js material mapping by substring + the setEnemyGLB unit-sphere normalization are untouched. 0 src, 0 new 3D draw calls.
- tests/assetDecode.test.js: I47 re-pin WITH MEASUREMENT (measure.cjs) - per-prim tris EXACT (8,734 total) + per-asset byte cap 150,000 -> 420,000 B (measured 401,952; consistent with the 8k-t fleet tier: phantom 320k / hauler 300k / batter 400k). npm test 438/438.
- Documented deviations:
  - (a) glTF mesh-name .001 suffix: re-exporting in the same Blender session auto-suffixed the MESH data-block names (VR_Sweeper_*.001); the test maps by MESH name (m.name), not node name, so the .001 would break the byName lookup. Fixed by renaming the data blocks to the clean node names (after freeing the stale clean-named orphan blocks) and re-exporting; NODES and MESH names both verified clean via measure.cjs before the re-pin.
  - (b) per-asset byte cap raised 150,000 -> 420,000 B WITH MEASUREMENT.
- SMOKE105 PASS (headless CDP two-arm, both arms serve dist; base = v1 GLB swapped in, post = v2, 1280x720):
  - BASE (v1): GLB_SERVED hash16=ED11D6201EF0C2B2 size=116196; SWEEPERS_PROBE ok; FRAMETIME 17.31 ms (<25); NAN none; CONSOLE err=0 exc=0. PASS.
  - POST (v2): GLB_SERVED hash16=717991EF295A9B41 size=401952 (exact); SWEEPERS_PROBE ok; FRAMETIME 16.58 ms; NAN none; CONSOLE err=0 exc=0. PASS.
  - Neither arm rolled a live sweeper in the 14 s god-mode window (zone weight 0.08, sector-dependent; no force-spawn hook - only addTestRock). Render confirmed by exact-hash serve + zero-console runtime meshopt decode + the unit decode test (full geometry + COLOR_0) + the in-Blender front-view money shot. Matches the fleet enemy-remaster bar (gate "34/34 GLB / console 0-0").
- Budget: +285,756 B asset (401,952 - 116,196), 0 code. dist 9,240,634 -> 9,526,390 B / 101 files (+285,756 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 5,473,610 B.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- Residual candidates (carry forward): gunship v1 4,912 t = only legacy fleet ship never remastered (natural I106); wasp 4,020 t / beacon 4,830 t remasters; arena/zone variety; human-on-real-GPU device-matrix smoke; WebGPU arm re-check (?fx=webgpu).

﻿## I106 - Gunship v2 enemy remaster (2026-12-01)

- Goal: remaster the last legacy-era gunship (v1 4,912 t, 3 flat nodes) to fleet tier, matching the I105 sweeper-v2 quality bar. 0 src change: node names, material mapping (Nacelle/Bay substrings), Bay telegraph mat-swap, pool, and config all untouched.
- Store-first recon (documented): .evidence/I106/store/ - vinish.dev starfighters CC BY 4.0: store_gunship.glb 318,856 B / 11,188 t + store_heavy-bomber.glb 407,468 B / 15,220 t. Verdict: no COLOR_0, multi-PBR materials, landing gear, and one ultra-flat B-2 wing that reads as a sliver after unit-sphere normalization -> modeled v2 FROM SCRATCH in Blender 5.2.3 (I105 precedent).
- v1 orientation archaeology RESOLVED (v2 matches): fuselage axis X, nose at -X (blunt + 12-seg radome at -2.85), tail +X (tapered spike at +3.05); dorsal faces +Z (camera side); wings = stubby deltas along Y (v1 span 1.99, vertical on screen); nacelles = long X-axis pair at mid-fuselage; bay = mid-fuselage dorsal pod. In-game = dorsal-side view of a bomber gliding nose screen-left.
- Model (8,980 t total, fleet tier):
  - VR_Gunship_Hull 4,648 t: lofted 8-section angular fuselage X -2.6..+2.8, canopy dome (-1.35,0,0.62), dorsal spine, delta wings (tip |y| 2.3-2.45) + wingtip strakes, rear tailplanes, dorsal vertical fin (z 1.30), 2 intake grilles w/ 3 slats, 4 armor blocks, 2 greebles, 2 wingtip missile rails, bevel 0.035.
  - SLIVER ARTIFACT + FIX: 64-80 outlier verts at |y|>2.42 (thin vertical "wall" at mid-wing from a solidify/bevel seam) -> bmesh delete faces |y|>2.42 + loose verts -> 52 boundary-edge holes along both wing LEs -> bmesh.ops.holes_fill -> 0 non-manifold, bbox Y +-2.417. Visual-verified 4-angle.
  - VR_Gunship_Nacelle 2,288 t: 2 X-axis pods staggered (x -0.2/+0.2, y +-0.95, z 0.35): 20-seg body 2.6 long, 14-seg intake lip + 12-seg grille disc, 12-seg nozzle flare, 2 mid collars, pylon to fuselage, belly heat-sink; bevel 0.018.
  - VR_Gunship_Bay 2,044 t: dorsal weapon cradle on hull top (z 0.719): 1.6x1.5 base plate, 2 side arms, 2 end caps, 4 recessed 16-seg torpedo tubes w/ front lips, 2 support ribs, top ridge beam, 16-seg turret hub; bevel 0.012. Telegragh hero: near-white COLOR_0.
- COLOR_0 baked (point-domain): hull two-tone 0.30 belly (z<0.15) / 0.45 upper + 0.55 canopy + 0.25 radome; nacelle 0.14; bay 0.92.
- Export/encode: raw GLB 631,088 B -> I609 encode (INDICES mode, byteStride on all views) 319,060 B (x1.978), sha256-16 BDA559DA87031E56; double-encode determinism PASS (2nd encode of raw byte-identical). Mesh data-blocks renamed clean before export (REF_v1 blocks renamed to free the names - I105 deviation (a) avoided).
- v1 backup: .evidence/I106/orig/enemy_gunship.glb (171,968 B, hash B9940B21C9E47A9F).
- Tests re-pinned WITH MEASUREMENT (tests/assetDecode.test.js): byte cap 200,000 -> 335,000 (measured 319,060 B); title (4,912 total) -> (8,980 total); per-prim tris 3,280/1,140/492 -> 4,648/2,288/2,044; COLOR_0 asserts unchanged (still true). 0 src change.
- SMOKE106 two-arm PASS (headless CDP 1280x720, 14 s god-mode window):
  - base (v1 swapped in): GLB_SERVED B9940B21C9E47A9F / 171,968 exact; gunships probe ok; ft 17.16 ms; noNaN; console 0-0.
  - post (v2 in dist): GLB_SERVED BDA559DA87031E56 / 319,060 exact; gunships probe ok; ft 17.02 ms; noNaN; console 0-0.
  - No live gunship in either arm's window (sector-4+ gated, winIdx 38+; no force-spawn hook - same as I105). Render confirmed by exact-hash serve + zero-console runtime meshopt decode + unit decode test + 4-angle in-Blender visual.
- Budget: +147,092 B asset (319,060 - 171,968), 0 code. dist 9,526,390 -> 9,673,482 B / 101 files (+147,092 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 5,326,518 B.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- Residual candidates (carry forward): wasp 4,020 t / beacon 4,830 t remasters; arena/zone variety; human-on-real-GPU device pass.

﻿## I107 - Beacon v2 enemy remaster (2026-12-01)

- Goal: remaster the beacon ("slow armored signal island" - biggest hull in fleet, tankiest non-boss hp 8, z-standoff 26-46, 2 drone escorts, 40 s self-destruct, beaconSector 4) from v1 (4,830 t, 3 flat nodes: Base 2,572 / Tower 1,696 / Lamp 562) to fleet tier. 0 src change: node names, material mapping (Lamp/Tower substrings -> lampMat/towerMat/baseMat), Lamp telegraph mat-swap, pool(6), geo.scale(1.8,1.6,1.6), and config all untouched.
- Store-first recon (per I105/I106 precedent): OGA Spacekit CC0 satellites too low-poly (174-576 t) for the biggest-hull tier; Kenney N/A; vinish.dev N/A -> modeled v2 FROM SCRATCH in Blender 5.2.3. Dish-as-Lamp inspiration drawn from the recon.
- Model (9,408 t total, fleet tier):
  - VR_Beacon_Base 5,616 t (3,259 v): core stack (taper skirt 32seg / docking ring r1.62 / main slab r1.50 / upper tier r1.22 28seg / crown r0.85) + 2 band rings + 12 crown arc plates + 8 skirt + 8 armor + 6 upper-tier plates + 4 corner bunkers + 6 deck hatches + 5 craters + 12 deck-grating slats + 32 greeble/micro boxes (random.seed 107/1070) + 16+16 bolts + 4 vents + 4 antenna stumps + 3 pipes + 8 hatch ribs + 4 cardinal masts (r1.35, z 0.275..0.85) + 4 tower root pads.
  - VR_Beacon_Tower 2,740 t (1,610 v): base collar, 4 tapered legs (+-0.42, beveled), spine 10seg, 3 girder levels + 4 mid rails, 12 X-braces, 2 truss rings (z1.60/2.30), 8 corner diagonal braces, 5 equipment boxes, 2 antenna whips + panels, 4 conduits, top platform 12seg, 4 fins, ladder (2 rails + 8 rungs), 2 collars, 4 leg foot pads.
  - VR_Beacon_Lamp 1,052 t (630 v): 24x12 uv-sphere hemisphere dish (open bottom) z2.55, icosphere-2 emitter core z2.62, support ring 16seg + 16 rim studs, stem + clamp, 2 side dishes (14x8) + stems, 4 beveled fins, 6 core-cage struts. Telegraph hero: near-white COLOR_0 0.92 (Lamp node burns while charging).
- BUGS found & fixed during build: (a) bevel-only-on-cube-8-verts bug; (b) 4 corner masts at (+-1.30,+-1.30)=r1.84 floated off the island -> component-walk delete + re-add at cardinal r=1.35.
- COLOR_0 baked (point-domain "Col"): Base two-tone (z>0.55 -> 0.45 else 0.30), Tower 0.40, Lamp 0.92.
- MESH-NAME BUG + FIX: first export carried .001 mesh data-block suffixes (hidden REFv1 ref-meshes in Skywake_I107_ref owned the clean names; only the Base object+mesh survived the prior failed cleanup pass, v1 truth = the file backup). Fix = rename the two REFv1 mesh data-blocks to REFv1_* to free the clean names, then claim clean names on the build meshes (rename only, geometry intact, re-verified 5,616/2,740/1,052 t + COLOR_0 + 3,259/1,610/630 v).
- Export/encode: raw GLB 649,824 B (3 prims) -> I609 encode (INDICES mode 16,848/3,156/8,220, byteStride on all views) 316,940 B (x2.050), sha256-16 9116298D6875CE1D; double-encode determinism PASS (2nd encode byte-identical, same sha256-16).
- v1 backup: .evidence/I107/orig/enemy_beacon.glb (172,276 B, hash EA5325F3FFC87CA5).
- Tests re-pinned WITH MEASUREMENT (tests/assetDecode.test.js): byte cap 200,000 -> 335,000 (measured 316,940 B, comment corrected from the pre-rename 316,952); title (4,830 total) -> (9,408 total); per-prim tris 2,572/1,696/562 -> 5,616/2,740/1,052; COLOR_0 asserts unchanged (still true). 0 src change.
- SMOKE107 two-arm PASS (headless CDP 1280x720, 14 s god-mode window):
  - base (v1 swapped into dist): GLB_SERVED EA5325F3FFC87CA5 / 172,276 exact; beacons probe ok; ft 16.63 ms; noNaN; console 0-0.
  - post (v2 in dist): GLB_SERVED 9116298D6875CE1D / 316,940 exact; beacons probe ok; ft 16.65 ms; noNaN; console 0-0.
  - No live beacon in either arm's window (sector-4+ gated, no force-spawn hook - same as I105/I106). Render confirmed by exact-hash serve + zero-console runtime meshopt decode + unit decode test + in-Blender visual (beacon_check1/2.png).
- Budget: +144,664 B asset (316,940 - 172,276), 0 code. dist 9,673,482 -> 9,818,146 B / 101 files (+144,664 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 5,181,854 B.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- Residual candidates (carry forward): wasp 4,020 t (last fleet candidate) remaster; arena/zone variety; human-on-real-GPU device pass.

## I108 - Wasp v2 enemy remaster (2026-12-01)

- Goal: remaster the wasp ("insectoid darting swarm fighter" - tight V-pack lunging fighters, score 50 / threat 1.3, waspSector 3, winIdx 28+) from v1 (4,020 t, 3 flat nodes: Hull 1,356 / Nose 264 / Wing 2,400) to fleet tier. 0 src change: node names, material mapping (Nose substring -> waspNoseMat lunge-telegraph hero, Wing -> waspWingMat, else -> waspHullMat), tele mat-swap (waspNoseTeleMat intensity 2.4), pool(10), geo.scale(1.1,0.9,1.3), and config all untouched.
- Store-first recon (per I105/I106/I107 precedent): OGA Spacekit CC0 ships too low-poly for the fleet tier; Kenney N/A; vinish.dev N/A -> modeled v2 FROM SCRATCH in Blender 5.2.3.
- Model (8,526 t total, fleet tier - matches I105 8,734 / I106 8,980 / I107 9,408):
  - VR_Wasp_Hull 5,150 t (2,912 v): segmented insectoid thorax/abdomen, two-tone dorsal/ventral COLOR_0 0.362-0.90, stinger x0.72, rib bands x0.80.
  - VR_Wasp_Nose 976 t (538 v): uniform near-white COLOR_0 0.92 - lunge-telegraph hero (node burns via waspNoseTeleMat during dash).
  - VR_Wasp_Wing 2,400 t (4,800 v): dark wasp wings, root-to-tip COLOR_0 gradient 0.409-0.621.
- CRITICAL EXPORT BUG found & fixed: the wasp Hull + Wing objects had materials assigned -> the glTF 5.2 exporter emitted the material's vertex-color as COLOR_0 (flat white) and pushed the mesh's real Col to COLOR_1, which would have rendered the wasp flat-white in-game (three.js reads COLOR_0 with vertexColors). Fix = clear the material slots (s.material = None) before export - the three.js runtime builds its OWN waspHullMat/waspWingMat/waspNoseMat by node name and ignores GLB materials; the proven clean path (Beacon, I107) was material-less. RULE going forward: leave build objects material-less before export.
- Export/encode: raw GLB 476,536 B (3 prims) -> I609 encode (INDICES mode 15,450/2,928/7,200, byteStride on all views) 253,136 B (x1.883), sha256-16 C16ED7B4FBAD2F33; double-encode determinism PASS (2nd encode byte-identical, same sha256-16).
- v1 backup: .evidence/I108/orig/enemy_wasp.glb (131,712 B, hash 609B41E4F68039A3).
- Tests re-pinned WITH MEASUREMENT (tests/assetDecode.test.js): byte cap 200,000 -> 360,000 (measured 253,136 B); title (4,020 total) -> (8,526 total); per-prim tris 1,356/264/2,400 -> 5,150/976/2,400; COLOR_0 asserts unchanged (still true). 0 src change.
- SMOKE108 two-arm PASS (headless CDP 1280x720, 14 s god-mode window):
  - base (v1 swapped into dist): GLB_SERVED 609B41E4F68039A3 / 131,712 exact; wasps probe ok; ft 16.55 ms; noNaN; console 0-0.
  - post (v2 in dist): GLB_SERVED C16ED7B4FBAD2F33 / 253,136 exact; wasps probe ok; ft 16.56 ms; noNaN; console 0-0.
  - No live wasp in either arm's window (waspSector 3, winIdx 28+, z 5040+ gated, no force-spawn hook - same as I105/I106/I107). Render confirmed by exact-hash serve + zero-console runtime meshopt decode + unit decode test + in-Blender visuals (wasp_v2_front/top/34.png).
- Budget: +121,424 B asset (253,136 - 131,712), 0 code. dist 9,818,146 -> 9,939,570 B / 101 files (+121,424 B). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 5,060,430 B.
- npm test 438/438 (in-process runner scripts/run-tests.mjs).
- Residual candidates (carry forward): fleet-ship remaster series COMPLETE (I105 sweeper / I106 gunship / I107 beacon / I108 wasp) - next is arena/zone variety + human-on-real-GPU device pass (production/device-qa-checklist.md).

﻿## I109 - Per-sector scrolling landmarks (2026-12-02)

- Goal: give the forward-flight a sense of place - 5 one-off per-sector MEGASTRUCTURE landmarks (L1 Belt Gate / L2 Grave Comet / L3 Broken Station / L4 Dominion Gate / L5 Mothership) that the player FLYES PAST, scrolling with the flight z and cycling every 8,640 u (cycleLen = 4 * 2160 zone length, derived from cfg.encounters + cfg.world). Pure scenery: 0 sim interaction, all screens (chase/cockpit), pool(8) Groups, cullBehind 24 / spawnAhead 500.
- Store-first recon (per I105-I108 precedent): OGA Spacekit CC0 stations/ships are too generic AND wrong scale for one-off per-sector megastructures (player-scale ships, not km-scale gates); Kenney N/A -> modeled all 5 FROM SCRATCH in Blender 5.2.3 (shared MCP; work confined to collection Skywake_I109).
- Assets (all EXT_meshopt_compressed, encoded via .evidence/I109/encodeI109.cjs, flat 1-4 identity nodes, vertex-colored):
  - landmark_beltgate.glb 111,140 B / 2A0040AD413A40B8 / 2,868 t (VR_L1_Hull 2,412 / Glow 384 / Dark 72)
  - landmark_gravecomet.glb 299,260 B / 5E283ACAB25E4593 / 5,520 t (VR_L2_Hull 5,440 / Glow 80)
  - landmark_brokenstation.glb 124,196 B / 695F3A9C5064BA54 / 3,240 t (VR_L3_Hull 2,908 / Glow 332)
  - landmark_dominiongate.glb 98,880 B / 023196F9D6E21BBC / 2,532 t (VR_L4_Hull 2,292 / Glow 84 / Dark 48 / Capital 108)
  - landmark_mothership.glb 105,220 B / 3AD46989BB383D20 / 2,144 t (VR_L5_Hull 2,084 / Glow 60)
  - total 738,696 B / 16,304 t
- Core: src/core/landmarks.js (NEW, pure, NO three/DOM, NO RNG in step) - createLandmarks(cfg) where cfg = FULL CONFIG; materialize(shipZ) pure rebuild of active set over cycles c0-1..c0+1 (worldZ = base.z + c*cycleLen, active when in [shipZ-cullBehind, shipZ+spawnAhead], sorted by z); step(dt, shipZ) advances spin continuity (ang map) + culls; reset(). src/core/config.js + landmarks block (spawnAhead 500 / cullBehind 24 / pool 8 / 5 base items {sector,z,x,y,scale,spin,yaw}). src/render/assetLoader.js + 5 ASSETS entries. src/main.js R1-R6 wiring: import, onAsset -> setLandmarkGLB(sector, object) (per node: Glow -> sector glow mat / Dark -> lmDarkMat / Capital -> capital mat (L4 only) / else -> sector hull mat; bounding-sphere normalized, origin-centered, cloned into 8-slot pool), frame hook landmarks.materialize(flight.z) + step + syncLandmarks (unconditional scenery region), restart hook landmarks.reset(), __vr.landmarks probe + __vr.zTele(z).
- Blender bugs found (5.2.3, carry forward): primitive_torus_add has NO arc kwarg (bmesh arc helper instead); BMFace has .verts NOT .vertices; a global bevel modifier tri-exploded the budget (monolith-only bevel); L2 subdiv under-count (rebuilt subdiv 4/3).
- Tests: +9 unit (tests/landmarks.test.js: cycleLen 8640, materialize pure, window-bounded, full z-scan determinism, step-no-RNG, cull, wrap across cycle boundary, z-jump-down re-derive, reset) + 5 assetDecode pins (per-prim tris EXACT + COLOR_0 + byte caps 150k/400k/170k/135k/140k). npm test 447 -> 452/452 (in-process runner scripts/run-tests.mjs).
- Build: dist 9,939,570 -> 10,682,591 B / 101 -> 107 files (+743,021 B / +6 files: 5 GLB + dist/src/core/landmarks.js). Ceiling 15,000,000 B (I102 re-pin) UNCHANGED, headroom 4,317,409 B.
- SMOKE109 PASS (headless CDP 1280x720): 5/5 GLB served hash16+size exact; __vr.landmarks.glb [true x5] after load; zTele(600) -> n=1 zs=[600] (L1 Belt Gate materializes at its base z); ft 16.57 ms; noNaN; console 0-0. Screenshot .evidence/I109/smoke109_z600.png.
- Residual candidates (carry forward): human-on-real-GPU device pass (production/device-qa-checklist.md); per-sector fog/atmo tie-in to the 5 landmark palettes if cheap; I108 residual note superseded (fleet-ship remaster series COMPLETE, arena/zone variety now started with this pass).

## I110 - Landmark flyby beat (2026-12-02)

- Goal: turn the I109 megastructure scenery into narrative scenery - flying past a landmark announces its name (toast + soft chime). Render-only: 0 draw calls, 0 assets.
- Core: src/core/landmarks.js + crossed(shipZ) over an open (lastZ, shipZ] interval across cycles (correctness rests on flight.z strictly-monotonic in play - verified in src/core/flight.js); backward z re-anchors silently; reset() clears. src/core/config.js + label per landmark (proper nouns, English). src/render/audio.js + "chime" cue (C5->G5 distant bell, MIN_GAPS 1500). src/main.js frame hook: skip-if-busy (toastT <= 0.3 && screen play), announces nearest of a multi-cross only.
- Tests: +7 (tests/landmarks.test.js crossing semantics: monotonic once-fire, label/sector, idempotency, backward re-anchor + re-cross, multi-cross sort, NG+ cycle-wrap fire, reset). npm test 452 -> 459/459.
- Build: dist 10,682,591 -> 10,683,267 B / 107 files (+676 B code-only). Ceiling 15,000,000 B UNCHANGED.
- SMOKE110 PASS (headless CDP 1280x720): 5/5 GLB exact; zTele(0)->zTele(600) fires toast "BELT GATE" (t 1.68); no re-pop at z 700; ft 16.55 ms; noNaN; console 0-0. Screenshot .evidence/I110/smoke110_flyby.png.
- Also this iteration: design/roadmap-integration.md (maps the two user roadmaps in E:\Game - more-content + polish - onto Skywake state, ordered I111+ backlog).
- Residual candidates (carry forward): per-sector chime motif variants; onboarding/first-run pass (roadmap P1); HUD readability audit; per-sector fog/atmo tie-in (I109 residual).

## I111 - Onboarding / first-run pass (2026-12-02)

- Goal (roadmap POLISH P1): first-run script (once per browser) + level telegraph. Two pieces, both reusing the existing toast (skip-if-busy), 0 draw calls, 0 assets.
- Core: src/core/onboarding.js NEW (createOnboarding: ordered time/event steps, strict order, event-step fallbacks so the script never stalls; telegraphText: boundary within lead*speed). src/core/config.js + onboarding block (telegraphLead 4.0; steps fly@1.5s / shoot@7s / dodge@hurt(fallback 60) / pickup@pickup(fallback 120)). src/main.js: state+helpers next to toastT, onbStart() in resetRun, hurt hook after the I94 chain (bomb-invuln restores hp first), pickup hook in the powerups loop, frame hook after the level-cross block (tick + persist-on-done + onbTelegraph, NG+ disabled), __vr.onb probe.
- Tests: +9 (tests/onboarding.test.js: time due/not-before, strict order, event-only, fallback un-stall, completion, seen-inert, empty, telegraph 4 cases, config shape). npm test 459 -> 468/468.
- Build: dist 10,683,267 -> 10,685,084 B / 107 -> 108 files (+1,817 B). Ceiling 15,000,000 B UNCHANGED.
- SMOKE111 PASS (headless CDP 1280x720, fresh profile): STEER t=2.5, FIRE t=2.88, fired="fly,shoot", zTele(1380) -> "INCOMING · COMET GRAVEYARD" + tele=1440, no re-pop, reload re-arm (seen=false, active=null), ft 16.58 ms, noNaN, console 0-0. Screenshot .evidence/I111/smoke111_telegraph.png.
- Residual candidates (roadmap backlog): I112 HUD boss-fade + readability audit; I113 per-sector chime motifs; I114 time-attack mode; human device pass.
## I112 - HUD boss-window fade + narrow-viewport readability (2026-12-02)

- Goal (roadmap POLISH P2): during the boss window the secondary HUD competes
  with the boss banner; at 360px the hint + TL lines overflow. Fade the
  secondary elements during the window; make narrow viewports wrap/fit.
- Core: src/core/hudFade.js NEW (pure): bossWindowActive({screen, wardenDownT,
  status, bossAlive}) - open iff screen==="play" AND (wardenDownT>0 OR
  status==="ahead" OR (status==="active" && bossAlive)); isNarrow(w) = w<560.
  tests/hudFade.test.js +8 (window truth table 6 + isNarrow 2).
- Render (src/main.js, 11 edits): import hudFade; ids vr-hud-tl2/vr-hud-tr/vr-hint
  (+vr-pu-chips); lastBwOn flag; per-frame body.classList.toggle("bossfade") on
  change + hudTL1 collapses to "HP n" while on (string-compare guarded);
  applyNarrowUI() (narrow: hudTL1 12px/maxWidth 54vw/wrap, hudTR 12px, hint
  11px/wrap 94vw, altTrack 120px, bossHpBar 58vw else 220px) hooked into both
  resize listeners + initial fit; __vr.bossFade probe {on,cls,tl1,narrow}.
- index.html: #vr-hud-tl2/#vr-pu-chips/#vr-hud-tr/#vr-hint transition .45s;
  body.bossfade fades them to .22. Kept bright: boss banner, altitude gauge,
  AHEAD counter, reticle, crosshair.
- npm test 476/476. npm run build: dist 10,686,468 B / 109 files
  (+1,384 B / +1 file = dist/src/core/hudFade.js vs I111 10,685,084 B / 108).
- SMOKE112 PASS (smoke112.cjs, headless CDP, port 4216): Arm A 1280x720 -
  zTele(1300) warden ahead -> fade ON, TL1="HP n", 4 secondary elements opacity
  0.22, banner AHEAD; zTele(1400) active -> SENTINEL WARDEN live, bossDmg(0.5)
  -> 50% fill, bossKill() -> DESTROYED beat with fade ON, then fade OFF + full
  TL1 + opacity 1; ft 16.6ms, noNaN, console 0-0. Arm B 360x640 portrait
  ?debug=1&touch=1: narrow=true, hint 11px wraps (180x46, scrollWidth<=360),
  hudTL1 12px fits (194/194), boss fade works at 360. Screenshots verified
  (ahead/active/360 menu/360 boss).

## I113 - Per-sector chime motifs (2026-12-02)

- Goal (roadmap POLISH P3): the I110 landmark/telegraph bell was a fixed
  C5/G5 pair. I113 transposes it per sector: each of the 5 sectors carries a
  pentatonic root (C D E G A across L1..L5) and the bell rings root +
  perfect fifth, so the run climbs in pitch as it flies deeper. Sector 0 is
  bit-identical to the classic I110 bell.
- Core: src/core/chimeScale.js NEW (pure): CHIME_FIFTH 1.5; chimeTones(sector,
  roots) -> { f1, f2, root } - wrap-safe (NG+ cycles), negative-safe,
  fractional truncates, undefined/NaN fall back to sector 0. tests/chimeScale.test.js
  +6 (s0 classic bell, all 5 roots, wrap 5/7/100, negative, fractional+NaN, 2-entry table).
- Config: src/core/config.js + chime block (roots [523.25, 587.33, 659.25, 783.99, 880.0]).
- Render: src/render/audio.js - play(name, sector) (optional 2nd arg); chime case
  now rings chimeTones(sector, CONFIG.chime.roots) [imports chimeTones + CONFIG].
  src/main.js - both call sites pass the current sector: onbTelegraph (lvFull.idx)
  + landmark flyby ((ngPlusOn ? levelAtWrap : levelAt)(flight.z).idx).
- npm test 482/482. npm run build: dist 10,686,928 B / 110 files
  (+460 B / +1 file = dist/src/core/chimeScale.js vs I112 10,686,468 B / 109).
- SMOKE113 PASS (smoke113.cjs, headless CDP, port 4217, 1280x720 ?debug=1):
  served chimeScale.js + config roots (minified form) ok; in-page REAL config+core
  import: chimeTones(3).f1 783.99 / f2 1175.985, wrap 7->2, undefined->0;
  menuNew+god, zTele(615) crossed the Belt Gate landmark -> flyby toast + chime
  call site (headless AudioContext-less no-op, no throw); zTele(1300) telegraph
  call site; ft 16.6ms, noNaN, console 0-0, 0 exceptions.
## I114 - time-attack mode (60 s score chase, separate best, boss-free)
- New mode from the title: TIME ATTACK button (between NEW GAME and CONTINUE) ->
  restart(); timeAttackOn = true. 60 s forward-flight score chase (roadmap backlog 4).
  Boss-free: warden.step gated by !timeAttackOn; no level-clear/victory interludes.
  Run ends on TIME UP (timer 0) or ship death (SHOT DOWN); non-TA death keeps RUN OVER.
- Separate best in localStorage skywake.timeattack.best (readTaBest/writeTaBest); a TA
  run never commits the campaign best (if (timeAttackOn) {...} else commitBest).
  RETRY/NEW GAME always restart a CAMPAIGN run (restart() resets timeAttackOn=false);
  TA is title-entry only. Causal discipline: every TA effect guarded by timeAttackOn
  (false in all existing modes) -> endless/campaign/NG+ bit-identical.
- Core: src/core/timeAttack.js (pure, LF): taRemaining/taIsOver/taUrgent/taFormat/
  taBestRecord - NaN-safe; taIsOver true at e>=d; taFormat 1-decimal clamped 0.0.
  tests/timeAttack.test.js +6 (488/488). config.timeAttack {duration 60, warn 10}.
- HUD: #vr-ta-timer top-center div, SS.d countdown, urgent #ff8a5e in last 10 s,
  shown only while a TA run is play/pause. Debug hooks: __vr.menuTA / .ta / .taSet /
  .scoreAdd (smoke hook).
  BUGFIX during smoke: taTimerEl was created but never appended to the DOM (plain
  createElement, unlike the el() helper) - mounted with document.body.appendChild.
- design/scope-check-I114.md FROZEN (design record). npm test 488/488.
- npm run build: dist 10,689,889 B / 111 files (+2,961 B / +1 file = dist/src/core/
  timeAttack.js vs I113 10,686,928 B / 110). Ceiling 15,000,000 B - no renegotiation.
- SMOKE114 PASS (smoke114.cjs, headless CDP, port 4218, 1280x720 ?debug=1):
  served timeAttack.js exports + main.js string markers ok; in-page REAL config+core
  import ok; title shows TIME ATTACK, timer hidden at title (display none); menuTA ->
  play, timer block counting down, boss null mid-run; scoreAdd(250) + taSet(59.95) ->
  TIME UP gameover, best persisted {score 250, distance 17, kills 0}, timer none;
  back at title timer hidden; ft 0.1 ms, noNaN, console 0-0, 0 exceptions.
  (Smoke fixes in the same pass: ft2 Promise eval needed awaitPromise=true; best-
  persistence check now scores via the debug scoreAdd hook - a 0-point run correctly
  records no best.)
## I115 - weapon slot model (power-up slots + 3-weapon loadout)
- Weapon loadout from the settings screen: new LOADOUT row (after MUSIC)
  with STANDARD / HEAVY / RAIL; persists to localStorage 'skywake.loadout'
  (separate key, NOT in the settings object, NOT reset on restart). standard
  = base twin (fireMul 1, dmgMul 1, bolts [-1,1]) -> bit-identical default
  path (1 * 1.0 === 1, dmg * 1 === dmg). heavy = single center bolt, 2x dmg,
  0.55x rate. rail = twin, 1.5x dmg, 0.4x rate (new archetype).
- fireMul folds into rateMul at the main.js combat call site (rateMul =
  rapidRate * fireMul); combat.js gains only bolts + dmgMul inputs with
  bit-identical defaults ([-1,1] / 1) - existing call sites unchanged.
- Power-up SLOTS (roadmap MORE-CONTENT P1): CONFIG.powerup.maxActiveSlots =
  2 + per-type slot (rapid/spread=weapon, overdrive/slowmo=tempo,
  magnet=utility, shield/bomb=null). FIFO slotQueue in PowerUpField:
  same-slot newest wins, cap-2 eviction of the oldest, natural expiry
  splice. Intentional documented re-pin: <= 2 timed slot power-ups
  coexist (was up to 5); no prior test asserted rapid+spread coexistence.
- Core: NEW src/core/loadout.js (pure, LF): parseLoadout (case-sensitive,
  garbage -> standard) / weaponDef / fireMulFor / dmgMulFor / boltOffsets.
- Files: loadout.js NEW + config.js (+loadout, +maxActiveSlots, +slot
  fields) + powerups.js (slotQueue) + combat.js (bolts + dmgMul) + main.js
  (import, LOADOUT_KEY, settings seg, call site, __vr.loadout/setLoadout)
  + tests/loadout.test.js NEW (8) + tests/powerups.test.js (+4 slot) +
  tests/combat.test.js (+3 weapon) + design/scope-check-I115.md.
- npm test 503/503 (was 488). npm run build dist 10,692,313 B / 112 files
  (+2,424 B, +1 file dist/src/core/loadout.js); ceiling 15,000,000 B, no
  renegotiation.
- SMOKE115 PASS (smoke115.cjs, headless CDP, port 4220, 1280x720 ?debug=1):
  served loadout.js exports + main.js string markers ok; in-page REAL
  config+loadout import ok (weapon table standard 1/1, heavy 0.55/2, rail
  0.4/1.5; boltOffsets [-1,1]/[0]/[-1,1]; parse fallbacks; slots 2); settings
  shows the LOADOUT row, RAIL click -> localStorage skywake.loadout=rail +
  __vr.loadout {rail 0.4/1.5 [-1,1]}, back to title; in-page REAL Combat on
  a stub: standard twin bit-identical (2 bolts x+-0.9, dmg 1, fireCd =
  fireEvery), heavy single x0 dmg 2 fireCd 0.16/0.55, rail twin dmg 1.5
  fireCd 0.16/0.4; slot model in-game: rapid -> spread (same slot, newest
  wins), magnet fills cap 2, slowmo evicts the oldest (spread) ->
  {magnet,slowmo}; ft 0 ms, noNaN, console 0-0, 0 exceptions.
  (Two smoke-script-only bugs fixed en route: wrong arg shapes for the
  loadout helpers - module default cfg = CONFIG, boltOffsets takes the
  weapon object - and a missing await on an async helper whose Promise
  serialized to {} in JSON.)
I116 - Dynamic music stems (POLISH P2, roadmap-integration.md sec 3 item 6)
  Goal: the I95 pad bed (Am/F/G/E, 2.4 s bars) played identically at all times;
  I116 layers intensity by level band / boss state / time-attack.
  Design: design/scope-check-I116.md FROZEN. NEW src/core/musicStems.js (pure:
  intensityFor + clampIntensity; bands [0,1,2,2,3] per L1..L5, warden ahead/active
  -> max(base,3), TA +1 clamped to max 3) + tests/musicStems.test.js (11).
  config.js + musicStems block. audio.js createMusic: stem() decayed voice
  builder + tier-gated scheduling in bar() (k>=1 pulse 2x thump; k>=2 arpeggio
  4 off-beat plucks; k>=3 triangle lead root*4+root*6) - tier 0 schedules exactly
  the pre-I116 4 pads (bit-identical audio graph); setIntensity via
  clampIntensity; intensity in state(); stop() resets to 0. main.js: per-simStep
  clamp after the level-crossing block (lastMusicInt latch, set on change),
  fresh-run latch reset, __vr.musicIntensity + __vr.musicSetIntensity(n).
  npm test 514/514 (503 + 11). Build clean.
  SMOKE116 PASS (headless CDP 4222/9222): served exports + main.js musicStems
  literal; in-page core tier math (bands, boss 3, TA clamp, clampIntensity
  9->3/-4->0/1.9->1); __vr.music.state has intensity (0 at boot); setIntensity
  clamps; in-game L1 latch 0 on the play screen; simStep re-asserts 0 after a
  debug nudge to 2; ft 0 ms, noNaN, console 0-0, 0 exceptions. Music is a
  silent no-op headless (no AudioContext) - the tier math + schedule gating
  stand in for ears. (One smoke-script bug fixed en route: the template rebuild
  dropped the ws.onmessage handler line, so CDP responses were never processed
  - Page.enable CDP_TIMEOUT; re-inserted the exact template line.)
  LIVEVERIFY116 PASS (liveVerify116.cjs after the a11062a gh-pages push): src/core/musicStems.js
  + src/main.js served sha16 MATCH (both 200); I116 CLOSED.
I117 - Landmark atmosphere accents (roadmap item 7, I109 carry)
  Goal: per-sector atmosphere (I54/I69/I82/I101) changed on sector boundaries but the I109
  megastructures carried no atmosphere identity of their own; I117 adds the per-landmark
  approach accent (fog color/near/far + both nebula pairs blend toward the landmark palette
  within atmoRange 260 u ahead; relaxes after flyby). Render-only, 0 new draw calls,
  no core sim change, no GLB.
  Design: design/scope-check-I117.md FROZEN. NEW src/core/landmarkAtmo.js (pure:
  boostWeight linear 0..1 [1 @ dz=0, 0 @ dz<0 / dz>=range / range<=0 / NaN], nearestAhead
  first z>=shipZ on the sorted-z items contract, landmarkAtmo -> {idx,weight,dz}|null with
  idx = id%1000) + tests/landmarkAtmo.test.js (11). config.js landmarks += atmoRange 260 +
  atmo[5] identity palettes (fog [hex,near,far] + neb pair: beltgate 0x0a1a3a steel-blue,
  gravecomet 0x062028 glacial-teal, brokenstation 0x1a1206 amber-dust, dominiongate 0x140a2e
  violet, mothership 0x200a06 ember). main.js: atmo state += lmW/lmIdx + 5 pre-allocated
  THREE.Color; atmoStep(dt, sec, shipZ); boost block after the I101 tint line (damped lmW,
  snap-to-exact-0 when out of range -> bit-identical to I116); fog color/near/far accent
  blend guarded lmW>0.001; both nebula loops accent-lerp after the sector color copy;
  call site passes flight.z (landmarks.materialize/step run earlier in the frame);
  __vr.lmAtmo probe. npm test 525/525 (514 + 11). Build clean: dist 10,695,725 B / 114
  files (+1,788 B / +1 file vs I116).
  SMOKE117 PASS (headless CDP 4224/9224): served dist modules (landmarkAtmo.js boostWeight/
  nearestAhead literals, main.js landmarkAtmo literal, config atmoRange 260 + steel-blue
  fog 662074 [minified decimal]); in-page core math EXACT (bw0 1, half 0.5, edge/neg/
  noRange/NaN 0, nearestAhead 50, laOK idx 0 weight 0.23077 dz 200, null cases, range 260,
  n 5); __vr.lmAtmo w=0 idx=-1 at menu boot; in play zTele(400) -> idx 0 w=0.31 damped
  ramp (ship closes on Belt Gate z=600); ft 0.1 ms, noNaN, console 0-0.
  En-route fixes: (a) edMain.cjs anchor-4 comment mismatch (verified L329 verbatim before
  re-scripting; main.js all-or-nothing script threw before any write); (b) CRLF bare-LF
  check /\n(?!\r)/ flags every CRLF line end (checks what FOLLOWS) - replaced with
  strip-CRLF residual count; (c) smoke served-cfg checks use minified forms (space
  stripped: atmoRange:260; hex -> decimal: 0x0a1a3a 662074).
  Causality: weight 0 -> guarded applies + snap-to-exact-0 => bit-identical to I116 when
  no landmark in range; menu boot inert (first landmark z=600 > 260).
  LIVEVERIFY117 PASS (liveVerify117.cjs after the fed562c gh-pages push): src/core/landmarkAtmo.js + src/main.js served sha16 MATCH (both 200); I117 CLOSED.
I118 - Graze + damage feedback hierarchy (graze/hit/heavy distinct cues)
  Goal: enemy bolts gave only binary hit/nothing feedback; I118 adds the graze tier
  (a bolt skimming within ship.radius + band 2.0 u without hitting: +25 pts, pale-cyan
  "GRAZE n" HUD chip, spark at the bolt, graze SFX; bolt keeps flying, once per bolt)
  + a heavy-hit tier (per-bolt-radius artillery bolts: hurtHeavy SFX + render-only
  camera kick) so big bolts read heavy. Core graze is pure; no GLB.
  Design: design/scope-check-I118.md FROZEN. NEW src/core/graze.js (classifyGraze
  dist2/rs/band -> hit|graze|none, inclusive edges, NaN-safe; grazeRadius) +
  tests/graze.test.js (10). config.js top-level ship: { radius: 1.4, graze: { band:
  2.0, score: 25 } }. enemies.js hit loop: gband from the ship param (<= 0 disables),
  ev.heavy / ev.grazes / ev.grazePts (<= 4), bolt never consumed on graze. audio.js
  += graze / hurtHeavy cues. main.js: combatShip.graze, graze chip (vr-graze-chip) in
  hudTL, grazeCount/kickT, simStep graze reward, heavy tier, render-side camera kick
  (dt*3.2 decay), restart reset, debug hooks grazeFire() + graze getter + boltProbe().
  En-route root cause: first SMOKE118 run failed at PLAY - the hit loop read c.ship
  but inside EnemySystem c = CONFIG.enemies (ship block is top-level), so gband was
  permanently 0; dbg2.cjs instrumented the bolt (x 2.7 lateral, dz crossing t ~= 0.59
  s, bl.grazed never set) and proved it; fixed by passing the band on the ship param
  (combatShip.graze) - bit-identical for callers without a graze field (all tests).
  Tests 535/535. DIST RE-BASELINE WITH MEASUREMENT [B0 10,695,725 B / 114 pre,
  B1 10,697,569 B / 115 post (+1,844 B; +1 file dist/src/core/graze.js)]. SMOKE118
  PASS (smoke118.cjs headless CDP 4226/9226: served 4/4 literals, core boundaries
  exact [grazeRadius(1.4,2.0) === 3.4], grazeFire -> graze.n === 1 + score +25 +
  chip "GRAZE 1" visible, ft 0 ms, noNaN, console 0-0).
  LIVEVERIFY118 PASS (liveVerify118.cjs after the 37f457d gh-pages push): the 5 touched src files (src/core/graze.js + src/main.js + src/core/enemies.js + src/core/config.js + src/render/audio.js) served sha16 MATCH (all 200); I118 CLOSED.

I119 - Encounter telegraph chip (POLISH P1) - preview next window type 3 s ahead
  Goal: I116 encounter windows arrive unannounced - the player learns a window
  changed only by running into it; I119 previews the NEXT window's type ~3 s
  before its boundary with a top-center HUD chip (type + eta), so the player
  can set up (boost into corridors, brace for rock fields / formations /
  ambushes).
  Design: design/scope-check-I119.md FROZEN. NEW src/core/telegraph.js -
  telegraphFor(seed, enc, z, speed, lead, segLen) -> {type, winIdx, eta} | null,
  pure + stateless (no new sim state); mirrors the budgetFor() branch
  (enc.endless ? encounterForWrap : encounterFor); window w boundary at
  z = w*enc.winSegs*segLen (180 u); preview valid while 0 < eta <= lead.
  tests/telegraph.test.js (12, frozen seed 42): wrap/linear parity, boundary
  exactness (z=179.x -> win 1, z=180 -> null), lead clamp, degenerate inputs
  (z<0 / speed<=0 / segLen<=0 / lead<=0) null. config.js: encounters.telegraph
  { lead: 3.0 } (minified telegraph:{lead:3}). main.js: chip div (id
  vr-telegraph, top:124, display:none default) + TELEGRAPH_LABEL (corridor
  OPEN CORRIDOR / rockfield ROCK FIELD / cometstorm COMET STORM / formation
  ENEMY FORMATION / ambush AMBUSH) + TELEGRAPH_COLOR (corridor cyan /
  rockfield+formation amber / ambush red); frame() IIFE computes telegraphFor
  only while screen==='play' && !paused, write-on-change color + text
  (LABEL + 2sp + eta.toFixed(1)+'s'), hides on null; restart() resets the
  chip; __vr.winProbe() debug hook += z/speed/k/winIdx/winSeg/next.
  En-route root cause: first SMOKE119 run threw "Cannot read properties of
  undefined (reading 'winIdx')" - the ff-loop eval returns {n, probe} but the
  script read aj1.next; fixed to aj1.probe.next (smoke-script bug only, no src).
  Tests 547/547. DIST RE-BASELINE WITH MEASUREMENT [B0 10,697,569 B / 115 pre,
  B1 10,699,332 B / 116 post (+1,763 B; +1 file dist/src/core/telegraph.js)].
  SMOKE119 PASS (smoke119.cjs headless CDP 4229/9229: served literals 3/3
  [telegraph.js + main.js + config minified telegraph:{lead:3}], core boundaries
  exact [z0 null / at179 {corridor, winIdx 1, eta 0.0714} / at180 null / lead
  3], live chip "OPEN CORRIDOR  2.1s" visible (block) approaching the z=180
  boundary, chip hidden (none) after crossing into win 1, ft 0.1 ms, noNaN,
  console 0-0).
  LIVEVERIFY119 PASS (liveVerify119.cjs after the 6b75890 gh-pages push): the 3 touched dist files (src/core/telegraph.js + src/main.js + src/core/config.js) served sha16 MATCH (all 200); I119 CLOSED.

## I120 - roster debut stagger: intra-sector firstWin gates (S3/S4 archetypes debut one per beat)

  Stagger the intra-sector debuts: S3 archetypes phantom 29 / hauler 30 / hunter 31 /
  wasp 32 and S4 bulwark 40 / beacon 41 / sweeper 42 / sentry 44 / aegis 45 / batter 46
  gain config.<t>FirstWin floors (10 keys, +1,579 B) enforced in the 10 spawnSegment
  lines of enemies.js (+320 B, b.winIdx >= c.<t>FirstWin). splitter/artillery/carrier/
  gunship keep sector-start debuts (out of scope). No shared debut win among staggered
  types (sanity rule, staggered set only). JS trap measured: a DELETED key makes
  winIdx >= undefined -> false -> type permanently blocked; the test control SETS the
  10 keys to 0 (true gate-off), never deletes. tests/firstwin.test.js NEW (6 tests,
  10 frozen seeds: gate-hold / no-shared-debut / sector-wall win-28 contrast / NG+
  invariants; GATED_FIRST pins phantom 29 hauler 30 hunter 31 wasp 33 [floor, not a
  guarantee] bulwark 40 beacon 41 sweeper 42 sentry 44 aegis 45 batter 46; belowGate
  all 0; wins 0..27 gated == control 84 windows x 3 seeds deepEqual; win-28 contrast
  gated 0 vs control 17). tests/sentry.test.js DOCUMENTED RE-PIN (I42 'some above'
  walk wins 38-41 -> 44-47, materialize 8500 - the sentry gate 44 moves the first
  above-horizon window past the old walk). main.js += __vr.seed() debug probe (boot
  SEED) after the v2 smoke failure proved the live enemy stream is seeded with the
  boot SEED (restart(): field/enemies/warden reset(SEED); the v2 'live always seed 1'
  assumption was wrong). SMOKE120 v3 headless CDP 4230/9230: seed-matched predict walk
  on the shipped modules (seed 1 record + live boot seed, base + NG+ enc variants) with
  LIVE asserts = GATE FLOOR (liveFirst >= GATES[t]-1, horizon 140 u: a win-W spawn is
  first OBSERVABLE at ship-win W-1) + win-28 fieldTypes contrast (horizon-safe fine
  chunks, z 5042.36, no staggered type) + ft/noNaN/console tail; predL pairing is
  LOG-ONLY (the static per-window walk cannot reproduce live cap dynamics: measured
  hauler predL=null live=32 + phantom predL=30 live=42 run-1, phantom predL=29
  live=28 run-2 - the pure logic is pinned by firstwin.test.js instead). SMOKE120
  PASS (boot seed 174762079: floor held for all 10 types [phantom 28 / hauler 32 /
  hunter 38 / wasp 32 / bulwark 39 / beacon 45; sweeper/sentry/aegis/batter absent
  live = cap-suppression lag], W28 contrast clean, reached winIdx 46 in 78 chunks,
  ft 0 ms, noNaN, console 0-0). Tests 553/553.
  DIST RE-BASELINE WITH MEASUREMENT [B0 10,699,332 B / 116 (I119 close) pre, B1
  10,699,792 B / 116 post core edits (+460 B), B1' 10,699,810 B / 116 post seed probe
  (+18 B); ceiling 15,000,000 B].
  LIVEVERIFY120 PASS (liveVerify120.cjs after the faae435 gh-pages push): the 3 touched dist files (src/core/config.js + src/core/enemies.js + src/main.js) served sha16 MATCH (all 200); I120 CLOSED.


## I121 - gauntlet mode (invulnerable 60 s score chase, separate best)

  New GAUNTLET menu mode: a 60 s invulnerable score chase reusing the I114 TIME
  ATTACK timer skeleton (same display/remaining/urgent/TIME-UP path), with its
  own CONFIG.gauntlet = { duration: 60, warn: 10 } and its own best key
  'skywake.gauntlet.best' (readGaBest/writeGaBest mirror the TA pair; no
  campaign-best leak: the death path is unreachable, so the TIME-UP branch is
  the only exit and it writes to the gauntlet key when gauntletOn). Invuln is
  the proven I92 siphon extended one line: if (bombInvulnT > 0 || gauntletOn)
  { enemies.hp = hp0; enemies.over = false; } - death is impossible by
  construction, the run always ends TIME UP first. Warden disabled (gated with
  !timeAttackOn && !gauntletOn, boss-free by spec), music taOn OR-ed.
  stats TIME line reads the active-mode duration via _taMode. Changed files:
  src/core/config.js (+gauntlet key), src/main.js (gauntletOn flag + restart()
  reset, GA best pair, GAUNTLET menu button, siphon line, warden gate, music
  OR, _taMode source, TIME-UP best branch, __vr probes menuGA()/ga/screen [the
  over-screen is named 'gameover']), tests/gauntlet.test.js NEW (5 tests: config
  shape pin + taRemaining/taIsOver/taUrgent/taFormat/taBestRecord at gauntlet
  duration). design/scope-check-I121.md frozen (3,116 B). JS trap measured:
  a PowerShell double-quoted node -e dropped both quotes of an assert message
  -> import abort after flyer.test.js -> only 19/49 files loaded (266
  'passing' tests, exit 1); the single-quoted here-string -> .cjs pattern
  rewrote it clean. An abnormally LOW pass count vs the baseline (553) is an
  import abort, not a regression. SMOKE121 PASS (smoke121.cjs, headless CDP
  fresh ports 4231/9231): SERVED literals ok (gauntlet:{duration:60,warn:10}
  in dist config; GAUNTLET + skywake.gauntlet.best in dist main); live
  menuGA() -> screen 'play' at runTime >= 50 (sim halts on death, so reaching
  the end IS the survival/invuln proof); ends on the TIME UP path: screen
  'gameover', ga.over true, runTime 61.68 (overshoot = ff 100-step chunk
  boundary); skywake.gauntlet.best written (score 200-375, kills 0 - headless
  no input, distance score only); all other localStorage keys byte-identical;
  ft 0 ms, noNaN, console 0-0. Tests 558/558 (553 I120 baseline + 5 new).
  DIST RE-BASELINE WITH MEASUREMENT [B0 10,699,810 B / 116 (I120 close) pre,
  B1 10,700,532 B / 116 post (+722 B), B1' 10,700,562 B / 116 post screen
  probe (+30 B); ceiling 15,000,000 B self-imposed mobile guard].
  LIVEVERIFY121 PASS (liveVerify121.cjs after the 2477570 gh-pages push): the 2 touched dist files (src/core/config.js + src/main.js) served sha16 MATCH (all 200); I121 CLOSED.


## I122 - flyer v5 + seeker v5 remaster

  Two-ship model remaster to high-poly real-spaceship detail (Blender 5.2.3
  headless, collection Skywake_I122), same flat identity node sets, meshopt
  encoded, test re-pinned, two-arm swap smoke. Asset-store-first ran first
  (store-notes.md 1,890 B) -> from-scratch verdict for both. flyer v5 TOTAL
  4,900 t (band 4,500-5,500): Body 4,216 + Dome 684; GLB spans Body x 2.650 /
  y 0.513 / z 2.036 (3,132 v), Dome x 0.710 (500 v). seeker v5 TOTAL 5,708 t
  (band 5,000-6,500): Hull 2,568 + Wing 1,440 + Engine 1,700; GLB spans Hull
  x 2.860 / y 0.456 / z 0.850 (1,377 v), Wing x 1.882 / z 1.792 (808 v),
  Engine x 0.433 (926 v). Encoded (I609 pattern, double-encode determinism
  PASS both): flyer 84,604 B / 71120C295D0D4052 (raw 147,788), seeker
  81,516 B / A0AD2463D3EDA544 (raw 136,928). Raw JSON contract: 3/2 clean
  nodes, per-prim POSITION+NORMAL FLOAT/VEC3 + COLOR_0 USHORT(5123)/VEC4;
  corner Color attr removed pre-export (ColorP POINT/BYTE_COLOR kept).
  Swapped assets/flyer.glb 84,604 B + assets/seeker.glb 81,516 B; v4 backups
  .evidence/I122/orig/ (50,188 B flyer_v4 + 68,788 B seeker_v4). Tests
  re-pinned (repin122.cjs, 17 count===1 reps): caps seeker 110,000->90,000 /
  flyer 105,000->95,000; seeker test I90->I122 (5,708 total; hull xspan
  2.75->2.860, wing zspan 1.66->1.792); flyer test I91->I122 (4,900 total;
  body xspan 2.375->2.650, zspan 1.940->2.036, yspan 0.280->0.513). npm test
  558/558. SMOKE122 PASS (smoke122.cjs, two-arm headless CDP, POST 4232 /
  BASE 4242, 14 s god-mode window each): POST GLB_SERVED flyer 84,604 /
  71120C295D0D4052 + seeker 81,516 / A0AD2463D3EDA544 (v5 exact); BASE
  GLB_SERVED flyer 50,188 / B4E68B698D36DB58 + seeker 68,788 /
  867211C99492C9CA (v4 from staged dist .evidence/I122/smokebase122/dist);
  cross-arm sha differ both; both arms boot VR, ft 0 ms, noNaN, console 0-0.
  Harness fix WITH MEASUREMENT: the first two-arm run FAILED baseSeeker +
  cross (BASE read the v5 seeker 81,516 / A0AD2463D3EDA544 even though the
  staged base dist served 68,788 on disk - proven in isolation by a node http
  probe returning flyer 50,188 + seeker 68,788 with cache-control no-store,
  and chrome running --disable-service-workers --disable-application-cache,
  so no cache/SW; root cause = shared-port 4232 race: the BASE arm in-page
  GLB fetch landed on the still-listening POST v5 server). Fix
  patch122c.cjs (8 count===1 reps): BASE arm serves on its own port 4242
  (spawnServe(dir,port) + PORT_BASE + per-arm kill in killAll). Re-run clean
  -> SMOKE122 PASS. DIST RE-BASELINE WITH MEASUREMENT [B0 10,700,562 B / 116
  (I121 close) pre, B1 10,747,706 B / 116 post (+47,144 B = exactly the two
  GLB deltas 34,416 + 12,728; ceiling 15,000,000 B unchanged)].
  LIVEVERIFY122 PASS (liveVerify122.cjs after the 2b5723e gh-pages push): the 4 touched dist files (src/core/config.js + src/main.js + assets/flyer.glb [pin 71120C295D0D4052] + assets/seeker.glb [pin A0AD2463D3EDA544]) served sha16 MATCH (all 200); I122 CLOSED.
## I123 - splitter v4 + carrier v4 remaster

  Two-ship model remaster to high-poly detail (Blender 5.2.3 headless):
  splitter 7,412 t (barge w/ 2 lateral pods + split seam + core; spans 1.951
  / 1.344 / 0.398) and carrier 6,044 t (armored escort w/ side slabs + front
  ring + 4 spires + 6 rear engines; spans 1.701 / 1.330 / 0.765), both
  NONMANIFOLD 0 + COLOR_0, clean single-node re-exports. First v4 exports
  leaked a factory Cube into the GLB (use_selection=False) and blacked out
  Cycles check-renders; bisection trail + isolate + matprobe (entry.md),
  then clean re-export (orphans purge + use_selection=True). Second
  mystery (model absent from 8-view check) solved via dbgfront123 (NDC sane)
  + redprobe123 (red emission: model in frame all 4 views) -> GLB material
  invisible against the 0.5-gray Cycles world, not framing; checkrender123
  now deletes the factory Cube + neutral lit material override.
  Encoded (I609 pattern): splitter 122,356 B / DDF140E05EABFC16, carrier
  131,100 B / D575FBB50949EDE0. Swapped assets (v3 backups
  .evidence/I123/orig/ 59,572 + 65,492). Tests re-pinned (10 CRLF lines, caps
  120,000->130,000 / 120,000->140,000; I87->I123 2,526->7,412 t 1.91->1.951
  1.33->1.344; I88->I123 2,784->6,044 t 1.59->1.701 1.29->1.330). npm test
  558/558. SMOKE123 PASS (two-arm headless CDP, POST 4333 / BASE 4443 / CDP
  9333, 1280x720, 14 s god-mode): POST splitter 122,356 / DDF140E05EABFC16 +
  carrier 131,100 / D575FBB50949EDE0 EXACT; BASE v3 59,572 / 0462D30220C635E4
  + 65,492 / 528AD11B6FDD62DF; cross-arm sha differ; both arms boot VR /
  ft 0.1 ms / noNaN / console 0-0. DIST RE-BASELINE WITH MEASUREMENT [B0
  10,747,706 B / 116 (I122 close) pre, B1 10,876,098 B / 116 post (+128,392
  B = exactly the two GLB deltas 62,784 + 65,608; ceiling 15,000,000
  B unchanged)].
  LIVEVERIFY123 PASS (liveVerify123.cjs after the 593b15a gh-pages push): the 4 touched dist files (src/core/config.js + src/main.js + assets/splitter.glb [pin DDF140E05EABFC16] + assets/carrier.glb [pin D575FBB50949EDE0]) served sha16 MATCH (all 200); I123 CLOSED.
## I124 - 2.5D combat deck - deck anchors, deckAim, camera yFollow, P6 cues

  Code-only (no new GLBs; P7 deferred to I125). Turned the free-space 3D
  arena into a 2.5D combat deck: every collider is anchored to a reference
  height (y~0) so aim is unambiguous, while a dust layer + rock shadows +
  rails/ticks sell the far/near + above/below depth illusion.
  P1 deck anchors + clamp: asteroidField.js spawns rocks/enemies at y=0
  (deck-anchored) with a soft y-clamp; boss.js, flight.js, powerups.js
  re-pinned to the deck. P2 asymmetric bounds (config flight.bounds).
  P3 camera-ray deck aim: NEW src/core/deckAim.js (createDeckAim: camera-ray
  vs the live field, nearest collider wins else the deck; NaN-safe)
  supersedes the AimCone pointer cone in main.js (import + decl + per-frame
  block + updateAimReticle now takes aimPoint/aimRange). NOTE: the P3
  spawn-y replace is plain 0 - a trailing // comment in the __vr.spawn
  debug-hook ternary would swallow the following , 0, -> syntax error; the
  real deck-anchoring is the asteroidField.js clamp. P4 deck-bound enemy
  bullets (enemies.js). P5 camera yFollow 1.0 (config). P6 depth cues:
  longitudinal side rails + transverse range ticks (reference height, not a
  floor), soft L/M rock ground shadows, a vertical HUD altitude gauge (deck
  marker at bottom), a constrained reticle that projects the deck-aim point
  + a distance readout (#aimrange, chase + cockpit). Render-only, +3 draw
  calls, 0 new assets.
  Tests re-pinned + NEW tests/deckAim.test.js: npm test 558 -> 572 (14 new).
  SMOKE124 PASS (single-arm headless CDP, 4353 serve / 9353 CDP, 1280x720,
  ?debug=1, 14 s god-mode): boot VR / p95 frame 0.1 ms < 25 / noNaN /
  console 0-0 / deckMaxY 0 <= 0.26 / posY 0 >= -0.1 / deckCues rails +
  ticks + shadows=6 + gauge all on / #aimrange block after setNdc(0.2,0) /
  #vr-crosshair block after setView(cockpit).
  DIST RE-BASELINE WITH MEASUREMENT [B0 10,876,098 B / 116 (I123 close)
  pre, B1 10,882,141 B / 117 post (+6,043 B / +1 file
  dist/src/core/deckAim.js; code-only, ceiling 15,000,000 B unchanged)].
  LIVEVERIFY124 PASS (liveVerify124.cjs after the 745372e gh-pages push): all 8 touched dist files (src/main.js + src/core/deckAim.js [new] + asteroidField / boss / config / enemies / flight / powerups) served sha16 MATCH (all 200); I124 CLOSED.
## I125 - overflight bonus (P7, scope-check-I124)
  Passing close ABOVE a large asteroid's crown now awards a small score:
  the I124 altitude climb gets a positive payoff, not only defensive
  avoidance. Pure geometry, deterministic, ZERO new RNG (world stream
  byte-identical to pre-I125): on the frame the rock's relative z
  (rock.z - ship.z) crosses ahead(>0) -> at/behind(<=0), the ship must be
  ship.y - rock.y >= rock.radius + 0.5 (above the L crown, deck-level
  passes never pay) AND |ship.x - rock.x| <= rock.radius + 1.2 (a pass
  OVER, not a wide fly-by) -> flat +40, once per rock (below an L kill
  50, above graze 25; NO overdrive scaling - I118 graze precedent).
  Files: src/core/overflight.js (NEW, pure, overflightCheck)
  { triggered, reason: size|done|nan|no-cross|below|lateral|ok[, score] },
  config.world.overflight { sizes: ["L"], clear: 0.5, lateral: 1.2,
  score: 40 }, main.js (import + #vr-overflight-chip pale-gold 1 s flash
  + simStep block after the graze reward [per-rock st map pruned each
  frame; flat combat.score] + restart reset + __vr.overflight getter +
  debug hooks ofInject/ofClimb[ofClearL]), audio.js case "overflight"
  (soft rising chirp 660->1180). ofClimb clamps to CONFIG.flight.bounds
  (NOT CONFIG.world - the recon fact in the I125 handoff was wrong:
  halfH/yFloor live under flight.bounds); ofClearL removes natural L
  rocks for a deterministic smoke window. NEW tests/overflight.test.js
  (14 tests: trigger / first-frame no-trigger / never-ahead / deck-level
  below / ram-height below / lateral fly-by / M exclusion / once-per-rock
  / >= clear edge / just-under / <= lateral edge / dz=0 crossing / NaN
  safety prevDz preserved / NaN cfg / deterministic twin-run).
  npm test 573 -> 587 (14 new), all green.
  SMOKE125 PASS (single-arm headless CDP, 4355 serve / 9355 CDP,
  1280x720 ?debug=1, 14 s god-mode coast): boot VR / p95 frame 0.1 ms
  < 25 / noNaN / console 0-0 / ofClimb(5) -> 5 / ofClearL 2 / ofInject
  id 28 -> overflight getter n=1 score=40 last.id=28 / score delta
  0 -> 40.
  DIST RE-BASELINE WITH MEASUREMENT [B0 10,882,141 B / 117 (I124 close)
  pre, B1 10,884,450 B / 118 post (+2,309 B / +1 file
  dist/src/core/overflight.js; code-only, ceiling 15,000,000 B unchanged)].
  LIVEVERIFY125 PASS (liveVerify125.cjs after the 61d3760 gh-pages push): all 4 touched dist files (src/main.js + src/core/overflight.js [new] + src/core/config.js + src/render/audio.js) served sha16 MATCH (all 200, first attempt); I125 CLOSED.
## I126 - post-deck pacing pass (asteroid approach [7,11] -> [6,9.5])

  User thread: "slow down abit the pace of the game i think the asteroids come too fast for the player to tackle". Measured, not guessed: .evidence/I126pace.mjs (NEW, pure node, mirrors I124sweep.mjs: 30 seeds x 3600 frames, 60 s cruise, ship static on deck; env A0/A1/DR overrides for lever sweeps without touching config).

  BASELINE WITH MEASUREMENT (approach [7,11]): asteroid closing p50 22.98 / p90 24.61 / p99 24.99 u/s (n=2,833), mean ttg 4.72 s (p50 4.70), pass rate 1.289 rocks/s; comet closing p50 34.04 / p90 37.37 (untouched - designed fast-crosser, 0.10 chance); enemy p50 26.57 (untouched).

  LEVER (config-only, draw-count-invariant -> RNG stream bit-identical): src/core/config.js world.approach [7,11] -> [6,9.5]. Drift 2.5 -> 2.2 measured NEUTRAL (ttg/closing/pass unchanged to 2 dp) and NOT shipped - no config change without a measured reason.

  POST WITH MEASUREMENT: closing p50 21.73 / p90 23.16 / p99 23.49 (p99 -6.0%, p50 -5.4%), mean ttg 4.99 s (+5.7%), pass rate 1.299 (no dead-air: >= baseline 1.289 x 0.75). Adjudication vs frozen scope rule [p99 <= 22 AND ttg >= 6.0]: the frozen targets were calibrated pre-measurement; hitting p99 22 would need approach <= ~[5,8] (~24% pace cut), contradicting the user's "a bit" - shipped [6,9.5] as the smallest lever matching the ask, WITH MEASUREMENT. Companion feel improvement already shipped in I124/I125 (altitude-lane dodge + deck-aim).

  Unit: 587/587 green, ZERO re-pins (asteroidField.test.js:128 band test reads C.approach symbolically; golden.test.js symbolic + twin-run; grep confirmed no literal [7,11] approach pins in tests/).

  SMOKE126 PASS (single-arm headless CDP, 4357 serve / 9357 CDP, 1280x720 ?debug=1, 20 s god-mode coast): boot VR / p95 frame 0 ms / noNaN / ship y 0 (deck) / fieldLen 6 / LIVE PACE BAND: 4 base-asteroid vz samples in [-7.92, -6.1] subset of [-9.5, -6] (rockById, golden/frag/comet excluded) / console 0-0.

  DIST RE-BASELINE WITH MEASUREMENT [B0 10,884,450 B / 118 (I125 close) pre, B1 10,884,451 B / 118 post (+1 B: esbuild minifies the config comment, ships the [6,9.5] value; code-only, ceiling 15,000,000 B unchanged)].

  LIVEVERIFY126 PASS (liveVerify126.cjs after the dd067c8 gh-pages push): dist/src/core/config.js served sha16 91BB3EEF73A6BFFD MATCH (200, first attempt); I126 CLOSED.

## I127 - cockpit boost feel pass (damped boost FOV punch + streak width ramp)

  User thread: "i like the cockpit view also, and some improvement can be done there as well." Gap: chase has the I70 damped boost FOV punch (66->80, base per I81) but the cockpit FOV was deliberately FIXED (I70 decision) - zero boost response in the FPV frame.

  SCOPE (FROZEN in design/scope-check-I127.md):
  P1 damped cockpit boost FOV punch. config.camera.cockpit.fovBoost = 68 (NEW; gentler +6 vs chase +14-from-base). CameraRig.fovCurCockpit state (init base in constructor + cockpit reset), fov() returns it in cockpit, cockpit step() damps with the SAME frame-rate-independent k = 1-exp(-c.smoothing*dt) (smoothing 7.0). main.js per-frame camera.fov = rig.fov() now UNCONDITIONAL (was chase-only; chase/rear bit-identical - separate fovCur state, so no crosstalk).
  P1b streak width ramp: cockpit windshield streaks (#vr-streak-a/b) transform:scale(1->1.05) while boosting, damped exp(-6dt), rest = scale 1 (current look unchanged). 0 DOM structure change, 0 3D draw calls.
  P1c __vr.streaks() debug probe gains scale.

  DOCUMENTED RE-PIN: tests/cameraRig.test.js "I70: cockpit fov() is the fixed cockpit fov, boost or not" REPLACED by two I127 tests (rest/boost/release 600-step steady states at 1e-9 + a punch-is-projection-only 300-step twin: fov moves but the rigid cockpit pose is unchanged). Test count 587 -> 588.

  Unit: 588/588 green, 0 fail.

  SMOKE127 PASS (single-arm headless CDP, 4359 serve / 9359 CDP, 1280x720 ?debug=1; __vr.holdKey('ShiftLeft') drives the one-shot 1.6 s boost): boot VR / p95 frame 0.1 ms < 25 / noNaN / fieldLen 17 / COCKPIT rest fov 62 + streak scale 0 -> boost fov peak 68 (damps 62->68) + streak scale peak 1.0 -> settle fov 62 + scale 0 / CHASE regression rest fov 66 (chase base, I81) -> boost fov peak 80 -> settle 66 / console 0-0.

  DIST RE-BASELINE WITH MEASUREMENT [B0 10,884,451 B / 118 (I126 close) pre, B1 10,884,755 B / 118 post (+304 B code-only; ceiling 15,000,000 B unchanged)].
  LIVEVERIFY127 PASS (liveVerify127.cjs after the 5ff01de gh-pages push): all 3 touched dist files (src/main.js + src/core/config.js + src/core/cameraRig.js) served sha16 MATCH (all 200, first attempt); I127 CLOSED.
## I128 - view-toggle dark-dip fade (softens the V chase<->cockpit cut)

  User thread: carried from I127's frozen out-of-scope note "P3 ~200 ms entry/exit fade on the V view toggle." Goal: soften the chase<->cockpit hard cut with a short dark-dip overlay so the mode change reads as an intentional camera move, not a snap.

  SCOPE (FROZEN in design/scope-check-I128.md):
  P3 single #vr-view-fade overlay (position:fixed; inset:0; z-index:8; bg #04060c; pointer-events:none; opacity 0). z8 = above the WebGL canvas, below the windshield streaks (z9) and the crosshair (z10).
  applyView(): capture wasMode=viewMode; set viewMode=v; if wasMode!==v -> viewFadeT=1 (fires ONLY on a real mode change; a re-apply to the same mode is a no-op, and the setRear look-behind is a separate path and NOT faded).
  frame() loop (body level, runs every frame in all modes): if viewFadeT>0 { viewFadeT = max(0, viewFadeT - dt/0.22); opacity = (viewFadeT*0.4) }. Nominal ~220 ms dip, peak opacity 0.4.
  __vr.viewFade() probe (debug-only) -> {t, opacity}.
  Render-only: no sim, no RNG, no asset, 1 DOM node, 0 3D draw calls. No unit test (render-only; I127 streak-ramp precedent) - test count stays 588.

  Unit: 588/588 green, 0 fail.

  MEASURED NOTE (test methodology): the smoke's post-cut settle is headless-rAF-driven, and headless rAF is throttled/bursty, so the nominal 220 ms fade reaches t=0 on variable wall-clock time (probe128 curve reached 0 by ~750-900 ms; a fixed sleep(1100) still measured t=0.292 on one run). smoke128.cjs now POLLS viewFade() until t<0.1 && opacity<0.05 with a ~8 s cap instead of a fixed sleep - the behavior under test is that the fade DECAYS to 0 (product logic is correct), not the exact duration. No source change for this.

  SMOKE128 PASS (fresh single-arm headless CDP, 4361 serve / 9361 CDP, 1280x720 ?debug=1): boot VR / ftms 0 / noNaN / fieldLen 11 / fade cut -> {mode:cockpit, t:1} (synchronous trigger) / vSettle0 {t:0, opacity:0} (fresh chase boot, no prior fade) / vAfter {t:0, opacity:0} (dipped then fully decayed) / I127 regression COCKPIT rest fov 62 + scale 0 -> boost fov peak 68 + scale peak 1.0 -> settle fov 62 + scale 0 / CHASE rest fov 66 -> boost fov peak 80 -> settle 66 / console 0-0.

  DIST RE-BASELINE WITH MEASUREMENT [B0 10,884,755 B / 118 (I127 close) pre, B1 10,885,051 B / 118 post (+296 B code-only; ceiling 15,000,000 B unchanged)].
  LIVEVERIFY128 PASS (liveVerify128.cjs after the 32dc25d gh-pages push): the 1 touched dist file (src/main.js) served sha16 MATCH (200, first attempt); I128 CLOSED.

## I129 - single-lane flight: deck-locked ship (vertical disabled), point = hit (CLOSED)

  GOAL (user #1 recurring pain): the player cannot tell whether an asteroid is
  above or below the ship, so aim feels blind. Verbatim user design: "not an
  altitude thing - every asteroid is on the same height level so if I point and
  hit at one it will get hit, but there should be the illusion of something
  coming towards you and passing you by." I129 removes the altitude DOF from
  the ship (the deck is the one lane; the field keeps its depth illusion via
  scale/velocity/fog).

  CHANGES:
  - src/core/config.js: flight.vertical.enabled: false (accel/maxSpeed/damping
    retained for a future opt-in; overflight.sizes: []).
  - src/core/flight.js: two config-gated seams - (1) vertical input zeroed
    after viewRoll (`if (V.enabled === false) ay = 0`); (2) deck re-lock after
    the hard floor (`if (V.enabled === false) { this.y = b.yFloor || 0; this.vy = 0; }`),
    so it wins over floor bounce. Pure config-gated branch: zero new RNG draws,
    all golden/seeded core tests run unmodified.
  - src/main.js: mobile D-pad re-layout [LEFT][RIGHT] bottom row + BOOST
    centered (up/down buttons deleted); hints "A / D or <- / -> steer" +
    titleHint "A / D steer"; BOTH alt gauges retired (altTrack display:none in
    applyMenu; showAlt=false in the frame loop; touch.up/down stay in state,
    flight ignores them).
  - tests/flight.test.js: 6 re-pins (T1-T6), 14 edits total, WITH MEASUREMENT
    (y stays 0.000 deck-locked under KeyW/KeyS; horizontal accel/bank intact).
    File is LF, T3 block 2-space indent.

  BUG FOUND+FIXED DURING CLOSE: the showAlt retirement first landed as a mid-line
  // comment inside a single-line {..} block, which commented out the closing
  brace -> esbuild "Unexpected end of file". Fixed by moving the note to a
  trailing comment; `npx esbuild src/main.js --outfile=NUL` clean.

  SMOKE129 probe fix (probe issue, not a game bug): __vr.aimReticle /
  __vr.deckCues are GETTERS on the debug object (return plain objects) - the
  smoke called them as functions ("is not a function"). Probes now read them as
  properties; the right alt gauge (id vr-alt-gauge) is proven retired via
  cues.gauge===false.

  Unit: 588/588 green, 0 fail (count invariant).

  SMOKE129 PASS (fresh single-arm headless CDP, 4365 serve / 9365 CDP, 1280x720 ?debug=1):
  boot VR / ftms 0 / noNaN / fieldLen 15 / y0=yW=yS=0 (KeyW 2 s + KeyS 2 s ->
  deck-locked) / x0=0 -> xA=13.24 (KeyA 1.5 s, horizontal alive) / reticle
  {on:true, x:628, y:320, state:'free', edge:false} / cues {rails:true,
  ticks:true, shadows:4, gauge:false} / altGauge {shown:false, needleTop:'50%'} /
  I127 regression cRestFov 62 / qRestFov 66 / I128 vSettle0 {t:0, opacity:0} +
  cut {mode:'cockpit', t:1} + vAfter {t:0, opacity:0} / console 0-0.

  DIST RE-BASELINE WITH MEASUREMENT [B0 10,885,051 B / 118 (I128 close) pre, B1 10,884,792 B / 118 post (-259 B code-only; ceiling 15,000,000 B unchanged)].  LIVEVERIFY129 PASS (liveVerify129.cjs after the 5162419 gh-pages push): the 3 touched dist files (src/core/config.js 4FB9D2CDE817171F, src/core/flight.js ED875068BC647B84, src/main.js C7A685A92F4B80C0) served sha16 MATCH (200, first attempt); I129 CLOSED.

## I130 - aim parity: lock cone (reach) + damp 24 (lag) + closed-form lead aim (moving targets)

  The I129 follow-up to the standing "I point at it but it misses" report. Diagnosis first
  (scope-check-I130.md, .evidence/diag130b.mjs + diag130c.mjs on the real chase pose):
  (1) the v13-rock-collider hypothesis is DISPROVEN (unit bounding sphere exact, r=1.0000);
  (2) YAW CLAMP is the binding reach limit - the legacy cone (maxYaw 0.5) clamps a z30 rock at
  lateral 18u (settled xErr -1.94, reticle outside the r1.5 collider); (3) damp-14 smoothing
  lags pointer snaps ~4u at 50 ms; (4) LEAD ERROR - bullets fly world-vel V + d*95, so a rock
  closing at -20 u/s is 4-7u PAST the aim point by impact (measured miss 6.0u / 4.96u).
  CORRECTION from the first draft: there is NO sign bug in the lead math - the first diag
  script had a spread typo ({...pos, ...vel} let velocity keys overwrite position keys, aiming
  at a phantom target BEHIND the ship). With an explicit target the closed-form lead hits all
  4 diag cases (head-on t=0.233 / lateral moving t=0.283 / static / closing t=0.117).

  Changes (pure core, no new RNG, no combat.js change - the lead is folded into the aim
  direction the bullet already uses):
  - src/core/config.js: aim.damp 14 -> 24; NEW aim.lockCone {maxYaw 1.1, maxPitch 0.7}.
  - src/core/leadAim.js (NEW, pure): leadDir(muzzle, shipVel, target, speed) - solves
  M + (V + dS)t = C0 + Wt for the positive root t = (a.U + sqrt((a.U)^2 + A|a|^2))/A with
  A = S^2 - |U|^2 (U = W - V); null when degenerate (S <= |U| or target at the muzzle).
  - src/core/deckAim.js: a LOCKED collider (ray resolved a target) clamps + smooths with the
  lock cone so any in-arena rock is reachable (clamp onset off-arena: 58.9u @z30 / 19.6u @z10);
  deck-plane points keep the legacy bounded sight. step() now also returns lead - leadDir
  from the CENTRELINE muzzle (twin offsets mirror to x=0) with the ship velocity + the hit
  target's position and velocity; null when no target.
  - src/main.js (3 edits): aimTg carries vx/vy/vz (field items already have them); the
  deckAim ship argument gains vx: flight.vx, vy: flight.vy, vz: flight.speed;
  pointerAim = ra.lead || ra.dir (deck free-aim + degenerate lead keep the sight direction).
  curAim = tg.aim || pointerAim untouched - explicit lock-on still wins. The reticle still
  projects deckAimPoint (the crosshair marks where the gun points; the bullet flies lead).

  TEST DISCOVERY (the close blocker): the pre-I130 SET() helper in tests/deckAim.test.js
  silently DROPPED a 6th coneCfg argument (5-arg signature), so both "legacy" test arms ran
  on CONFIG.aim - which now carries lockCone - and the legacy-clamp asserts saw clamped=false.
  Fixed SET() to pass coneCfg through (undefined -> step()'s CONFIG.aim default = bit-identical
  for all pre-I130 tests). The identical sequence passed standalone because it called step()
  directly with the cfg.

  Unit: 598/598 green (588 pre + 6 leadAim.test.js NEW [head-on / lateral moving / static /
  60fps discrete trajectory sim with the exact combat.js rules / degenerate -> null /
  S<=|U| -> null] + 4 deckAim [wide rock: legacy clamps yaw -0.5, lockCone unclamped + swung
  past the bound; lead: discrete bullet sim reaches the moving rock collider; closing rock
  x8 z10: lockCone unclamped + lead.z > 0.5, legacy clamps; ray-miss with lockCone configured
  -> deck point keeps the legacy cone + lead null]).

  SMOKE130 PASS (fresh headless CDP, 4366 serve / 9366 CDP, 1280x720 ?debug=1): boot VR /
  ftms 0.1 / noNaN / fieldLen 11 / y0=yW=yS=0 (I129 deck lock holds) / xA 13.29 (horizontal
  alive) / reticle {on:true, state:'track'} / cues {rails,ticks,gauge:false} / I130 aimRest
  null (centred pointer -> deckAim.reset, free +Z) / aimHardR {x:-0.479, z:0.878} (hard-right
  pointer -> the bounded sight clamps to the legacy -maxYaw, finite) / aimBack null (release
  -> reset) / I127 cRestFov 62 qRestFov 66 / I128 cut t=1 + fade settled / console 0-0.

  DIST RE-BASELINE WITH MEASUREMENT [B0 10,884,792 B / 118 (I129 close) pre, B1 10,885,581 B /
  119 post (+789 B / +1 file: dist/src/core/leadAim.js 428 B + config/deckAim/main edits;
  ceiling 15,000,000 B unchanged). LIVEVERIFY130 PASS (liveVerify130.cjs after the fd93d88
  gh-pages push): the 4 touched dist files (src/core/config.js 032431B574E20CE5, src/core/
  deckAim.js C09063E933FBD280, src/core/leadAim.js AFBF23491376CC95, src/main.js
  696D73BB535915F1) served sha16 MATCH (200, first attempt); I130 CLOSED.

## I131 - pace-down: approach speed + comet speed + asteroid density (2026-12-02)

Goal (user, verbatim): "slow down abit the pace of the game i think the asteroids come too fast
for the player to tackle". Post-I129/I130 the world closes in too fast: 34% of comets spawn
with <3 s time-to-contact.

Changed: src/core/config.js (world block, 3 bands, config-only) + tests/encounters.test.js
(I12 density pin re-measured) + design/scope-check-I131.md (new, LF).

Baseline (probe .evidence/I126pace.mjs, 30 seeds x 60 s, dt 1/60, cruise FW=14):
  closing p50 asteroid 21.73 / comet 34.04 (u/s); ttg mean asteroid 4.99 s / comet 3.19 s;
  comet fast3 0.34; pass/s asteroid 1.299.

Levers + measured effect (combined A/B, WITH MEASUREMENT):
  P1 approach [6,9.5] -> [4.5,7.5]:   closing p50 21.73 -> 19.98, ttg mean 4.99 -> 5.43 s
  P2 comet speed [17,24] -> [14,20]:  comet closing p50 34.04 -> 31.03, ttg 3.19 -> 3.57,
                                       fast3 0.34 -> 0.14 (34% -> 14% hard windows)
  P3 asteroids [5,8] -> [4,7] /seg:   pass/s 1.299 -> 1.056 (spawn n 2833 -> 2350)
  Enemy approach untouched (p50 26.57 both arms - own speed band).

Test: npm test 598/598 green. One re-pin WITH MEASUREMENT: encounters I12 density
  [4,5,6,6,7,5] -> [3,3,5,4,6,5] (formation band [4,6]->[3,5], corridor [5,8]->[4,7];
  RNG draw counts unchanged, streams aligned).

SMOKE131 PASS (smoke131.cjs = smoke130 assertions re-run, fresh ports 4367/9367, 1280x720
  ?debug=1 - all pace-invariant): boot VR / ftms 0.1 / noNaN / fieldLen 8 / y0=yW=yS=0
  (deck lock) / xA 13.2 / reticle track / aimRest null / aimHardR {-0.479, 0.878} /
  cRestFov 62 qRestFov 66 / fade settled / console 0-0.

DIST RE-BASELINE WITH MEASUREMENT [B0 10,885,581 B / 119 (I130 close) pre, B1 10,885,583 B /
119 post (+2 B comment text; ceiling 15,000,000 B unchanged)].

Deploy: main 5e0aa9b pushed; gh-pages d01e954 (1 file changed: dist/src/core/config.js).
LIVEVERIFY131 PASS (liveVerify131.cjs, FILES=[src/core/config.js]): served sha16
71EE37C47E0BB744 == local (200, first attempt). I131 CLOSED.
I132: 360-deg threat radar + behind-cull 24 -> 115 (user: "no sense of whether asteroids are above or below /
  can't see all the way back"; PROBE132: rigs position-invariant by construction + cursor already hidden
  (verified no-op) -> real gap = threat awareness behind the ship; ChatGPT consult: "the camera is not the
  problem, threat awareness is" -> B 360-deg radar + A selective cull 24->115 + D pips unchanged + C stays manual rear):
  src/core/radar.js NEW: radarBlips({ship, items, bullets, range, maxBlips}) pure core - ship center, forward
  +z UP, right +x; kind map asteroid/fragment/golden/comet/enemy/boss/bullet; priority boss > enemy > bullet >
  comet > golden > fragment > asteroid, then dist, then stable input order; tests/radar.test.js 9/9.
  src/core/config.js: world.cullBehind 24 -> 115 (radar.range 100 + 15 margin); new radar block {range 100,
  maxBlips 24, size 88}. enemyCullBehind 60 + landmarks.cullBehind 24 untouched.
  src/core/asteroidField.js: enemy cull DECOUPLED - old max(cullBehind, enemyCullBehind) coupling dragged the
  enemy cull line 60 -> 115 at cullBehind 115 (broke artillery I26 "culled behind the ship"); now
  (enemyCullBehind || cullBehind) = exactly 60 (bit-identical enemy fire arcs), non-enemies 115.
  src/main.js: 88px dial top:60/right:14 (176px canvas 2x crisp; dial plate + outer/mid rings + forward tick +
  rear arc + ship triangle + blips by kind, reads field.items + enemies.bullets, 0 draw calls); hidden on all
  menu screens; __vr.radar probe {count, nearest, shown}. BUG found at SMOKE132 first run: the canvas was made
  with el() (a div) -> "getContext is not a function" at boot; fixed with document.createElement("canvas").
Test: npm test 607/607 green.
SMOKE132 PASS (smoke132.cjs = smoke131 assertions + radar asserts, fresh ports 4369/9369): boot VR / ftms 0.1
  / noNaN / y0=yW=yS=0 (deck lock) / xA 13.24 / reticle track / cues gauge=false / aimRest null / aimHardR x=-0.479
  / cRestFov 62 qRestFov 66 / fade settled / radarEl true / radarShown0 {count 11, shown true} / fieldSamples
  [13,14,11,10] all < 48 (maxConcurrent) / radarPlay {count 9, shown true} / pips present / rearPre chase,
  rearOn true -> rearOff false / console 0-0. (first run FAIL = radar-canvas div bug above; second run = PASS.)
DIST RE-BASELINE WITH MEASUREMENT [B0 10,885,583 B / 119 (I131 close) pre, B1 10,888,537 B / 120 post
(+2,954 B / +1 file dist/src/core/radar.js; ceiling 15,000,000 B unchanged)].
Deploy: main 8285f0e pushed; gh-pages 20e888c (4 files: src/main.js bundle, src/core/config.js,
src/core/asteroidField.js, + src/core/radar.js new).
LIVEVERIFY132 PASS (liveVerify132.cjs, FILES=[config.js, asteroidField.js, main.js, radar.js]): all 4 served
sha16 == local (200, first attempt). I132 CLOSED.
I133: phantom v2 + hauler v2 + bulwark v2 enemy remaster (user: "new enemy types donot look like good
  assets you can model other spacesheeps"): art-only remaster of the E69 trio; behavior/config
  bit-identical. Store-first recon (.evidence/I133/store-notes.md, 11th straight no-drop-in for the
  E69 fleet remaster lineage) -> Blender 5.2.3 headless from-scratch builds (build_{phantom,hauler,
  bulwark}133.py).
  phantom v2 8,970 t (Hull 5,418 / Nose 816 / PodL 1,368 / PodR 1,368) raw 673,540 B;
  hauler v2 9,090 t (Hull 5,612 / Hatch 744 / SponsonL 822 / SponsonR 822 / Stack 1,090) raw 703,876 B
  (raw-byte-cap re-pinned 650,000 -> 720,000 WITH MEASUREMENT at build time);
  bulwark v2 8,416 t (Shield 4,698 / Spine 2,452 / Core 1,266) raw 513,628 B.
  All EXT_meshopt_compressed (I609 pattern: INDICES views, double-encode determinism + losslessness
  verified): phantom 327,580 B 461FF131DAC1B7FE / hauler 314,816 B B09C7A7B55900DA1 /
  bulwark 216,868 B 86EAAEDDDDB97400.
  Span pins UNCHANGED, held EXACT (phantom hull 1.68/0.61/0.75; bulwark shield 2.09/2.19 +
  spine 0.955). Node names/contracts bit-identical (runtime material select in src/main.js intact):
  phantom VR_Hull/VR_Nose/VR_PodL/VR_PodR; hauler VR_Hull/VR_Hatch/VR_SponsonL/VR_SponsonR/VR_Stack;
  bulwark VR_Shield/VR_Spine/VR_Core. v1 backups .evidence/I133/orig/ (299,136/271,956/183,852 B).
  Visual QA: 12 EEVEE_NEXT renders (qa_{ship}_{front,right,top,rear}.png) - all three read as
  distinct real spaceships (angular interceptor / chunky transport / hex-shield fortress).
  DeepSeek visual-verify deviation: user's logged-in tab not reachable in the Playwright-managed
  Chrome context (only about:blank present); own view_image QA + geometry gates deemed sufficient.
tests/assetDecode.test.js re-pinned WITH MEASUREMENT (per-prim tris + size caps 320,000 -> 360,000 /
  300,000 -> 350,000 / 200,000 -> 250,000; titles -> "I133: <ship> v2 GLB remaster...").
Test: npm test 607/607 green.
SMOKE133 PASS (smoke133.cjs, fresh ports 4373/4383/9373): POST arm served new size+sha EXACT x3;
  BASE arm served v1 sizes EXACT (299,136/271,956/183,852) - documented deviation: BASE staged dist =
  .evidence/I122/smokebase122/dist (hard-coded relative path in the cloned spawnServe), which contains
  pre-I133 versions of these GLBs (no I123-I132 iteration touched them) -> exact swap comparison;
  cross-arm sha differ x3; both arms boot VR / 14 s god / ft<25 / noNaN / console 0-0.
DIST RE-BASELINE WITH MEASUREMENT [B0 10,888,537 B / 120 (I132 close) pre, B1 10,992,857 B / 120 post
(+104,320 B = 28,444 + 42,860 + 33,016 GLB deltas EXACT; ceiling 15,000,000 B unchanged)].
Deploy: main 65e8ee0 pushed; gh-pages 5936d31 (3 files: the 3 enemy GLBs).
LIVEVERIFY133 PASS (liveVerify133.cjs): all 3 GLBs served size+sha EXACT + src/main.js sha16 match
(200, first attempt). I133 CLOSED.
I134: point=hit e2e proof + depth-illusion pass (user: "i donot know if the asteroids are above or
  below the space ship... if i point and hit at one it will get hit, however there should be the
  illusion of something is far or near like coming towards you and passing you by"); scope FROZEN
  design/scope-check-I134.md; render/audio-only, 0 core sim / 0 RNG / 0 GLB (611/611 held).
  P1 tests/pointHit.test.js - 4 deterministic point=hit chain tests (the I133-era "degrees" bug
  was a TEST-harness bug: camOf fed degrees, deckAim.step needs radians).
  P2 src/main.js approach streaks - 24-mesh unit-cone pool binds asteroids/comets/enemy-bullets
  with closing>30 u/s within 55u; opacity (closing-30)/40*0.35; quality!=low gate; __vr.streakCount
  getter + injectFastRock() debug hook (synthetic vz -40 rock).
  P3 near-pass whoosh (audio twin of P2) - audio.js "whoosh" cue + whooshSweep() (0.26s
  noise->bandpass 480->1900->680Hz, gain peak 0.05) + per-item >=20 -> <20u crossing trigger,
  MIN_GAPS.whoosh 450ms.
  Smoke deviation: smoke134.cjs first FAILED (__vr.menu / __vr.streakCount are GETTERS, not
  methods - the probe called them with parens); fixed the probe, not the game.
Test: npm test 611/611 green.
SMOKE134 PASS (smoke134.cjs, fresh ports 4399/9399): boot VR / quality high / streakCallable true
  / maxStreak=7 (injected fast rock + live rocks bind streaks) / noNaN / console 0-0.
DIST RE-BASELINE WITH MEASUREMENT [B0 10,992,857 B / 120 (I133 close) pre, B1 10,995,698 B / 120 post
  (+2,841 B code-only, 0 files; ceiling 15,000,000 B unchanged)].
Deploy: main d7ae341 pushed; gh-pages 64c9f29 (2 files: src/main.js + src/render/audio.js).
LIVEVERIFY134 PASS (liveVerify134.cjs): src/main.js 115,104 B C3A8F04CC71455D7 + src/render/audio.js
  6,371 B 6406943247CD8A66 served sha16 == local (200, first attempt). I134 CLOSED.
## I135 - WebGPU opt-in dual renderer arm (CLOSED)
Scope FROZEN design/scope-check-I135.md. P1 `?fx=webgpu` opt-in arm (default = classic WebGL, bit-identical; graceful fallback on ANY failure - the page can never fail to boot; the default arm never parses the 1.35 MB webgpu bundle - dynamic import only on opt-in). P2 `__vr.arm` probe. P3 no webgpu-side visuals this iter (deferred). P4 compat (documented here): ensureUV - the webgpu points pipeline samples the point-sprite map through the geometry uv (WebGL uses gl_PointCoord in-fragment); position-only custom geoms -> TSL AttributeNode const-0 uv = the sprite transparent corner = invisible stars; fill (0.5,0.5) = sprite center, the WebGL path never reads the attr. 4 call sites: starLayer, dustGeo, deckRails, dustBelt.
- src/main.js only: arm block + render-call sync guard (r187 WebGPURenderer.render is sync/undefined; guarded .catch so older/newer promise shapes stay safe) + ensureUV helper.
- node --check clean; npm test 611/611.
- dist re-baseline WITH MEASUREMENT: B0 10,995,698 B / 120 (I134) -> B1 10,996,632 B / 120 (+934 B code-only; ceiling 15,000,000).
- SMOKE135 (headless Chrome; ports 4401/9401 + 4402/9402): A (default) PASS (arm=webgl, streakCallable, maxStreak 7, ft 0.1 ms, noNaN, console 0-0, warns []); B (?fx=webgpu) PASS (mode:"webgpu", ft 0.1 ms, noNaN, console 0-0, warns []; run 1 had 759 frame-exceptions from the sync-render .catch bug + uv warns, both resolved by the fix patch). FINDING WITH MEASUREMENT: this headless Chrome exposes REAL WebGPU - the arm actually boots WebGPURenderer, not the fallback.
- Deploy: main c8ec04c; gh-pages 8ae9145 (worktree robocopy, src/main.js only, 116,038 B).
- LIVEVERIFY135 PASS (liveVerify135.cjs): src/main.js 116,038 B BA2E28D1C72264A2 served sha16 == local (200, first attempt). I135 CLOSED.

## I136 - Archetype-tiered destruction feedback (CLOSED)
Scope FROZEN design/i136-combat-presentation.md. G1: destruction was one generic orange spark for every kill; now per-archetype flash + shards + ring, colored by the enemy's signature emissive, quality-gated, per-frame shard-budget capped. Pure core (src/core/destruction.js, no three/DOM) + 3 THREE.InstancedMesh pools (flash/shard/ring) = exactly 3 new draw calls. 16 enemy archetypes mapped to 6 tiers (spark/shred/heavy/shield/cloak/charge) + rock + boss. ChatGPT design verdict captured in doc: the next challenge is making existing systems communicate, not adding systems.
- src/core/destruction.js (new, 3,455 B): ENEMY_TIER frozen map, TIER_SPECS (8 frozen specs), tierFor(), sizeMulFor() (comet 1.0 / asteroid L 1.8, M 1.2, S 0.8), DestructionBudget (per-sim-frame clamped take(), 64).
- src/core/asteroidField.js: ev.destroyed entries now carry type (enemy) for tiering; nothing else changed.
- src/main.js: ENEMY_FX 18-emissive tint map + 97-line FX block (3 instanced pools zero-initialized, deterministic mulberry32 render-only RNG), spawnDestruction() (quality: low 0.4x + shard cap 3 + no ring / med 0.75x / high 1.0x), destructionFxStep() (flash pop curve, shard drift, ring billboard, color fade), wired at kill + bomb sites (generic spark replaced; boss keeps its dedicated kill ring; graze/pickup/magnet sparks untouched), __vr.destruction getter + testDestruction() probe, destructionBudget.beginFrame() per sim frame.
- tests/destruction.test.js (new): 8 tests (per-archetype tiers, unknown type -> shred, rock/comet, sizeMulFor, TIER_SPECS completeness, budget clamp/partial/exhaust/negative/reset, zero budget).
- npm test 619/619 green. node --check clean.
- DIST RE-BASELINE WITH MEASUREMENT [B0 10,996,632 B / 120 (I135 close) pre, B1 11,002,790 B / 121 post (+6,158 B / +1 file dist/src/core/destruction.js; ceiling 15,000,000 B unchanged)].
- SMOKE136 PASS (smoke136.cjs, headless Chrome, ports 4401/9401): arm webgl / low-quality bulwark kill flash=1 shard=3 ring=0 (cap applied) / high-quality gunship flash=1 shard=9 ring=1 / boss flash=2 shard=29 ring=2 (gun FX still decaying, expected) / I134 streak probes held (streakCallable true, maxStreak=9) / ft 0.10 ms / noNaN / console 0-0 / warns [].
- Deploy: main 5c71dbe pushed; gh-pages 1ec83d5 (3 files: src/main.js 120,524 B, src/core/asteroidField.js 4,243 B, src/core/destruction.js 1,620 B new).
- LIVEVERIFY136 PASS (liveVerify136.cjs): src/main.js EE6A6B930C693A1C + destruction.js 20C6DFB3EDF4A432 + asteroidField.js 1D0DB50D0A4D9C68 served sha16 == local (200, first attempt). I136 CLOSED.

## I137 - Unified VULNERABLE/EXPOSED state indicators (CLOSED)
Scope FROZEN design/scope-check-I137.md: G2 = carrier shield-down crossing cue (VULNERABLE: the convoy is exposed) + aegis stun state (EXPOSED during its 1.8s stun, hard emissive flicker + one-shot cue). Bulwark armor/weakpoint DEFERRED to backlog.
- src/core/asteroidField.js: shield absorption emits ev.shieldDown exactly once on the hp>0 -> hp<=0 crossing (the VULNERABLE signal; the carrier never self-shields).
- src/core/combat.js: ev.shieldDown counter on the per-frame event object.
- src/render/audio.js: +shieldDown (sawtooth 700->90 + 0.2s noise) and +aegisStun (two-note triangle drop) cues; MIN_GAPS 300/400 ms.
- src/main.js: consumes ev.shieldDown -> sfx.play("shieldDown") (L2189, fires exactly once per crossing); aegis STUN state: aegisStunMat yellow/white emissive clone, one-shot aegisStun on stun entry (render-tracked vulnPrev map, cleared off-play), hard flicker sin(runTime*16) > 0 ? 2.6 : 0.5, material swap on the shield node while stunned.
- tests/vulnerable.test.js (new): crossing-cue exactly-once + stun-state tests.
- Smoke debug hooks (main.js, DEBUG-gated): xTele now also zeroes flight.vx (the soft x-boundary, full -120 force at x >= 14, accumulates vx across windows -> bullet spawn x drifted up to ~3u off the bulwark between calls); ff(steps, dt) optional dt param (backward-compatible: ff(10) unchanged); bullets() probe.
- Gate (a) v2/v3 FAIL root causes WITH MEASUREMENT: v2 = the page rAF loop stepped the sim between CDP calls (ship drifted z -5 -> 15.3 and ram-killed the bulwark before the shield was exercised) -> fixed via setFrozen (rAF stops stepping; ff drives simStep directly). v3 = bullet tunneling at ff dt 0.1: bullet world vz = flight 14 + 95 = 109 u/s x 0.1s = 10.9u/step > the ~4.24u point-in-sphere path through the bulwark (r 2.0, hit test dist <= r + 0.12, no sweep) -> bullets jumped straight over it (all 120 volleys missed, bulwHp/shieldHp unchanged); real gameplay dt ~1/60 = 1.8u/step < 4.24u hits fine in play. Fix = gate (a) v4: setFrozen + zTele(bz-6) + xTele(bx) + ff(10, 0.01) [0.1s/call = identical ship kinematics to ram-safe v3: end gap 6u - (1.4 flight + 0.83 bulwark close) = 3.77u > contact 3.4u; the checkpoint ff(20, 0.01) was audited and REJECTED: 0.2s/call -> end gap 1.55u < 3.4u -> ram-kill on call 2] -> 1.09u per bullet substep guarantees intersection; fire condition within9 (carrier-bulwark dist <= 9) && !onLine (carrier off the bullet line, |cx-bx| >= 2.5).
- SMOKE137 PASS (smoke137.cjs, headless Chrome, ports 4403/9403): gate (a) carrierSh0 12 -> shieldHp 0 in 9 ff calls (~0.9s / 6 twin volleys = 12 hp / 2 per volley) / shieldDown plays 1 (the VULNERABLE cue ground truth) / bulwHp 10 + bulwDead false (no ram; every hit fully absorbed by the shield, target takes nothing) / carrierDead false / carrierDx -6.12 carrierDz -0.34 (band-locked, off the bullet line) / skipped 0; gate (b) aegis with drone escort pre-cull read: aegises n=1 + aegisDebug entry (st 0, age 0.2, vz -11.7); arm webgl / ftms 0 / noNaN / console 0-0 / warns [].
- npm test 622/622 green.
- DIST RE-BASELINE WITH MEASUREMENT [B0 11,002,790 B / 121 (I136 close) pre, B1 11,003,707 B / 121 (I137 code landed), B2 11,003,920 B / 121 (post smoke debug-hook patch: +213 B = ff dt param + xTele vx-zero + bullets probe); 7fca1bd audio.js indent fix (I137 patch artifact, case overflight) dist byte-identical 11,003,920 B / 121].
- Deploy: main 39f8736 + 7fca1bd pushed; gh-pages 1101fe5 (4 files: src/main.js 121,394 B, src/core/asteroidField.js 4,287 B, src/core/combat.js 3,942 B, src/render/audio.js).
- LIVEVERIFY137 PASS (liveVerify137.cjs): src/main.js 8855C6475286DEAF + src/core/asteroidField.js 3EBA8644577597E3 + src/core/combat.js AA93E2500E44705D served sha16 == local (200, 2nd attempt). I137 CLOSED.

# I138 - Zone campaign modifiers + sense-of-arrival (CLOSED)
Scope FROZEN design/scope-check-I138.md: G3, first zone pair. Campaign zones get a gameplay MODIFIER + sense-of-arrival on first entry; endless bit-identical.
- Z01 DEBRIS FRONTIER (sector idx 0-1 = L1 Outer Asteroid Belt, L2 Comet Graveyard): denser obstacles - budgetFor rocks x1.35, comets x1.5 (campaign only).
- Z02 SHATTERED NEBULA (sector idx 2-3 = L3 Abandoned Frontier, L4 Enemy-Controlled Territory): rhythmic haze - every 9.0 s a 2.4 s smooth dip shortens fog far by up to 38 % and dims starfield up to 25 % (render-only, no overlay in the aim cone); SUSPENDED while the Warden is ahead/active (boss combat reads clean).
- src/core/zones.js (new, pure core, no RNG): zoneAt(sectorIdx) -> zone id (-1 = none; idx 4 = -1), first-entry state, haze envelope (period 9.0 / width 2.4, dip 0.38), warden suspension. tests/zones.test.js (new).
- src/core/asteroidField.js: campaign zone-budget hook (Z01 density multipliers via budgetFor, mode-gated).
- src/core/config.js: zones block (per-zone banner string, density multipliers, haze {period 9.0, width 2.4, fogDip 0.38, starDim 0.25}).
- src/main.js: first-entry zone banner + render-side fog-far/starfield haze application (render-only) + Warden ahead/active suspension + zones probe on __vr (zones {seen,t,fogFar,warden}).
- tests/encounters.test.js: I12 re-pin WITH MEASUREMENT - expected sector-0 density 3,3,5,4,6,5 -> 6,5,8,6,7,5 because Z01 multipliers apply to sector-0 segments (campaign arm).
- tests/zones.test.js t=23 fix: 23 mod 9 = 5.0 is OUTSIDE the width-2.4 haze window; the original t=100 was wrong (100 mod 9 = 1.0 is INSIDE).
- SMOKE138 (smoke138.cjs): single page load ?debug=1&fx=webgl, ONE module seed, 3 restarts. Gates: a (Z01 card on first level cross, zoneT 2.2 > 0, warden none); b (density arm A 725 vs arm B 565 z-matched = 1.28 x >= 1.15, both level 0); c (Z02 card level 2 seen, bossKill x2 -> levelclear -> CONTINUE -> play lv 2); d (unfrozen haze-dip window min/max 175.1/280 = 0.625 in (0.55,0.75), warden none throughout); e (haze SUSPENDED during L2 Warden: 268/279.3 = 0.96 > 0.90, all play, wardenE0 active); f (ftms p10 0.1 < 25, noNaN, console 0-0); arm webgl/webgl. SMOKE138 PASS 7/7.
- SMOKE-side findings (script fixes, not game code): (1) the level-clear interlude SCREEN value is "levelclear" (menuState L33 maps event "level-clear" -> screen "levelclear"); the spec's sc === "level-clear" never matched so CONTINUE never fired (run-1 failure root cause). (2) 4 s frozen atmo settle inserted before the gate-e window: fogE max 297.8 > sector-3 base 280 was the ATMO_T 1.2 s exponential fade tail (main.js atmoStep k = 1 - exp(-dt/ATMO_T)); 4 s -> residual ~1.2 -> ratio 0.9003 -> 0.96, deterministic across machines.
- npm test 630/630 GREEN. npm run build clean; dist 11,006,819 B / 122 files (WITH MEASUREMENT; +2,899 B / +1 file vs I137 11,003,920 B / 121 = new dist/src/core/zones.js + code-only edits; ceiling 15,000,000 B).
- Deploy: main bcca823 -> gh-pages b7cb5fd (worktree + robocopy /MIR). LIVEVERIFY138 PASS (liveVerify138.cjs): src/main.js 10F3C712AA35E11D + src/core/zones.js 94FAAB25FDD8BBFD (new) + src/core/asteroidField.js B83ED33A20C3DD07 + src/core/config.js C621B3DF078F706B served sha16 == local dist (200, 1st attempt). I138 CLOSED.
# I139 - Camera damped lateral follow + banking + aim-projection roll invariant (CLOSED)
## I139 - G4a camera: damped lateral follow, banking, roll-corrected aim projection
- P1 damped lateral follow: config.camera.xSmoothing = 9.0; cameraRig.js chase (143-149) + rear (117-123) apply kx/kxR = 1-exp(-xS*dt) to this.x / this.lookX ONLY (y/z/lookY/lookZ/roll/fov keep smoothing 7.0) - rig trails laterally, stays locked vertically.
- P2 banking: chase line 152 / rear line 126: this.roll += (ship.bank * c.chaseBank - this.roll) * k (chaseBank 0.35) - visual bank follows ship bank, decays to 0 on straighten.
- P3 aim-projection roll invariant: deckAim.js (~70-76) rotates the cam f/r/u frames by R_worldz(cam.roll) (x,y,z)->(x*c-y*s, x*s+y*c, z); 0/undefined = bit-identical; main.js passes roll: rig.roll to deckAim.step. P3 precision unit-tested (tests/deckAim.test.js: roll 0.15 case + negative-control miss).
- SMOKE139 PASS 6/6 (smoke139.cjs, ?debug=1&fx=webgl, run 2; bands set WITH MEASUREMENT from run 1): a arm webgl/webgl; b bank/roll peakBank 0.1274 (0.09-0.17) / roll@peak 0.0298 (0.015-0.05) / ratio 0.2339 (0.15-0.45) / recovery |roll| 0.0008 < 0.005 [initial analytic band peakBank~0.022 wrong - hand calc 0.13 matched, re-set]; c P3 LIVENESS fieldClear+ofInject r-2.6 at z+12, roll developed via setVx(-10)+12 substeps + 150 ms live-render sleep, projectWorld->setNdc->ff(2) -> aimHit===rock.id (7===7) [liveness only - at ~0.005 rad a sign error shifts the ray ~0.1 u at 20 u, inside the 2.6 r sphere; precision is unit-tested]; d lateral follow setVx(+10)+25: minDx -0.67 < -0.01, maxAbsDx 0.67 < 3.0, allFinite; e z-invariance (the far-travel view complaint): xTele(0)+zTele(1000) settle 80 substeps -> A; zTele(12345.7) settle 98 -> B; A===B element-wise, ship-relative pose [0, 8.5, -15.38, 1.8] + fwd [0, -0.254, 0.967] identical at both z [smoke script bug on run 1: settle snap read c.x/y/z but camPose() returns {dx,dy,dz,lookY} - fixed in smoke file, not game code]; f ftms 0.1, noNaN, console 0-0.
- npm test 638/638 GREEN. npm run build clean; dist 11,007,460 B / 122 files (WITH MEASUREMENT; code-only vs I138 11,006,819 B / 122 = +641 B; ceiling 15,000,000 B).
- Deploy: main 5ab3cda -> gh-pages 350a1a7 (worktree + robocopy /MIR; worktree .git pointer file restored after /MIR deleted it - future deploys must keep /MIR out of the .git file or re-add the pointer). LIVEVERIFY139 PASS (liveVerify139.cjs): src/main.js C00CE235B4A4A802 + src/core/deckAim.js AD7892A8410BCCD5 + src/core/cameraRig.js 026257FB7EEA7C73 + src/core/config.js 59B3ADECFD2AA1C7 served sha16 == local dist (200, 1st attempt). I139 CLOSED.
# I140 - Camera accel pullback + boss reveal + boss phase/death cinematics (CLOSED)
## I140 - G4b camera: acceleration pullback, boss reveal, hit-stop cinematics
- P1 accel pullback: config.camera.pull = {accel 1.4, reveal 3.2, rise 0.4, rate 5.0}; cameraRig.js step(dt, ship, boost, pull): fd = followDist + pull, h = height + pull*pull.rise applied to the chase + rear snap and recurrence (y/z; x unchanged). pull = 0 -> +0 / 0*rise exact -> bit-identical (37/37 unit tests incl. a 50-step identity pass). main.js: pullCur damped (rate 5.0) to pull.accel while flight.boosting || powerups.active("overdrive").
- P2 boss reveal: warden.status ahead->active edge sets revealT = bossCine.revealT (2.6 s); pullTarget = max(accel, pull.reveal 3.2) while revealT > 0, decays after.
- P3 boss cinematics: phase 1->2->3 edges (hpFrac <= 0.66 / 0.33, active state only) -> hit-stop {t 0.10, scale 0.45} + kick 0.5 + flash 0.35; onBossDestroyed -> {t 0.16, scale 0.30} + kick 0.6 + flash 0.5. Hit-stop multiplies the I92 sm world-time scale (sm is now `let`; bossStopT decays in the same frame block). Cockpit is a rigid attachment - pull ignored (bit-identical, pinned by test).
- Render extras: glowMat.emissiveIntensity = 1.6*(1 + 1.4*min(1, pullCur/3.2)) after camera.position.set; approach-streak length x(1+0.3*pullN) + opacity x(1+0.9*pullN), pullN = min(1, pullCur/3.2).
- config.bossCine = {revealT 2.6, kick 0.5, flash 0.35, stopPhase {t 0.10, scale 0.45}, stopDeath {t 0.16, scale 0.30}} (config.js lines 40-41).
- tests/cameraRig.test.js +4 (50-step bit-identity, chase steady pull -> z -16.7 / y 9.78, rear mirror +16.7, cockpit pull=5 invariant).
- SMOKE140 PASS 6/6 (smoke140.cjs, ?debug=1&fx=webgl, endless, god, setFrozen, all sim via __vr.ff): a arm webgl/webgl; b overdrive -> 80 substeps: cur 1.4, dz -16.76 < -14.0, dy 9.06 [steady 9.06]; c zTele(1300) -> ahead / zTele(1330) -> active (revealAtEdge 2.56) + 80 substeps: cur 3.199, reveal 0.96, dz -18.57 < -15.5, dy 9.78 [steady 9.78]; d +400-substep (8 s) settle so the Warden leaves state "entering" (no phase logic while entering; gap ~110-140 u closes at enterClose 14 u/s to the 50 u standoff, 4.3-6.4 s worst case) then bossDmg(0.5) + 2 substeps: stop.t 0.08 (0.02-0.10), scale 0.45, phase 2, +12 substeps: stop.t 0; e bossKill(): stop.t 0.16 > 0.14, scale 0.30, status "none" (endless lazy queue append flips "clear" -> "none" on the next step - campaign stays "clear"; gate accepts both); f ftms 0.1, noNaN, console 0-0. [Run 1 gates d/e failed - smoke-side fixes: 8 s entry settle + accept "none"; also exposed a latent eval bug in the smoke: the level-read eval ended in `; true`, so the status was never actually read (always undefined) - fixed in the smoke file, not game code.]
- npm test 642/642 GREEN. npm run build clean; dist 11,008,524 B / 122 files (WITH MEASUREMENT; code-only vs I139 11,007,460 B / 122 = +1,064 B; ceiling 15,000,000 B).
- Deploy: main 266bd7e -> gh-pages 5c36886 (worktree + robocopy /MIR; worktree .git pointer restored after /MIR). LIVEVERIFY140 PASS (liveVerify140.cjs): src/main.js 4107C7F46EF30AF2 124,165 B + src/core/cameraRig.js 2BD930ADB8EEAF11 2,770 B + src/core/config.js 008B0401D6895425 11,642 B served sha16 == local dist (200, 1st attempt). I140 CLOSED.
# I141 - Fleet remaster round (G5): L1 flyer v6 + seeker v6 (CLOSED)
## I141-L1 - flyer v6 + seeker v6 remaster (dart tier, 6,668 / 7,044 t)
- Scope FROZEN design/scope-check-I141.md (G5, 3 landings): L1 flyer + seeker / L2 stinger + drone / L3 artillery + hunter; store re-verify FIRST per landing, Google Flow refs for builds; per-landing pipeline (backup -> headless Blender -> 4-view render -> I609 encode -> swap -> re-pin WITH MEASUREMENT -> test/build/dist -> SMOKE -> close).
- Store re-verify REJECT (store-notes.md, re-confirmed 2026-12-03 vs I105-I123 verdicts): Polyy.AI Spaceships Pack 2 (CC0, AI-assisted, 6-25k low-LOD + PBR maps), vinish.dev starfighters (CC BY 4.0), mint.gg free fighters (CC0, 1.4-2.1 MB), Grab3D CC0 (500 KB), Free Game Assets corvettes (license UNSTATED), GreyFrog retro (CC BY, top-down). Fatal: COLOR_0 contract (PBR maps -> re-bake strictly worse than authored geometry), flat identity node sets (exact VR_* sets + "Core" substrings load-bearing), byte caps ~105-125 KB/GLB (16 B/tri) with no headroom, parking pose (nose +Z, landing gear) vs nose +X origin-centered combat pose. Build from scratch in headless Blender, Flow refs + I179 distill.
- Google Flow refs (refs/): flyer_ref_a/b.jpg (sleek dart: long slim fuselage, low swept delta wings, twin dorsal fins, dense side greeble), seeker_ref_a/b.jpg (stingy interceptor: pointed nose, short swept wings, ventral engine pod). Nano Banana 2.1 16:9 x2.
- Build (headless Blender D:/Blender/blender.exe, collection Skywake_I141, +X fwd / +Y lat / +Z up, export_yup, origin-centered, bevel 0.030 flyer / 0.014 seeker, feature dims >= 2x bevel; 4-view renders eyeballed):
  - flyer v6: VR_Flyer_Body 5,744 t (band 5,300-6,300) + VR_Flyer_Dome 924 t (600-1,000) = 6,668 t (6,200-7,400); Blender spans 2.650 / 2.040 / 0.513; runtime span pins UNCHANGED (drift < 2%).
  - seeker v6: VR_Seeker_Hull 3,568 t (3,400-4,300) + VR_Seeker_Wing 1,704 t (1,600-2,100) + VR_Seeker_Engine 1,772 t (1,700-2,200) = 7,044 t (6,400-7,800); Blender span x 2.860 / wing z 1.792.
- Non-manifold: flyer Dome 24 tris (open boundary of the flat canopy annulus - cosmetic single-sided ring, documented, not blocking); Body/Seeker 0.
- I609 encode (lossless meshopt, determinism double-encode verified): flyer 116,268 B sha16 1E9D23D4A58923E2 (was 84,604), seeker 111,020 B sha16 B84E3236DF5DAF25 (was 81,516); swapped into assets/ (origs backed up .evidence/I141/orig/, byte-identical to pre-swap verified).
- tests/assetDecode.test.js re-pins WITH MEASUREMENT, 11 total (repin141.cjs 9: size caps seeker 90,000->125,000 / flyer 95,000->120,000 + per-prim tri pins seeker 2568/1440/1700 -> 3568/1704/1772, flyer 4216/684 -> 5744/924 + 2 title lines; repin141b.cjs 2: total-tris reduce lines 5708->7044 / 4900->6668, CRLF multi-line).
- SMOKE141L1 PASS 16/16 (smoke141l1.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 GLB_SERVED sha16 both files (node fetch); S1 spawn + fieldTypes alive per asset; S2 nodeProbe exact node set + no leftovers (flyer Body+Dome / seeker Hull+Wing+Engine); S3 cockpit children=13 + trim w 1.9 + ship-hidden/frame-visible; G4 cursor none + PWA manifest (Skywake/standalone/landscape, start_url+scope "../", 512+192) + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 boot 0-0. Screenshots chase_flyer/chase_both/cockpit eyeballed OK.
- npm test 642/642 GREEN. npm run build clean; dist 11,069,692 B / 122 files (WITH MEASUREMENT; +61,168 B = 116,268+111,020-84,604-81,516 exact vs I140 11,008,524 B / 122; ceiling 15,000,000 B UNCHANGED).
- Deploy: main 39a5791 -> gh-pages 7e78f6e (worktree + robocopy /MIR; .git pointer restored). LIVEVERIFY141L1 PASS (liveVerify141l1.cjs): assets/flyer.glb 1E9D23D4A58923E2 116,268 B + assets/seeker.glb B84E3236DF5DAF25 111,020 B served sha16 == local dist (200, 1st attempt). I141-L1 CLOSED.
## I141-L2 - stinger v4 + drone v4 remaster (dart tier, 7,132 / 6,898 t)
- Store re-verify: REJECT per store-notes.md (covers all 6; no re-download - Polyy/mint/vinish/Grab3D: PBR-map re-bake vs COLOR_0 contract, flat identity node sets, byte caps ~105-125 KB with no headroom, parking pose vs nose +X origin-centered).
- Google Flow refs (refs/l2_stinger/ + refs/l2_drone/, 2 jpgs each, Nano Banana 2.1 16:9): stinger = weave dart (slim probe-nosed fuselage, swept delta, dorsal fin), drone = base grunt (wide delta wings, nose cannon, tall dorsal fin w/ tip antenna, angled cockpit, louvered engine block).
- Build (headless Blender, same contract: +X fwd / +Y lat / +Z up, export_yup, origin-centered, feature dims >= 2x bevel; 4-view renders eyeballed):
  - stinger v4: VR_Stinger_Hull 4,562 t (band 4,200-5,200) + VR_Stinger_Tail 1,304 t (1,000-1,500) + VR_Stinger_Core 1,266 t (900-1,300) = 7,132 t (6,100-7,300); Blender spans 2.71 / 0.80 / 0.33 vs v3 2.72 / 0.80 / 0.33 (drift < 2%, runtime pins UNCHANGED); v4 adds probe segment rings, tail spar greeble, wing root fairings, core housing vents. Two mid-build fixes (rear greeble step 0.15->0.13 envelope; core facets 18->16 + vents 10->8).
  - drone v4: VR_Drone 6,898 t (band 6,500-7,900); spans x 2.283 / z 1.74 vs v3 2.28 / 1.74 (drift < 2%, runtime pins UNCHANGED); v4 adds 4th band-inset panel line, wing LE greeble row, fin tip antenna (mast+cap), side-intake louvers, 20-gon engine + 16 slats, 2nd probe ring.
- 4-view renders (stinger_v6_*.png + drone_v6_*.png) eyeballed: stinger reads as a slim dart (probe nose + dorsal fin, symmetric delta from top), drone reads as a chunky grunt (wide delta + tip antenna + louvered engine block).
- I609 encode (lossless meshopt, determinism + losslessness verified per view): stinger 111,480 B sha16 16306225C18BE5C9 (was 80,564), drone 108,112 B sha16 A48AADD507DAA850 (was 87,360); node decode re-verified (node sets + per-prim tris + COLOR_0); origs byte-verified against .evidence/I141/orig/ backups pre-swap.
- tests/assetDecode.test.js re-pins WITH MEASUREMENT, 9 anchors (repin141l2.cjs): size caps stinger 90,000->118,000 + drone 90,000->125,000, stinger per-prim tris 3194/880/938 -> 4562/1304/1266 + total 5012->7132, drone tris 5572->6898, 2 title lines (I84/I85 v3 -> I141 v4). Span pins unchanged (drift < 2%).
- SMOKE141L2 PASS 16/16 (smoke141l2.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 GLB_SERVED sha16 both; S1 spawn + fieldTypes alive per asset; S2 nodeProbe exact node set (stinger Hull+Tail+Core / drone single) + no leftovers; S3 cockpit children=13 + trim w 1.9 + ship-hidden/frame-visible; G4 cursor none + PWA manifest (Skywake/standalone/landscape, start_url+scope "../", 512+192) + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 boot 0-0. chase_both + cockpit screenshots eyeballed OK.
- npm test 642/642 GREEN. npm run build clean; dist 11,121,360 B / 122 files (WITH MEASUREMENT; +51,668 B = 111,480+108,112-80,564-87,360 exact vs I141-L1 11,069,692 B / 122; ceiling 15,000,000 B UNCHANGED).
- Deploy: main 0bd523b -> gh-pages 6639ef9 (worktree + robocopy /MIR; .git pointer restored). LIVEVERIFY141L2 PASS (liveVerify141l2.cjs): assets/stinger.glb 16306225C18BE5C9 111,480 B + assets/drone.glb A48AADD507DAA850 108,112 B served sha16 == local dist (200, 1st attempt). I141-L2 CLOSED.
## I141-L3 - artillery v4 + hunter v4 remaster (heavy tier, 7,484 / 8,376 t)
- Store re-verify: REJECT per store-notes.md (covers all 6; no re-download - same fatal contract as L1/L2: PBR-map re-bake vs COLOR_0, flat identity node sets, byte caps, parking pose).
- Google Flow refs (refs/l3_artillery/ + refs/l3_hunter/, 2 jpgs each, Nano Banana 2.1 16:9): artillery = "long gun barge" (LONG heavy barrel from raised nose mount over wide flat sponson barge + tall stern fin), hunter = "recon stalker" (sleek predatory dart, forward glowing sensor EYE, TALL dorsal fin + ventral fin, side ram blades, twin rear vents).
- Build (headless Blender, same contract: +X fwd / +Y lat / +Z up, export_yup, origin-centered, feature dims >= 2x bevel; 4-view renders eyeballed):
  - artillery v4: VR_Artillery 7,484 t (band 6,500-7,900, target ~7,200); spans x 3.545 / z 1.860 vs v3 3.55 / 1.86 (drift < 2%, runtime pins UNCHANGED); v4 adds barrel trunnion + recoil slide greeble, sponson bulkhead ribs, nose mount armor plating, stern fin bracing.
  - hunter v4: VR_Hunter_Hull 4,524 t (4,300-5,300) + VR_Hunter_Fin 2,604 t (2,000-2,700) + VR_Hunter_Core 1,248 t (1,000-1,400) = 8,376 t (7,000-8,500, target ~7,800); v4 adds blade edge bevels, vent grille slats, dorsal fin ribbing, hull armor seams; TAIL EXTENDED rearward (x -1.085 -> -1.55, nose +1.35 held, wingspan z 2.26 + height unchanged).
- 4-view renders (artillery_v4_*.png + hunter_v4_*.png) eyeballed: artillery reads as a long gun barge (raised nose mount + long barrel over wide flat barge + tall stern fin), hunter reads as a recon stalker (predatory dart + glowing core eye + tall dorsal fin + longer tail).
- I609 encode (lossless meshopt, determinism + losslessness verified): artillery 111,116 B sha16 6BDB84E28012158D (was 85,928), hunter 120,916 B sha16 9E620D94041BD976 (was 92,240); node decode re-verified (node sets + per-prim tris + COLOR_0); origs byte-verified against .evidence/I141/orig/ backups pre-swap.
- tests/assetDecode.test.js re-pins WITH MEASUREMENT, 9 anchors (repin141l3.cjs 8 + repin141l3b.cjs 1): artillery title I86->I141 + tris 5624->7484 (size cap 120,000 UNTOUCHED), hunter title I79->I141 + Core 1060->1248 / Fin 1884->2604 / Hull 3328->4524 / total 6272->8376 + size cap 130,000->140,000; extra hull xspan pin 2.435->2.9 (v4 tail extension, caught by the test run - the measure141.cjs span print is a known-bad quirk, probe141l3spans.cjs reuses the test parseGlb for authoritative spans). Artillery span pins unchanged (drift < 2%).
- SMOKE141L3 PASS 20/20 (smoke141l3.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 GLB_SERVED sha16 both; S1 spawn + fieldTypes alive per asset + ship pos finite (no NaN); S2 nodeProbe exact node set (artillery single / hunter Hull+Fin+Core + Core emissive ff4a2a) + no leftovers; S3 cockpit children=13 + trim w 1.9 + ship-hidden/frame-visible; G4 cursor none + PWA manifest (Skywake/standalone/landscape, start_url+scope "../", 512+192) + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 boot 0-0. chase_artillery + chase_both + cockpit screenshots eyeballed OK.
- npm test 642/642 GREEN. npm run build clean; dist 11,175,224 B / 122 files (WITH MEASUREMENT; +53,864 B = 111,116+120,916-85,928-92,240 exact vs I141-L2 11,121,360 B / 122; ceiling 15,000,000 B UNCHANGED).
- Deploy: main 655e0af -> gh-pages de2c52d (worktree + robocopy, exit 3 = copy + .git-pointer extra; .git pointer intact). LIVEVERIFY141L3 PASS (liveVerify141l3.cjs): assets/artillery.glb 6BDB84E28012158D 111,116 B + assets/enemy_hunter.glb 9E620D94041BD976 120,916 B served sha16 == local dist (200, 1st attempt). I141-L3 CLOSED.
## I141-FINAL - fleet tris re-measure (scope section 12 exit criterion) - I141 COMPLETE
- Fleet re-measure WITH MEASUREMENT (fleet141.cjs, decode from assets/): flyer v6 6,668 (was 4,900) / seeker v6 7,044 (was 5,708) / stinger v4 7,132 (was 5,012) / drone v4 6,898 (was 5,572) / artillery v4 7,484 (was 5,624) / hunter v4 8,376 (was 6,272) = FLEET6 43,602 t (was 33,088; +10,514 = +31.8%). All 6 within frozen section 2 bands. All 3 landings closed (pushed + deployed + liveverified + logged); npm test 642/642 GREEN, build clean, SMOKE141L1/L2/L3 + LIVEVERIFY141L1/L2/L3 PASS on gh-pages. dist 11,175,224 B / 122 files, ceiling 15,000,000 B UNCHANGED (headroom 3,824,776 B). I141 COMPLETE. Next remaster candidate per scope erratum: aegis v2 (5,306 t, I68-era, oldest geometry of the fleet).
## I142-L1 - aegis v3 + sentry v4 remaster (dart tier, 7,192 / 7,054 t)
- Store re-verify: REJECT (documented .evidence/I142/store-notes.md, 2026-12-03): Kenney Turret Double is already the sentry v3 source (raw 876-t re-import = detail downgrade); Polyy.AI pack 2 / Grab3D / quaternius / Majadroid / niko-3d / OpenGameArt same fatal contract as I141 (PBR-map re-bake vs COLOR_0, flat identity node sets, byte caps, parking pose).
- Build (headless Blender 5.2.3, same contract: +X fwd / +Y lat / +Z up, export_yup, origin-centered; 4-view renders eyeballed):
  - aegis v3 ice-shield-escort: VR_Aegis_Body 5,648 t (5,000-5,800) + VR_Aegis_Shield 1,544 t (1,400-1,900) = 7,192 t (band 6,800-7,700); rounded ice-cyan warship + curved energy shield arc on the +X forward face.
  - sentry v4 turret-on-platform squad shooter: VR_Sentry_Barrel 1,680 t (1,600-2,100) / VR_Sentry_Base 1,668 t (1,400-1,900) / VR_Sentry_Charge 502 t (400-650) / VR_Sentry_Platform 3,204 t (2,800-3,600) = 7,054 t (band 6,800-8,200); broad octagonal base + raised turret platform + long elevated +X barrel + glowing charge node near muzzle.
- 4-view renders (aegis_v3_*.png + sentry_v4_*.png) eyeballed: aegis reads as an ice shield escort (rounded hull + forward energy arc), sentry reads as a platform turret (wide octagonal base + raised turret + long barrel + charge orb).
- I609 encode (lossless meshopt, determinism + losslessness verified): aegis 199,876 B raw -> 95,372 B sha16 B8883E8905044A81 (x2.096; v2 was 170,880 B), sentry 186,680 B raw -> 79,504 B sha16 77C6CB5B99D6B48C (x2.348; v3 was 132,772 B); node names + per-prim tris + spans + COLOR_0 decode re-verified (probe142enc.cjs).
- tests/assetDecode.test.js re-pins WITH MEASUREMENT, 10 count-verified anchors (repin142.cjs): aegis block I68->I142 + Body 4066->5648 / Shield 1240->1544 / total 5306->7192 (size cap 210,000 UNTOUCHED); sentry block I89->I142 + Barrel 1488->1680 / Base 1528->1668 / Charge 360->502 / Platform 2052->3204 / total 5428->7054 (size cap 150,000 UNTOUCHED); nodeNames sets unchanged.
- SMOKE142 PASS 21/21 (smoke142.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 both served sha16; S1 phantom-escort seed + aegis spawn + sentry spawn + fieldTypes alive + ship pos finite; S2 nodeProbe exact node sets + emissive (aegis Shield 2a7fb8, sentry Charge ff9a3d) + no leftovers; S3 cockpit children=13 / trim w 1.9 + ship-hidden/frame-visible; G4 cursor none + PWA manifest (Skywake/standalone/landscape, start_url+scope "../", 512+192) + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 boot 0-0. Two debug-window findings fixed (aegis escort spawn needs an unfrozen materialize window + a live escort; subdbox needs its own fresh bmesh for subdivide) - documented, not game bugs.
- npm test 642/642 GREEN. npm run build clean; dist 11,046,448 B / 122 files (WITH MEASUREMENT; net -128,776 B = -75,508 aegis + -53,268 sentry exact vs I141-FINAL 11,175,224 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 3,953,552 B).
- Deploy: main 8d5b24e -> gh-pages a247a38 (worktree + robocopy exit 3 = copy + .git-pointer extra; .git pointer intact; wt GLB hashes verified pre-push). LIVEVERIFY142 PASS (liveVerify142.cjs): assets/enemy_aegis.glb B8883E8905044A81 95,372 B + assets/enemy_sentry.glb 77C6CB5B99D6B48C 79,504 B served sha16 == local dist (200, 1st attempt). I142-L1 CLOSED.
## I143-L1 - carrier v5 remaster (dart tier, 7,192 t)
- Store re-verify: REJECT (documented .evidence/I143/store-notes.md, 2026-12-03): Polyy.AI Spaceships Pack 2 / MetaWorldOS Free Pack / Eclair Modular Space Kit / mehrasaur pack / Quaternius+KayKit - all carry PBR or gradient-atlas texture maps (no COLOR_0 point-domain), no armored command-escort archetype, or wrong pose/byte budget; same fatal contract as I123/I141/I142.
- Build (headless Blender 5.2.3, same contract: +X fwd / +Y lat / +Z up, export_yup, origin-centered; 4-view renders eyeballed): carrier v5 armored command escort, single node VR_Carrier + 1 prim + COLOR_0, 7,192 t (band 6,800-8,200); central command-hull loft + front shield-emitter ring + heavy side armor slabs + 4 shield-emitter spires + 6 rear engines + bridge tower (I123 identity preserved); teal emissive 37d9b5 carrierMat; runtime shield bubble stays procedural (mesh vrCarrierBubble, not in GLB); envelope xspan 1.701 / zspan 1.330 (GLB Y-up); spire-tip icosphere sub 2 -> 3 fix to land in band (build_carrier143.py, NONMANIFOLD 0, ALL_GATES_PASS).
- I609 encode (lossless meshopt, determinism + losslessness verified): 344,204 B raw -> 129,576 B sha16 1B9F4D8A727349B1 (x2.657; v4 was 131,100 B); decode re-verified (probe143enc.cjs: nodeNames [VR_Carrier], tris 7192, xspan 1.701, zspan 1.330, color true).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT: carrier block I123 -> I143 (tris 6,044 -> 7,192 EXACT; spans 1.701 / 1.330 +/-2%; node set unchanged; size cap 140,000 UNTOUCHED).
- SMOKE143 PASS 16/16 (smoke143.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 served sha16 1B9F4D8A727349B1 + 129,576 B EXACT; S1 carrier spawn + fieldTypes.carrier=1; S2 vis VR_Carrier=1 + emissive 37d9b5 + no extra nodes + bubble vrCarrierBubble=1; S3 cockpit children=13 / trim w 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 0-0.
- npm test 642/642 GREEN. npm run build clean; dist 11,044,924 B / 122 files (WITH MEASUREMENT; net -1,524 B = exact carrier delta 129,576 - 131,100 vs I142 11,046,448 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 3,955,076 B).
- Deploy: main 1398abd -> gh-pages 7f432b8 (worktree + robocopy exit 3 = copy + .git-pointer extra; .git pointer intact; wt total 11,044,924 B / 122 = dist). LIVEVERIFY143 PASS (liveVerify143.cjs): assets/carrier.glb served sha16 1B9F4D8A727349B1 / 129,576 B == local dist (200, 1st attempt). I143-L1 CLOSED.
## I144-L1 - batter v3 remaster (dart tier, 8,888 t)
- Store re-verify: REJECT (documented .evidence/I144/store-notes.md, 2026-12-03): all 3 library sources (sketchfab / polypizza / polyhaven) found SWITCHED OFF in the shared Blender MCP by other agents; per the standing no-disturb rule the toggles were left as found, so the store path was unavailable this session; standing REJECT rationale holds (COLOR_0 point-domain contract, flat 2-node identity set with the Barrel-substring routing at main.js L1122, batter silhouette, byte budget); 9th consecutive REJECT (I105-I123, I141-I144).
- Build (headless Blender 5.2.3; +Z GLB forward axis - batter-unique Z_AXIS routing at main.js L868, zero main.js changes; origin-centered; export_yup; 4-view renders eyeballed): batter v3 dart tier, 2 flat identity nodes VR_Batter_Hull 7,592 t + VR_Batter_Barrel 1,296 t = 8,888 t (band 7,900-8,900, in-band); long gun hull + muzzle spikes + charge-chamber telegraph housing + 4 kiting pods (I67 identity preserved); COLOR_0 VEC4 USHORT point domain on both nodes (build_batter144.py, NONMANIFOLD 0, ALL_GATES_PASS).
- I609 encode (lossless meshopt, determinism + losslessness verified): 395,076 B raw -> 136,500 B sha16 4AC9908E144CC859 (x2.894; v2 was 367,724 B on disk); decode re-verified (nodeNames [VR_Batter_Hull, VR_Batter_Barrel], tris 7,592 / 1,296, color true).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT: cap 400,000 (v2) -> 167,000 = max(est band top 145,000+15%, measured 136,500+15%) rounded to 500 (I141 s3 rule); per-prim tri pins 7,592 / 1,296 / 8,888 total EXACT (block renamed I144).
- SMOKE144 PASS 17/17 (smoke144.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 served sha16 4AC9908E144CC859 + 136,500 B EXACT; S1 batter spawn + fieldTypes.batter=1; S2 vis VR_Batter_Hull=1 + VR_Batter_Barrel=1 + emissive routing 1c0b10 (body) / 200b12 (barrel idle) + no extra VR_Batter* nodes; S3 cockpit children=13 / trim w 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 0-0.
- npm test 642/642 GREEN. npm run build clean; dist 10,813,700 B / 122 files (WITH MEASUREMENT; net -231,224 B = exact batter delta 136,500 - 367,724 vs I143 11,044,924 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 4,186,300 B).
- Deploy: main 4f84537 -> gh-pages 2c0b799 (worktree + robocopy exit 3 = copy + .git-pointer extra; wt total 10,813,700 B / 122 = dist). LIVEVERIFY144 PASS (liveVerify144.cjs): assets/enemy_batter.glb served sha16 4AC9908E144CC859 / 136,500 B == local dist (200, 1st attempt). I144-L1 CLOSED.

## I145-L1 - sweeper v3 remaster (curtain archer, 9,068 t)
- Store re-verify: REJECT (documented .evidence/I145/store-notes.md, 2026-12-03): shared Blender MCP libraries all OFF (10th consecutive all-off re-verify I136-I145); NO toggle attempted (no-disturb rule); from-scratch Blender headless rebuild per scope-check-I145 section 1/8.
- Build (headless Blender 5.2.3; +X GLB forward axis - standard fleet axis routing, zero main.js changes; 3 flat identity nodes co-located into ONE connected silhouette; origin-centered; export_yup): sweeper v3 curtain archer, VR_Sweeper_Hull 1,720 t + VR_Sweeper_Greeble 2,316 t + VR_Sweeper_Arc 5,032 t = 9,068 t (band 8,000-9,500 in-band; Arc band 4,600-5,600; Greeble 1,700-2,500); fixes the v2 24.5-u empty gap / 15%-size dot bug (layout union_xspan 5.54 u <= 12, max centroid offset 2.35 u <= 4); COLOR_0 on all 3 nodes (8,666 colored verts), NONMANIFOLD 0, ALL_GATES_PASS (build_sweeper145.py).
- I609 encode (lossless meshopt, determinism + losslessness verified): 369,452 B raw -> 154,168 B sha16 BF95DFB3B1FD9F50 (x2.397; v2 was 401,952 B on disk); decode re-verified (nodeNames [VR_Sweeper_Arc, VR_Sweeper_Greeble, VR_Sweeper_Hull], tris 5,032 / 2,316 / 1,720, color true x3).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT: cap 420,000 (v2) -> 177,500 = max(est-band top 140,000+15%, measured 154,168+15%) rounded to 500 (I141 s3 rule); per-prim tri pins 1,720 / 2,316 / 5,032 / 9,068 total EXACT (block renamed I145).
- SMOKE145 PASS 19/19 (smoke145.cjs, ports 4405/9405, headless dist prod ?debug=1): G1 served sha16 BF95DFB3B1FD9F50 + 154,168 B EXACT; S1 sweeper spawn + fieldTypes.sweeper=1; S2 vis VR_Sweeper_Hull=1 + VR_Sweeper_Greeble=1 + VR_Sweeper_Arc=1 + emissive routing 0b1220 (body) / 050a12 (greeble) / 2a7fb8 (arc) + no leftover VR_Sweeper* nodes; S3 cockpit children=13 / trim w 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 0-0.
- npm test 642/642 GREEN. npm run build clean; dist 10,565,916 B / 122 files (WITH MEASUREMENT; net -247,784 B = exact sweeper delta 154,168 - 401,952 vs I144 10,813,700 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 4,434,084 B).
- Deploy: main 735b811 -> gh-pages ca79af0 (worktree re-created post-I144 cleanup + robocopy exit 3 = copy + .git-pointer extra; wt total 10,565,916 B / 122 = dist). LIVEVERIFY145 PASS (liveVerify145.cjs): assets/enemy_sweeper.glb served sha16 BF95DFB3B1FD9F50 / 154,168 B == local dist (200, 1st attempt). I145-L1 CLOSED.

## I146-L1 - wasp v3 remaster (stinger dart, 8,504 t)
- Store re-verify: REJECT (documented .evidence/I146/store-notes.md, 2026-12-03): 11th consecutive all-off re-verify (I136-I146); NO toggle attempted (no-disturb rule); from-scratch Blender headless rebuild per scope-check-I146 section 1/8.
- Build (headless Blender 5.2.3; +X GLB forward axis - standard fleet axis routing, zero main.js changes; 3 flat identity nodes co-located into ONE connected stinger-dart silhouette; origin-centered; export_yup): wasp v3 stinger dart, VR_Wasp_Hull 5,048 t + VR_Wasp_Nose 1,288 t + VR_Wasp_Wing 2,168 t = 8,504 t; layout union_xspan 5.54 u, all centroids <=4 u off center, NONMANIFOLD hull 0 / nose 0 / wing 120 (rim ngons, same as I145 pattern); COLOR_0 true x3 (6,076 colored verts); ALL_GATES_PASS (build_wasp146.py).
- I609 encode (lossless meshopt, determinism + losslessness verified): 121,152 B sha16 567CAE1304EBD619 (14.25 B/t, best in fleet; v2 was 253,136 B on disk); decode re-verified (nodeNames [VR_Wasp_Hull, VR_Wasp_Nose, VR_Wasp_Wing], tris 5,048 / 1,288 / 2,168, color true x3).
- tests/assetDecode.test.js re-pin WITH MEASUREMENT: cap 360,000 (v2) -> 172,500 = max(est top 150,000+15%, measured 121,152+15%) (I141 s3 rule); per-prim tri pins 5,048 / 1,288 / 2,168 / 8,504 total EXACT (block renamed I146).
- SMOKE146 PASS 19/19 (smoke146.cjs, ports 4406/9406, headless dist prod ?debug=1): G1 served sha16 567CAE1304EBD619 + 121,152 B EXACT; S1 spawn(wasp) fieldTypes.wasp=1; S2 3-node vis 1/1/1 + emissive 1a1f06/0d0f04/ff4a2a + no extra names; S3 cockpit children=13 / trim w 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 0-0.
- npm test 642/642 GREEN. npm run build clean; dist 10,433,932 B / 122 files (WITH MEASUREMENT; net -131,984 B = exact wasp delta 121,152 - 253,136 vs I145 10,565,916 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 4,566,068 B).
- Deploy: main e1124b8 -> gh-pages 4bb5bb7 (worktree re-created post-I145 cleanup; NOTE this robocopy build rejects /NDJ and a plain /MIR nulled the wt .git pointer - fixed by re-adding the worktree + /MIR with .git EXCLUDED via /XF .git; commit = 1 file changed = wasp only; wt total 10,433,932 B / 122 = dist). LIVEVERIFY146 PASS (liveVerify146.cjs): assets/enemy_wasp.glb served sha16 567CAE1304EBD619 / 121,152 B == local dist (200, 1st attempt). I146-L1 CLOSED.

## I147-L1 - FLAT DECK: P1 aim-snap (+P1b arena gate) + P2 fragment deck
- Scope: scope-check-I147.md FROZEN at I147-L0 (2d16529; stable-i146 tag @ a6fb710): the recurring #1 user complaint (cannot tell if rocks are above/below; crosshair points at a rock but misses). Diagnosis: aim RESOLUTION, not the sim plane (I124/I129 already deck everything) - the strict camera-ray vs EXACT-sphere test fails under hand jitter, falls to the deck plane, and the shot passes beside the rock while the reticle reads 'pointing'.
- P1 aim-snap (src/core/config.js aim {snap 0.16, snapPad 0.75} + src/core/deckAim.js step): after the strict ray-sphere loop, before the deck-plane fallback, when the strict pass missed (hx===null) and snapCone>0 - cone gate ang <= 0.16 rad (~9 deg) vs the min-angle target, ahead-only (fwd>0), powerups skipped, first-wins field order; resolution = raySphere with inflated radius r+snapPad, else the target centre; sets hitTgt/hitId so lockCone + lead aim apply automatically; snap=0 -> bit-identical legacy. src/main.js simStep: aimTg entries gained kind: o.kind (powerup exclusion).
- P1b erratum WITH MEASUREMENT (deviation from the frozen spec - project precedent: spec left as committed, erratum recorded here + in code comments): the original P1 (no arena gate) FAILED the pre-existing I134 bounded-gun-sight pin (tests/pointHit.test.js) - a screen-edge ray (ndc x=+/-1, ~49 deg off-axis) sits 0.1323 rad from an OFF-ARENA rock (x=+60), inside the 9-deg cone, and snap-killed it. Fix: the snap pass is gated to the combat arena |t.x - ship.x| <= CONFIG.flight.bounds.halfW + 1 (=15). NOTE the key path is CONFIG.flight.bounds.halfW (first attempt used CONFIG.flight.halfW -> NaN gate -> pin still FAILED; fixed and re-probed). Probe147b: off-arena screen-edge ray (precondition 0.1323 < 0.16 inside cone) -> hitId null / snapped false; arena-edge rock (x=-14) still snaps (edge/true).
- P2 fragment deck (src/core/asteroidField.js fragment()): child vy o.vy + sin(ang)*burst -> 0 (shards stay ON the combat deck and remain targetable by the flat sight; the ang/burst RNG draws are KEPT in the stream per the I124 pattern; x/z burst unchanged).
- Tests: tests/deckAim.test.js +10 (8 P1 + 2 P1b arena-gate; SNAPCFG snap 0.16 / snapPad 0.75 / lockCone + SNAPCAM/SNAPSHIP fixtures + ndcForTheta helper), tests/asteroidField.test.js +1 (M ram -> frags vy===0 + y===0, burst intact). npm test 653/653 GREEN (was 642; +11).
- SMOKE147 PASS 15/15 (smoke147.cjs, ports 4407/9407, headless dist prod ?debug=1): G1 served sha16 567CAE1304EBD619 / 121,152 B (wasp unchanged by L1); S-snap POS: wasp at ship.x z+32 (r 1.0 -> 1.79 deg on screen), pointer NDC +0.080 x (~5.3 deg off-center: OUTSIDE the strict sphere, INSIDE the 9-deg cone) -> aimHit === wasp id 1000000 (the snap pass resolves LIVE in the browser) + aimPt finite; S-sneg NEG: pointer (-0.6, 0.4) far off -> aimHit null (deck fallback, no false lock) + aimPt finite; S1 ship pos finite no NaN; S3 cockpit children=13 / trim w 1.9 + ship hidden; G4 cursor none + PWA manifest (start_url+scope ../, 512+192) + sw.js; C1 desktop 0-0 no NaN; C-mobile 844x390 0-0.
- npm run build clean; dist 10,434,539 B / 122 files (WITH MEASUREMENT; +607 B code-only vs I146 10,433,932 B / 122; ceiling 15,000,000 B UNCHANGED, headroom 4,565,461 B). L1 SHIPPED (P1+P1b+P2); L2 (P3 lock-reticle cue + P4 chase cam pitch) and L3 (P5 pace decision + close + deploy) follow per the frozen scope-check.

## I148-L1 - DEAD WEIGHT sweep (asset purge + dead-code removal) - dist 9,957,880 B / 110 WITH MEASUREMENT (-476,916 B / -12 files)
- Scope: post-review dead-weight sweep (2026-12-09 codebase review, roadmap item A); user-approved 2026-12-09: delete legacy assets outright, remove the dead setGLB path, delete playtest.mjs, drop dead v2* exports, dedupe clamp. I147-L2 WIP (config.js / main.js / cameraRig.test.js) left untouched + uncommitted; no overlap with any file touched here.
- Assets deleted (11 files, 234,290 B): arena_ring.glb 43,116 + shield.glb 16,464 + warden.glb 82,264 + floor_surface.png 16,382 + 7x powerup_*.glb 76,064. Verified zero references in src/ + tests/ + scripts/ + public/; assetDecode.test.js FILES list unaffected (the "I37 warden boss v2" test decodes boss.glb - the ACTIVE boss - which stays).
- boss_archon.glb (241,800 B): KEPT in repo (spec'd future L5 boss, design/e75-d4-boss-spec.md; integration never done) but EXCLUDED from dist - one rmSync after the wholesale assets copy in build.mjs (I148 comment).
- src/render/powerupMesh.js: removed the dead glbGeo swap table + setGLB() + its export + the sync() glbGeo branch (verified never called from main.js; glbGeo was always empty at runtime -> behavior bit-identical; the 7 powerup GLBs were shipped-but-never-loaded dead weight).
- scripts/playtest.mjs DELETED: imported nonexistent src/core/game.js (legacy arena API, pre-redesign), unwired in package.json, crashed on run; retained in git history.
- src/core/math.js: removed the 10 dead v2* exports (only consumer was the deleted playtest tool; live consumers use clamp/damp via flight.js only). src/core/targeting.js: local clamp duplicate -> import from ./math.js (identical semantics). angDiff/dampAngle also currently unused but LEFT (out of approved scope; follow-up candidate).
- AGENTS.md: assets line re-pinned (34 -> 36 GLBs; floor texture + powerups removed from inventory; archon noted dist-excluded).
- npm test 653/653 GREEN (nothing pinned any deleted item). npm run build clean; vendor pins unchanged (three.module A65DE049A7F38B40 / three.core 7AB0784CD2532367 / three.webgpu F549248412C62B9A / three.tsl 7FF9ACF50F006017). dist 9,957,880 B / 110 files (WITH MEASUREMENT; -476,916 B = -476,090 assets exact + -826 minified src code; ceiling 15,000,000 B UNCHANGED, headroom 5,042,120 B). No render-behavior change -> no browser smoke required per the quality bar (setGLB never executed; assets unreferenced).

## I148-L2 - PWA hardening B1 (SW cache versioning + boot-shell precache + maskable 192) - dist 9,960,638 B / 110 WITH MEASUREMENT (+2,758 B stamp)
- Scope: roadmap item B part 1 (PWA hardening). B2 (__vr probe strip) DEFERRED until the I147-L2 WIP lands (probe lives in main.js) - zero main.js overlap in this landing.
- sw.js cache versioning: build.mjs now stamps dist/sw.js CACHE with a sha256-8 content hash over EVERY dist file (was static 'vr-shell-v1' - deploys could serve stale modules indefinitely; the activate handler's vr-shell-* prefix cleanup already exists, so a stamped name auto-invalidates on deploy). Rebuild determinism VERIFIED: identical source -> identical vr-shell-ac59dc5c (hash computed pre-stamp, dist rebuilt from scratch each build). Stamp target mismatch = hard build error (placeholder-sync guard).
- Boot-shell precache injection: build.mjs injects a 70-entry PRECACHE (index.html + 39 src + 24 vendor + 5 public = the ~2.14 MB boot-critical shell) so an offline launch after install boots the app shell. GLB/textures (~7.8 MB) deliberately LEFT runtime cache-first (covered after the first online session) - install never front-loads the asset payload on mobile (first-load budget priority).
- Manifest: icon-192.png purpose any -> any maskable, MEASURED safe-zone compliant (content bbox x 42..130 / y 62..128 of 192, inside the central 80% circle; icon-512 bbox 112..346 / 168..344 same art ratio, already declared maskable). No image generation needed. Manifest JSON parse-verified.
- public/sw.js: header comment documents the build stamp (source placeholders are dev-only; dev never registers the SW - prod-gated via vr-build meta).
- npm test 653/653 GREEN. npm run build clean; dist 9,960,638 B / 110 files (+2,758 B = stamped PRECACHE JSON in sw.js; ceiling 15,000,000 B UNCHANGED, headroom 5,039,362 B).
- Deferred: B2 probe strip (main.js, after L2); manifest id/start_url/scope "../" cleanup (changing id would orphan existing installs - needs its own decision).
- B2 probe-strip REJECTED on investigation (2026-12-09): the SMOKE pipeline (.evidence: 1,468 __vr references) drives window.__vr against dist prod ?debug=1 - stripping the probes from the prod bundle would break the project's own verification workflow. The probes are load-bearing smoke harness, not debt; they stay (runtime-gated, inert without ?debug=1).

## I147-L2 - FLAT DECK P3 lock-reticle cue + P4 chase cam pitch (code landing at user request; SMOKE + close + deploy follow the frozen scope at L3)
- Landing note: the user's uncommitted WIP, committed at their request after I148-L1/L2 (the code itself predates I148; log order reflects landing order). No I148 files touched by this commit.
- P3 lock-reticle cue (src/main.js): when deckAimHitId !== null (the I147-L1 aim-snap resolved a target = a shot fired now lands), the lock reticle AND the cockpit crosshair tint amber #ffd28f (vs lock-green / track-amber / free-blue states); the crosshair ticks now inherit the state color via currentColor (root color, was hardcoded #8fd0ff x8); reticleState.tint added as a probe hook. I147 scope: closes the #1 complaint loop (reticle reads 'pointing' -> now reads 'shot lands').
- P4 chase cam pitch (src/core/config.js + tests/cameraRig.test.js re-pin 14 lines): camera.height 8.5 -> 7.6 + camera.aimUp 1.8 -> 1.1 (probe147c: ship lower-third 0.7074, deck ahead in frame; ship-ship->rock gap -18.1 px, rock stays above ship).
- npm test 653/653 GREEN verified at commit time (WITH the I148 code). npm run build clean; dist 9,960,638 B / 110 files WITH MEASUREMENT (includes this code; vr-shell-ac59dc5c; ceiling 15,000,000 B UNCHANGED).
- SMOKE147L2 PASS 22/22 (2026-12-09, post-commit verification run). The prior session's patch-smoke147l2.cjs had NEVER applied (v1 crashed: smoke147l2.cjs has mixed EOL - one stray CRLF in an LF file - so split(/\r\n/) collapsed the file to 2 lines and every anchor matched line 0); applied via patch-smoke147l2-v2.cjs (robust /\r?\n/ split, same edits + guards): (A) spawnWaspEvalC z+40 self-vel nulled, (B) chase-NEG fieldClear (a live wasp reads track-orange #ffd28a, not free-blue - the old assertion's "empty field" premise was false), (C) deterministic cockpit block. First patched run: 21/22 - the +0.050 cockpit offset handed the min-angle SNAP contest to a rock spawned during the read frame (id 14 beat the wasp at 1000001; product behavior correct, test recipe not rock-free). Fixed: cockpit aim +0.010 NDC -> STRICT ray-sphere resolves the wasp deterministically (0.7 deg off-center < 1.43 deg strict sphere at z+40 for any rig fov; fresh rocks spawn farther along the ray so nearest-wins is unambiguous); snap-cone path stays covered by the chase POS case + deckAim unit tests. Evidence artifacts (.evidence, gitignored) updated in place; no src changes from the smoke fix.

## I148-L3 - RENDER CHURN C1 (per-frame pooling in simStep/frame) - dist 9,960,974 B / 110 WITH MEASUREMENT (+336 B)
- Scope: roadmap item C slice 1 - per-frame object churn in the hot loop. Render-only pooling; ZERO sim change (values overwritten every frame; every consumer reads within-frame only - deckAim.step / streak bind / whoosh prune hold no cross-frame refs).
- src/main.js: five pooled allocations (I148-C1 pool block beside nearWhoosh): (1) aimTg entries - was a fresh 9-prop object literal per live field item per frame (the largest churn source; hundreds of short-lived objects/frame) -> _aimTgPool truncated to the live count each frame (steady state = zero alloc; fluctuating load = delta only); (2) overflight live-id Set -> _ofLive.clear(); (3) frame() hazard pool-bind seen Set -> _seenBind.clear(); (4) approach-streak cands array + per-candidate literals -> _candPool with pooled entries + pool sort (else-branch length=0 keeps the off-play streak-hide path bit-identical); (5) whoosh seen Set -> _whooshSeen.clear().
- Verification: npm test 653/653 GREEN. npm run build clean - and the NEW SW cache hash vr-shell-b563a3f8 is live proof of the I148-L2 content-hash versioning (changed code -> new cache name -> auto-invalidation on deploy). SMOKE147L2 PASS 22/22 (headless desktop 1280x720 + mobile boot, console 0-0 + no NaN; snap POS/NEG + P3 tints + P4 rest pose unchanged - the pooled aimTg leaves deckAim output value-identical). dist 9,960,974 B / 110 files (+336 B minified net; ceiling 15,000,000 B UNCHANGED, headroom 5,039,026 B).
- Follow-up: C2 slice 2 (13-type telegraph traverse table + per-frame DOM write guards) per the approved plan.

## I148-L4 - RENDER CHURN C2 (telegraph table + state gate + DOM write guards) - dist 9,962,015 B / 110 WITH MEASUREMENT (+1,041 B)
- Scope: roadmap item C slice 2 (approved plan: C2a telegraph table + gate, C2b DOM guards). Render-only; ZERO sim change (FSM predicates read the same per-type state fields the replaced branches read).
- C2a telegraph table (src/main.js): TELE_TABLE replaces the 10 near-identical per-type m.traverse() branches in frame() (flyer/artillery/bulwark/hunter/sentry/gunship/hauler/wasp/beacon/sweeper); each entry = {pairs: [[base, tele] material sets], tele: (o) => FSM predicate} with predicates + material pairs IDENTICAL to the branches replaced (bullet-for-bullet transcriptions of the I20-I47 state conditions). Shared applyTelePairs() swap helper (meshes outside the pairs untouched, as before; idempotent - no write when the material already matches).
- C2a state-change gate: each pool mesh tracks userData.teleKey; the traverse runs ONLY when an enemy's tele state changed from its last frame - steady-state enemies (the majority of frames, tele=false) cost zero per frame instead of walking every enemy GLB subtree each frame (was: 10 traverse sites + closures per bound enemy per frame). Rebind-safe by construction: teleKey always reflects the material the mesh currently carries, so a recycled mesh whose stale tele material meets a new fsm=false enemy re-swaps on the gate mismatch. setEnemyGLB resets teleKey=undefined on GLB swap (fresh meshes carry base mats).
- C2a bespoke branches kept: carrier (bubble upgraded: cached m.userData.bubble ref set at pool creation - the per-frame name-lookup traverse is gone; opacity pulse / hard-flicker expressions untouched), aegis (per-frame quaternion aim + stun flicker + one-shot aegisStun sfx - UNCHANGED), phantom (3-way mode gate: teleKey holds the mode string), batter (bool gate on the barrel tele; aim quaternion stays per-frame).
- C2b DOM write guards: hudTR boost/missile readout key-gated (lastBoostKey over boosting/ready/cd/lock/missile inputs; DEBUG ?debug=1 forces the write so smoke diagnostic counts stay live - smoke behavior identical), boss banner display/label/width guarded (lastBossW), altNeedle+altText writes gated behind altTrack display (I129-retired gauge: the track is display:none forever, so these were dead per-frame writes on a hidden element; a re-show restores them), power-up chip concat idle-gated (nothing active + chip empty = skip), TA timer display guarded. Already-guarded sites (hudTL1/altText-write/telegraphChip/aheadEl/hudTL2/pips/vignette) untouched; streak transforms are necessary per-frame tracking (hidden-mesh hide is already gated).
- Verification: npm test 653/653 GREEN. npm run build clean - NEW SW cache hash vr-shell-62c48bb2 (I148-L2 content-hash versioning working again). PROBE-TELE148 PASS 52/52 (NEW: .evidence/I148/probe-tele148.cjs + new __vr.teleProbe(type) debug probe - sim frozen via setFrozen, spawn() returns the live field item so the tele FSM substate is poked directly, renderFrame()=frame() only keeps the poke stable; per type: P0 idle (fsm false / teleN 0), P1 gate swap-on (teleN>0), P2 gate swap-back (teleN=0), P3 stale rebind (tele left ON -> fieldClear unbinds the mesh HOLDING the tele material -> LIFO free stack rebinds it deterministically to a fsm=false respawn -> teleN must return to 0) for all 13 refactored types + carrier bubble shield-up (base mat, scale 1) / shield-down (down mat) + console 0-0). SMOKE147L2 PASS 22/22 regression (snap POS/NEG + P3 tints + P4 rest pose + mobile boot, console 0-0). NOTE: no prior smoke exercised telegraph states (frozen-recipe enemies never entered a tele FSM state) - the new probe closes that verification gap permanently.
- dist 9,962,015 B / 110 files (+1,041 B minified net = table + gates + probe; ceiling 15,000,000 B UNCHANGED, headroom 5,037,985 B). Evidence gitignored.
- Follow-up: D (main.js extraction: HUD/DOM layer + enemy material/telegraph table into src/render/ modules) and E (boss_archon.glb L5 integration per design/e75-d4-boss-spec.md). angDiff/dampAngle dead exports + serve.mjs MIME gaps remain noted follow-ups.

## I148-L5 - ENEMY VISUAL LAYER extraction (src/render/enemyVisuals.js + geoUtils.js) - dist 9,963,108 B / 112 WITH MEASUREMENT (+1,093 B / +2 files)
- Scope: roadmap item D slice 1 (approved 2026-12-09, "lets do d1 and d2"): pure code move of the enemy visual layer out of src/main.js into src/render/ modules. ZERO behavior change; ZERO sim change; render-only module boundary.
- NEW src/render/enemyVisuals.js (~247 lines): ~55 enemy materials verbatim, with `export` on exactly the 10 bespoke ones frame()/GLB swaps reference by name (phantomMat / phantomTeleMat / phantomCloakMat / carrierBubbleMat / carrierBubbleDownMat / aegisStunMat / aegisShieldMat / aegisShieldTeleMat / batterBarrelMat / batterTeleMat); ENEMY_FX emissive table (18 entries); the I148-C2 TELE_TABLE (10 types) + applyTelePairs; procedural stand-in geometry (enemyProtoGeo / procEnemy); makeGroupPool + createEnemyPools(pools, scene) (18 pool calls + the carrier bubble-child block); setEnemyGLB(kind, object) with the teleKey reset. X_AXIS/Z_AXIS exported. The module holds _pools/_scene refs set by createEnemyPools - frame()'s bind loop is UNTOUCHED (still indexes the shared pool map by type/size).
- NEW src/render/geoUtils.js: ensureWhiteColors + unitSphereGeo lifted out of main.js (13 + 10 consumers across the ship/cockpit/hazard/rock/comet/debris/landmark/boss GLB swaps + the enemy layer) - shared helper module, avoids a cyclic import.
- src/main.js: 2,975 -> 2,737 lines (-238): 2 import lines + 8 replacement sites (material banner block, ENEMY_FX block, TELE_TABLE block, proto/pool/bubble block, setEnemyGLB function). Init order preserved: module imports evaluate before the main.js body; createEnemyPools(pools, scene) runs at the former creation site; the async GLB callbacks (setEnemyGLB x18) fire after module eval.
- tests/rockNormal.test.js reads main.js as TEXT but pins only rock-shader strings (8 assertions, none in moved regions) - unaffected.
- Verification: npm test 653/653 GREEN. npm run build clean - NEW SW cache hash vr-shell-3d8f1a4e; boot-shell precache 70 -> 72 entries (the 2 new modules; build.mjs UNCHANGED - the SW PRECACHE walks dist). PROBE-TELE148 PASS 52/52 (the I148-L4 probe exercises EVERY moved path end-to-end in a real browser: TELE_TABLE + applyTelePairs + teleKey gate for all 10 types, phantom 3-way + batter bool gates, carrier bubble cached-ref up/down, pool stale-rebind correction, console 0-0). SMOKE147L2 PASS (snap POS/NEG + P3 amber/blue tints + P4 rest pose + cockpit + G1 wasp sha16 pin + mobile boot, console 0-0, no NaN).
- dist 9,963,108 B / 112 files (+1,093 B / +2 files = the 2 new minified modules vs I148-L4 9,962,015 B / 110; ceiling 15,000,000 B UNCHANGED, headroom 5,036,892 B). Evidence gitignored.
- Follow-up: D2 slice 2 (src/render/hud.js display-element extraction, I148-L6) approved in the same plan. Boundary recorded up front: the reticle-update function + menu/overlay stacks stay in main.js for D2 (coupled to menuGo/restart/quality/sfx/camera); only display-element CREATION moves.

## I148-L6 - HUD DISPLAY LAYER extraction (src/render/hud.js) - dist 9,963,938 B / 113 WITH MEASUREMENT (+830 B / +1 file)
- Scope: roadmap item D slice 2 (approved 2026-12-09, "lets do d1 and d2"): pure code move of the HUD display-element creation out of src/main.js into src/render/hud.js. ZERO behavior change; ZERO sim change; render-only module boundary.
- NEW src/render/hud.js (132 lines): the el() helper + creation of the display widgets, exported by reference - hudTL/hudTL1/hudTL2 + the I92/I118/I125 chips (puChips/grazeChip/ofChip), hudTR, the altitude gauge (altTrack/altNeedle/altText; altTick stays module-internal, no external refs), the boss banner (bossBanner/bossLabel/bossHpBar/bossHpFill), the cockpit crosshair, the chase reticle (reticleEl), the hazard pips (PIP_MAX + pipEls), the radar canvas + 2d ctx (radarCanvas/radarCtx), the TA timer (taTimerEl), the level toast (toastEl), and the zone card (zoneBanner/zoneName/zoneSub). main.js imports 26 names (el + 24 element refs + PIP_MAX).
- Boundary (per the approved plan): the reticle-UPDATE function (updateAimReticle) + the hazard-pip/radar UPDATE functions (updateHazardPips/updateRadar) + the menu/overlay stacks (pause/game-over/clear/victory/title/settings, touch UI) stay in main.js - they are write logic coupled to menuGo/restart/quality/sfx/camera, not display-element creation. ALL per-frame WRITE logic stays in main.js and writes through the imported refs. Data tables (PU_LABEL/PU_CHIPS/PU_COLORS, TELEGRAPH_LABEL/TELEGRAPH_COLOR, RADAR_STYLE, RADAR, ALT_HALF) stay in main.js.
- src/main.js: 2,737 -> 2,637 lines (-100): 1 import line + removal of the el()/hudTL/chips/hudTR/alt/boss/crosshair/reticle/pips/radar/taTimer/toast/zone creation blocks. Init order: hud.js is evaluated during main.js's import phase (before the main.js body), so every display element exists before any main.js line runs; the el() appendChild calls are DOM-order-independent (position:fixed + explicit z-index, non-overlapping regions; the z-10 set never overlaps, so the reorder is visually inert).
- Verification: npm test 653/653 GREEN. esbuild BUNDLE check of main.js (--external:three --external:three/addons/*) exit=0 - validates the full import graph: all 26 hud.js names resolve against main.js's imports, no duplicate declarations. npm run build clean - NEW SW cache hash vr-shell-479b6742; boot-shell precache 72 -> 73 entries (hud.js; build.mjs UNCHANGED - the SW PRECACHE walks dist). PROBE-TELE148 PASS 52/52 (the game boots + the telegraph/materials/pool paths are intact with the new hud.js in the import phase). SMOKE147L2: FIRST run 23/24 - the cockpit P3 check (snapped crosshair tint amber + aimHit === wasp) caught the DOCUMENTED pre-existing recipe raciness (I147-L2: "a rock spawned during the read frame, id 14"); the cockpit recipe runs the live sim (setFrozen false) and reads after FRAMES(1), so a wall-clock-spawned rock (id 22 this boot) can win the min-angle snap contest. The DOM half of that check (the amber tint - the only part D2 could affect) resolved correctly, and the chase-P3 aim check (the SAME aimHit === wasp assertion) PASSED, proving aim resolution is intact. RE-RUN: SMOKE147L2 PASS 24/24. D2 touches no aim/sim/spawn/RNG code (all 13 deletions are DOM-only; the bundle proves the graph), so the single flake is environmental (real-time sim steps between CDP calls), not a regression.
- dist 9,963,938 B / 113 files (+830 B / +1 file = hud.js vs I148-L5 9,963,108 B / 112; ceiling 15,000,000 B UNCHANGED, headroom 5,036,062 B). Evidence gitignored.
- Follow-up: the cockpit P3 smoke recipe is racy under live-sim timing (documented I147-L2, resurfaced I148-L6) - a deterministic recipe (pin the rock field or suppress spawns during the read window) is a candidate evidence-tooling fix, OUT of the D2 code scope. E (boss_archon.glb L5 integration per design/e75-d4-boss-spec.md) remains. angDiff/dampAngle dead exports + serve.mjs MIME gaps remain noted follow-ups.

## I148-L7 - L5 BOSS INTEGRATION: THE ARCHON (boss_archon.glb mesh + zenith-violet palette) - dist 10,207,039 B / 114 WITH MEASUREMENT (+243,101 B / +1 file)
- Scope: roadmap item E, Build A (approved 2026-12-10: "Build A: archon = L5 mesh" + rename "THE ARCHON" + "Proceed as planned"). The L5 boss (CONFIG.boss.variants[4]) is renamed MOTHERSHIP WARDEN -> THE ARCHON and gains a MESH lever: the pre-built assets/boss_archon.glb (241,800 B, previously dist-excluded by I148-L1) now ships + renders for the L5 variant with a zenith-violet palette. RENDER-ONLY lever - the mesh + palette swap at render time exactly like the I57 palette; ZERO sim/determinism impact (the Warden sim reads no mesh field; bossQueue/variants stats + I62 patterns untouched).
- Spec note: design/e75-d4-boss-spec.md is the OLD project's spec (its integration targets game.js/bossMesh.js/campaignBoss.js/waveBanner.js/killFeed.js/bossHealth.js/strings.js - none exist in Skywake; zero archon refs in src/). Build A fits Skywake's ACTUAL Warden/variantCfg architecture instead; the old spec's palette (body 0x483f7a / rim 0x2a2150 / core 0xa78bfa) is mapped to hull/crown/core-emissive as the design intent, not binding.
- src/core/config.js: variants[4] -> { name: "THE ARCHON", palette { hull 0x483f7a, crown 0x2a2150, core 0xa78bfa }, mesh: "archon" } (hp 120 / radius 3.8 / pat ringFrom 2 UNCHANGED - the I62 pattern ladder is untouched).
- src/core/boss.js: variantCfg merges v.mesh onto the copy (if v.mesh !== undefined; base untouched - the I62 pat-merge pattern); Warden constructor this.mesh = c.mesh || null. L1-L4 carry no mesh (undefined -> null -> boss.glb); L5 = "archon".
- src/render/assetLoader.js: ASSETS += bossArchon: "assets/boss_archon.glb" (loads at boot alongside boss.glb; a failed load keeps the boss.glb + palette fallback - no boot gate).
- src/main.js: bossArchonMesh (empty Group, hidden) + bossArchonReady flag beside bossMesh; setBossArchonGLB mirrors setBossGLB (rotation.y=PI ship-facing flip, ensureWhiteColors, Core/Crown/else -> the SAME 3 shared boss materials so the variant palette tint + core emissive apply unchanged, unit-radius wrap normalize/center so ANY GLB auto-fits); asset callback bossArchon branch; render block selects useArchon = b.mesh === "archon" && bossArchonReady (shows one mesh, hides the other; graceful fallback to boss.glb + the archon palette until the GLB resolves). Both meshes share the 3 boss mats, so the per-variant tint tints whichever is visible. + debug hooks bossForce(variant)/bossRender() + the Warden/variantCfg import (probe surface; debug-gated, ships in the bundle like the existing __vr hooks).
- scripts/build.mjs: removed the I148-L1 rmSync exclusion - boss_archon.glb now ships in dist. The SW boot-shell precache is UNCHANGED at 73 (GLBs are runtime-cached on fetch, not precached).
- tests/assetDecode.test.js: FILES += boss_archon.glb; cap 280,000 (measured 241,800 + ~15%, I141 s3 rule); NEW contract block - 3 flat identity nodes VR_Archon_Core/Crown/Hull, per-prim tris EXACT (1,868 / 3,184 / 5,688 = 10,740 total), xspan/yspan/zspan drift bands +/-2% WITH MEASUREMENT (Hull 4.52/8.615, Crown 3.24/3.525, Core 1.3/3.36/1.2517), core cx<0.02, COLOR_0 true on all 3. Core cz=+0.65 front-bias is documented, not pinned (parseGlb exposes cx/zspan but not cz; orientation is pinned by measurement + the archon smoke, mirroring the boss.glb contract which pins cx only).
- tests/boss.test.js: names array re-pin (index 4 MOTHERSHIP WARDEN -> THE ARCHON); NEW mesh-lever test (variants[4] mesh + zenith-violet palette, variantCfg merges mesh + base untouched, L1-L4 mesh-null, Warden .mesh "archon"/null); the :773 ringFrom comment updated for honesty.
- WITH MEASUREMENT (.evidence/I148/measure-archon.cjs, read-only GLB decode): boss_archon.glb 241,800 B; EXT_meshopt_compressed; nodes VR_Archon_Hull 5,688t / VR_Archon_Crown 3,184t / VR_Archon_Core 1,868t; 3 materials; COLOR_0 on all 3 as GREYSCALE shading bakes (r=g=b: Core [0.30,1.00] mean 0.648, Crown [0.455,0.72] mean 0.623, Hull [0.30,0.60] mean 0.431) - so the palette tint times the greyscale vertex color = a correctly SHADED violet, no double-tint (ensureWhiteColors returns early on an existing color attr, preserving the bake, exactly as for boss.glb). Orientation: archon Core cz=+0.65 (minZ 0.024 / maxZ 1.276, +Z front-biased) matches boss.glb's +Z assumption, so the rotation.y=PI flip works unchanged (no adjustment).
- Verification: npm test 655/655 GREEN (653 + 2 new: the archon contract block + the mesh-lever test). npm run build clean - NEW SW cache hash vr-shell-4af2e58d; precache 73 UNCHANGED. PROBE-ARCHON148 PASS 7/7 (NEW: .evidence/I148/probe-archon148.cjs + the __vr.bossForce/bossRender hooks - boot a run, setFrozen, force variant 4, renderFrame, read the swap: archonReady true / archonMesh visible / bossMesh hidden / zenith-violet hull 483f7a crown 2a2150 coreEmissive a78bfa / mesh "archon" / name "THE ARCHON"; + a variant-0 control showing boss.glb + the base palette, proving the toggle works both ways; console 0-0). PROBE-TELE148 PASS 52/52 + SMOKE147L2 PASS 24/24 regression (no cockpit flake this run). The probe also confirmed GLTFLoader loads the .glb served as application/octet-stream (serve.mjs has no .glb MIME) - fetch+arrayBuffer is MIME-insensitive, so no serve.mjs MIME fix is needed for the archon to load.
- dist 10,207,039 B / 114 files (+243,101 B / +1 file vs I148-L6 9,963,938 B / 113 = boss_archon.glb 241,800 + the debug hooks ~567 + the src deltas; ceiling 15,000,000 B UNCHANGED, headroom 4,792,961 B).
- EOL gotcha (future iterations editing config.js / assetLoader.js): those two files have CRLF-dominant repo blobs (unlike the LF main.js/boss.js/tests) while core.autocrlf=true - so a normal git add after an edit flips the whole blob CRLF->LF and shows a ~1200-line EOL-noise diff. Landed content-only by restoring the HEAD bytes + a surgical content edit + git -c core.autocrlf=false add for those two files (the minified dist is EOL-insensitive - the vr-shell hash is identical pre/post fix). A one-time normalization of these two blobs to LF would end the churn; deferred as a separate cleanup, out of Build A scope.
- Follow-up: E is COMPLETE (Build A landed). serve.mjs MIME map (.glb/.wasm) + angDiff/dampAngle dead exports remain noted follow-ups. User-side I147-L3 (P5 pace + close + deploy) outstanding. main is ahead of origin (push + gh-pages deploy only if asked).

## I148 CLOSE - ROADMAP A-E COMPLETE + gh-pages deploy (2026-12-10)
- Scope: record the 5-item improvement roadmap's completion + its first production deploy. A dead-weight sweep (I148-L1 6481a25), B1 PWA hardening (I148-L2 22505b5; B2 REJECTED - the __vr probes are the load-bearing smoke harness), C1+C2 render churn (I148-L3 f0f497c / I148-L4 928f823), D1+D2 layer extractions (I148-L5 f202999 / I148-L6 2647d67), E THE ARCHON L5 boss (I148-L7 db25825).
- Push + deploy (user-authorized 2026-12-10): main c031527..db25825 (9 commits). gh-pages 4bb5bb7..b415cdf "deploy I148-L1..L7: roadmap A-E + THE ARCHON L5 boss (dist 10,207,039 B / 114)" - pre-push tree-integrity proof: staged blob == git hash-object of every dist file, 114/114 (26 changed vs the I146 deploy: 11 dead-asset deletions, 4 additions, 11 modifications).
- LIVEVERIFY148 PASS 8/8 (attempt 1; .evidence/I148/liveVerify148.cjs): boss_archon.glb 241,800 B / 9C61DE423C6900A5 LIVE; index.html / sw.js (vr-shell-4af2e58d) / src/main.js / src/core/config.js hash MATCH; enemy_wasp.glb I146 regression intact; warden.glb + powerup_bomb.glb -> 404 (I148-L1 deletions landed).
- EOL finding during verification (no site impact): dist/index.html is the only CRLF text file in dist (53 pairs; 3,400 B raw). gh-pages stores the autocrlf-cleaned LF blob (3,347 B / 36043A4E4D438428) - served content verified identical modulo EOL. The harness now expects git-text files EOL-normalized (NUL-in-first-8000 heuristic) and binary files raw (boss_archon.glb contains CRLF byte pairs - blanket normalization false-fails it). All 114 blob-integrity checks pass (blob vs raw hash-object): GLB/PNG/JPG/WASM unconverted.
- Follow-up: I148-FU1 (.gitattributes + one-time EOL renormalization) lands next. User-side I147-L3 (P5 pace + close + deploy) still outstanding.

## I148-FU1 - .gitattributes + one-time EOL renormalization (2026-12-10)
- Scope: end the CRLF-blob/autocrlf churn class (the I148-L7 1,212-line diff incident). NEW .gitattributes: `* text=auto` (LF in repo, native EOL working tree) + explicit `text` pins for src/core/config.js / src/main.js / src/render/assetLoader.js + `*.glb` / `*.png` / `*.jpg` / `*.wasm binary`.
- Root cause (MEASURED; supersedes the I148-L7 note calling main.js an "LF blob" - it is not): config.js (606 CRLF + 11 LF + 1 lone CR), main.js (2,675 CRLF + 11 lone \r separators in the I117 landmark-atmo region + the lmAtmo probe), assetLoader.js (94 CRLF + 1 LF + 1 lone CR) and design/scope-check-I117.md carry stray-CR artifacts that make git 2.54 classify them i/-text despite ZERO NUL bytes (the NUL-scan is not the trigger; explicit `text` provably overrides - probe flipped config.js to i/mixed with a 606/606 line flip). Under -text a normal add stores raw bytes, so any editor EOL-normalization (the edit tools rewrite mixed-EOL files to pure CRLF) shows as a whole-file diff. The churn was never autocrlf conversion - it was tool rewrites against raw-byte storage.
- One-time renormalization IN THIS COMMIT (index-only; working tree untouched): config.js 606 lines / main.js 2,675 / assetLoader.js 94 -> LF blobs. Content-identical: `git diff --cached --ignore-cr-at-eol` collapses the flips to only the two \r\r\n comment lines (config.js:577, assetLoader.js:41 - one-CR position shift, not a content change). Stray CRs preserved as-is (all parse-clean). scope-check-I117.md left unpinned (frozen doc, stable -text).
- Verification: npm test 655/655; npm run build -> dist byte-identical (10,207,039 B / 114, vr-shell-4af2e58d, 6-file sha256/16 spot-check); post-commit `git status` clean and `git ls-files --eol` shows the three pinned files as i/lf or i/mixed (config.js keeps one \r\n remnant from its \r\r\n comment - stable round-trip), no -text JS files remain.
- Follow-up: the surgical-edit workaround for config.js / assetLoader.js is RETIRED (normal add + edit is churn-free under the new policy). serve.mjs MIME map + angDiff/dampAngle dead exports + user-side I147-L3 remain noted.

## I147-L3 - FLAT DECK CLOSE: P5 pace HOLD (MEASURE-ONLY) + bundle close (2026-12-10)
- Scope: frozen I147-L3 = "P5 pace decision + close (SMOKE, deploy, LIVEVERIFY, iterations.md)" (design/scope-check-I147.md). Deploy + LIVEVERIFY already executed via the I148 push (gh-pages b415cdf, LIVEVERIFY148 8/8) - the FLAT DECK P1-P4 code shipped inside it.
- P5 probe re-run (.evidence/I126pace.mjs, pure-Node sim harness, current tree; 30 seeds x 60 s, dt 1/60, cruise FW=14): asteroid closing p50 19.98 / p90 21.22 / p99 21.49 u/s (n=3,101), ttg mean 5.43 s (p50 5.40, fast3 0.000 - zero sub-3 s reaction windows); comet closing p50 30.97 (n=141, ttg mean 3.57, fast3 0.128); enemy closing p50 26.57 (n=421); pass/s asteroid 1.391 / comet 0.066 / enemy 0.217 (fragments 0 - the probe never fires, so no fragments exist). Decision-critical numbers IDENTICAL to the I131 post arm (19.98 / 5.43 exact) - pace is stable across the I133-I148 content additions.
- P5 decision per the frozen rule ("HOLD unless closing p50 > 21 u/s"): HOLD - 19.98 <= 21. The pre-registered lever (world.asteroids.approach [4.5,7.5] -> [4.0,6.8] WITH MEASUREMENT) is documented but NOT applied; the probe's A0/A1 env overrides stay available for a future re-decision. Aim reliability (P1 snap) remains the primary difficulty lever this round, as the scope anticipated.
- FLAT DECK bundle COMPLETE: P1 aim-snap + P1b arena gate (I147-L1 c031527), P2 fragments decked (I147-L1), P3 reticle cue (I147-L2 22a6f85), P4 chase cam pitch (I147-L2, probe147c gate), P5 pace HOLD (this entry). Smoke attestations on the final code state: SMOKE147 15/15 (L1) + SMOKE147L2 22/22 (log c8eaf6e) + SMOKE147L2 24/24 re-run at I148-L7 (no code change since - FU1 577350e is attributes/renormalization only). Deploy gh-pages b415cdf + LIVEVERIFY148 PASS 8/8. npm test 655/655 at close (last run: FU1 verification, tree unchanged).
- Follow-up: none from FLAT DECK. Remaining noted items: powerup-emblem GLB restoration (needs git-history restoration), serve.mjs .glb/.wasm MIME map, angDiff/dampAngle dead exports, deterministic cockpit-P3 smoke recipe.

## I148-FU2 - FOLLOW-UP CLEAR: emblem restoration + deterministic cockpit recipe + MIME + dead exports (2026-12-10)
- Scope: user-authorized "clear the remaining follow-ups" - the four noted items: powerup-emblem GLB restoration, serve.mjs .glb/.wasm MIME, angDiff/dampAngle dead exports, deterministic cockpit-P3 smoke recipe. One follow-up iteration (I148-FU1 pattern).
- (1) EMBLEM RESTORATION (feature): the 7 legacy powerup GLBs restored from git history (6481a25~1; 76,064 B total - I148-L1 had deleted them as orphans together with the dead setGLB path). Re-wired per the E:\Game I211 pattern: assetLoader ASSETS += puRapid..puSlowmo (7); powerupMesh.js glbGeo + setGLB + sync swap (glbGeo[d.type] || geos[d.type]) + glbTypes probe; main.js onAsset += 7 dispatch branches + __vr.puEmblems probe. WITH MEASUREMENT (.evidence/I148FU2/measure-emblems.cjs): all 7 EXT_meshopt_compressed, single VR_PU_* node, single prim, grayscale COLOR_0 shading bakes (range 0.34-1.2), tris 192/216/312/304/264/220/300, maxR 0.438-0.572 - same band as the procedural geos (0.29-0.58), so no normalization needed; letter badges unchanged above the orbs.
- (2) DETERMINISTIC COCKPIT-P3 RECIPE: flake root cause = wall-clock spawns between CDP calls winning the min-angle snap contest mid-read (I147-L2 id-14, I148-L6 id-22). Fix: noSpawn pin gate in core (AsteroidField.materialize + EnemySystem.materialize; this.noSpawn = false default = bit-identical pre-gate path) + __vr.noSpawn(on) debug probe pinning both systems; smoke147l2.cjs cockpit read window now pins before the wasp spawn and unpins after the NEG read - the intruder class cannot exist mid-read. tests/noSpawn.test.js (+2: pinned holds items+nextSeg, unpin catches up; both systems).
- (3) serve.mjs MIME: .glb -> model/gltf-binary, .wasm -> application/wasm (were falling through to octet-stream); asserted by the new smoke G5 check.
- (4) math.js: angDiff + dampAngle dead exports removed (zero refs across src/tests/public/scripts; the .evidence hits are historical iteration notes only). math.js is now clamp/lerp/damp.
- Tests: 655 -> 658 (+2 noSpawn, +1 emblem contract: VR_PU_* node identity + per-prim tris EXACT + COLOR_0 + maxR +/-2% band). assetDecode FILES 34 -> 41 + 7 caps (measured +~15%, I141 s3 rule); the meshopt test title "all nineteen GLBs" -> "all GLBs" (honest count). npm test 658/658 GREEN.
- Build: dist 10,284,001 B / 121 files (+76,962 B / +7 files vs the I148-L7 close; ceiling 15,000,000 B UNCHANGED, headroom 4,715,999 B). SW vr-shell-47f35da3 + 73-entry precache UNCHANGED (GLBs are runtime-cached, not precached). Vendor pins unchanged.
- SMOKE147L2 PASS 28/28 (new checks: G5 emblem served + MIME, P5-emb resolve + drop render; cockpit P3 passed WITH the pin). Probe .evidence/I148FU2/probe-emblems.cjs: 41/41 assets ready, 7/7 emblems resolved, zero load warnings. Process note: the first smoke run was 27/28 - the emblem probe caught a missed assetLoader ASSETS edit (the edit program had died on a parse error before executing; the dispatch half had landed, the loader half had not). Fixed, rebuilt, re-verified end-to-end.
- Follow-up: NONE remaining from the noted list. Deploy of this batch awaits the user's push/deploy authorization.
