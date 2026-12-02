# I138 scope-check ? zone campaign modifiers + sense-of-arrival (FROZEN)

Status: FROZEN ? design + code iteration (G3, first zone pair). Source:
design/i136-combat-presentation.md section 3 (zone/sector/boss structure) + section 6
(arrival sequence). No new GLB this iteration (code + render + UI only).

## 1. Goal
Campaign zones get a gameplay MODIFIER, not just a new background, plus a
sense-of-arrival transition on first entry. First zone pair only:

- **Z01 DEBRIS FRONTIER** = sector idx 0-1 (L1 Outer Asteroid Belt, L2 Comet
  Graveyard). Modifier: DENSER OBSTACLES ? budgetFor rocks x1.35, comets x1.5
  (campaign only).
- **Z02 SHATTERED NEBULA** = sector idx 2-3 (L3 Abandoned Frontier, L4
  Enemy-Controlled Territory). Modifier: VISIBILITY INTERRUPTIONS ? a
  rhythmic haze pulse: every 9.0 s a 2.4 s smooth dip shortens fog far by up
  to 38 % and dims starfield brightness up to 25 % (render-only).
- Sector idx 4 (L5) + NG+: no zone yet (Z03 WARFRONT / Z04 THE VOID land in
  later iterations). zoneAt(4) = -1.

## 2. CRITICAL constraint (i136 section 3)
Visual effects must NOT obscure enemy hitboxes or the aim point.
- The Z02 haze is a FOG-DRAW-DISTANCE dip: it draws nothing over the scene,
  adds no sprite/overlay in the aim cone, and the crosshair is a DOM overlay
  (unaffected). It is rhythmic (period 9 s), short (2.4 s), and telegraphed
  by the first-entry banner ("VISIBILITY INTERMITTENT").
- The haze pulse is SUSPENDED while the Warden is "ahead" or "active"
  (boss combat reads clean; boss fog-occlusion eliminated).

## 3. Campaign gating (bit-identical endless)
- Core: the zone hook lives in asteroidField.spawnSegment and is guarded by
  `this.enc.endless` ? endless/NG+ (makeEndlessEnc) never calls zoneBudget,
  so the endless path is bit-identical (encounters.js UNTOUCHED: budgetFor /
  encounterFor / all existing pins).
- Render: the banner + haze are guarded by `!ngPlusOn`.
- enemies.js is UNTOUCHED (Z01 is obstacle density only).

## 4. Implementation
1. `src/core/zones.js` (NEW, pure, no three/DOM, no RNG):
   - `zoneTable(cfg)` ? zones from CONFIG.zones: {name, tagline, secStart, secEnd}.
   - `zoneAt(sectorIdx, cfg)` ? zone index or -1.
   - `zoneBudget(b, sectorIdx, cfg)` ? returns b with rocks/comets multiplied
     by the zone modifier; SAME REFERENCE when no zone / no density modifier
     (Z02 has rockMul 1.0 -> passthrough).
   - `zoneHaze(t, sectorIdx, cfg)` ? {p, fogDip, starDim} at time t (runTime);
     smooth bump 0->1->0 inside the pulse window, 0 outside; zero fields when
     the sector has no haze zone.
2. `src/core/config.js` ? `CONFIG.zones` data block (names, taglines, sector
   lists, modifiers). All tunables data-driven per convention.
3. `src/core/asteroidField.js` ? after `budgetFor`: `if (!this.enc.endless) b =
   zoneBudget(b, b.sector, CONFIG);`. Spawn loop unchanged.
4. `src/main.js` (render-only):
   - `zoneBanner` DOM (fixed top 30 % centered, below the level toast at 18 %):
     zone name (display) + tagline sub-line; 3.4 s fade; hidden on non-play.
   - `zoneSeen` per-zone first-entry flags; reset at run reset (L2113 block).
   - Level-crossing block: campaign first-entry fires the banner (also fires
     on run start -1->0 as the opening card; Z02 on entering L3).
   - After atmoStep (L2679): campaign-gated haze pulse application
     (scene.fog.far *= 1 - fogDip*p; STAR_* mat colors multiplied by
     1 - starDim*p ? atmoStep re-copies base colors each frame, so no
     accumulation). Skipped when warden.status is "ahead"/"active".
   - `__vr.zones` probe {seen, t, fogFar} for smoke.
5. `tests/zones.test.js` (NEW): table boundaries (0-2 / 2-4 / -1 at 4);
   zoneBudget EXACT multipliers + passthrough identity (same reference);
   zoneHase... zoneHaze periodicity (peak 1 at t=4.5, 0 at t=0/2.4/9, window
   edges 0), sector gating, determinism.

## 5. Known pin impact (WITH MEASUREMENT expected)
- encounters.test.js, firstwin.test.js: UNTOUCHED (no budgetFor/enemy change).
- asteroidField.test.js "live hazard count stays bounded" (max <= hardCap,
  <= 70): may need a documented re-pin if Z01 density lifts the band.
- golden.test.js: band + determinism pins only; re-verify after the shift.
- All re-pins recorded WITH MEASUREMENT in the close entry.

## 6. Quality bar (in order)
scope FROZEN -> npm test green -> build -> ESM check -> headless SMOKE138
(fresh ports 4405/9405; Arm A campaign: zoneSeen + banner + haze dip measured
+ Z01 density differential vs Arm B NG+ control; boss-suspend check) -> dist
re-baseline WITH MEASUREMENT -> commit main -> gh-pages worktree deploy ->
LIVEVERIFY138 -> close entry -> cleanup -> I139 (G4a camera) autonomously.
