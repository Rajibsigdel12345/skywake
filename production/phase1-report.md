# Phase 1 report - forward-flight prototype (I2)

Date: 2026-11-29. Reference: void_runner_redesign.md section 9, Phase 1. Iteration: I2 (commit pending).

## What changed
New forward-flight core (src/core/: config 2,193 B, flight 3,979 B, cameraRig 1,450 B, obstacleField 2,438 B, math 1,315 B, rng 779 B = 12,160 B) + a rewritten lean src/main.js (8,954 B) wiring sim to a three.js scene: equirect skybox, 900 seeded wrapping stars, procedural placeholder ship with visual bank, pooled obstacles, DOM HUD, WASD/arrows + Shift boost + R deterministic restart + Esc pause.

## Reused (unchanged)
- three.js r187 vendor bundles + the 4 dist-min sha256-16 pins (verified EXACT this iteration).
- All 34 migrated art assets + skybox (zero Phase 1 asset changes; ship v10 GLB swap queued as the first vertical-slice art milestone, zero dist bytes).
- PWA shell (manifest / icons / sw.js), scripts (serve / build / test / vendor / playtest), the Pages deploy workflow.
- Conventions: single config file, seeded RNG, pure core modules, node:test, dist ceiling 7,400,000 B.

## Replaced
- src/main.js bootstrap stub (585 B) -> 8,954 B flight boot. No arena code was ever copied (phase0-audit.md verdicts); E:Game @ 11fba63 untouched.

## Files added / modified / removed
Added: src/core/{config,flight,cameraRig,obstacleField,math,rng}.js; tests/{flight,cameraRig,obstacleField}.test.js; production/phase1-report.md (this file). Modified: src/main.js (rewrite), production/iterations.md (I2 entry). Removed: none.

## Tests run
npm test: 27/27 PASS (flight 10, cameraRig 5, obstacleField 9, boot 3). Two initial failures were test-assertion bugs against the discrete Euler integrator (discrete terminal 12.7781 vs continuous 13.125); assertions fixed with the measured discrete math, code untouched.

## Performance observations
Steady-state ~3-5 obstacles alive (cap 36 is a guarantee); 3 shared obstacle geometries + 1 shared material => ~7 draw calls total. Headless smoke (9 s virtual time): canvas rendered, 0 console lines, no NaN. dist 6,587,004 B / 74 files (+10,801 B over I0/I1).

## Known bugs and risks
- Placeholder procedural ship - art milestone (ship v10 GLB swap) pending.
- Camera first-order lag: at 14 u/s the steady offsets are constant (lag v/lambda ~ 2 units behind / ~ 2 ahead); offset invariance (the aim-stability property) is test-bounded.
- Obstacles are procedural icosahedra; Phase 2 swaps the migrated asteroid/comet GLBs + fragmentation.
- R restart re-seeds the same seed on purpose (deterministic identical run).
- Full-throttle steer settles at 87% of halfW by force balance (soft boundary), not a clamp - by design.

## Exit criteria (doc 9 Phase 1) - all met
1. Forward movement continuous and stable - met (z advances exactly 14*dt per step; smoke clean).
2. Steering responsive in both axes - met (screen-relative semantics + x-flip verified by test).
3. Flight boundaries without abrupt snapping - met (soft force, measured no per-frame snap, settles 87% of halfW).
4. Camera follows smoothly, preserves visibility - met (offset-invariance test; bank shift ~1.37 u at bank 0.4).
5. Restart resets flight state correctly - met (reset test + R re-seed gives an identical run).
6. Performance stable - met within headless scope (console clean, no NaN, bounded entities).
Caveat: acceptance verified headlessly (unit + DOM smoke); live feel-check on a real machine is due at the vertical-slice gate.

## Next phase (Phase 2) dependencies
FlightController z + ship.radius drive spawn/collision contracts; the ObstacleField collision rule (lateral circle + z overlap) is the template for asteroid collision; deterministic segment generation over the seeded RNG; pooling per doc 8.2; asteroid L/M/S + B variants + comet GLBs already migrated (EXT_meshopt_compressed) and ready.
