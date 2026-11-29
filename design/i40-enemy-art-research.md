# I40 ? Enemy Roster Expansion: Art-Direction + Role Research

## Method
YouTube MCP was down at the start of this pass (transport closed on
youtube_search / youtube_doctor; retried x3). Art direction was researched
via the web instead (labeled sources below); the YouTube pass is queued to
retry when the server recovers (per standing preference: research before
inventing).

## Extracted principles (only what we use)

1. Role-first design (captains.space, "Playable Spaceship Design Guide",
   2026-05): "Define the ship's role in one sentence before you sketch a
   nose cone." Map player fantasy to mechanical identity. -> Every new type
   below gets a one-line job statement and the FSM implements exactly that
   sentence.
2. Silhouette legibility (FrameSprite guide "enemy-roster-silhouette-role-
   readability", 2026-10; book.leveldesignbook.com "Enemy design"): unique
   silhouette per role; review the whole roster as black silhouettes at
   gameplay scale; allocate non-conflicting shape cues. -> The two new
   types must not collide with the 7 existing silhouettes:
   - flat dart (drone), thin flat stinger, broad delta (seeker), wide flat
     wing (flyer), fat ellipsoid (splitter), long barge (artillery), blocky
     escort (carrier).
   - PHANTOM gets the narrow twin-pod dart with a long nose (VR_Hull/VR_Nose/
     VR_PodL/VR_PodR - 8,230 t remaster): the only type with twin side pods.
   - BULWARK gets the plated slab + spine + core (VR_Shield/VR_Spine/
     VR_Core - 7,408 t remaster): the only broad, tall, armored slab.
3. Telegraphing (IndieDB "Designing enemies on a budget", Rick Henderson):
   "one of the most important aspects of enemy design is telegraphing" -
   show the player an enemy is about to act. -> Cloaked phantom shimmers at
   low opacity (never fully invisible); decloak fires an emissive flash;
   bulwark bolt telegraph = 0.4 s emissive pulse (flyer/artillery idiom).
4. Purpose-driven shape + asymmetry (IndieDB XO "Enemy Ship Design",
   Jumpdrive Studios): "let the ship's purpose dictate the design"; the
   harvester's distinctive 'H' reads at range. -> Both remaster GLBs were
   built purpose-first in E:\Game (phantom = strike pods + nose; bulwark =
   shield plates + spine); no new Blender modeling needed, only the
   in-game behavior must match the shape's promise.
5. Color conveys status (gamedeveloper.com "2D Space Shooter Design
   Lessons" + zesix.com 2017): hostile relationship must always be
   readable, even with effects. -> Each type keeps a distinct base material
   color (existing idiom); cloak state uses opacity, not a new color.

## Fleet reference check
The carried 34-GLB fleet (E:\Game I593-I636 remasters) is the highest-tier
Blender art we own: 2,080-8,230 t/ship, VR_* named nodes, meshopt-encoded,
ALREADY SHIPPED in dist/ (build copies assets/ wholesale). Wiring in two of
them costs ZERO dist bytes - the cheapest possible roster growth, and it
directly answers "model other spaceships / make them more realistic" by
using the most realistic spaceships we have.

## Decision (feeds the frozen spec)
- PHANTOM (cloak/ambush) - the documented E69 role gap (cloak) - fills the
  "faceless enemy" beat: invisible pressure, one fair strike, gone.
- BULWARK (enforcer) - the E69 role gap (enforcer/heavy tank): a slow
  armored wall that simply does not die fast; forces focus fire or a big
  detour.
- Gunship/hauler/sentry/hunter/wasp/sweeper/beacon remain deferred (their
  roles overlap artillery/carrier/splitter; revisit after the level-design
  queue).
