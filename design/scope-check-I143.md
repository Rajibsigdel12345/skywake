# I143 scope-check - carrier v5 remaster: armored command escort to dart tier (FROZEN)

Status: FROZEN - asset iteration (G5 continuation). No core-sim change, no main.js code change.
Source: I141 scope-check erratum (carrier v4 = 6,044 t, I123 remaster, "out of scope for I141")
+ I142 close (aegis v3 / sentry v4 shipped) + checkpoint next-candidate decision:
carrier v4 (6,044 t) is now the weakest non-boss enemy GLB in the fleet after I142
(FLEET6 43,602 t + aegis 7,192 + sentry 7,054 all >= 6,668 t).

## 0. Target set (measured from tests/assetDecode.test.js at I142)

| asset | file | version | tris (I142) | bytes | byte cap (current) |
|---|---|---|---|---|---|
| carrier | carrier.glb | v4 | 6,044 (1 prim VR_Carrier) | 131,100 | 140,000 (L188) |

Single-asset landing (L1): carrier v5 only.

## 1. Goal
Remaster the armored command escort to the dart tier: +20-25% triangle density toward
~7,400 t, richer greeble, stronger silhouette readability at gameplay distance (Star
Control 2 rule: one clean silhouette per role). ZERO main.js code changes: the single
flat node VR_Carrier is preserved, single-prim, material routing preserved (carrierMat
fallback), detail added INSIDE the existing footprint envelope so the +/-2% span pins
(xspan 1.701 / zspan 1.330) stay valid without re-pinning. Re-pin a span pin WITH
MEASUREMENT only if a span shifts >2%.

## 2. Tri target band (frozen; measured at export, re-pinned WITH MEASUREMENT)
- carrier v5: total (6,800-8,200) target ~7,400 [single node VR_Carrier, 1 prim]

Part budgets (guidance; final measured at export):
  hull loft 11 st x n18 ~756 / nose ~40 / front shield ring (20 seg + boss + glow) ~1,200 /
  side armor x2 (subdivided slab cuts=8 + ribs + beak + plates) ~2,280 /
  4 spires (cyl + ico-sub3 tip + cross base) ~1,520 / 6 engines (cowl + nozzle + disc) ~948 /
  bridge (tower + window + mast + crossbar + pods) ~120 / plating greeble ~300

## 3. Byte cap - stays 140,000 (est v5 ~115-130 KB at ~16 B/tri; verify at export;
re-pin ONLY WITH MEASUREMENT if the measured encoded size > 140,000).
Rule: if measured > 140,000, cap := max(140,000, measured + 15%) rounded to 500, WITH MEASUREMENT.
Projected dist delta ~0 (net swap, could be +/-10 KB); ceiling 15,000,000 B UNCHANGED
(headroom at I142 close = 3,953,552 B).

## 4. Node/material routing contract (verified main.js setEnemyGLB)
- carrier: every node -> carrierMat fallback (0x3a4a52 hull). NO load-bearing node names.
- Keep exactly 1 node: VR_Carrier, 1 prim.
- Runtime normalizes to unit bounding sphere + centers -> native size irrelevant; only
  PROPORTIONS + ORIENTATION matter. glb +X = nose, +Y = up, +Z = lateral.
- Build space: +X fwd / +Y lat / +Z up; export_yup=True; no node rotations; origin-centered.
- Envelope to preserve (span pins): build X in [-0.855, +0.845], build Y +/-0.665
  (zspan lateral, unpinned height may grow slightly for spires/mast).
- The runtime shield BUBBLE (vrCarrierBubble) is a pool-group child, NOT in the GLB -
  the in-GLB front shield RING + 4 spires are the static shield-emitter identity.

## 5. Identity brief (preserved from I123 build header + config "tanky convoy escort")
carrier "armored command escort" (leads the convoy; shield bubble wraps it at runtime):
  central command-hull loft + NOSE TIP + NOSE WINDOW STRIP + FRONT SHIELD-EMITTER RING
  (20 alternating segments, plane perpendicular to +X) + HEAVY SIDE ARMOR (two slabs
  with inner step, outer plate, warning stripe, deck strips) + 4 TOP SHIELD-EMITTER
  SPIRES with glowing tips + 6 REAR ENGINES (3 per side, glowing nozzles) + BRIDGE
  TOWER + COMMAND WINDOW + plating greeble (deck panels, keel, panel lines, dorsal fin,
  tail fins, antenna).
NEW in v5 (detail INSIDE the envelope):
  - side armor slabs SUBDIVIDED (fresh-bmesh subdbox, cuts=8) for beveled plate reading
  + bulkhead ribs (4 per side) + front beak + plate division lines;
  - front shield ring: per-segment EMITTER BOSS (short cylinder) + inner GLOW RING
    (alternating brightness, same 0.88/0.62 split as v4);
  - spire tips: ico sub2 -> sub3 (denser glow orb) + cross-arm spade base;
  - engines: intake COWL ring + exhaust disc greeble per engine;
  - bridge: MAST + antenna crossbar + 2 side sensor pods;
  - hull: 9 st n14 -> 11 st n18 loft (smotherer armor plating read, still flatShading),
    + keel ribs + 2 more deck plate rows.

## 6. COLOR_0 bake (POINT-domain, I122/I141 pattern)
Grayscale value gradient: top/edges ~0.55-0.62, recesses ~0.36-0.44, glow lens/core
0.80-0.95 (ring segments 0.88/0.62 alternating, spire tips 0.95, engine discs 0.95,
nose window + bridge window 0.92, warning stripe 0.93). Face-loop COLOR layer ->
promoted to point-domain "ColorP" (BYTE_COLOR) pre-export; corner Color attr removed
at export (I122 build-script pattern).

## 7. Pipeline (I141/I142 proven pattern, single-asset L1)
1. Store re-verify (user requirement): quick web recon for CC0 heavy-escort/barge ships;
   document in .evidence/I143/store-notes.md (expect REJECT - cite the I123 carrier
   verdict: PBR maps incompatible with COLOR_0 point-domain contract, multi-material,
   arbitrary node naming, silhouette breaks under unit-sphere normalization).
2. Reference pass (Google Flow, user-logged-in, free): 2 silhouette reference images for
   the armored-escort archetype BEFORE building; ONE new tab in the user's playwright
   browser, close after; never touch the user's own tabs (tab 1 ChatGPT, tab 2 DeepSeek).
   Save to .evidence/I143/refs/.
3. Backup: .evidence/I143/orig/carrier.glb (before swap).
4. Build in headless Blender 5.2.3: D:/Blender/blender.exe -b -P build_carrier143.py,
   isolated collection "Skywake_I143", rebuild-own-objects-only cleanup by node name.
   NEVER drive the shared live Blender MCP (another agent's session).
5. 4-view silhouette renders (front/rear/right/top PNG) -> view_image eyeball gate.
6. Encode via I609 pattern (clone .evidence/I142/encode142_*.cjs): INDICES mode for
   index views / byteStride on ALL views, logical main bufferView fields, double-encode
   determinism + losslessness decode check, EXT_meshopt_compression on every view.
7. Probe (probe143enc.cjs: bytes/sha16/nodeNames/per-prim tris/spans/COLOR_0) -> swap.
8. Re-pin tests/assetDecode.test.js WITH MEASUREMENT (block title I123->I143, tris
   6,044->measured EXACT, cap per section 3, spans only if shifted >2%).
9. npm test (642 green at I142) -> npm run build -> dist measure (expect ~11,03x,xxx B /
   122 files, ceiling 15,000,000 UNCHANGED).
10. SMOKE143 (21-gate template, clone .evidence/I142/smoke142.cjs): carrier spawn via
    window.__vr.spawn("carrier") -> nodeProbe("VR_Carrier") exact 1 node + no leftovers +
    shield bubble present (vrCarrierBubble vis); all I142 gates unchanged.
11. Close cycle: commit "I143-L1: carrier v5 remaster (dart tier, <tris> t)" -> push main
    -> gh-pages worktree + robocopy -> .git pointer restore -> commit "deploy I143-L1" ->
    push gh-pages -> LIVEVERIFY143 (carrier.glb served sha16 == local dist) ->
    iterations.md close section (CRLF, final bullet "I143-L1 CLOSED.", lone-LF 0) ->
    close commit + push -> worktree remove, ports free, no stray chrome/node/servers.

## 8. Invariants
- Endless/NG+ bit-identity: render/asset layer only; no core-sim change; causal/playframe
  pins untouched.
- Node name contract + material routing: bit-identical (no main.js change).
- Span pins preserved unless a span shifts >2% (then re-pin WITH MEASUREMENT).
- dist ceiling 15,000,000 B unchanged; headroom at I142 close = 3,953,552 B.

## 9. Exit criterion
carrier v5 landed: encoded GLB in assets/, tests re-pinned WITH MEASUREMENT, npm test
green, build clean, SMOKE143 PASS, deployed + LIVEVERIFY143 PASS on gh-pages, logged.
Fleet re-rank: next weakest non-boss GLB after I143 is gunship v3 (4,912 t) - candidate
for I144+ (separate scope-check when it comes up).
