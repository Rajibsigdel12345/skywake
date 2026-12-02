# I136 - Combat Presentation (design foundation)

Status: FROZEN scope for I136 (design foundation + destruction-feedback slice). Roadmap I137+ locked.
Source: ChatGPT design consultation (chat 6b104b53), harvested 2026-12-02, + reconciliation against the current build.
Revisit this file at the START of every I136+ iteration - it is the durable reference for the combat-presentation arc.

## 0. Verdict (from consultation)
- "You are heading in the right direction. Your next challenge is NOT adding more systems - it is making the
  existing systems communicate better to the player."
- Identity to PRESERVE: forward-flight arcade rail shooter with free mouse-aim and point-to-hit. Do NOT add
  complex flight physics, vertical maneuvering, or projectile simulation. The differentiator is fast, readable,
  visually satisfying forward-flight combat. A "cinematic arcade space shooter."
- Top-3 priorities (reordered by the consultation):
  1. Enemy visual identity + threat telegraphs + combat/destruction feedback.
  2. A structured sector -> zone -> boss campaign layered over endless progression.
  3. Camera composition and perceived forward momentum.
- Final: make the game feel like a sequence of MEMORABLE COMBAT ENCOUNTERS, not an endless stream. Do not add
  archetypes yet - make the existing 12 visually + mechanically unmistakable. "A recognizable enemy with 2,000
  careful triangles beats an indistinct one with 20,000."

## 1. Reconciliation (what ALREADY exists - do not duplicate)
The consultation was written from a text description; several "build this" items are already shipped:
- Per-enemy emissive SIGNATURE colors: drone cyan, seeker orange-red, flyer green, splitter violet, artillery
  amber, carrier teal, phantom violet, bulwark slate, hunter rust-red, sentry sage, gunship/hauler umber,
  wasp green, beacon amber, sweeper cobalt, aegis ice-cyan, batter rose (main.js ~L877-929).
- Per-enemy TELEGRAPH material variants (emissiveIntensity ~2.0-2.6) for charge/dash/lunge/strike ("RM-safe cue").
- Encounter telegraph chip (I119): top-center preview of the next window type + ETA.
- Onboarding "INCOMING" toasts (I111/I113). Boss hit-flash + core weak-cycle emissive (I17/I57).
- Depth-illusion (approach streaks + whoosh), aim parity (lock cone + lead aim), pace-down (recent passes).

GENUINE GAPS vs. the consultation:
- G1 Destruction is a single generic spark for EVERY kill (no archetype-tiered debris/ring/flash).  <-- I136
- G2 No unified VULNERABLE/EXPOSED state indicator (bulwark armor-break -> weak point; carrier shield-down).
- G3 No zone-based campaign MODIFIERS (5 levels exist, but no per-zone gameplay modifier + no "sense of arrival"
  transition sequence).
- G4 No camera-effects layer (banking / damped lateral follow / accel feedback / boss reveal).
- G5 Enemy silhouettes: the later-added archetypes (wasp, beacon, sweeper, aegis, batter, gunship, hauler) are
  visually weaker than the early-4; need a silhouette pass + a real-distance readability test.

## 2. Enemy visual-language spec (FROZEN)
### 2.1 Three layers (per archetype)
1. Silhouette = archetype (wings / spikes / bulk / rings).
2. Functional detail = capability (cannons / shield emitters / engines).
3. State indicator = current behavior (charging / attacking / exposed). The MOST important layer.
### 2.2 Silhouette direction
- drone/stinger: narrow, sharp, swept wings, bright engines (fast, aggressive).
- seeker: dart/needle, hot nose + tightening lock brackets.
- flyer: light strafe wings. splitter: lumpy multi-lobe that CRACKS before splitting.
- artillery/gunship/hauler: WIDE/heavy, big visible weapon assemblies + a glowing central barrel.
- carrier/aegis: central body + energy shield ring / emitters (protects others -> prioritize).
- phantom: thin/fragmented, intermittent geometry + distortion (cloak).
- bulwark/warden: broad, dense, symmetrical armor plates + reinforced front.
- wasp/beacon/sweeper/batter: keep distinct proportions (insectoid / tower+lamp / emitter-arc / big-barrel).
### 2.3 Color semantics (consistent)
- red/orange = incoming danger / weapon charging. cyan/blue = shield / protection.
- yellow/white = vulnerable / exposed. violet = cloak / unusual tech.
- Never communicate with color alone: animate geometry + sound to reinforce.
### 2.4 Telegraph language (mostly exists; extend in I137)
- barrel glows before fire; seeker lock brackets tighten; stinger/hunter engine brightens before dash;
  splitter cracks; carrier/aegis shield emitters pulse (show radius); bulwark armor illuminates on damage and
  exposes a weak point when broken.
### 2.5 Destruction tiers (I136 - NEW, the shippable slice)
- spark (tiny/compact): drone, seeker, wasp - small hot flash + 3-4 fast short-lived shards, no ring.
- shred (standard): stinger, flyer, sentry, beacon, sweeper - medium flash + ~6 shards + small ring.
- heavy (armor): artillery, gunship, hauler, bulwark, warden - bigger flash + ~9 slower/heavier shards + ring.
- shield (carrier, aegis): cyan flash + collapsing ring + cyan shards (shield-collapse-first feel).
- cloak (phantom): violet fragmentation - more, faster, brighter shards, no ring.
- charge (batter): hot red/orange burst + ring.
- rock: tier by size L/M/S (bigger burst); golden keeps its gold tint; comet -> cool blue.
- boss: keep the dedicated kill ring (onBossDestroyed) + add a large heavy-tier burst at the core.
Budget: a per-frame shard budget (pure core) so a wave-clear never spawns > N shards; instanced pools (1 draw
call each); quality-gated (low -> fewer shards + no rings, med/high -> full).

## 3. Campaign structure spec (for I138+, NOT this iter)
Sector -> Zone -> Boss. 4 Zones x 3 sectors (maps onto the existing 5 levels / NG+ wrap):
- Z01 Debris Frontier (S1-3): denser obstacle formations. Boss: Sentinel Warden (Monolith).
- Z02 Shattered Nebula (S4-6): visibility interruptions / energy hazards. Boss: zone guardian.
- Z03 Warfront (S7-9): crossfire + coordinated formations. Boss: fleet commander.
- Z04 The Void (S10-12): elite variants + unpredictable behavior. Final boss: Mothership (Archon).
Each zone gets a gameplay MODIFIER, not just a new background. CRITICAL: visual effects must NOT obscure enemy
hitboxes or the aim point (mouse-aim dependency).
Sense-of-arrival transition sequence: sector title -> environment establishes -> formations show the zone
identity -> difficulty up -> boss warning -> bg+music transition -> boss intro + health bar -> boss defeat ->
next zone. Keep endless mode; campaign is the primary structured experience; after the campaign, unlock endless
with randomized zone combinations.

## 4. Camera-effects architecture (for I139/140, NOT this iter)
Keep the existing camera as the baseline + add a SEPARATE camera-effects layer:
- damped lateral follow (NOT 1:1) for spatial continuity.
- banking 2-5 deg on lateral movement with smooth recovery.
- accel feedback (overdrive/boost: peripheral streaks up, slight pullback, engine glow, env motion, short
  sound). Do NOT ramp FOV constantly (it distorts rather than reads as faster).
- boss reveal: scripted pullback to show scale; combat -> normal framing; phase change -> cinematic; destruction
  -> a short deliberate response.
IN-VARIANT: separate camera PRESENTATION from gameplay AIMING. Point-to-hit must use a stable gameplay
projection. If banking / FOV / offsets are added, the aim ray must be computed from the ACTUAL rendered camera
matrix, else visual aim and hit registration diverge. Test: aim a stationary target through a bank and confirm
the hit lands where the crosshair says.

## 5. Reference-game study notes (use the youtube MCP for footage, not just screenshots)
- Star Fox 64 (top priority): enemy readability at distance, per-level environmental identity, how obstacles and
  enemies ENTER the field of view, boss intros + scale, sense of travel. Study Sector Y Area 6 + Corneria.
- Panzer Dragoon Orta: large bio/mech silhouettes, attacks from varied positions, camera direction changes
  mid-encounter, boss-vs-wave distinction, scale intimidation.
- Rez Infinite: camera stability, forward-motion feel, aiming clarity, audio-reinforced hits, speed without an
  aggressive camera. Areas 1-5.
- Everspace 2 (bonus): enemy damage feedback, shield behavior, armor destruction, weapon VFX (not a camera ref).
Method: watch what happens BEFORE / DURING / AFTER an encounter.

## 6. Roadmap (consultation implement-order -> iterations)
- I136 (this): design foundation + DESTRUCTION FEEDBACK (G1).  <-- FROZEN
- I137: unified VULNERABLE/EXPOSED state indicators (G2) + complete telegraph coverage for the 6 latest archetypes.
- I138: zone campaign modifiers + sense-of-arrival transition (G3) - first zone pair.
- I139: camera-effects layer - damped lateral follow + banking (G4a) + the aim-projection invariant test.
- I140: camera - accel feedback + boss reveal (G4b).
- I141: enemy silhouette pass on the 6 weakest GLBs (headless Blender, store-first, Google Flow refs) + a
  real-distance readability test (G5).

## 7. I136 FROZEN scope (this iteration)
1. design/i136-combat-presentation.md (this doc).
2. src/core/destruction.js (pure): tierFor, TIER_SPECS, sizeMulFor, DestructionBudget + unit tests.
3. src/core/asteroidField.js: add type + radius to the destroyed event (additive, bit-identical).
4. src/main.js: render-side destruction FX (3 InstancedMesh pools: flash / shard / ring = 3 draw calls total;
   seeded deterministic shard directions; quality-gated) + spawnDestruction(...) replacing the single spark on
   the main + bomb kill loops (golden keeps gold; boss keeps its kill ring) + per-sim-step budget.beginFrame().
5. Quality gate: low -> fewer shards + no rings; med/high -> full.
Bar: scope FROZEN doc; npm test green; build ok; headless SMOKE; dist re-baseline WITH MEASUREMENT; commit main;
gh-pages deploy; LIVEVERIFY; close entry; cleanup. Code-only slice (no new GLB) -> dist growth is small.
Ceiling stays 15,000,000 B.
