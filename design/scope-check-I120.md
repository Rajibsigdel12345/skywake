# I120 - Roster debut stagger: intra-sector firstWin gates (FROZEN)

Source: MORE-CONTENT P0 (roadmap) - the 'introduce one new archetype per beat' feel. Hypothesis: today ALL 6 S3 archetypes debut at win 28 and ALL 8 S4 archetypes debut at win 38 - two debut walls. Each sector transition reads as one big content drop instead of a steady beat. Staggering the first appearances within a sector gives one-new-archetype-per-beat introductions, and by sector end every window can be composed from the full roster.

## Design
- Gate shape: optional firstWin (absolute winIdx) per enemy type, checked
  BEFORE r.chance() in spawnSegment (draw-skip idiom - RNG draws below the
  gate are not consumed, so everything below the first gate is
  byte-identical). Unset key = sector-start debut (no key = no change, so
  splitter/artillery/carrier/gunship stay untouched).
- Stagger table (frozen):
  S3 (wins 28-37): splitter 28, artillery 28 (unchanged, no key);
    phantomFirstWin 29, haulerFirstWin 30, hunterFirstWin 31, waspFirstWin 32
  S4 (wins 38-47): carrier 38, gunship 38 (unchanged, no key);
    bulwarkFirstWin 40, beaconFirstWin 41, sweeperFirstWin 42,
    sentryFirstWin 44, aegisFirstWin 45, batterFirstWin 46
- Both modes: campaign level = sector (same table); NG+ wrap winIdx is an
  unbounded absolute, so gates pass trivially from cycle 1 on.

## Scope (core pure; code-only, NO GLB, NO asset, NO ceiling change)
- src/core/config.js: 10 new *FirstWin keys next to their <type>Sector
  keys, with comments.
- src/core/enemies.js: 10 spawnSegment line edits - add
  '&& b.winIdx >= c.<t>FirstWin' before r.chance on the 10 staggered
  types. The 4 sector-start types keep their lines untouched.
- tests/firstwin.test.js NEW (frozen seeds) - see the file header.
- dist re-baseline expected: +few KB, same 116 files (both are existing
  files; no new dist modules).

## Gates / risks
- Accept: wins < 28 byte-identical enemy spawns (control vs gated cfg,
  same seed); every firstWin inside its sector [start,end); no two types
  share a debut win within a sector (table sanity).
- Risk: late-game (win >= 28) window composition shifts - accepted
  content-structure change (E110 accept-the-wall discipline: late game is
  a funnel shaped by tuning, not frozen byte-for-byte).
- hardCap 96 note: tests walk a fresh field per window (I40 idiom).