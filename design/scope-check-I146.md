## I146 scope-check - WASP v3 remaster (dart tier)

FROZEN. Single landing. Iteration I146.

## 1. Target

assets/enemy_wasp.glb v2 -> v3 (Blender headless from-scratch rebuild, dart tier: in-band, no gold-plating).

## 2. Rationale (measured WITH MEASUREMENT from test pins + probe this session)

- Next oldest fleet asset by (oldest + worst B/t) after I145: wasp v2 (253,136 B / 8,526 t; per-prim Hull 5,150 / Nose 976 / Wing 2,400 per assetDecode L421-430 "I108: wasp v2 GLB", sha16 C16ED7B4FBAD2F33, re-confirmed by probe this session). Remaining old ships after I146: beacon 9,408 t [I107, 316,940 B], gunship 8,980 t [I43/I106, 319,060 B].
- Worst byte efficiency in fleet: 29.7 B/t vs the I141-I145 builds 15.4-17 B/t.
- v3 at ~8,500 t and ~16-19 B/t lands ~135-165 KB -> net dist SHRINK (expected ~10.41-10.44 MB from 10,565,916).
- LAYOUT: v2 already CLEAN (measured): Hull xspan 2.709 cx -0.045; Nose xspan 0.559 cx +1.49 (nose = +X forward); Wing zspan 2.46 cx -0.032 (span = glTF Z = lateral). No gap bug; FROZEN: keep the same clean co-located discipline - union xspan <= 12 u, no node centroid more than 4 u off the union center along X, nose stays the +X hero at cx ~+1.2..+1.8.

## 3. Frozen band

- Total: 8,000-9,500 t, target ~8,500.
- VR_Wasp_Hull: 3,600-5,200 t (segmented insectoid thorax/abdomen, rib bands, stinger, leg pods; two-tone face-z: 0.88 / 0.62 / 0.38).
- VR_Wasp_Wing: 1,700-2,600 t (ONE swept pair, curtain-grid panels ns=18 nc=12 per blade, span y +/-1.25, sweep back -X, root-to-tip gradient 0.62 -> 0.41).
- VR_Wasp_Nose: 700-1,300 t (near-white 0.92 lunge-telegraph hero: ogive loft + eye blocks + ring bands + mandibles).

## 4. Contract invariants (ALL must hold - zero main.js/core changes)

- 3 flat identity nodes, mesh name == node name: VR_Wasp_Hull / VR_Wasp_Nose / VR_Wasp_Wing. No fourth node.
- +X GLB forward (fleet standard, main.js X_AXIS; Z_AXIS is batter-only). Blender mapping (export_yup=True): glTF X=B X, glTF Y=B Z, glTF Z=-B Y -> nose along Blender +X, up = Blender +Z. Nose at the +X front, wing lateral = Blender +Y/-Y (glTF Z).
- Substring routing LOAD-BEARING (main.js L1121-1123): name contains Nose -> nose mat; contains Wing -> wing mat; else hull mat. Keep the 3 names EXACT.
- Telegraph mat-swap (main.js L2486-2488): traverse checks n.material === waspNoseMat || waspNoseTeleMat - the Nose node is the telegraph hero and stays near-white so the emissive reads.
- Materials unchanged: waspHullMat 0xb9c34d em 0x1a1f06 i0.25 / waspWingMat 0x5a6128 em 0x0d0f04 i0.30 / waspNoseMat 0xff4a2a em 0xff4a2a i0.5 / waspNoseTeleMat clone i2.4; ENEMY_FX.wasp; runtime scale(1.1,0.9,1.3); makeGroupPool("wasp",10,waspHullMat) unchanged.
- COLOR_0 = VEC4 UNSIGNED_SHORT point-domain colors on all 3 nodes (probe gate: color true x3).
- GLB byte cap: 360,000 (tests L198). v3 est ~150 KB -> cap re-pin PRE-REGISTERED WITH MEASUREMENT at export: new cap = max(est+15%, measured+15%) rounded up to 500 B (I141 section 3 rule), expected ~160,000-180,000 B.
- Layout invariant (gated by probe + build gates): union xspan <= 12 u, no node centroid more than 4 u off the union center along X.
- Zero src/ changes. Causal/playframe pins untouched. No config change.

## 5. Identity brief

The stinger dart: a fast, mean, insectoid hunter - segmented thorax/abdomen with rib bands and a rear stinger, one swept-back wing pair (the wing IS the signature, curtain-grid panels), and a near-white ogive head with mandibles and eye blocks that glows orange-red on the lunge telegraph. Silhouette must read at range: low mean head + wide swept wing pair + tapering ribbed abdomen. Distinct from the phantom (twin pods), the batter (single long barrel), the aegis (shield disc), and the sweeper (forward curtain arc).

## 6. Re-pin plan (tests/assetDecode.test.js)

- Rename the test block to I146: wasp v3 GLB - 3 flat identity nodes + per-prim tris EXACT (total) + COLOR_0, per-prim tris EXACT + total + color true (I142-I145 shape).
- Cap line re-pin WITH MEASUREMENT (I141 rule).
- File stays pure ASCII, no BOM, CRLF.

## 7. dist projection

10,565,916 B / 122 (I145 close) -> expected ~10.41-10.44 MB / 122 (SHRINK ~100-155 KB, same file count). Ceiling 15,000,000 B unchanged. npm test stays 642/642.

## 8. Process (I145 proven pattern)

1. Store re-verify -> .evidence/I146/store-notes.md (11th consecutive all-off, REJECT, no-disturb rule).
2. Backup v2 -> .evidence/I146/orig/enemy_wasp_v2.glb.
3. Headless Blender 5.2.3 (D:/Blender/blender.exe -b -P build_wasp146.py): isolated collection Skywake_I146, 3 flat identity nodes co-located, COLOR_0, NONMANIFOLD 0 gate, band gates, layout gate. NEVER the shared live Blender MCP.
4. I609 encode (clone of encode145_sweeper.cjs): INDICES/ATTRIBUTES plan, byteStride on ALL views, double-encode determinism + losslessness, sha16.
5. Probe (nodeNames/tris/spans/color + layout check) -> swap assets/ -> re-pin WITH MEASUREMENT.
6. npm test -> npm run build -> dist measure WITH MEASUREMENT.
7. SMOKE146 (I145 pattern, ports 4405/9405, headless Chrome ?debug=1, 1280x720 + 844x390): G1 served sha16+bytes EXACT; S2 3-node probe vis 1/1/1 + emissive 1a1f06/0d0f04/ff4a2a + chase screenshot; S3 cockpit children=13 / trim 1.9; G4 cursor none + PWA manifest + sw.js; C1 desktop 0-0 no NaN; C-mobile 0-0.
8. Close chain: commit+push main (include scope-check-I146.md) -> gh-pages worktree deploy -> LIVEVERIFY146 -> iterations.md append (lone-LF 0) -> close commit -> worktree remove -> ports free.

## 9. After I146

Next candidates by (oldest + worst B/t): beacon v2 (9,408 t, I107, 316,940 B) then gunship (8,980 t, I43/I106, 319,060 B). Fresh scope-check when they come up.
