# Scope check - I131: pace-down (asteroid/comet approach speed + density)

## Problem (user, verbatim)
> "slow down abit the pace of the game i think the asteroids come too fast for the player to tackle"

Post-I129 (single-lane) + I130 (point=hit), the world closes in too fast: the
measured smoking gun is the comet hard window - 34% of comets spawn with < 3 s
time-to-contact. Asteroid ttg mean is 4.99 s with closing p50 21.73 u/s.

## Baseline (probe .evidence/I126pace.mjs, 30 seeds x 60 s, dt 1/60, ship straight at cruise FW=14)
- closing: asteroid p50 21.73 / p90 23.16 / p99 23.49 (n 2833); comet p50 34.04 / p90 37.37 (n 97); enemy p50 26.57 (n 421, unchanged by these levers - own approach)
- ttg: asteroid mean 4.99 / p50 4.97 / fast3 0; comet mean 3.19 / fast3 0.34
- pass/s: asteroid 1.299 / comet 0.044 / enemy 0.216

## Levers (config-only, src/core/config.js world block)
- P1 approach [6, 9.5] -> [4.5, 7.5]   (closing p50 21.73 -> 19.98; ttg mean 4.99 -> 5.43)
- P2 comet speed [17, 24] -> [14, 20]  (comet closing p50 34.04 -> 31.03; ttg mean 3.19 -> 3.57; fast3 0.34 -> 0.14)
- P3 asteroids per segment [5, 8] -> [4, 7]  (pass/s 1.299 -> 1.056; spawn n 2833 -> 2350)

## A/B result (probe, combined, 30 seeds x 60 s)
- ttg: asteroid mean 5.43 / p50 5.42 / fast3 0; comet mean 3.57 / fast3 0.14
- closing: asteroid p50 19.98 / p90 21.21; comet p50 31.03 / p90 33.56; enemy 26.57 (untouched)
- pass/s: asteroid 1.056 / comet 0.051 / enemy 0.213

## Targets
- comet fast3 0.34 -> <= ~0.15: 0.14 PASS
- comet ttg mean 3.19 -> >= ~3.6: 3.57 (0.03 under the soft target; fast3 target met - ACCEPT)
- asteroid ttg mean -> >= ~5.4: 5.43 PASS; floor >= 4.5 (not dead) PASS
- asteroid pass/s -> <= ~1.15: 1.056 PASS

## Blast radius
- config-only (3 value bands in the world block), pure core, no assets, no draw calls.
- RNG draw COUNTS unchanged - streams stay aligned; only the band mapping shifts.
- One test re-pin WITH MEASUREMENT: tests/encounters.test.js I12 density pin
  [4,5,6,6,7,5] -> [3,3,5,4,6,5] (formation band [4,6]->[3,5], corridor [5,8]->[4,7]).
- flight.forwardSpeed (14) intentionally untouched - all z-based pacing (segments, encounter windows, spawn scheduling) depends on it.
- Enemy approach bands, boss, campaign, mobile untouched.

## Acceptance
1. npm test 598/598 green.
2. npm run build succeeds; dist re-baselined WITH MEASUREMENT vs 10,885,581 B / 119.
3. SMOKE131 = smoke130 regression (pace-invariant assertions: console 0-0, deck lock, fov 62/66, fade, aim).
4. Deploy to gh-pages + LIVEVERIFY131 (FILES = config.js only, verify with git status on dist).
