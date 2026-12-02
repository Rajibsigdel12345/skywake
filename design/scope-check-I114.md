# I114 scope-check — time-attack mode

Source: design/roadmap-integration.md backlog item 4 — "Time-attack mode (MORE-CONTENT P2):
60 s forward-flight score chase, reuses run skeleton + a mode flag in the state machine
(ST-190-style branch)."

## 1. Shape (decided)
- 60 s bounded run, started from a new title button TIME ATTACK (between NEW GAME and CONTINUE).
- Reuses the normal run skeleton (same spawn/wave/level/landmark code, seeded field).
- Boss-FREE score chase: warden.step is skipped while TA is active (no boss fight can eat
  the 60 s clock). Level-clear/victory interludes cannot fire (they are queued only by boss
  deaths, which cannot happen in TA).
- The run ends on TIME UP (timer hits 0) or on ship death, whichever comes first.
- Own best score in localStorage 'skywake.timeattack.best' (does NOT touch the campaign best;
  campaign best is never committed from a TA run).
- RETRY/NEW GAME always restart a CAMPAIGN run (restart() resets the TA flag); TA is
  title-entry only. Documented consequence, keeps the branch minimal.
- HUD: top-center timer 'SS.d' while TA is active (new DOM node #vr-ta-timer, hidden
  otherwise); urgent color (orange) in the last 10 s (config warn).

## 2. Causal / playframe discipline
Every new behavior is guarded by `timeAttackOn` (module flag in main.js, reset to false in
restart()). With the flag false (all existing modes: endless, campaign, NG+):
- warden.step runs exactly as before;
- death flow: goTitle set to the same constant "RUN OVER" it always displayed; commitBest
  + goStats identical (the existing body becomes the else-branch, unmodified);
- timer DOM hidden; no new sim work.
Endless/campaign/NG+ paths stay bit-identical. No config values consumed by existing
systems change; the new CONFIG.timeAttack block is read only by TA code.

## 3. Files
- NEW src/core/timeAttack.js (pure, LF): taRemaining / taIsOver / taUrgent / taFormat /
  taBestRecord. No RNG, no three, no DOM.
- NEW tests/timeAttack.test.js (60+ assertions across 10 tests).
- src/core/config.js (CRLF): + timeAttack { duration: 60, warn: 10 }.
- src/main.js (CRLF): import; timeAttackOn flag; TA_KEY read/write helpers; title button;
  #vr-ta-timer node; warden gate; TA end-of-run block (TIME UP); TA branch in the death
  block; per-frame timer update; __vr.menuTA()/taSet()/ta() probes.
- design/scope-check-I114.md (this file).

## 4. Ceiling
dist ceiling 15,000,000 B (re-pinned I90); running 10,686,928 B post-I113. Code-only change
(~+3 KB). No GLB. No ceiling renegotiation needed. Pre-registered close target: no change.

## 5. Out of scope (this iteration)
- TA-specific weapon loadout (I115), TA best board on title (later polish), TA sound variant.
- Campaign/checkpoint interaction with TA (none by design).