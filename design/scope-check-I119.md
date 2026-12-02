# I119 - Encounter telegraph: preview the next window (FROZEN)

Source: roadmap GAP + POLISH P1 readability (design/roadmap-integration.md). Hypothesis: players cannot brace for the next encounter movement (formation/ambush) because the window type only becomes visible AFTER it starts (hudTL2 LV line flips at the boundary). A ~3 s coming-up chip lets the player reposition (center-lane before a formation, high/low before an ambush) - readable beat, no new content. Audit at freeze: encounters.js is pure + stateless (encounterFor/encounterForWrap recompute any window on demand), so a telegraph needs NO sim state - only z + speed + lead.

## Design
- Window geometry (frozen): segmentLen 60 u, enc.winSegs 3 -> window = 180 u.
  For ship z: k = floor(z/60), winIdx = floor(k/3), boundary of the NEXT
  window at zB = (winIdx+1)*winSegs*60, eta = (zB - z)/speed.
- ETA is computed from the live forward speed (flight.speed getter:
  base 14 u/s, boost x1.6) - an approximation through a boost, display-only.
- The previewed type must equal what the sim will actually spawn, so the
  branch mirrors budgetFor(): enc.endless ? encounterForWrap : encounterFor.
- Lead = 3.0 s (enc.telegraph.lead). At 14 u/s that is 42 u, i.e. the chip
  appears mid-final-segment of the current window; at boost (22.4 u/s) it
  appears ~48 u earlier - still inside the final segment. lead < 180/speed
  always, so no chip can span two windows.

## Scope (core pure + HUD wiring; code-only, NO GLB, NO asset, NO ceiling change)
- NEW src/core/telegraph.js (pure, no three/DOM, no RNG):
  telegraphFor(seed, enc, z, speed, lead, segLen) -> { type, winIdx, eta } | null.
  null when z < 0, speed <= 0, segLen <= 0, lead <= 0, eta <= 0, or eta > lead.
  winIdx returned = the upcoming window index.
- tests/telegraph.test.js NEW (~12 tests, frozen seeds) - see list in the
  test file header.
- config.js: encounters += telegraph: { lead: 3.0 }.
- src/main.js:
  - import { telegraphFor } from ./core/telegraph.js
  - DOM chip id vr-telegraph at top:124px center (below bossBanner 44 /
    puBanner 88), font 13px letterspaced, display:none default. Labels:
    OPEN CORRIDOR / ROCK FIELD / COMET STORM / ENEMY FORMATION / AMBUSH.
    Color: corridor/rockfield/cometstorm pale cyan, formation amber,
    ambush red (existing HUD palette hexes).
  - frame() HUD block (right after the wNow/hudWin block): show only when
    menu.screen === play && !paused; chip text = LABEL + space + eta.toFixed(1) + s;
    hide on null. String-write-on-change pattern.
  - restart(): hide the chip (next to the grazeChip reset line).
  - __vr.winProbe(): { z, speed, k, winIdx, winSeg, next } - the smoke drives
    __vr.ff() until next !== null, asserts the chip, then ff() past the
    boundary and asserts hidden. 0 new draw calls.

## Causality / bit-id
- No sim change: flight/combat/enemies/warden/asteroid paths untouched.
  The chip is a render-path read-only projection of (seed, enc, z, speed).
  No RNG consumed. Endless/campaign bit-identity unaffected (the HUD block
  already runs in both; the telegraph branches exactly like budgetFor).

## Acceptance
1. npm test green (535 + ~12 new).
2. npm run build green; dist re-baseline WITH MEASUREMENT (B0 = 10,697,569 B / 115).
3. SMOKE119 (headless CDP, ports 4229/9229, tmp vr-cdp-i119-): boot,
   menuNew + god, ff() until winProbe().next !== null -> chip visible + text
   matches the label + eta countdown; ff() past the boundary -> chip hidden;
   ft / noNaN / console 0-0.
4. Deploy gh-pages + LIVEVERIFY119 (sha16 on touched files).
5. Close: iterations.md entry + close line + push.

## Risks / open questions
- Chip text writes ~10x/s while visible (eta .1s ticks) - accepted: one
  textContent on a single node.
- bossBanner + telegraph coexist during a boss window: 124px clears the
  2-line boss block (~90px). No overlap.
- NG+ wrapMemo side effect: encounterForWrap memoizes one (seed,enc,winIdx)
  slot; the per-frame winIdx+1 probe and the sim winIdx call both compute
  bit-identical values (pure function), memo is a cache only. Twin tests pin equality.
