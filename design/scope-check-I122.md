I122 SCOPE CHECK (FROZEN) - Early-fleet remaster round 1: Flyer v5 + Seeker v5
==============================================================================

ADJUDICATION (the planned I122 "power-up slot stacking" is already shipped)
  The checkpoint backlog item "I122 = power-up slot stacking rule (max 2 active,
  newest wins same slot; overdrive+slowmo currently coexist)" was written before
  I115 landed. I115 implemented exactly that rule: CONFIG.powerup.maxActiveSlots
  = 2 + per-type slots (rapid/spread=weapon, overdrive/slowmo=tempo,
  magnet=utility, shield/bomb=null) + FIFO slotQueue in PowerUpField (same-slot
  newest wins, cap-2 eviction, natural expiry splice). Re-verified WITH
  MEASUREMENT at I122 start: grep of ALL timeLeft writes shows only apply()
  (slot-aware) and the step() decay (slot-aware splice) - no bypass path;
  SMOKE115 already verified the in-game behavior (rapid->spread same slot,
  slowmo evicts oldest); tests/powerups.test.js pins the slot model (+4 slot
  tests). CONCLUSION: no slot work remains; I122 is re-scoped to the standing
  user art ask below.

GOAL
  Remaster the two weakest early-roster (S1) enemy ships, still at legacy
  detail, to fleet tier. Standing user ask: "the new enemies type don't look
  like good assets, you can model other spaceships... use the polygons and gpu
  resource as much as needed... first try the asset store, slight modify as
  per need."
  - flyer  v4 (I91): 2,088 t / 2 nodes (VR_Flyer_Body 1,764 + VR_Flyer_Dome
    324) / 49 KB - smallest combat model in the game; reads as a smooth wedge.
  - seeker v4 (I90): 2,720 t / 3 nodes (VR_Seeker_Hull 1,188 + VR_Seeker_Wing
    864 + VR_Seeker_Engine 668) / 67 KB.
  Fleet tier for reference: sweeper v2 8,734 t, gunship v2 8,980 t, beacon v2
  9,408 t, wasp v2 8,526 t (I105-I108). These are SMALL dart-tier ships that
  spawn in packs (seeker pool 12, flyer pool 10), so v5 targets the
  dart-tier band 4,500-6,500 t (more than double current, well below the
  heavy tier): enough silhouette + greeble read at S1 engagement distance.

TARGETS
  flyer  v5: 4,500-5,500 t total, nodes VR_Flyer_Body + VR_Flyer_Dome
             (names preserved -> zero src change; setEnemyGLB maps the whole
             kind to flyerMat; unit-sphere normalization makes GLB scale moot).
             Forward +X (body xspan pin kept, span re-measured for v5).
  seeker v5: 5,000-6,500 t total, nodes VR_Seeker_Hull + VR_Seeker_Wing +
             VR_Seeker_Engine (names preserved). +X-forward contract kept
             (xspan pin re-measured for v5).
  Both: COLOR_0 grayscale fills (point-domain) so the white-based runtime
  materials read two-tone; flat identity nodes (no nested groups); origin
  centered; no UVs needed (vertex colors only), no textures, no PBR maps.

PIPELINE (I105/I106/I107 precedent)
  1. Store-first recon (user directive): Blender MCP search_assets (sketchfab
     + polyhaven/poly-pizza) for fitting CC0/CC-BY dart/interceptor ships;
     document verdict in .evidence/I122/store-notes.md. Prior rounds (I105
     CGTrader/Quaternius/Sketchfab, I106 vinish.dev, I107 OGA/Quaternius) all
     found store ships lacking the flat-node COLOR_0 contract + wrong
     silhouette after unit-sphere normalization; expect the same, but SEARCH
     FIRST and modify a store model only if it clearly fits.
  2. Build in Blender 5.2.3 in the ISOLATED collection Skywake_I122 (shared-MCP
     rule: never touch other collections/objects - other agents work in the
     same Blender; own-view screenshots only).
  3. Export raw GLB -> .evidence/I122/<name>_v5_raw.glb.
  4. I609 encode (encode609g.cjs pattern, INDICES mode, byteStride on all
     views) -> double-encode determinism check -> assets/flyer.glb +
     assets/seeker.glb (v4 backups -> .evidence/I122/orig/).
  5. tests/assetDecode.test.js re-pin WITH MEASUREMENT (per-prim tris EXACT,
     node names unchanged, spans re-measured, COLOR_0 still true, byte caps:
     flyer 105,000 -> measured+, seeker 110,000 -> measured+).
  6. 0 src changes (node names + material mapping + pools untouched).

GATES
  - npm test green (558 baseline + re-pins).
  - npm run build; DIST RE-BASELINE WITH MEASUREMENT from 10,700,562 B / 116
    (I121 close); projected +250-320 KB (two dart-tier GLB swaps); ceiling
    15,000,000 B UNCHANGED (headroom ~4.3 MB).
  - SMOKE122 two-arm (headless CDP, FRESH ports 4232/9232, 1280x720, 14 s
    god-mode window): base arm (v4 swapped in) vs post arm (v5 in dist):
    GLB_SERVED exact hash+size per arm, enemy probes ok, ft < 25 ms, noNaN,
    console 0-0.
  - .evidence/I122/entry.md + liveVerify122.cjs (the 2 touched dist files:
    assets/flyer.glb + assets/seeker.glb - binary; liveVerify compares
    served sha16 to local) after gh-pages push; I122 CLOSED on PASS.
  - Commit/push/deploy/close full loop; fresh worktree E:\_vr_ghpages_wt
    (remove + prune after); no lingering chrome/server processes.

OUT OF SCOPE
  - splitter/carrier remaster (I123 candidate), drone/stinger/artillery
    (I124+), ship v4, boss remaster, any src code, WebGPU arm (does not exist
    in Skywake), balance levers.
