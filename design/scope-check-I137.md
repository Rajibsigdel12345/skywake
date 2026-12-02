# Scope check - I137: unified VULNERABLE/EXPOSED state indicators (G2) (FROZEN)

## Driver
Roadmap I137 from design/i136-combat-presentation.md section 6:
"unified VULNERABLE/EXPOSED state indicators (G2) + complete telegraph
coverage for the 6 latest archetypes." Color semantics from doc 2.3:
yellow/white = vulnerable/exposed; NEVER color alone - animate geometry
+ sound to reinforce.

## Recon (complete, measured this session - I136-close tree)
1. ROADMAP RECONCILE - attack-telegraph coverage is ALREADY COMPLETE.
   All 13 telegraphable archetypes have material-variant telegraphs in
   main.js L2370-2437 (flyer, artillery, phantom, bulwark, hunter,
   sentry, gunship, hauler, wasp, beacon, sweeper, aegis, batter). The
   "6 latest archetypes" (wasp/beacon/sweeper/aegis/batter + gunship)
   are all covered. NO new attack telegraphs land in I137.
2. CARRIER SHIELD-DOWN: the shield bubble (vrCarrierBubble) simply
   hides when shield.hp <= 0 (main.js L2379-2383) - no offline/vulnerable
   indicator, no sound. The protected convoy is exposed with zero signal.
   GAP CONFIRMED - real G2 target.
3. AEGIS STUN: st1 (STUN, 1.8 s, after 8 negations) renders with the
   SAME tele material as the negation flash (main.js L2426: tele =
   st===1 || negFlash>0). Stunned = cannot negate = the escort is
   exposed - currently unreadable. GAP CONFIRMED - real G2 target.
   Core stun transition is fully pinned (tests/aegis.test.js L116-138),
   so this is a render + audio change only.
4. BULWARK: doc 2.4 says "bulwark armor illuminates on damage and
   exposes a weak point when broken" - but NO armor/weakpoint damage
   mechanic exists (enemies.js bw: {tele: 0} is a heavy-bolt telegraph
   state only). Inventing a damage system is not a presentation slice:
   DEFERRED to the backlog (recorded here + iterations close entry).
   I137 gives the bulwark nothing new (its bolt telegraph already exists).
5. BOSS weakOpen: already indicated (bossCoreMat emissive 1.0 "open" +
   tele ramp, main.js L2514-2516). No change.
6. No per-hit flash on regular enemies (boss-only b.hitFlash); a hit
   flash is damage-feedback, not a state indicator - out of scope here.
7. SFX: cues added via the SFX_CUES frozen list + play() switch +
   MIN_GAPS rate-limit (src/render/audio.js L21-24, L128-143).

## P1 - carrier shield-down indicator (core event + render + audio)
- core/combat.js: the per-frame ev gains shieldDown: 0 (additive).
- core/asteroidField.js damage(): in the carrier-shield absorption
  branch, after sh.hp -= d, if the shield CROSSES to <= 0 this hit,
  ev.shieldDown = (ev.shieldDown || 0) + 1. The || 0 guard keeps
  partial ev objects (test harnesses) safe. No sim value changes -
  bit-identical when no shield crosses.
- render/main.js carrier branch: offline (sh.hp <= 0) the bubble node
  stays visible on a NEW carrierBubbleDownMat - yellow/white, HARD
  flicker (stepped, not a smooth pulse) + a scale wobble (geometry
  animation per 2.3, not color alone). One-shot "shieldDown" cue fired
  on the up -> down transition (tracked per item id, see P3).
- audio: "shieldDown" = sawtooth 700 -> 90 Hz, 0.35 s @ 0.16 +
  noiseBurst(0.2, 0.10, 900). MIN_GAPS 300 ms.

## P2 - aegis stun indicator (render + audio)
- render/main.js aegis branch: split the current merged condition:
  stun = a48.st === 1 (NEW aegisStunMat - yellow/white hard flicker on
  the shield arc); neg = a48.negFlash > 0 (existing tele material);
  base otherwise. Stun wins over neg when both (a stunned aegis cannot
  be negating mid-frame, but the ordering keeps it deterministic).
- One-shot "aegisStun" cue on the transition into st1 (P3 tracker).
- audio: "aegisStun" = triangle 520 -> 210, 0.30 s @ 0.14 + triangle
  390 -> 160, 0.35 s @ 0.10 at +0.12 s. MIN_GAPS 400 ms.

## P3 - transition tracking (render-only, main.js)
- vulnPrev = new Map() keyed by enemy item id -> { shUp: boolean,
  aeSt: number }. Updated once per visible enemy per frame inside the
  existing enemy render pass (after the variant blocks). Cleared when
  menu.screen !== "play" (the standard render-only state reset pattern).
  0 draw calls, 0 core sim.

## Tests (new tests/vulnerable.test.js, LF)
1. Carrier shield-down crossing: carrier + drone inside shield.radius;
   hit the drone below shield hp -> ev.shieldDown stays 0; a hit that
   crosses the shield to <= 0 -> exactly 1; further hits -> still 1
   (no re-counting while offline).
2. Additive contract: a combat.step with no carrier present returns
   ev.shieldDown === 0 (the field never fabricates the cue).

## NOT in scope (recorded)
- Bulwark armor/weakpoint mechanic (doc 2.4) - needs a damage-system
  decision; backlog.
- Generic enemy per-hit flash (boss-only today) - damage-feedback,
  separate slice.
- Any new GLB / asset change. Code-only; dist growth small.

## Bar
scope FROZEN doc; npm test green; build ok; headless SMOKE (fresh ports
4403/9403); dist re-baseline WITH MEASUREMENT (pre 11,002,790 B / 121;
ceiling 15,000,000 B stays); commit main; gh-pages deploy; LIVEVERIFY;
close entry in production/iterations.md; cleanup; continue to I138
autonomously (I138 = zone campaign modifiers + sense-of-arrival, G3).
