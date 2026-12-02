# I118 - Graze + damage feedback hierarchy (FROZEN)

Source: polish P0 from design/roadmap-integration.md integration brainstorm (I117 close, item: "damage feedback hierarchy - graze vs hit vs crit distinct cues"). Audit at freeze: grep confirms NO graze logic and NO crit/heavy tier anywhere in src - a true gap. Current feedback: single red flash (flashOp=1) + "hurt" SFX for every ship hit, and enemy bolts pass by the ship with zero cue, so near-misses give no skill reward and heavy artillery hits feel identical to drone darts.

## Scope (core pure + wiring; code-only, NO GLB, NO asset, NO ceiling change)
- NEW src/core/graze.js (pure, no three/DOM, no RNG):
  - classifyGraze(dist2, rs, band) -> "hit" | "graze" | "none":
    hit when dist2 <= rs*rs (inclusive, same test the hit loop uses);
    graze when rs*rs < dist2 <= (rs+band)^2 (inclusive upper); else none.
    band <= 0 or NaN -> never graze (hit test unaffected).
- tests/graze.test.js NEW (~10 tests): hit inclusive at rs, just outside -> none,
  graze inclusive at band edge, beyond band -> none, band 0 -> no graze,
  NaN band -> no graze, NaN dist2 -> none, rs 0 edge, large values.
- config.js player ship block: ship: { radius: 1.4 } += graze: { band: 2.0, score: 25 }.
- src/core/enemies.js ship-hit loop (L1164-1178): after the hit test fails,
  const g = classifyGraze(d2, rs, CONFIG.ship.graze.band); graze once per
  bolt (bl.grazed flag) -> ev.grazes++ + ev.grazePts.push({x,y,z}) (cap 4).
  Heavy tier: the HITTING bolt had bl.r !== undefined (I26 per-bolt radius =
  boss/heavy artillery) -> ev.heavy = true. ev shape extends:
  { hits, grazes, heavy, grazePts: [] }. No RNG added; step() stays
  deterministic (grazePts collected in bolt iteration order).
- src/render/audio.js: + "graze" (quiet high tick, sine 1400->900 Hz ~0.06 s,
  gain ~0.05, MIN_GAP 90) + "hurtHeavy" (deeper than hurt: sawtooth 120->40 Hz
  0.3 s + noise burst 0.2 s @ 250 Hz, MIN_GAP 250). SFX_CUES + MIN_GAPS +
  synth switch touch points only; no new audio assets.
- src/main.js (simStep wiring after the eEv.hit/shield/hurt block):
  - eEv.grazes > 0: combat.score += grazes * CONFIG.ship.graze.score (flat, NO
    overdrive scaling - survival reward, not kill), sfx.play("graze"), pale-cyan
    spark (0x9fe8ff) at each graze point (spawnSpark reuse), grazeFlashT = 1
    (render-only decay, no DOM flash element - chip only).
  - eEv.heavy: extra sfx.play("hurtHeavy") alongside the existing "hurt" path +
    extra screen shake (existing shake channel, +0.35).
  - run var grazeCount (reset in the run-reset block), HUD chip "GRAZE n" near
    the score (display:none at 0; English literal per the PU_CHIPS pattern).
  - __vr.grazeFire() debug hook: push ONE deterministic bolt at
    (ship.x + rs + band/2, ship.y, ship.z + 30), v = (0,0,-34), life 5 via
    enemies.bullets.push -> exactly one graze, no RNG, no RNG consumption.
  - __vr.graze getter: { n: grazeCount }.

## Causality / bit-identity
- grazePts/heavy fields added to ev are read-only extras; the hit path is
  byte-identical (same splice, same ev.hits++, same this.hp--).
- Graze fires only when the hit test FAILS and the bolt is within band;
  the bolt is NOT consumed (keeps flying), grazed flag prevents repeats.
- band comes from config (2.0); if ship.graze is ever missing/undefined the
  classifyGraze call is guarded (band <= 0 path -> no graze).
- score addition only on graze events (score is already mutable in combat).
- No new SFX plays when nothing grazes; MIN_GAP gating unchanged for all
  existing cues. Music untouched.
- No new draw calls per frame beyond graze sparks (existing pooled particle
  system, FX-tier gated like all sparks).

## Quality bar
- npm test green (525 + ~10 = ~535).
- npm run build: dist expected ~10,698,000-10,699,500 B (code-only +graze.js
  module in dist). Ceiling 15,000,000 B untouched.
- SMOKE118 headless CDP (ports 4226/9226): served graze.js literal
  classifyGraze + main.js grazeFire; in-page boundary math exact; boot
  __vr.graze.n === 0; menuNew + god + grazeFire -> n === 1, score delta >= 25;
  ft < 25 ms; noNaN; console 0-0.
- Then: iterations.md entry, commit I118, push main, deploy gh-pages,
  wait ~55 s, LIVEVERIFY118 (sha16 served-vs-dist on the 4 touched src files).
