## I144 scope-check - BATTER v3 remaster (dart tier)

FROZEN. Single landing. Iteration I144.

## 1. Target

assets/enemy_batter.glb v2 -> v3 (Blender headless from-scratch rebuild on the I67 base, dart tier: in-band, no gold-plating).

## 2. Rationale (measured WITH MEASUREMENT from test pins)

- Weakest OLD (pre-I133-wave) combat enemy in the fleet: batter v2 = 7,792 t (Hull 6,748 + Barrel 1,044). All I141/I142/I143 fleet remasters are done; remaining old ships: batter 7,792 [I67], sweeper 8,734 [I47, oldest], wasp 8,526 [I108], beacon 9,408 [I107], gunship 8,980 [I43/I106].
- Worst byte efficiency in fleet: batter 47.2 B/t (367,712 B / 7,792 t per I67 pin; on-disk now 367,724 B) vs modern I141-I143 builds 11-18 B/t.
- v3 at ~8,400 t and ~16 B/t lands ~135-145 KB -> net dist SHRINK (expected ~10.8-10.9 MB from 11,044,924).

## 3. Frozen band

- Total: 7,900-8,900 t, target ~8,400.
- VR_Batter_Hull: 6,900-7,900 t.
- VR_Batter_Barrel: 1,100-1,500 t.

## 4. Contract invariants (ALL must hold - zero main.js/core changes)

- 2 flat identity nodes, mesh name == node name (tests key byName on MESH name): VR_Batter_Hull + VR_Batter_Barrel. No third node.
- +Z GLB forward (barrel +Z faces the player; main.js L868 Z_AXIS + setFromUnitVectors). ALL other fleet assets are +X forward - batter is the unique +Z asset. Blender mapping (export_yup=True): glTF X=B X, glTF Y=B Z, glTF Z=-B Y. Build nose/barrel along Blender -Y; up = Blender +Z.
- The substring "Barrel" in the node/mesh name is LOAD-BEARING: main.js L1122 routes any batter node containing "Barrel" to batterBarrelMat (charge telegraph swaps to batterTeleMat). Keep VR_Batter_Barrel name EXACT.
- COLOR_0 = VEC4 UNSIGNED_SHORT point-domain colors on BOTH nodes (I142/I143 pattern).
- GLB byte cap: 400,000 (tests L202). v3 est ~140 KB -> cap re-pin PRE-REGISTERED WITH MEASUREMENT at export: new cap = max(est+15%, measured+15%) rounded up to 500 B (I141 section 3 rule), expected ~165,000 B.
- Runtime: geo.scale(1.7, 1.3, 1.5) in GLB space (L1043); unit-sphere normalization downstream -> only proportions + orientation matter. No span pins exist; keep envelope proportions sensible (long gun hull).
- Zero src/ changes. Causal/playframe pins untouched. No config change.

## 5. Identity brief

The only SUSTAINED-fire artillery kiter: heavy armored hull + ONE long imposing barrel with a charge-chamber/telegraph housing (the 1.1 s red-charge burn cue), kiting attitude (thrusters/stabilizers for 26-46 u standoff). Silhouette must read at range: long gun line + bulky armored hull, distinct from the legacy v2 boxy look.

## 6. Re-pin plan (tests/assetDecode.test.js)

- Rename test block to "I144: batter v3 GLB - 2 flat identity nodes + per-prim tris EXACT (total) + COLOR_0" with per-prim tris EXACT + total + color true (I142/I143 shape).
- Cap line re-pin WITH MEASUREMENT (I141 rule).
- File stays pure ASCII, no BOM, CRLF.

## 7. dist projection

11,044,924 B / 122 (I143 close) -> expected ~10.8-10.9 MB / 122 (SHRINK, same file count). Ceiling 15,000,000 B unchanged. npm test stays 642/642.

## 8. Process (I142/I143 proven pattern)

1. Store re-verify -> .evidence/I144/store-notes.md (expect REJECT: PBR maps vs COLOR_0, no flat identity nodes, silhouette, byte budget).
2. Google Flow refs (2 images, .evidence/I144/refs/, eyeball).
3. Backup v2 -> .evidence/I144/orig/enemy_batter.glb.
4. Headless Blender 5.2.3 (D:/Blender/blender.exe -b -P build_batter144.py): isolated collection, 4-view renders eyeball gate. NEVER the shared live Blender MCP.
5. I609 encode (clone of encode67.cjs): INDICES mode, byteStride on ALL views, double-encode determinism + losslessness.
6. Probe (nodeNames/tris/spans/color) -> swap assets/ -> re-pin WITH MEASUREMENT.
7. npm test -> npm run build -> dist measure.
8. SMOKE144 (I84-style single-arm, ports 4405/9405, headless Chrome ?debug=1): G1 served sha16+bytes EXACT; S1 spawn + fieldTypes.batter=1 + finite pos; S2 nodeProbe {VR_Batter_Hull, VR_Batter_Barrel} + barrel/tele materials; S3 cockpit 13 children; G4 cursor none + PWA; C1 desktop 0-0 no NaN; C-mobile 0-0.
9. Close chain: commit+push main -> gh-pages worktree deploy -> LIVEVERIFY -> iterations.md append (lone-LF 0) -> close commit -> worktree remove -> ports free.

## 9. After I144

Next candidates by (oldest + worst B/t): sweeper v2 (8,734 t, I47, 46.0 B/t, 401,952 B) then wasp v2 (8,526 t, I108, 29.7 B/t, 253,136 B). Fresh scope-check when they come up.