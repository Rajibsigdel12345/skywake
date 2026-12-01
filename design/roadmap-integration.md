# Roadmap integration - user roadmaps onto Skywake

Maps the two roadmaps dropped into E:\Game (2026-11-29) - `improvement-void-runner-more-content.md`
(MORE-CONTENT) and `VOID_RUNNER_POLISH_ROADMAP.md` (POLISH) - onto Skywake current state
(post-I110). Status legend: EXISTS = shipped; PARTIAL = exists, gap noted; GAP = planned.
The ordered backlog at the bottom is the I111+ queue.

## 1. MORE-CONTENT roadmap -> Skywake state

### P0 - enemy roster / wave composition / boss variety
- Roster breadth (PARTIAL): Skywake endless has a fixed roster (drone, stinger, warden,
  flyer, hunter, gunship, sentry, wasp, phantom, hauler, bulwark, sweeper, beacon,
  batter, aegis, pulse, splicer) + warden-family bosses; the roadmap's per-wave "introduce
  one new archetype" beat is NOT implemented. Plan: roster gates by wave band (batter W20 /
  aegis W22 / pulse W24 already follow this - extend to the rest with config-only firstWave).
- Wave composition (EXISTS): WaveDirector with hold/grace/clear-beat; composition is
  seeded per wave via rng. The roadmap's "readable wave telegraph" (3 s preview of next
  wave's class icons) is GAP -> onboarding pass.
- Boss variety (PARTIAL): warden + boss_archon (campaign) + E116 brood/singularity assets
  exist in the void-runner repo but Skywake ships its own boss set. Plan: per-boss weak-point
  cycle + telegraphed phases per e64-linear-levels-research pattern already used for archon.

### P1 - weapons / power-ups
- Weapons (PARTIAL): rapid/spread/bomb/overdrive/slowmo/magnet exist as garnish pickups
  (I623 v2). The roadmap's "loadout choice at menu (pick 1 of 3 starting weapons)" is GAP.
  Plan: config-driven weapon table, menu selection stored in localStorage, 1 new weapon
  archetype per landing (rail: single high-damage, short fire rate).
- Power-ups (EXISTS): 7 garnish pickups + shield dome. Roadmap's "power-up stacking rule
  (max 2 active, newest wins on same slot)" is PARTIAL - overdrive+slowmo currently coexist;
  define explicit slot model.

### P2 - arena / modes
- Arena (EXISTS for Skywake's flight model: 5 sector zones + I109 megastructure landmarks
  + I110 flyby names). Modes: endless + campaign + NG+. Roadmap's "time-attack mode" and
  "gauntlet (no damage, score chase)" are GAP - both are cheap on top of the existing
  run/state skeleton.

## 2. POLISH roadmap -> Skywake state

### P0 - combat feel / difficulty balance
- Combat feel (EXISTS): muzzle flash (I696), hit-stop-free arcade pacing, shake, kill feed.
  Roadmap's "damage feedback hierarchy (graze vs hit vs crit distinct cues)" is PARTIAL.
- Difficulty (EXISTS): the I95-I110 lever-sweep discipline with frozen seeds (band 67000)
  is strictly stronger than the roadmap's "measure wave 5->6 cliff" ask - Skywake forward
  flight has no wave-cliff analog; the analog is per-level speed/encounter density, which
  is config-driven per zone.

### P1 - HUD clarity / onboarding
- HUD (PARTIAL): sector name, level, score, ship hp/shield, combo. Roadmap's "minimize
  HUD during boss fights (auto-fade non-essential)" is GAP. Onboarding: first-boss
  teaching toast (I701b) + mobile control card (I700) exist; roadmap's "30 s first-run
  script (fly -> shoot -> dodge -> pick up)" is GAP.

### P2 - audio / perf QA
- Audio (EXISTS): per-bus volume (I705), pause duck (I706), SFX de-masking (I707), I110
  chime. Roadmap's "dynamic music intensity (stems layer in at wave bands)" is GAP.
- Perf QA (EXISTS): production/device-qa-checklist.md (I710) + adaptive quality (ST-073)
  + headless smoke harness with ft/noNaN/console gates. Roadmap's "thermal soak on real
  device" is the open human item - checklist exists, run is pending.

## 3. Ordered I111+ backlog (this doc owns the queue)

1. I111 - Onboarding/first-run pass (POLISH P1): 30 s first-run script toasts
   (fly / shoot / dodge / pickup), wave telegraph icons 3 s before each wave, first-boss
   teach extension. Core-pure testable (script = data table of {zOrWave, text, once}).
2. I112 - HUD boss-fade + readability audit (POLISH P1): fade sector/score during boss
   window, audit contrast of all HUD strings at 360 px width.
3. I113 - Per-sector chime motifs (I110 carry): pentatonic per sector, config table.
4. I114 - Time-attack mode (MORE-CONTENT P2): 60 s forward-flight score chase,
   reuses run skeleton + a mode flag in the state machine (ST-190-style branch).
5. I115 - Weapon slot model (MORE-CONTENT P1): explicit power-up slots, menu loadout
   choice (3 starting weapons), config-driven table.
6. I116 - Dynamic music stems (POLISH P2): layer intensity by level/wave band,
   per-bus architecture already in place.
7. I117 - Per-sector fog/atmo tie-in (I109 carry): landmark palettes drive fog color
   per zone (cheap render-only).
8. Human: real-device QA run (production/device-qa-checklist.md).

## 4. Out of scope (both roadmaps agree)
Skill trees, rarity, crafting, multiplayer. Presentation changes stay separate from
balance lever sweeps (the frozen-seed discipline).
