# AGENTS.md - Skywake

## Project

Skywake (rebranded from "Void Runner Flight" at I50; localStorage key and historical docs keep the old name) is a 3D third-person forward-flight arcade space shooter built with **three.js** (no bundler: ES module import maps over vendored modules). It is the forward-flight redesign of Void Runner, per the plan in `void_runner_redesign.md` (this folder). Core loop: bounded auto-advancing forward flight (L/R + U/D steering with bank, boost, soft boundary forces; NO reverse, NO 6DOF), chase camera, hybrid combat (forward twin-cannon primaries, forward-cone assisted targeting with distance+threat+alignment+occlusion+lock scoring, RMB lock-on, homing missiles as first secondary), 5 themed SECTORS from reusable segments, data-driven encounter templates, enemy roster adapted from the old arena game plus new types, sector bosses, preserved score/combo/seeded-RNG/replay/fragmentation/golden-asteroid/power-up systems.

Lineage: copy-migrated 2026-11-29 from E:\Game (Void Runner, stable at 11fba63, 700+ iterations, live on GitHub Pages). E:\Game stays stable and is the IN-PLACE AUDIT SOURCE per the redesign doc phase-0 rule (audit before editing; never rewrite E:\Game).

## Commands

- `npm run dev` - static dev server (http://localhost:5173)
- `npm run build` - production build to dist/ (esbuild minify; no bundler at runtime: static import-map bundle)
- `npm run preview` - serve the production build (http://localhost:4173)
- `npm test` - in-process node:test over tests/*.test.js (scripts/run-tests.mjs)

## Layout

- `void_runner_redesign.md` - THE PLAN: architecture tree, sectors + encounter templates, 8 phases (0 audit -> 7 polish/release), vertical-slice gate (doc section 12), agent rules (doc section 13).
- `src/` - new code, target tree per the doc: `src/core/` pure game logic (NO three.js, NO DOM, unit-testable) with Flight/Combat/Entities/Encounters/World subsystems, and `src/render/` three.js rendering. `src/main.js` is a bootstrap stub until phase 1 lands.
- `src/render/assetLoader.js` + `src/render/audio.js` - migrated from E:\Game, reusable as-is (GLTF + meshopt loading with procedural fallback; WebAudio-synthesized SFX).
- `vendor/` - three.js r187 pinned (Quality bar pins). Do not re-download or version-bump without an ADR.
- `assets/` - 36 Blender GLBs (all EXT_meshopt_compressed) + rock/nebula textures + skybox, 100% reusable: ship v10 Mk.II airship warship, 13-ship enemy fleet, rocks v13, bosses (monolith active; archon = spec'd L5, kept in repo but dist-excluded per I148), garnish.
- `design/` + `docs/architecture/` - reference from the old project (GDD, art direction, enemy research, balance research, ADRs). Read for context; they describe the OLD arena loop and are not binding for the new one.
- `scripts/` - serve/build/test/vendor/playtest tooling (build.mjs entry may need adapting as src/main.js grows).
- `public/` - PWA: manifest, icons, service worker.
- `production/iterations.md` - iteration log: one entry per meaningful change (iter #, goal, changed files, test result).
- `blender/` - local Blender build scripts + sources (gitignored; Blender 5.2.3 headless is the asset tool).

## Conventions

- ES modules everywhere; class + plain functions over singletons.
- Core modules must not import three or touch the DOM (keeps tests fast + portable).
- All tunables in `src/core/config.js` (one file, commented, data-driven).
- Determinism: all randomness through a seeded RNG (the pattern to preserve: E:\Game/src/core/rng.js, 779 B, in the audit source); tests pin seeds.
- Phase 0 (audit) completes BEFORE any system code: per-system verdicts preserve / adapt / replace / remove against the E:\Game sources. Candidate pure utilities from the audit source: rng.js, math.js, clock.js, state.js, score.js, storage.js, strings.js, replay.js, cameraModel.js.
- New Blender GLBs ship EXT_meshopt_compressed per the I609 encode pattern (E:\Game/.evidence/I609/encode609.cjs: INDICES mode only for index views, byteStride on ALL views, logical main bufferView fields, double-encode determinism check) before landing.
- Keep draw calls low: reuse geometries/materials, pool bullets and particles.
- Standing player prefs: no long idle transitions (fill gaps with pacing beats); PWA installable + mobile landscape with D-pad; organized menus (Continue / New game / Settings hierarchy); research references (incl. YouTube) before inventing systems.

## Quality bar (per iteration)

1. `npm test` passes (green) before declaring done.
2. `npm run build` succeeds.
3. Manual smoke in browser where rendering changed (console clean, no NaN); ONE headless Chrome tab max, closed after.
4. `npm run build` dist/ total stays under 15,000,000 B (working ceiling, re-pinned 8,300,000 -> 15,000,000 WITH MEASUREMENT at I102 close: running dist 8,249,600 B / 101 files). NOTE: this is a self-imposed budget guard, NOT a GitHub Pages limit - GH Pages has no per-site byte cap (real limits: 5 GB repo, ~100 MB single file). The byte total is a proxy for MOBILE FIRST-LOAD TIME (the actual playability constraint); keep it low enough that the first load stays a few seconds on a phone. A specific high-value asset may exceed it via a measured one-time re-pin (existing C1 pattern).
5. Vendor pins (dist-minified sha256 first-16, r187): three.module.js A65DE049A7F38B40 / three.core.js 7AB0784CD2532367 / three.webgpu.js F549248412C62B9A / three.tsl.js 7FF9ACF50F006017 / jsm/libs/meshopt_decoder.module.js D428E73A000057C6 (29,256 B raw).
6. Kill all dev servers and browser tabs after use (machine perf).

## Phases (from void_runner_redesign.md)

0 audit (Critical) -> 1 forward-flight prototype -> 2 world + obstacles -> 3 hybrid combat -> 4 encounter director -> 5 enemies + bosses -> 6 progression/replay -> 7 polish/release. The vertical slice (doc section 12) is the validation gate. Every phase ends with the doc-section-13 report: changed/reused/replaced files, tests, perf, risks, exit criteria met. NO content added to hide weak fundamentals.
