# Scope check - I121: GAUNTLET mode (FROZEN)

## Goal
GAUNTLET = a 60 s invulnerable score chase. Same skeleton as I114 TIME ATTACK, but the ship cannot die: every damage event is siphoned for the whole run. Boss-free (warden off), separate best key, separate menu button.

## Decisions (frozen)
1. CONFIG.gauntlet = { duration: 60, warn: 10 } - separate key next to CONFIG.timeAttack (line 583). No logic duplication: the pure helpers taRemaining/taIsOver/taUrgent/taFormat/taBestRecord (src/core/timeAttack.js) are reused with the gauntlet duration.
2. gauntletOn flag declared alongside timeAttackOn (L1483); reset to false in restart() (L1820).
3. Invulnerability = extend the proven I92 siphon (L1924): bombInvulnT > 0 -> bombInvulnT > 0 || gauntletOn. One-liner; the siphon window already restores hp and clears enemies.over every frame, so no new damage path exists.
4. Warden gate (L1921): if (!timeAttackOn) -> if (!timeAttackOn && !gauntletOn) - boss-free score chase.
5. Music stems (L1950): taOn: timeAttackOn -> timeAttackOn || gauntletOn (TA stem tier for the chase).
6. Timer UI (L2312-2319): _taMode = timeAttackOn ? CONFIG.timeAttack : gauntletOn ? CONFIG.gauntlet : null; display/remaining/urgent all read _taMode.duration/_taMode.warn. Label stays the generic countdown (no new DOM).
7. TIME UP end (L2321-2331): trigger condition (timeAttackOn || gauntletOn); best read/write branches on gauntletOn to readGaBest/writeGaBest (new, mirroring TA L1535-1537) under key skywake.gauntlet.best. Stats TIME line uses the active mode duration.
8. Death path (L2333-2346) unchanged: unreachable in GAUNTLET (siphon keeps hp constant -> enemies.over cannot become true), and no campaign-best leak is possible because the run ends at TIME UP first.
9. Menu button GAUNTLET after TIME ATTACK (L1554 + append L1562). No i18n (menu labels are hardcoded in this project).
10. Debug hooks (debug-only): menuGA() + get ga { on, runTime, remaining, over } next to menuTA/get ta (L1720-1721).

## Tests (tests/gauntlet.test.js, new, LF)
- CONFIG.gauntlet shape pin: duration 60, warn 10.
- Timer helper pins at gauntlet duration: taRemaining(0/59.5/61, 60), taIsOver(59.99/60, 60), taUrgent(10/10.01/0, 10), taFormat(60/0.4), taBestRecord(0,500) + non-record (100,500).
No new pure logic invented for the sake of testing; the siphon/flag wiring is covered by smoke (SERVED literals + live run).

## Smoke (smoke121.cjs, fresh ports 4231/9231)
- SERVED: dist src/main.js contains the string literals GAUNTLET + skywake.gauntlet.best (survive minify); dist config.js contains gauntlet:{duration:60,warn:10}.
- Live (headless CDP, ?debug=1): __vr.menuGA() starts the run; fast-forward 620 steps (62 s); assert menu.screen == over, goTitle == TIME UP (NOT SHOT DOWN), ga probe over:true, best written to skywake.gauntlet.best, campaign best key untouched, console 0-0, noNaN, ft < 25 ms.

## Risks / out of scope
- No GLB, no core-module change, no i18n, no new SFX. Score-chase balance is inherited from the endless run (same waves). I122+ (power-up slot stacking) is a separate iteration.
