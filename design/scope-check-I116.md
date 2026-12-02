# Scope Check - I116 Dynamic Music Stems (POLISH P2, roadmap-integration.md sec 3 item 6)

Status: FROZEN (I116). Baseline: I115 HEAD cc5b0f7, 503/503 tests, dist 10,692,313 B / 112 files.
Ceiling 15,000,000 B UNCHANGED (no GLB, no assets; code-only growth).

## Goal
Layer music intensity over the existing I95 pad bed. Today the bed plays the same
4-chord Am/F/G/E sine pad regardless of where the run is. I116 adds three stem layers
(pulse, arpeggio, lead) gated by a PURE CORE intensity tier derived from level band,
boss state, and time-attack. The per-bus architecture (own AudioContext, master gain,
off/half/full volume) is reused as-is.

## Intensity tiers (CONFIG.musicStems: bands [0,1,2,2,3], boss 3, ta +1, max 3)
| tier | content | trigger |
|------|---------|---------|
| 0 | pad only - bit-identical audio graph to pre-I116 | L1 (idx 0) |
| 1 | pad + pulse stem (2 soft low thumps per bar) | L2 (idx 1) |
| 2 | pad + pulse + arpeggio (4 plucked chord tones per bar) | L3-L4 (idx 2-3) |
| 3 | pad + pulse + arp + lead (triangle counter-melody, root + fifth) | L5 (idx 4) |
Overrides: warden ahead/active -> max(base, 3). TA on -> +1 clamped to max 3.

## Causal discipline
- Tier 0 schedules exactly the same 4 pads as today (same freqs/gains/envelopes).
- All stems are tier-gated and scheduled AFTER the pads inside the same bar(); the
  2.4 s bar rhythm and self-correcting scheduler are unchanged.
- Volume level (off/half/full) is orthogonal and unchanged.
- Headless: every call stays a silent no-op (no AudioContext); the sim never throws.
- Intensity is computed once per simStep in main.js and pushed only on change
  (lastMusicInt latch); fresh runs reset the latch so the tier re-derives.

## Files
- NEW src/core/musicStems.js (intensityFor, clampIntensity - pure, DOM-free)
- NEW tests/musicStems.test.js (11 tests)
- src/core/config.js: + musicStems block
- src/render/audio.js: + stem() voice builder, tier-gated scheduling in bar(),
  setIntensity(), intensity in state(), intensity reset on stop()
- src/main.js: import, lastMusicInt latch + per-simStep clamp, run-reset latch clear,
  __vr.musicIntensity / __vr.musicSetIntensity(n)
- production/iterations.md I116 entry + .evidence/I116/entry.md

## Smoke (headless; music is a silent no-op there)
API presence + served-module export check + in-page core import tier math +
musicSetIntensity clamp (9 -> 3, -4 -> 0, 1.9 -> 1) + simStep re-asserts tier 0 on L1
+ ft < 25 ms + noNaN + console 0-0.

## Next
I117 per-sector fog/atmo tie-in (render-only), then the human device-QA run.
