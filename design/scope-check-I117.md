# I117 - Landmark atmosphere accents (FROZEN)

Source: design/roadmap-integration.md sec 3 item 7 (I109 carry): "landmark
palettes drive fog color per zone (cheap render-only)".

Audit at freeze: the per-SECTOR fog/star/dir/amb/neb/rock tint is ALREADY
fully implemented and damped (I54/I69/I82/I101, atmoStep L304-347). What is
missing is the per-LANDMARK accent: each I109 megastructure gets its own
atmosphere that closes in as the ship approaches it and relaxes back to the
sector base after the flyby.

## Scope (render-only, no core sim change)
- NEW src/core/landmarkAtmo.js (pure, no three/DOM):
  - boostWeight(dz, range): linear 0..1 ramp, dz = landmark.z - shipZ
    (1 at dz=0, 0 at dz>=range, 0 for dz<0 or range<=0/NaN).
  - nearestAhead(items, shipZ): first item with z >= shipZ (items sorted
    ascending by z per landmarks.js contract), else null.
  - landmarkAtmo(items, shipZ, cfg): -> { idx, weight, dz } | null.
    idx = item.id % 1000 (base landmark index; id = c*10000 + i).
    null: no cfg.landmarks.atmo, NaN shipZ, nothing ahead, weight 0,
    idx out of table range. No RNG. Deterministic.
- config.js landmarks block: + atmoRange: 260 + atmo[5] accent table
  (fog [color, near, far] + neb [c1, c2] per landmark, identity-matched:
  beltgate steel-blue / gravecomet glacial-teal / brokenstation amber-dust /
  dominiongate violet / mothership ember).
- main.js (atmo system only):
  - atmo state + lmW (damped scalar, ATMO_T) / lmIdx / lmFogC / lmN / lmF /
    lmNeb1 / lmNeb2 (accent colors, refreshed on idx change).
  - atmoStep(dt, sec, shipZ): shipZ optional; boost computed from
    landmarks.items (materialized 4 lines earlier, L2256). Accent weight
    damped; snaps to exactly 0 when target 0 and w < 0.001.
  - apply: after the sector fog apply (L330): scene.fog color lerp +
    near/far blend when lmW > 0.001; both neb sprite loops lerp their
    colors toward the accent pair with lmW. 0 new draw calls, 0 new
    objects per frame (colors are pre-allocated).
  - __vr.lmAtmo getter: { w, idx, items }.
- tests/landmarkAtmo.test.js NEW (~11 tests).

## Causality / bit-identity
- shipZ undefined -> boost code inert (the single call site L2260 will
  pass flight.z).
- No landmark within atmoRange -> lmW decays, snaps to 0, apply guarded by
  lmW > 0.001 -> fog/neb application byte-identical to I116.
- Menu at boot: flight.z = 0, first landmark z = 600 > 260 -> inert.
- Encounters/combat/levels/pins untouched. No new assets, no new GLB.

## Budget
- dist + ~2-4 KB (1 new minified module + main.js lines); ceiling 15,000,000
  B, no renegotiation.

## Verify
- npm test green; build clean; SMOKE117 headless CDP (4224/9224):
  served literal 'landmarkAtmo' in dist main.js; in-page core math (weight
  curve, idx mapping, null cases); served config has atmoRange + atmo[5];
  __vr.lmAtmo w=0 at boot; zTele(400) in play -> w rises > 0 (damped) with
  idx 0 (Belt Gate); ft/noNaN/console gates.
- Commit main + deploy gh-pages + live-verify (I116 recipe).
