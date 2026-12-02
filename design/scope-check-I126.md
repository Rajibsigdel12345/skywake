# Scope Check - I126: Post-Deck Pacing Pass

FROZEN.

## Problem (user intent, verbatim)
> "slow down abit the pace of the game i think the asteroids come too fast for the player to tackle"
Standing constraint: the deck change (I124/I125) already improved aim; the request is about
perceived rock pace, not aim. Do NOT touch comets (designed fast-crossers, 0.10 chance) or
forwardSpeed (global coupling).

## Approach: measure, then pin (no blind tuning)
- P1 probe: .evidence/I126pace.mjs (pure node, mirrors I124sweep.mjs): 30 seeds x 3600 frames
  (60 s cruise, ship static on deck). Per asteroid (kind=asteroid, non-enemy) spawn record
  closing = forwardSpeed + |vz| and ttg = ahead / closing at materialization.
  Report p50/p90/p99 closing, mean ttg, pass rate (items crossing behind / s), enemy pass rate.
- P2 lever (config-only, draw-count-invariant -> RNG stream bit-identical):
  candidate A: world.approach [7,11] -> [6,9.5] (~14% closing reduction)
  candidate B: approach [6,9.5] + drift 2.5 -> 2.2
  accept rule: p99 closing <= ~22 AND mean ttg >= ~6.0 s AND pass rate not below baseline*0.75
  (no dead-air), smallest lever that passes wins.
- P3 unit: band test (asteroidField.test.js:128) reads config symbolically -> expect green;
  run full npm test, re-pin only if a pin hard-coded an old value (grep first, expect none).
- P4 smoke: single-arm headless CDP, fresh ports, 1280x720 ?debug=1, ~20 s god-mode coast:
  boot VR / p95 frame < 25 / noNaN / console 0-0 / rocks visible (field count > 0) / reticle present.
- P5 dist re-baseline WITH MEASUREMENT (config-only, est < 2 KB), LIVEVERIFY, close.

## Acceptance
1. probe reports baseline AND post numbers in the log entry.
2. npm test green (587).
3. smoke PASS.
4. no RNG-stream change: golden twin-run green unmodified.
5. dist under 15,000,000 B ceiling.

## Files
- src/core/config.js (approach, possibly drift)
- .evidence/I126pace.mjs (new, probe)
- production/iterations.md (entry)
