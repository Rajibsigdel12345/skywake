## I145 scope-check - SWEeper v3 remaster (dart tier)

FROZEN. Single landing. Iteration I145.

## 1. Target

assets/enemy_sweeper.glb v2 -> v3 (Blender headless from-scratch rebuild, dart tier: in-band, no gold-plating).

## 2. Rationale (measured WITH MEASUREMENT from test pins + probe145)

- Oldest fleet asset remaining: sweeper v2 (401,952 B / 8,734 t; per-prim Hull 1,566 / Greeble 2,068 / Arc 5,100 per assetDecode L445-454, re-confirmed by probe145 this session). Remaining old ships: sweeper 8,734 [I105 build, I47 lineage, oldest], wasp 8,526 [I108], beacon 9,408 [I107], gunship 8,980 [I43/I106].
- Worst byte efficiency in fleet: 46.0 B/t vs the modern I141-I144 builds 11-18 B/t.
- v3 at ~8,700 t and ~13-16 B/t lands ~115-140 KB -> net dist SHRINK (expected ~10.55 MB from 10,813,700).
- LAYOUT FIX (measured): probe145 node spans - Hull cx=0.000 (x -2.72..+2.72), Greeble cx=+30.0 (x 28.18..31.82), Arc cx=+29.902 (x 27.19..32.63): a 24.5 u EMPTY GAP between the hull and the greeble+arc cluster. The I105 entry brief says the Arc is the forward-bulging curtain (adjacent forward) and the Greeble the rear engine block (adjacent rear), so the +30 placement is a modeling accident, not design. Runtime setEnemyGLB centers the 35.4 u union -> the hitbox ends up in the empty gap. FROZEN: v3 = ONE connected silhouette, co-located, union xspan ~9-11 u.

## 3. Frozen band

- Total: 8,000-9,500 t, target ~8,700.
- VR_Sweeper_Arc: 4,600-5,600 t (hero: forward-bulging curtain plate + 9 radial emitter barrels + muzzles + hub).
- VR_Sweeper_Greeble: 1,700-2,500 t (rear engine block, nozzles, intakes, pods, sensor mast).
- VR_Sweeper_Hull: 1,400-1,900 t (broad flat angular delta, cockpit dome, chevron strakes, panel blocks).

## 4. Contract invariants (ALL must hold - zero main.js/core changes)

- 3 flat identity nodes, mesh name == node name (tests key byName on MESH name): VR_Sweeper_Hull / VR_Sweeper_Greeble / VR_Sweeper_Arc. No fourth node.
- +X GLB forward (fleet standard, main.js L867 X_AXIS). Blender mapping (export_yup=True): glTF X=B X, glTF Y=B Z, glTF Z=-B Y -> nose along Blender +X, up = Blender +Z. Arc at the +X front, greeble at the -X rear.
- Substring routing LOAD-BEARING (main.js L1117-1119): name contains Greeble -> greebleMat; contains Arc -> arcMat; else bodyMat. Keep the 3 names EXACT.
- COLOR_0 = VEC4 UNSIGNED_SHORT point-domain colors on all 3 nodes (Arc kept near-white so its emissive reads).
- GLB byte cap: 420,000 (tests L200). v3 est ~135 KB -> cap re-pin PRE-REGISTERED WITH MEASUREMENT at export: new cap = max(est+15%, measured+15%) rounded up to 500 B (I141 section 3 rule), expected ~160,000-170,000 B.
- Layout invariant (NEW, gated by probe + eyeball, no test span pins exist): all 3 nodes co-located - union xspan <= 12 u, no node centroid more than 4 u off the union center along X.
- Runtime: the procedural stand-in scale(1.6,1.3,1.4) is the GLB-less fallback only. Unit-sphere normalization downstream -> proportions + orientation matter. makeGroupPool(sweeper, 6, sweeperBodyMat) unchanged.
- Zero src/ changes. Causal/playframe pins untouched. No config change.

## 5. Identity brief

The curtain archer: a broad flat delta hull carrying a forward-bulging emitter arc - a curved curtain plate with 9 radial emitter barrels fanning out of it (the FAN bolts come out of the arc; the shape IS the attack), rear engine greeble block. Silhouette must read at range: wide flat delta + distinct forward arc bulge, all in one connected body. Distinct from the batter (long single barrel) and the beacon (tall tower).

## 6. Re-pin plan (tests/assetDecode.test.js)

- Rename the test block to I145: sweeper v3 GLB - 3 flat identity nodes + per-prim tris EXACT (total) + COLOR_0, with per-prim tris EXACT + total + color true (I142-I144 shape).
- Cap line re-pin WITH MEASUREMENT (I141 rule).
- File stays pure ASCII, no BOM, CRLF.

## 7. dist projection

10,813,700 B / 122 (I144 close) -> expected ~10.55 MB / 122 (SHRINK ~250-270 KB, same file count). Ceiling 15,000,000 B unchanged. npm test stays 642/642.

## 8. Process (I144 proven pattern)

1. Store re-verify -> .evidence/I145/store-notes.md (expect REJECT: shared-MCP stores switched off by other agents; no-disturb rule).
2. Google Flow refs (2 images, .evidence/I145/refs/) only if needed for the arc-curtain look.
3. Backup v2 -> .evidence/I145/orig/enemy_sweeper.glb.
4. Headless Blender 5.2.3 (D:/Blender/blender.exe -b -P build_sweeper145.py): isolated collection Skywake_I145, 3 flat identity nodes co-located, COLOR_0, NONMANIFOLD 0 gate, 4-view renders eyeball gate. NEVER the shared live Blender MCP.
5. I609 encode (clone of encode144_batter.cjs): INDICES/ATTRIBUTES plan, byteStride on ALL views, double-encode determinism + losslessness, sha16.
6. Probe (nodeNames/tris/spans/color + layout check) -> swap assets/ -> re-pin WITH MEASUREMENT.
7. npm test -> npm run build -> dist measure WITH MEASUREMENT.
8. SMOKE145 (I144 pattern, ports 4405/9405, headless Chrome ?debug=1, 1280x720 + 844x390): G1 served sha16+bytes EXACT; S2 3-node probe vis 1/1/1 + emissive 0b1220/050a12/2a7fb8 + chase screenshot; S3 cockpit children=13 / trim 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 0-0.
9. Close chain: commit+push main -> gh-pages worktree deploy -> LIVEVERIFY145 -> iterations.md append (lone-LF 0) -> close commit -> worktree remove -> ports free.

## 9. After I145

Next candidates by (oldest + worst B/t): wasp v2 (8,526 t, I108, 29.7 B/t, 253,136 B) then beacon v2 (9,408 t, I107) then gunship (8,980 t, I43/I106). Fresh scope-check when they come up.
