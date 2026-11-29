# Phase 4 close report - Encounter director (2026-11-29)

Phase 4 of void_runner_redesign.md: data-driven encounter definitions, enemy formations,
spawn budgets, sector progression, difficulty scaling, encounter transitions, safe-spawn and
telegraph rules. Iterations I12 (director core) + I13 (formations + safe-spawn + breather) +
I14 (enemy-fire arc + sector difficulty scaling + enemy-ram hp loss) + I15 (HUD readability)
deliver it.

## What changed

- src/core/encounters.js (I12 NEW 2,943 B -> I13 3,620 B -> I14 3,730 B -> I15 4,194 B):
  the encounter director - sectorOf (cumulative wins, clamped), rawType (weighted per-window
  roll from the sector table, segmentSeed offset +200000), encounterFor (applies the I13
  breather rule recursively - a heavy window is never followed by another heavy window),
  budgetFor (the ONLY content source: rocks/comets multipliers + per-segment drone/stinger
  chances + I14 .diff), windowInfo (I15, encounterFor + sectorName for the HUD).
- src/core/config.js (I12 8,093 B -> I15 9,470 B): encounters block (5 sectors - Outer
  Asteroid Belt / Comet Graveyard / Abandoned Frontier / Enemy-Controlled Territory /
  Mothership Territory - edges at windows 0/8/18/28/38, wins 8/10/10/10/10, winSegs 3,
  firstWins 2 intro corridors + firstType formation; 5 encounter templates with budgets;
  breather {after: [formation, ambush], type: corridor}); I13: enemies.safeSpawn {minU: 14,
  tries: 4} + enemies.formations {vSpread 9, vRise 4, vGap 12, flank 9, flankDz 6}; I14:
  world.enemyCullBehind 60, enemies.bullet.behindCull 60, sectors[].diff [1.0, 1.15, 1.3,
  1.45, 1.6].
- src/core/asteroidField.js (I12: ctor +enc, spawnSegment reads budgetFor - RNG draw ORDER
  unchanged; I14 6,801 B: enemy-only cull - enemies survive to enemyCullBehind 60,
  asteroids/comets keep cullBehind 24).
- src/core/enemies.js (I12: budgetFor drone/stinger chances, 2 draws, order unchanged;
  I13 8,940 B: formation windows spawn V formations (leader + 2 wings at +-vSpread /
  -+vRise / +vGap, leader = first contact), ambush drone rolls spawn flank pairs (|x| =
  flank near each corridor edge, mirrored y, +flankDz stagger), ambush stinger rolls spawn
  corridor lurkers; safePos deterministic push-out to minU+1 from the nearest intruder,
  +jitter, up to 4 passes, never blocks; I14 10,554 B: radial-aware lead t =
  dist/max(closing, bullet.speed), closing = speed - radial; sc threading through
  spawnSegment -> spawnV/spawnFlankPair/spawnEnemy scaling hp max(1, round(hp*sc)) and
  vz; NEW ramDamage()).
- src/main.js (I14 26,712 B: first-enemy-ram-per-frame wiring after the flashOp line;
  I15 27,376 B: hudTL wrapper + 2 rows, row 2 = sector + encounter readout recomputed only
  on window change). I12/I13: ZERO main.js changes (constructors pick up CONFIG defaults;
  render pools already handle arbitrary enemy counts).
- tests/encounters.test.js (I12 NEW -> I15 14,083 B, 21 tests), tests/enemies.test.js
  (I14 9,747 B: 3 I10 re-pins + 3 new I14 tests + I14 ARC twin-run).

## Reused

- segmentSeed.js + the +100000 enemy / +200000 window RNG offset convention (Phase 2/3,
  unchanged) - the director is a new RNG stream, never perturbing existing draws.
- AsteroidField.items as the single shared encounter space; EnemySystem.spawnEnemy public
  (Phase 3); the field's materialize/cull pipeline as the spawn surface.
- flight.js, cameraRig.js, rng.js, math.js (Phases 1-2, unchanged).

## Replaced / removed

- Nothing removed. The director is additive: main.js untouched in I12/I13, core-only.

## Tests

- npm test 94/94 (70 after Phase 3; +8 I12 +5 I13 +7 I14 +4 I15).
- Phase 4-relevant pins: director purity + intro windows + exact sector boundaries + clamp;
  budget validity over 300 segments; measured per-seed type distributions (seed 42, exact
  counts, re-pinned I13 pre/post breather: {corridor:21 formation:117 rockfield:27
  ambush:93 cometstorm:42} -> {corridor:129 formation:75 rockfield:21 ambush:48
  cometstorm:27}); exact asteroid density pins; director-driven density variation; enemy
  intro boundary + first contact t=20.0 s (frame 1200) ALL 5 seeds; min telegraph gap
  89.58-94.36 u (>= 80); safe-spawn min peer distance 14.18-15.56 (>= 14); 0 breather
  violations 12 seeds x 61 windows; twin-run determinism (director, field-wired, I14
  combat-inclusive: frame-identical); I14 ARC (crafted drone 56 u out: hit @ frame 164,
  cull-independent bullet); sector scaling pins (stinger 1.45 -> hp 1 WITH MEASUREMENT,
  natural wiring drone vz exactly x1.15 at sector 1); I15 windowInfo (all 10 sector edges,
  name flips exactly at 8/18/28/38, twin determinism, winIdx-from-z == budgetFor.winIdx).

## Performance

- No new pools: formations reuse the existing enemy Group pools (12 + 12); the director
  allocates one small budget object per materialized segment (same cadence as before);
  the HUD readout costs one integer compare per frame (recompute only on window change).
- Dist 6,613,007 B / 80 files (Phase 4 delta +4,585 B / +1 file over the I11 base
  6,608,422 B / 79 files: I12 +2,071 B / +1 file, I13 +1,387 B, I14 +467 B, I15 +660 B).
  Under the 7,400,000 B ceiling (headroom 786,993 B); vendor pins EXACT throughout.
- Headless smoke (single Chrome instance, killed after; port verified free): EXIT 0,
  0 console lines, no NaN, SCORE/HP/hints in DOM; I15 added the row-2 readout assertion
  ("S1 OUTER ASTEROID BELT . CORRIDOR" at dump).

## Measured tuning record (carried forward)

- The I10 "behindCull 12 -> 70" lever was a MEASURED NO-OP; the real constraints of the
  enemy fire arc were (a) world.cullBehind 24 removing the drone before its 2nd shot and
  (b) a flat lead solver missing a receding target. Fix = enemyCullBehind 60 + behindCull
  60 + radial-aware lead. Result: 60 s hp-1000 straight hits 8-16 -> 15-30; sine evader
  7-12 (evasion breaks the single-iteration lead - rewarded by design); 30 s hp-3 death
  24.7-26.6 s UNCHANGED (the sector-0 baseline is preserved).
- Sector 0 = wins 0-7 = segments 0-23 (t < 98.6 s @ 14 u/s) = diff 1.0, so ALL existing
  30-s/60-s pins stayed sector 0: ZERO re-pins from difficulty scaling. First content to
  feel the scaling is the sector-1 drone (hp 2 -> 2, vz x1.15) and the sector-3 stinger
  (hp 1 -> 1 = round(1.45) - the scale floor bites before hp 2; measured, documented).
- Enemy ram = destroy + flash + 1 player hp (I14); asteroid ram stays the designed FREE
  shatter (rocks neutral; rock-damage deferred as a separate balance lever - the
  no-unavoidable-damage-spike rule).
- The v1 safe-spawn (random +-8/+-6 offsets) MEASURED-FAILED (max escape 10 u < 14 u
  exclusion, probe dist 2.86) - replaced by push-out-to-nearest-intruder.

## Known bugs and risks

- No mini-boss and no end-of-run score summary yet (vertical-slice steps 8-9; Phase 5).
- The single-iteration lead is beatable by active weaving (measured: sine evader 7-12 vs
  straight 15-30) - intended (evasion rewarded), but multi-iteration prediction is a
  Phase 5/7 tuning item if enemy fire ever feels weak in a sector.
- Rock ram remains damage-free; the stinger's weaving + ram-only role is its whole threat.
  Rock-damage is a separate lever, deliberately not mixed into Phase 4.
- Combat feel is pinned by determinism + fairness tests, not instrumented playtests
  (standing proxy, carried from Phase 3).
- Enemy GLB visual identity vs the drone/stinger role is not art-directed (Phase 7).
- E:\Game remains the frozen audit source; all work happens in this folder.

## Exit criteria (doc section 9, Phase 4)

- Encounters are varied: MET - 5 templates x 5 sectors with per-sector weighted tables
  (measured distribution seed 42: corridor 129 / formation 75 / ambush 48 / cometstorm 27
  / rockfield 21 windows over 300 segments - no template dominates), plus the intro
  corridors + guaranteed first-formation contact.
- Readable: MET - the I13 breather removes back-to-back heavy windows (0 violations,
  12 seeds x 61 windows) so enemy movements alternate with corridors; spawns stay
  telegraphed >= 80 u ahead (measured min 89.58); the I15 HUD row names the sector and
  the current encounter type at a glance.
- Deterministic for a given seed: MET - the director is a pure function of (seed, winIdx)
  on a dedicated RNG stream (+200000); twin-run pins (director, field-wired, and
  combat-inclusive) are frame-identical; the I14 I10 twin-run {maxE: 8, maxEb: 2, hits: 3,
  overF: 1584} reproduces exactly.
- Fair at the intended difficulty: MET by measurement - first contact t = 20.0 s for ALL
  5 seeds; min telegraph gap 89.58-94.36 u; safe-spawn min peer 14.18-15.56 u (>= 14
  exclusion); sector 0 baseline behavior UNCHANGED (30 s hp-3 death 24.7-26.6 s, first
  contact frame 1200); sector scaling is monotone 1.0 -> 1.6 with the scale floor
  (hp >= 1) measured; enemy fire pressure doubled (15-30 hits/60 s) while active evasion
  measurably breaks the lead (7-12).

## Vertical-slice check (doc section 12, partial)

Steps 1-7 MET (open-space start, auto-forward flight, steer around asteroids, shoot,
enemy formations approach, lock-on + missile, comet storm). Step 8 (mini-boss) NOT YET -
Phase 5. Step 9 (score summary) NOT YET - Phase 5. The content roster stays frozen until
Phase 5 closes the slice.

## Next phase dependencies

Phase 5 (enemies and bosses) needs: the director's budgetFor content surface (present -
a boss window is a new encounter template or a campaign-gated field override),
EnemySystem.spawnEnemy + the formations placement code (present - boss adds are new
archetypes on the same surface), the I14 radial-lead + cull conventions (present - boss
projectiles reuse the bullet pool + enemy-only cull), and NEW: a boss state machine
(attack patterns + phases + telegraphs), off-screen entry behavior, and the end-of-run
score summary (vertical-slice step 9).
