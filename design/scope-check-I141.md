# I141 scope-check — G5 enemy silhouette pass: remaster the 6 weakest non-boss enemy GLBs (FROZEN)

Status: FROZEN — asset iteration (G5). No core-sim change, no main.js code change.
Source: user direction "the enemy models can be improved / model other spaceships" +
I79/I84/I85/I86/I122/I123 remaster lineage. This iteration remasters the six weakest
non-boss enemy GLBs (by tri count, I140 state) to the ~6.5-8k "dart tier" with richer
greeble and stronger silhouettes.

## 0. Target set + ranking erratum (measured from tests/assetDecode.test.js at I140)

| asset | file | version | tris (I140) | bytes | byte cap (current) |
|---|---|---|---|---|---|
| flyer | flyer.glb | v5 | 4,900 (Body 4,216 + Dome 684) | 84,604 | 95,000 (L184) |
| stinger | stinger.glb | v3 | 5,012 (Hull 3,194 + Tail 880 + Core 938) | 80,564 | 90,000 (L189) |
| drone | drone.glb | v3 | 5,572 (1 prim VR_Drone) | 87,360 | 90,000 (L190) |
| artillery | artillery.glb | v3 | 5,624 (1 prim VR_Artillery) | 85,928 | 120,000 (L187) |
| seeker | seeker.glb | v5 | 5,708 (Hull 2,568 + Wing 1,440 + Engine 1,700) | 81,516 | 90,000 (L183) |
| hunter | enemy_hunter.glb | v3 | 6,272 (Core 1,060 + Fin 1,884 + Hull 3,328) | 104,884 | 130,000 (L194) |

Erratum (measured WITH MEASUREMENT at I141 recon): aegis v2 = 5,306 t (I68-era geometry)
and carrier v4 = 6,044 t (I123 remaster) rank numerically inside/adjacent to this set.
DECISION: keep the frozen 6 as scoped (continuity with the I141 recon + identity briefs);
aegis v2 (oldest geometry of the fleet, I68) is the #1 candidate for the next remaster
round (I142+). Carrier v4 is fresh (I123) and out of scope.

Warden (boss.glb, 12,564 t) is EXCLUDED (boss tier, separate program).

## 1. Goal
Remaster all 6 assets: +25-40% triangle density toward the dart tier, richer greeble,
better silhouette readability at gameplay distance (Star Control 2 rule: one clean
silhouette per role). ZERO main.js code changes: node names/counts preserved, material
routing preserved, detail added INSIDE the existing footprint envelope so the ±2% span
pins stay valid without re-pinning. Re-pin a span pin WITH MEASUREMENT only if a span
shifts >2%.

## 2. Tri target bands (frozen; measured at export, re-pinned WITH MEASUREMENT)

- flyer v6: total (6,200-7,400) target ~6,800 [Body 5,300-6,300 + Dome 600-1,000]
- stinger v4: total (6,100-7,300) target ~6,700 [Hull 4,200-5,200 / Tail 1,000-1,500 / Core 900-1,300]
- drone v4: total (6,500-7,900) target ~7,200
- artillery v4: total (6,500-7,900) target ~7,200
- seeker v6: total (6,400-7,800) target ~7,200 [Hull 3,400-4,300 / Wing 1,600-2,100 / Engine 1,700-2,200]
- hunter v4: total (7,000-8,500) target ~7,800 [Hull 4,300-5,300 / Fin 2,000-2,700 / Core 1,000-1,400]

## 3. Byte caps — re-pin PRE-REGISTERED WITH MEASUREMENT (~16 B/tri observed)

- flyer.glb: 95,000 -> 120,000 (est v6 ~108k)
- stinger.glb: 90,000 -> 118,000 (est v4 ~107k)
- drone.glb: 90,000 -> 125,000 (est v4 ~115k)
- artillery.glb: stays 120,000 (est v4 ~115k; verify at export)
- seeker.glb: 90,000 -> 125,000 (est v6 ~115k)
- enemy_hunter.glb: 130,000 -> 140,000 (est v4 ~125k)

Rule: at each landing, cap := max(estimated band top + 15%, measured + 15%), rounded to
500. Projected dist delta ~+160 KB -> ~11.17 MB; ceiling 15,000,000 B UNCHANGED.

## 4. Node/material routing contract (verified main.js setEnemyGLB L1093-1139)

- stinger: node name containing "Core" -> stingerCoreMat (cyan 0x37d5ff); else stingerBodyMat
  (emissive 22344d). "Core" substring LOAD-BEARING -> keep VR_Stinger_Core.
- hunter: "Core" -> hunterCoreMat (0xff4a2a); else hunterMat. "Core" substring LOAD-BEARING
  -> keep VR_Hunter_Core.
- drone/seeker/flyer/artillery: all nodes -> single fallback mat; node names free but KEEP
  the existing node sets (minimal diff).
- Runtime normalizes to unit bounding sphere + centers -> native size irrelevant; only
  PROPORTIONS + ORIENTATION matter. glb +X = nose, +Y = up, +Z = lateral.
- Build space: +X fwd / +Y lat / +Z up; export_yup=True; no node rotations; origin-centered.

## 5. Per-asset identity briefs (preserved verbatim from I79 README + I84/I85/I86 scopes)

- flyer "strafe fighter": low flat WIDE fuselage on keel, broad straight shoulder wings
  (near-flat), wingtip fins, forward sensor dome, twin side strakes, 2 short nozzles.
  NEW in v6: wing panel-line greeble, keel rib detail, nozzle cowling, canopy frame ring.
- stinger "weave dart": slim needle + very long stinger probe + compact swept cruciform
  wings + TWIN swept vertical tails. NEW in v4: probe segment rings, tail spar greeble,
  wing root fairings, core housing vents.
- drone "base grunt" (most common enemy): compact angular flattened fuselage + WIDE flat
  swept wings + single dorsal fin + short nose probe + canopy lens + rear engine block +
  dense greeble. NEW in v4: engine block intake louvers, wing leading-edge greeble,
  fuselage panel lines, dorsal fin tip antenna.
- artillery "long gun barge": LONG heavy gun barrel from raised nose mount over wide flat
  sponson barge + tall stern fin. (amber telegraph = material identity swap at runtime,
  NOT node name.) NEW in v4: barrel trunnion + recoil slide greeble, sponson bulkhead
  ribs, nose mount armor plating, stern fin bracing.
- seeker "interceptor dart": needle fuselage tapered, pointed ram nose, canopy blister,
  ONE pair long swept delta wings with LE cannon pods, TWIN rear nacelles (nozzle rims +
  heat glow), slight dihedral. NEW in v6: nacelle turbine ring greeble, LE pod cowlings,
  fuselage spine ribs, ram nose shock ring.
- hunter "recon stalker": sleek predatory dart, forward glowing sensor EYE (core), TALL
  dorsal fin + ventral fin, side ram blades, twin rear vents, panel-line greeble.
  NEW in v4: blade edge bevels, vent grille slats, dorsal fin ribbing, hull armor seams.

## 6. COLOR_0 bake (all 6, POINT-domain USHORT/VEC4, I122 pattern)
Grayscale value gradient: top/edges ~0.55-0.62, recesses ~0.36-0.44, glow lens/core
0.80-0.88. Built via face-loop Color layer -> promoted to point-domain "ColorP"
(BYTE_COLOR) pre-export; corner Color attr removed at export (I122 build-script pattern).

## 7. Landings (3 landings, 2 assets each — I122 proven pattern)

- L1: flyer v6 + seeker v6 (the I122 pair; build scripts exist: .evidence/I122/build_flyer122.py + build_seeker122.py)
- L2: stinger v4 + drone v4 (I84/I85 builds as base)
- L3: artillery v4 + hunter v4 (I86/I79 builds as base)

Within each landing: weakest first, then its pair.

## 8. Pipeline per landing
1. Store re-verify (user requirement): quick web recon for dart-tier CC0 fighters before
   each landing; document in .evidence/I141/store-notes.md (expect REJECT — cite the
   I105-I123 store verdicts: PBR maps incompatible with COLOR_0 point-domain contract,
   no flat identity nodes, silhouette breaks under unit-sphere normalization).
2. Reference pass (Google Flow, user-logged-in, free): 1-3 silhouette reference images per
   archetype BEFORE building; ONE new tab in the user's playwright browser, close after;
   never touch the user's own tabs (tab 1 ChatGPT, tab 2 DeepSeek). Save to
   .evidence/I141/refs/. DeepSeek tab 2 available for direction verification (4-view
   renders + refs) if a silhouette reads wrong.
3. Backups: .evidence/I141/orig/ (6 current GLBs, before first swap).
4. Build in headless Blender 5.2.3: D:/Blender/blender.exe -b -P build_<asset>141.py,
   isolated collection "Skywake_I141", rebuild-own-objects-only cleanup by node name.
   NEVER drive the shared live Blender MCP (another agent's session).
5. 4-view silhouette renders (front/rear/right/top PNG, render_<asset>141.py) ->
   view_image eyeball gate.
6. Encode via I609 pattern (clone .evidence/I122/encode122_<asset>.cjs): INDICES mode for
   index views / ATTRIBUTES w/ byteStride on ALL views, logical main bufferView fields,
   double-encode determinism check + losslessness decode check, EXT_meshopt_compression
   on every view.
7. Measure probe (<asset>141_measure.cjs) -> swap into assets/.
8. Re-pin tests/assetDecode.test.js WITH MEASUREMENT (per-prim EXACT tris, cap per §3,
   spans only if shifted >2%).
9. npm test (642 green at I140; +delta from re-pins) -> npm run build -> dist measure.
10. SMOKE141Lx (I84-style single-arm nodeProbe smoke, §9).
11. Close cycle (push + gh-pages deploy + LIVEVERIFY141Lx + iterations.md + cleanup).

## 9. Smoke gates (SMOKE141Lx, I84-style single-arm — GLB bytes pinned by unit tests anyway)
Headless Chrome, ?debug=1, 1280x720 + mobile 844x390:
- S1 per landing asset: window.__vr.spawn(type) -> reposition to p.z+32 via __vr.pos ->
  80 renderFrames -> chase screenshot; nodeProbe(prefix) {vis,tot,emissive} exact node
  set + material routing (stinger core 37d5ff / body 22344d; hunter core ff4a2a);
  setView('cockpit') -> 10 frames -> cockpit screenshot.
- S2: fieldTypes alive; ship pos finite (no NaN); GLB_SERVED sha256-16 == encoded
  sha256-16 for the 2 swapped files.
- S3: G4 cursor none + PWA manifest (Skywake/standalone/landscape, start_url+scope "../",
  512+192 icons) + sw.js; C1 desktop console 0-0; C-mobile boot 0-0.
- 4-view render eyeball: silhouette must read the role at a glance (I79 rule).

## 10. Close (per landing, proven I140 sequence)
commit "I141-Lx: <assets> remaster (G5)" -> push main -> gh-pages worktree + robocopy /MIR
-> .git pointer restore -> commit "deploy I141-Lx" -> push gh-pages -> record sha ->
LIVEVERIFY141Lx (changed shipped files only) -> iterations.md close section (CRLF, final
bullet "I141-Lx CLOSED.", loneLf stays 1) -> close commit + push -> worktree remove,
ports free, no stray chrome/node.

## 11. Invariants
- Endless/NG+ bit-identity: render/asset layer only; no core-sim change; causal/playframe
  pins untouched.
- Node name contract + material routing: bit-identical (no main.js change).
- Footprint pins: preserved unless a span shifts >2% (then re-pin WITH MEASUREMENT).
- dist ceiling 15,000,000 B unchanged; headroom at I140 = 3,991,476 B.

## 12. Exit criteria
All 3 landings closed (pushed + deployed + liveverified + logged). Fleet tris re-measured
with a final entry. npm test green + build clean + SMOKE141L1/L2/L3 PASS + LIVEVERIFY
PASS on gh-pages per landing.
