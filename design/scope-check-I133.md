# I133 scope check - ENEMY REMASTER: phantom v2 + hauler v2 + bulwark v2 (FROZEN)

Date: 2026-12-02. Status: FROZEN.

## Why these three
User standing complaint: "the new enemy types don't look like good assets, you can model
other spaceships". Fleet-remaster lineage (I67-I123) covers every other fleet ship;
phantom/hauler/bulwark debuted v1 at I40/I44 and have ZERO version bumps. They are the
S3/S4 sector-debut archetypes the player actually sees.

## Roles (unchanged - behavior stays bit-identical, art-only)
- phantom (S3, firstWin 29): cloak/ambush dart. st CLOAKED -> DECKLOAK -> STRIKE (one led bolt) -> GONE.
- hauler (S3, firstWin 30): slow armored ore truck. APPROACH -> PLOD -> ARM (sponson-bay tele) ->
  UNLOAD (one UNAIMED cargo bolt straight down-corridor), maxDrops 4 then exit.
- bulwark (S4, firstWin 40): enforcer heavy tank. Armored cruise + one SLOW HEAVY led bolt per
  0.4 s telegraph.

## GLB contract (unchanged - runtime selects materials by node-name substring, src/main.js setEnemyGLB)
- phantom v2: 4 flat nodes VR_Hull / VR_Nose / VR_PodL / VR_PodR (all phantomMat; no special substrings)
- hauler v2: 5 flat nodes VR_Hull / VR_Hatch / VR_SponsonL / VR_SponsonR / VR_Stack
  (Hatch->haulerHatchMat, Sponson->haulerSponsonMat, Stack->haulerStackMat, else hull)
- bulwark v2: 3 flat nodes VR_Shield / VR_Spine / VR_Core (Core->bulwarkCoreMat, else bulwarkMat)
- Every node: single material, COLOR_0 (USHORT 5123 VEC4) vertex color, per-prim POSITION/NORMAL/COLOR_0,
  unit origin, EXT_meshopt_compressed encode (I609 pattern), ROT_X90 applied (GLB y = blender z,
  GLB z = blender y) so the ship nose faces -z in GLB space like all fleet ships.

## Reference (generated in-session, Google Flow Nano Banana 2.1, project 7e454a8c)
- .evidence/I133/refs/phantom/ (2 jpgs): angular stealth dart, twin elongated side pods, faceted
  nose cone w/ light tip, dorsal fin + rear winglets, panel insets, violet engine glows.
- .evidence/I133/refs/hauler/ (2 jpgs): broad flat truck hull, faceted dark-ore stack on rear deck,
  long dark sponson rails w/ rust plates, glowing amber octagon hatch bay front-center,
  raised forward block w/ small amber windows.
- .evidence/I133/refs/bulwark/ (2 jpgs, pending): layered slate armor slab, central spine turret,
  glowing orange core column.
Store-first recon: .evidence/I133/store-notes.md (NO drop-in; CC0 packs as shape refs only).

## Geometry targets (per-node tri bands; keep v1 per-node spans within ~15% so on-screen size is comparable)
- phantom v2 (~8.5k-9.5k t total):
  VR_Hull 5.0k-6.0k (narrow faceted spine between pods + dorsal fin + winglets;
  v1 hull span x1.68/y0.61/z0.75 -> target x1.7/y0.6/z0.8)
  VR_Nose 600-900 (faceted cone, light tip)
  VR_PodL/VR_PodR 1.3k-1.6k each (elongated pods, panel insets, glow tips; v1 1,040 each)
- hauler v2 (~8.5k-9.5k t total):
  VR_Hull 5.2k-6.2k (broad flat truck deck + raised forward block; v1 5,460)
  VR_Hatch 600-900 (glowing amber octagon bay; v1 456)
  VR_SponsonL/VR_SponsonR 700-1,000 each (long dark rails w/ plate insets; v1 622 each)
  VR_Stack 800-1,100 (faceted dark-ore mound on rear deck; v1 562)
- bulwark v2 (~8k-9k t total):
  VR_Shield 4.4k-5.2k (layered armored slab w/ beveled plates; v1 4,146, span y2.09/z2.19)
  VR_Spine 2.2k-2.8k (raised central turret/spine; v1 2,140, xspan 0.955)
  VR_Core 1.1k-1.5k (glowing column; v1 1,122)

## Build/verify plan (I122/I123 pipeline clone)
1. Blender 5.2.3 headless (D:\Blender\blender.exe -b -P ...), collection Skywake_I133,
   rebuild-only-own-objects, bmesh lofts/boxes/cyls + bevels, per-face loop color + ColorP point color.
2. render_*133.py 4-angle viewport PNGs (front/rear/right/top) per ship, visual QA.
3. encode133_*.cjs per ship: I609 meshopt (INDICES mode for index views, byteStride on ALL views,
   logical main bufferView fields) + double-encode determinism check + per-prim contract.
4. measure133_*.cjs: per-node span/tris.
5. Swap assets/ GLBs (v1 backups at .evidence/I133/orig/), re-pin tests/assetDecode.test.js
   (node sets, per-prim tris EXACT, span pins, COLOR_0) + fleet tri pins (fleet628-class total).
6. npm test green; SMOKE133 two-arm swap smoke (ports 4373/9373+; GLB_SERVED sha16 exact per ship,
   cross-arm differ, boot/ft/noNaN/console 0-0).
7. DIST RE-BASELINE WITH MEASUREMENT (B0 = 10,888,537 B / 120 files).
8. Commit + push main; deploy via gh-pages worktree (.evidence/I116/deploy116.cjs); LIVEVERIFY133.
9. Close: production/iterations.md entry (CRLF) + .evidence/I133/entry.md.

## Non-goals
- No behavior/config changes (CONFIG.enemies.* untouched).
- No new spawn gates, no new enemy types.
- No other fleet ships in this iteration.
