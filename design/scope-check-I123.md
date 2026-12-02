I123 SCOPE CHECK (FROZEN) - Mid-fleet remaster: Splitter v4 + Carrier v4
==============================================================================

ADJUDICATION (the I122 "OUT OF SCOPE" item lands here)
  I122 OUT OF SCOPE explicitly listed "splitter/carrier remaster (I123
  candidate)." That is this iteration. Both are still at legacy I24/I28
  detail - splitter 2,526 t / 1 node / 59,572 B, carrier 2,784 t / 1 node /
  65,492 B - among the LEAST-detailed BIG targets in the game. The standing
  user art ask applies: "the new enemies type don't look like good assets, you
  can model other spaceships... use the polygons and gpu resource as much as
  needed... first try the asset store, slight modify as per need."

GOAL
  Remaster the two BIGGEST non-boss enemy targets to fleet heavy-tier detail.
  - splitter v3 (I24/I87): "a big slow target that releases 2 fast one-shot
    children on death (Asteroids L->M lineage)" - reads as a big armored barge
    that splits.
  - carrier v3 (I28/I88): "the Shield Carrier - tanky convoy escort, hp 10,
    biggest non-boss target, has a shield that redirects damage onto
    shield.hp."
  HEAVY-tier (big) targets: v4 targets the heavy band ~6,000-7,500 t (above
  dart-tier 4,900-5,708 flyer/seeker v5, far below the ship 33,940 t): enough
  silhouette + greeble to read as a real big ship at S3/S4 engagement distance.

TARGETS
  splitter v4: ~5,500-7,000 t total, SINGLE node VR_Splitter + 1 prim
               (contract unchanged). Preserved footprint: forward xspan ~1.91,
               pod-to-pod zspan ~1.33 (aspect 1.44). +X-forward, origin-
               centered. COLOR_0 grayscale (point-domain byte color). No
               UVs/textures/PBR.
  carrier v4:  ~6,000-7,500 t total, SINGLE node VR_Carrier + 1 prim.
               Preserved footprint: forward xspan ~1.59, side-armor zspan
               ~1.29 (aspect 1.23). Same contracts.
  Design intent:
    splitter = armored barge, two bulky lateral pods joined by a thin reactor
               spine + a glowing split seam (reads "splits into 2").
    carrier  = armored command escort, heavy side-armor panels + top shield-
               emitter spires + front shield ring (reads "projects a shield").

PIPELINE (I105/I106/I122 precedent)
  1. Store-first recon (user directive): web + Blender MCP search_assets for
     CC0/CC-BY BIG barge/carrier/heavy-freighter ships; document verdict in
     .evidence/I123/store-notes.md. Expect from-scratch (I105-I122 precedent:
     store ships lack the single-node COLOR_0 point-domain contract + wrong
     silhouette after unit-sphere normalization).
  2. Build in Blender 5.2.3 HEADLESS (--factory-startup: zero shared-MCP risk;
     isolated collection Skywake_I123): build_splitter123.py +
     build_carrier123.py, one bmesh per ship -> one node + one prim.
  3. Export raw GLB -> .evidence/I123/<name>_v4_raw.glb.
  4. I609 encode (encode609g.cjs pattern, INDICES mode, byteStride on all
     views, double-encode determinism + losslessness check).
  5. Re-pin tests/assetDecode.test.js WITH MEASUREMENT (per-prim tris EXACT,
     nodeNames/prims.length unchanged, spans re-measured, COLOR_0 true; byte
     caps 120,000 -> re-pin only if measured exceeds).
  6. 0 src changes (node names + assetLoader mapping + pools untouched).

GATES
  - npm test green (558 baseline + re-pins; abnormally low pass = import abort).
  - npm run build; DIST RE-BASELINE WITH MEASUREMENT from 10,747,706 B / 116
    (I122 close); projected +60-140 KB (two heavy GLB swaps); ceiling
    15,000,000 B UNCHANGED.
  - SMOKE123 two-arm (headless CDP, FRESH ports 4333 POST / 4443 BASE / 9333
    CDP, 1280x720, 14 s god-mode window per arm): BASE arm (v3 staged in
    .evidence/I123/smokebase123/dist) vs POST arm (v4 in dist): GLB_SERVED
    exact hash+size per arm, cross-arm sha differs on both, ft < 25 ms,
    noNaN, console 0-0.
  - .evidence/I123/entry.md + liveVerify123.cjs (4 files: src/core/config.js +
    src/main.js text + assets/splitter.glb + assets/carrier.glb binary, explicit
    v4 pins, BASE = live URL) after gh-pages push; I123 CLOSED on PASS.
  - Commit/push/deploy/close full loop; fresh worktree E:\_vr_ghpages_wt
    (remove + prune after); no lingering chrome/server processes.

OUT OF SCOPE
  - drone/stinger/artillery (I124), ship v4, boss remaster, any src gameplay
    code, balance levers, WebGPU (does not exist in Skywake), the landmark
    mothership (background vista, not a target).
