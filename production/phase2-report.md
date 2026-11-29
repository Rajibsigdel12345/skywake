# Phase 2 close report - World and obstacle system (2026-11-29)

Phase 2 of void_runner_redesign.md: rolling world segments, asteroid spawning/movement, comet
trajectories, fragmentation, collision + cleanup, deterministic segment generation, pooling +
active-entity limits. Iterations I3 (core) + I4 (GLB art milestone) deliver it.

## What changed

- src/core/segmentSeed.js (I3, 604 B): 32-bit bijective hash segmentSeed(master, index) - the only
  per-segment determinism source.
- src/core/asteroidField.js (I3, 5,463 B): AsteroidField - deterministic per-segment generation to a
  140 u horizon in index order; L/M/S size classes (radius 2.6/1.5/0.9 x jitter [0.9,1.1]); approach
  14-22 + drift 3; spin +-1.2; variant-B 0.25; comets from segment 2 crossing from outside the
  corridor (|x| = halfW + 6..14, vx*x < 0, vz -26..-38, r 1.2, no fragments); caps maxConcurrent 48 /
  hardCap 96 / cullBehind 24; index-capped step (mid-pass fragments activate next frame).
- src/core/config.js (I3, 2,943 B): world block replacing the Phase 1 obstacles block; flight/camera/
  ship blocks byte-for-byte unchanged.
- src/main.js (I3 10,014 B -> I4 15,715 B): per-class hazard pools with stable id->mesh binding; I4
  adds the GLB art swap (setShipGLB ship v10 fit x-span 3.6 + node-name materials; unit-sphere rock
  geos so scale == collision radius EXACTLY; comet head -X orientation; vertex-color materials;
  procedural fallback until each GLB resolves).
- src/render/assetLoader.js (I4, 2,273 B): fire-and-forget GLTFLoader + meshopt decoder, 8 assets,
  onAsset replay, never-reject.
- tests/segmentSeed.test.js (I3, 3 tests), tests/asteroidField.test.js (I3, 12 tests),
  tests/assetDecode.test.js (I4, 8 node-side GLB decode pins: tris EXACT, ship fit contract, rock
  maxR, comet axis + warm/cool split, EXT_meshopt_compression + byte caps).

## Reused

- src/core/flight.js, src/core/cameraRig.js, src/core/rng.js, src/core/math.js (Phase 1, unchanged).
- Vendor three.js r187 + meshopt decoder (pinned); 8 meshopt GLBs from the E:\Game asset set
  (ship v10 90,321 t, rocks v13, comet) - migrated, not remade.
- The E:\Game assetLoader fire-and-forget pattern.

## Replaced / removed

- src/core/obstacleField.js + tests/obstacleField.test.js (Phase 1) deleted in I3, superseded by
  AsteroidField.

## Tests

- npm test 41/41 (33 pre-existing + 8 I4 GLB pins). Phase 2-relevant: twin same-seed runs
  frame-identical over 600 frames; different seeds differ; segments materialize in index order out to
  the horizon and nothing beyond; first-step hazards all >50 u ahead; fairness - every non-frag hazard
  >= 40 u ahead at first appearance over 3600 frames; ram fragmentation right child classes
  (L -> 3 M, M -> 2 S, S -> none); fragmentation deterministic per seed (240-frame trail, run(7) ==
  run(7) and != run(8)); comet invariants across 3 seeds x 1800 frames; rammed comet hit exactly once,
  no fragments; live count bounded (max <= 96, final <= 70); nothing survives past the cull line;
  GLB decode pins (node-side meshopt decode of all 8 assets).

## Performance

- Pools 18/18/18/6, zero per-frame allocation in the hazard bind loops (module-scope temps).
- Headless smoke (single Chrome instance, killed after): EXIT 0, 0 console lines, no NaN, all 8 GLBs
  loaded. dist 6,593,161 B / 76 files, under the 7,400,000 B ceiling; vendor dist-min pins EXACT.

## Known bugs and risks

- No weapons yet: the ship navigates only; combat is Phase 3 by design (doc section 9 - do not add
  content to hide weak fundamentals).
- Ship fit depends on the GLB wings x-span 4.0149 contract; a re-exported ship that drifts it is
  caught by the I4 fit pin, not at runtime.
- Comet orientation depends on the model convention (head at -X, warm verts); pinned by the warm/cool
  split (1058/152).
- Gameplay feel of collision timing at high speed is not yet measured by an instrumented playtest;
  the 40 u fairness invariant is the standing proxy.
- E:\Game remains the frozen audit source; all work happens in this folder.

## Exit criteria (doc section 9, Phase 2)

- Obstacles spawn predictably: MET - per-segment seeded generation, index-order materialization,
  frame-identical twin seeds (2 tests).
- Collisions are fair: MET - 40 u first-visibility invariant (fragments exempt by recorded design
  decision), all hazards well ahead at first step.
- Fragments behave correctly: MET - right child classes, deterministic, cap-bounded, no comets.
- World streams without unbounded growth: MET - cull line + hard cap, nothing survives behind, final
  count <= 70.

## Next phase dependencies

Phase 3 (hybrid combat) needs: the ship position/velocity + orientation from Flight (present), a
targeting space that is the forward half-space (camera-independent, per doc section 3), and the
encounter-ready hazard list from AsteroidField (present). Per the I1 audit verdicts
(production/phase0-audit.md): EncounterDirector + SectorManager REPLACE the old arena equivalents;
Combat/ (targeting, lock-on, homing) is NEW.