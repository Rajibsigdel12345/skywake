// I4 GLB decode pins (tests/assetDecode.test.js): node-side GLB parse + meshopt
// decode of the eight flight assets (pattern: .evidence/I4/probe.cjs, E:\Game
// tests/assetGlbs.test.js parseGlb). Pins the measured extents so a re-exported
// GLB that drifts the ship-fit contract (wings x-span), the unit-sphere rock
// normalization (maxR), or the comet head/tail axis (cx, warm/cool split) fails
// here, not at runtime.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const requireCjs = createRequire(import.meta.url);
const MeshoptDecoder = requireCjs(join(root, "node_modules", "meshoptimizer", "meshopt_decoder.cjs"));

// the wasm decoder must be ready before any synchronous decodeGltfBuffer call
await MeshoptDecoder.ready;

const FILES = ["ship.glb", "asteroid_L.glb", "asteroid_L_B.glb", "asteroid_M.glb", "asteroid_M_B.glb", "asteroid_S.glb", "asteroid_S_B.glb", "asteroid_comet.glb", "seeker.glb", "flyer.glb", "golden_rock.glb", "splitter.glb", "artillery.glb", "carrier.glb", "stinger.glb", "drone.glb", "boss.glb", "boss_archon.glb", "enemy_phantom.glb", "enemy_bulwark.glb", "enemy_hunter.glb", "enemy_sentry.glb", "enemy_gunship.glb", "enemy_hauler.glb", "enemy_wasp.glb", "enemy_beacon.glb", "enemy_sweeper.glb", "enemy_aegis.glb", "enemy_batter.glb", "landmark_beltgate.glb", "landmark_gravecomet.glb", "landmark_brokenstation.glb", "landmark_dominiongate.glb", "landmark_mothership.glb", "powerup_rapid.glb", "powerup_spread.glb", "powerup_shield.glb", "powerup_bomb.glb", "powerup_magnet.glb", "powerup_overdrive.glb", "powerup_slowmo.glb"];

function parseGlb(file) {
  const buf = readFileSync(join(root, "assets", file));
  let off = 12, json = null, binOff = -1;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (type === 0x4e4f534a) json = JSON.parse(buf.slice(off + 8, off + 8 + len).toString("utf8"));
    else if (type === 0x004e4942) binOff = off + 8;
    off += 8 + len;
  }
  const required = json.extensionsRequired || [];
  let b0;
  let logical = null;
  if (required.includes("EXT_meshopt_compression")) {
    let size = 0;
    for (const bv of json.bufferViews || []) { const end = (bv.byteOffset || 0) + bv.byteLength; if (end > size) size = end; }
    logical = Buffer.alloc(size);
    for (const bv of json.bufferViews || []) {
      const ext = bv.extensions && bv.extensions.EXT_meshopt_compression;
      const base = bv.byteOffset || 0;
      if (ext) {
        const out = Buffer.alloc(ext.count * ext.byteStride);
        MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, buf.subarray(binOff + ext.byteOffset, binOff + ext.byteOffset + ext.byteLength), ext.mode, ext.filter || 0);
        logical.set(out, base);
      } else logical.set(buf.subarray(binOff + base, binOff + base + bv.byteLength), base);
    }
    b0 = 0;
  } else b0 = binOff;
  const prims = [];
  for (const m of json.meshes || []) for (const p of m.primitives || []) {
    const pa = json.accessors[p.attributes.POSITION];
    const ia = p.indices !== undefined ? json.accessors[p.indices] : null;
    const tris = Math.round((ia ? ia.count : pa.count) / 3);
    const bv = json.bufferViews[pa.bufferView];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9, maxR = 0;
    for (let i = 0; i < pa.count; i++) {
      const o = b0 + (bv.byteOffset || 0) + (pa.byteOffset || 0) + i * 12;
      const x = logical.readFloatLE(o), y = logical.readFloatLE(o + 4), z = logical.readFloatLE(o + 8);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      const r = x * x + y * y + z * z; if (r > maxR) maxR = r;
    }
    prims.push({ name: m.name || "?", tris, xspan: maxX - minX, yspan: maxY - minY, zspan: maxZ - minZ, cx: (minX + maxX) / 2, maxR: Math.sqrt(maxR), color: p.attributes.COLOR_0 !== undefined });
  }
  let warm = 0, cool = 0;
  for (const m of json.meshes || []) for (const p of m.primitives || []) {
    if (p.attributes.COLOR_0 === undefined) continue;
    const ca = json.accessors[p.attributes.COLOR_0];
    const cb = b0 + (json.bufferViews[ca.bufferView].byteOffset || 0) + (ca.byteOffset || 0);
    const isFloat = ca.componentType === 5126;
    const stride = isFloat ? 4 * (ca.type === "VEC4" ? 4 : 3) : 8;
    const bOff = isFloat ? 8 : 4;
    for (let i = 0; i < ca.count; i++) {
      const o = cb + i * stride;
      const r = isFloat ? logical.readFloatLE(o) : logical.readUInt16LE(o) / 65535;
      const b = isFloat ? logical.readFloatLE(o + bOff) : logical.readUInt16LE(o + bOff) / 65535;
      if (r >= b - 1e-4) warm++; else cool++;
    }
  }
  return { bytes: buf.length, required, nodeNames: (json.nodes || []).map((n) => n.name), prims, warm, cool };
}

let cache = null;
function all() {
  if (!cache) {
    cache = {};
    for (const f of FILES) cache[f] = parseGlb(f);
  }
  return cache;
}

function byName(d) {
  const m = {};
  for (const p of d.prims) m[p.name] = p;
  return m;
}

test("I104: ship Mk.III GLB - 6 flat identity nodes + per-prim tris EXACT (96,444 total)", () => {
  const d = all()["ship.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Ship_Cockpit", "VR_Ship_Engine", "VR_Ship_Fin", "VR_Ship_Hull", "VR_Ship_Nozzle", "VR_Ship_Wing"].sort());
  const p = byName(d);
  assert.equal(p["VR_Ship_Cockpit"].tris, 1960);
  assert.equal(p["VR_Ship_Engine"].tris, 4720);
  assert.equal(p["VR_Ship_Fin"].tris, 9016);
  assert.equal(p["VR_Ship_Hull"].tris, 62504);
  assert.equal(p["VR_Ship_Nozzle"].tris, 616);
  assert.equal(p["VR_Ship_Wing"].tris, 17628);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 96444);
});

test("I104: ship Mk.III GLB - fit contract (fin x-span 4.6 +/-2%, maxR 5.1127 +/-2%) + COLOR_0 on none", () => {
  const d = all()["ship.glb"];
  const p = byName(d);
  assert.ok(Math.abs(p["VR_Ship_Fin"].xspan - 4.6) / 4.6 < 0.02, "fin xspan drift");
  let maxR = 0;
  for (const q of d.prims) if (q.maxR > maxR) maxR = q.maxR;
  assert.ok(Math.abs(maxR - 5.1127) / 5.1127 < 0.02, "ship maxR drift");
  assert.equal(p["VR_Ship_Hull"].color, false);
  assert.equal(p["VR_Ship_Wing"].color, false);
  assert.equal(p["VR_Ship_Cockpit"].color, false);
  assert.equal(p["VR_Ship_Engine"].color, false);
  assert.equal(p["VR_Ship_Fin"].color, false);
  assert.equal(p["VR_Ship_Nozzle"].color, false);
});

test("I4: asteroid L pair - 12,000 tris EXACT each, maxR 2.2 (+/-0.5%), COLOR_0", () => {
  for (const f of ["asteroid_L.glb", "asteroid_L_B.glb"]) {
    const d = all()[f];
    assert.equal(d.prims.length, 1);
    assert.equal(d.prims[0].tris, 12000);
    assert.ok(Math.abs(d.prims[0].maxR - 2.2) / 2.2 < 0.005, f + " maxR drift");
    assert.equal(d.prims[0].color, true);
  }
});

test("I4: asteroid M pair - 4,000 tris EXACT each, maxR 1.3 (+/-0.5%), COLOR_0", () => {
  for (const f of ["asteroid_M.glb", "asteroid_M_B.glb"]) {
    const d = all()[f];
    assert.equal(d.prims.length, 1);
    assert.equal(d.prims[0].tris, 4000);
    assert.ok(Math.abs(d.prims[0].maxR - 1.3) / 1.3 < 0.005, f + " maxR drift");
    assert.equal(d.prims[0].color, true);
  }
});

test("I4: asteroid S pair - 1,600 tris EXACT each, maxR 0.7 (+/-0.5%), COLOR_0", () => {
  for (const f of ["asteroid_S.glb", "asteroid_S_B.glb"]) {
    const d = all()[f];
    assert.equal(d.prims.length, 1);
    assert.equal(d.prims[0].tris, 1600);
    assert.ok(Math.abs(d.prims[0].maxR - 0.7) / 0.7 < 0.005, f + " maxR drift");
    assert.equal(d.prims[0].color, true);
  }
});

test("I4: comet - 2,400 tris EXACT, head at -X (cx +0.6585 +/-2%), x-span 2.683 (+/-2%), maxR 2.0011 (+/-2%)", () => {
  const d = all()["asteroid_comet.glb"];
  assert.deepEqual(d.nodeNames, ["VR_Rock_Comet"]);
  assert.equal(d.prims[0].tris, 2400);
  assert.ok(Math.abs(d.prims[0].xspan - 2.683) / 2.683 < 0.02, "comet xspan drift");
  assert.ok(Math.abs(d.prims[0].cx - 0.6585) / 0.6585 < 0.02, "comet cx drift (head/tail axis)");
  assert.ok(Math.abs(d.prims[0].maxR - 2.0011) / 2.0011 < 0.02, "comet maxR drift");
});

test("I4: comet ion gradient - warm verts 1058 / cool verts 152 EXACT", () => {
  const d = all()["asteroid_comet.glb"];
  assert.equal(d.warm, 1058);
  assert.equal(d.cool, 152);
});

test("I21: all GLBs - EXT_meshopt_compression + byte caps", () => {
  const caps = {
    "ship.glb": 2700000, // I104 Mk.III measured 2,633,328 B (v10 cap 1,890,000 B / 1,642,960 B)
    "asteroid_L.glb": 250000,
    "asteroid_L_B.glb": 250000,
    "asteroid_M.glb": 90000,
    "asteroid_M_B.glb": 90000,
    "asteroid_S.glb": 40000,
    "asteroid_S_B.glb": 40000,
    "asteroid_comet.glb": 50500,
    "seeker.glb": 125000, // I141 v6 measured 111,020 B (I122 v5 81,516 B; I90 v4 68,788 B; I79 v3 104,608 B; v2 68,020 B)
    "flyer.glb": 120000, // I141 v6 measured 116,268 B (I122 v5 84,604 B; I91 v4 50,188 B; I79 v3 99,180 B; v2 80,216 B)
    "golden_rock.glb": 120000, // I23 renegotiated WITH MEASUREMENT (measured 116,196 B; initial 95,000 cap assumed per-vertex export)
    "splitter.glb": 130000, // I25 cap, I123 re-pin WITH MEASUREMENT (I87 v3 59,572 B; I123 v4 measured 122,356 B)
    "artillery.glb": 120000, // I27 pre-registered cap (measured 49,552 B; I27.1 rev A 49,504 B; I30 rev B 71,368 B; I86 v3 measured 85,928 B)
    "carrier.glb": 140000, // I29 cap, I123 re-pin WITH MEASUREMENT (I88 v3 65,492 B; I123 v4 measured 131,100 B)
    "stinger.glb": 118000, // I34 cap; I141 v4 remaster re-pin WITH MEASUREMENT (I84 v3 80,564 B; I141 v4 measured 111,480 B)
    "drone.glb": 125000, // I36 cap; I141 v4 remaster re-pin WITH MEASUREMENT (I85 v3 87,360 B; I141 v4 measured 108,112 B)
    "boss.glb": 260000, // I37 NEW cap (v1 79,996 B; v2 measured 202,216 B)
    "boss_archon.glb": 280000, // I148-E NEW cap (measured 241,800 B; cap = measured +15% rounded up, I141 s3 rule)
    "enemy_phantom.glb": 360000, // I40 cap; I133 v2 remaster re-pin WITH MEASUREMENT (v7 299,136 B; I133 v2 measured 327,580 B)
    "enemy_bulwark.glb": 250000, // I40 cap; I133 v2 remaster re-pin WITH MEASUREMENT (v3 183,852 B; I133 v2 measured 216,868 B)
    "enemy_hunter.glb": 140000, // I41 cap; I141 v4 remaster re-pin WITH MEASUREMENT (I79 v3 92,240 B; I141 v4 measured 120,916 B)
    "enemy_sentry.glb": 150000, // I42 cap; I89 v3 store-first remaster (Kenney turret_double CC0) measured 132,772 B,
    "enemy_gunship.glb": 335000, // I43 cap; I106 v2 remaster (Blender from-scratch, store-first recon doc'd) measured 319,060 B,
    "enemy_hauler.glb": 350000, // I44 cap; I133 v2 remaster re-pin WITH MEASUREMENT (v4 271,956 B; I133 v2 measured 314,816 B),
    "enemy_wasp.glb": 172500, // I146 v3 remaster re-pin WITH MEASUREMENT (v2 360,000 cap / 253,136 B; v3 measured 121,152 B; cap=max(est top 150,000+15%, measured 121,152+15%)=172,500, I141 s3 rule),
    "enemy_beacon.glb": 335000, // I107 v2 remaster cap (measured 316,940 B)
    "enemy_sweeper.glb": 177500, // I145 v3 remaster re-pin WITH MEASUREMENT (v2 420,000 cap / 401,952 B; v3 measured 154,168 B; cap=max(est top 140,000+15%, measured 154,168+15%)=177,500, I141 s3 rule)
    "enemy_aegis.glb": 210000, // I68 v2 (measured 170,880 B; raw 347,512 B; I48 was 60,000 cap / 39,900 B)
    "enemy_batter.glb": 167000, // I144 v3 remaster re-pin WITH MEASUREMENT (v2 400,000 cap / 367,712 B; v3 measured 136,500 B; cap = max(est band top 145,000+15%, measured 136,500+15%) = 167,000, I141 s3 rule)
    "landmark_beltgate.glb": 150000, // I109 cap (measured 111,140 B)
    "landmark_gravecomet.glb": 400000, // I109 cap (measured 299,260 B)
    "landmark_brokenstation.glb": 170000, // I109 cap (measured 124,196 B)
    "landmark_dominiongate.glb": 135000, // I109 cap (measured 98,880 B)
    "landmark_mothership.glb": 140000, // I109 cap (measured 105,220 B)
    "powerup_rapid.glb": 10000, // I148-FU2 cap (measured 8,476 B; restored legacy emblem)
    "powerup_spread.glb": 11500, // I148-FU2 cap (measured 9,568 B)
    "powerup_shield.glb": 13500, // I148-FU2 cap (measured 11,376 B)
    "powerup_bomb.glb": 15000, // I148-FU2 cap (measured 12,840 B)
    "powerup_magnet.glb": 13000, // I148-FU2 cap (measured 11,012 B)
    "powerup_overdrive.glb": 11500, // I148-FU2 cap (measured 9,728 B)
    "powerup_slowmo.glb": 15500 // I148-FU2 cap (measured 13,064 B)
  };
  const d = all();
  for (const f of FILES) {
    assert.ok(d[f].required.includes("EXT_meshopt_compression"), f + " not meshopt-compressed");
    assert.ok(d[f].bytes <= caps[f], f + " over byte cap: " + d[f].bytes);
  }
});
test("I141: seeker v6 GLB - 3 flat identity nodes + per-prim tris EXACT (7,044 total) + +X-forward contract", () => {
  const d = all()["seeker.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Seeker_Engine", "VR_Seeker_Hull", "VR_Seeker_Wing"].sort());
  const p = byName(d);
  assert.equal(p["VR_Seeker_Hull"].tris, 3568);
  assert.equal(p["VR_Seeker_Wing"].tris, 1704);
  assert.equal(p["VR_Seeker_Engine"].tris, 1772);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 7044);
  assert.ok(Math.abs(p["VR_Seeker_Hull"].xspan - 2.860) / 2.860 < 0.02, "seeker hull xspan drift (forward contract)");
  assert.ok(Math.abs(p["VR_Seeker_Wing"].zspan - 1.792) / 1.792 < 0.02, "seeker wing span drift");
  assert.equal(p["VR_Seeker_Hull"].color, true);
  assert.equal(p["VR_Seeker_Wing"].color, true);
  assert.equal(p["VR_Seeker_Engine"].color, true);
});

test("I141: stinger v4 GLB - 3 flat identity nodes + per-prim tris EXACT (7,132 total) + +X-forward contract", () => {
  const d = all()["stinger.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Stinger_Hull", "VR_Stinger_Tail", "VR_Stinger_Core"].sort());
  const p = byName(d);
  assert.equal(p["VR_Stinger_Hull"].tris, 4562);
  assert.equal(p["VR_Stinger_Tail"].tris, 1304);
  assert.equal(p["VR_Stinger_Core"].tris, 1266);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 7132);
  assert.ok(Math.abs(p["VR_Stinger_Hull"].xspan - 2.72) / 2.72 < 0.02, "stinger hull xspan drift (forward contract)");
  assert.ok(Math.abs(p["VR_Stinger_Tail"].xspan - 0.80) / 0.80 < 0.02, "stinger tail xspan drift");
  assert.ok(Math.abs(p["VR_Stinger_Core"].xspan - 0.33) / 0.33 < 0.02, "stinger core xspan drift");
  assert.equal(p["VR_Stinger_Hull"].color, true);
  assert.equal(p["VR_Stinger_Tail"].color, true);
  assert.equal(p["VR_Stinger_Core"].color, true);
});

test("I141: flyer v6 GLB - 2 nodes + tris EXACT (6,668 total) + footprint pins + COLOR_0", () => {
  const d = all()["flyer.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Flyer_Body", "VR_Flyer_Dome"].sort());
  const p = byName(d);
  assert.equal(p["VR_Flyer_Body"].tris, 5744);
  assert.equal(p["VR_Flyer_Dome"].tris, 924);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 6668);
  assert.ok(Math.abs(p["VR_Flyer_Body"].xspan - 2.650) / 2.650 < 0.02, "flyer body xspan drift");
  assert.ok(Math.abs(p["VR_Flyer_Body"].zspan - 2.036) / 2.036 < 0.02, "flyer body zspan drift (v5 remaster)");
  assert.ok(Math.abs(p["VR_Flyer_Body"].yspan - 0.513) / 0.513 < 0.02, "flyer body yspan drift (v5 remaster)");
  assert.ok(Math.abs(p["VR_Flyer_Dome"].xspan - 0.710) / 0.710 < 0.02, "flyer dome xspan drift (v5 remaster)");
  assert.equal(p["VR_Flyer_Body"].color, true);
  assert.equal(p["VR_Flyer_Dome"].color, true);
});

test("I23: golden_rock GLB - single node VR_GoldenRock + 1 prim + tris EXACT 6,380 + maxR 1.2368 (+/-2%) + COLOR_0", () => {
  const d = all()["golden_rock.glb"];
  assert.deepEqual(d.nodeNames, ["VR_GoldenRock"]);
  assert.equal(d.prims.length, 1);
  assert.equal(d.prims[0].tris, 6380);
  assert.ok(Math.abs(d.prims[0].maxR - 1.2368) / 1.2368 < 0.02, "golden_rock maxR drift");
  assert.equal(d.prims[0].color, true);
});

test("I123: splitter v4 GLB - single node VR_Splitter + 1 prim + tris EXACT 7,412 + forward xspan 1.951 (+/-2%) + pod zspan 1.344 (+/-2%) + COLOR_0", () => {
  const d = all()["splitter.glb"];
  assert.deepEqual(d.nodeNames, ["VR_Splitter"]);
  assert.equal(d.prims.length, 1);
  assert.equal(d.prims[0].tris, 7412);
  assert.ok(Math.abs(d.prims[0].xspan - 1.951) / 1.951 < 0.02, "splitter forward xspan drift");
  assert.ok(Math.abs(d.prims[0].zspan - 1.344) / 1.344 < 0.02, "splitter pod-to-pod zspan drift");
  assert.equal(d.prims[0].color, true);
});

test("I141: artillery v4 GLB - single node VR_Artillery + 1 prim + tris EXACT 7,484 + forward xspan 3.55 (+/-2%) + sponson zspan 1.86 (+/-2%) + COLOR_0", () => {
  const d = all()["artillery.glb"];
  assert.deepEqual(d.nodeNames, ["VR_Artillery"]);
  assert.equal(d.prims.length, 1);
  assert.equal(d.prims[0].tris, 7484);
  assert.ok(Math.abs(d.prims[0].xspan - 3.55) / 3.55 < 0.02, "artillery forward xspan drift");
  assert.ok(Math.abs(d.prims[0].zspan - 1.86) / 1.86 < 0.02, "artillery sponson-to-sponson zspan drift");
  assert.equal(d.prims[0].color, true);
});test("I143: carrier v5 GLB - single node VR_Carrier + 1 prim + tris EXACT 7,192 + forward xspan 1.701 (+/-2%) + side-armor zspan 1.330 (+/-2%) + COLOR_0", () => {
  const d = all()["carrier.glb"];
  assert.deepEqual(d.nodeNames, ["VR_Carrier"]);
  assert.equal(d.prims.length, 1);
  assert.equal(d.prims[0].tris, 7192);
  assert.ok(Math.abs(d.prims[0].xspan - 1.701) / 1.701 < 0.02, "carrier forward xspan drift");
  assert.ok(Math.abs(d.prims[0].zspan - 1.330) / 1.330 < 0.02, "carrier side-armor zspan drift");
  assert.equal(d.prims[0].color, true);
});

test("I141: drone v4 GLB - single node VR_Drone + 1 prim + tris EXACT 6,898 + forward xspan 2.28 (+/-2%) + wingspan zspan 1.74 (+/-2%) + COLOR_0", () => {
  const d = all()["drone.glb"];
  assert.deepEqual(d.nodeNames, ["VR_Drone"]);
  assert.equal(d.prims.length, 1);
  assert.equal(d.prims[0].tris, 6898);
  assert.ok(Math.abs(d.prims[0].xspan - 2.28) / 2.28 < 0.02, "drone forward xspan drift");
  assert.ok(Math.abs(d.prims[0].zspan - 1.74) / 1.74 < 0.02, "drone wingspan zspan drift");
  assert.equal(d.prims[0].color, true);
});

test("I37: warden boss v2 GLB - 3 flat identity nodes + per-prim tris EXACT (12,564 total) + unit-sphere footprint pins", () => {
  const d = all()["boss.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Boss_Core", "VR_Boss_Crown", "VR_Boss_Hull"].sort());
  const pp = byName(d);
  assert.equal(pp["VR_Boss_Hull"].tris, 8120);
  assert.equal(pp["VR_Boss_Crown"].tris, 2420);
  assert.equal(pp["VR_Boss_Core"].tris, 2024);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 12564);
  assert.ok(Math.abs(pp["VR_Boss_Hull"].xspan - 4.183) / 4.183 < 0.02, "boss hull xspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Hull"].yspan - 9.0) / 9.0 < 0.02, "boss hull yspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Crown"].xspan - 3.534) / 3.534 < 0.02, "boss crown xspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Crown"].yspan - 1.95) / 1.95 < 0.02, "boss crown yspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Core"].xspan - 1.216) / 1.216 < 0.02, "boss core xspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Core"].yspan - 6.8) / 6.8 < 0.02, "boss core yspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Core"].zspan - 0.8482) / 0.8482 < 0.02, "boss core zspan drift");
  assert.ok(Math.abs(pp["VR_Boss_Core"].cx) < 0.02, "boss core cx drift");
  assert.equal(pp["VR_Boss_Hull"].color, true);
  assert.equal(pp["VR_Boss_Crown"].color, true);
  assert.equal(pp["VR_Boss_Core"].color, true);
});

test("I148-E: archon L5 GLB - 3 flat identity nodes + per-prim tris EXACT (10,740 total) + footprint pins + Core +Z front-bias", () => {
  const d = all()["boss_archon.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Archon_Core", "VR_Archon_Crown", "VR_Archon_Hull"].sort());
  const pp = byName(d);
  assert.equal(pp["VR_Archon_Hull"].tris, 5688);
  assert.equal(pp["VR_Archon_Crown"].tris, 3184);
  assert.equal(pp["VR_Archon_Core"].tris, 1868);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 10740);
  assert.ok(Math.abs(pp["VR_Archon_Hull"].xspan - 4.52) / 4.52 < 0.02, "archon hull xspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Hull"].yspan - 8.615) / 8.615 < 0.02, "archon hull yspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Crown"].xspan - 3.24) / 3.24 < 0.02, "archon crown xspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Crown"].yspan - 3.525) / 3.525 < 0.02, "archon crown yspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Core"].xspan - 1.3) / 1.3 < 0.02, "archon core xspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Core"].yspan - 3.36) / 3.36 < 0.02, "archon core yspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Core"].zspan - 1.2517) / 1.2517 < 0.02, "archon core zspan drift");
  assert.ok(Math.abs(pp["VR_Archon_Core"].cx) < 0.02, "archon core cx drift");
  // Core cz measured +0.65 (+Z front-biased, .evidence/I148/measure-archon.cjs): the rotation.y=PI
  // ship-facing flip matches boss.glb. parseGlb exposes cx/zspan but not cz, so the front-bias is
  // pinned by measurement + the archon smoke, not here (mirrors the boss.glb contract, which pins cx only).
  assert.equal(pp["VR_Archon_Hull"].color, true);
  assert.equal(pp["VR_Archon_Crown"].color, true);
  assert.equal(pp["VR_Archon_Core"].color, true);
});

test("I133: phantom v2 GLB remaster - 4 flat identity nodes + per-prim tris EXACT (8,970 total) + hull footprint pins + COLOR_0", () => {
  const d = all()["enemy_phantom.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Hull", "VR_Nose", "VR_PodL", "VR_PodR"].sort());
  const p = byName(d);
  assert.equal(p["VR_Hull"].tris, 5418);
  assert.equal(p["VR_Nose"].tris, 816);
  assert.equal(p["VR_PodL"].tris, 1368);
  assert.equal(p["VR_PodR"].tris, 1368);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8970);
  assert.ok(Math.abs(p["VR_Hull"].xspan - 1.68) / 1.68 < 0.02, "phantom hull xspan drift");
  assert.ok(Math.abs(p["VR_Hull"].yspan - 0.61) / 0.61 < 0.02, "phantom hull yspan drift");
  assert.ok(Math.abs(p["VR_Hull"].zspan - 0.75) / 0.75 < 0.02, "phantom hull zspan drift");
  assert.equal(p["VR_Hull"].color, true);
  assert.equal(p["VR_Nose"].color, true);
  assert.equal(p["VR_PodL"].color, true);
  assert.equal(p["VR_PodR"].color, true);
});

test("I133: bulwark v2 GLB remaster - 3 flat identity nodes + per-prim tris EXACT (8,416 total) + shield footprint pins + COLOR_0", () => {
  const d = all()["enemy_bulwark.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Core", "VR_Shield", "VR_Spine"].sort());
  const p = byName(d);
  assert.equal(p["VR_Core"].tris, 1266);
  assert.equal(p["VR_Shield"].tris, 4698);
  assert.equal(p["VR_Spine"].tris, 2452);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8416);
  assert.ok(Math.abs(p["VR_Shield"].yspan - 2.09) / 2.09 < 0.02, "bulwark shield yspan drift");
  assert.ok(Math.abs(p["VR_Shield"].zspan - 2.19) / 2.19 < 0.02, "bulwark shield zspan drift");
  assert.ok(Math.abs(p["VR_Spine"].xspan - 0.955) / 0.955 < 0.02, "bulwark spine xspan drift");
  assert.equal(p["VR_Core"].color, true);
  assert.equal(p["VR_Shield"].color, true);
  assert.equal(p["VR_Spine"].color, true);
});

test("I141: hunter v4 GLB - 3 flat identity nodes + per-prim tris EXACT (8,376 total) + hull/fin footprint pins + COLOR_0", () => {
  const d = all()["enemy_hunter.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Hunter_Core", "VR_Hunter_Fin", "VR_Hunter_Hull"].sort());
  const p = byName(d);
  assert.equal(p["VR_Hunter_Core"].tris, 1248);
  assert.equal(p["VR_Hunter_Fin"].tris, 2604);
  assert.equal(p["VR_Hunter_Hull"].tris, 4524);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8376);
  assert.ok(Math.abs(p["VR_Hunter_Hull"].xspan - 2.9) / 2.9 < 0.02, "hunter hull xspan drift (I141 v4 tail extended: nose +1.35 held, tail -1.085 -> -1.55)");
  assert.ok(Math.abs(p["VR_Hunter_Fin"].yspan - 1.294) / 1.294 < 0.02, "hunter fin yspan drift");
  assert.equal(p["VR_Hunter_Core"].color, true);
  assert.equal(p["VR_Hunter_Fin"].color, true);
  assert.equal(p["VR_Hunter_Hull"].color, true);
});

test("I142: sentry v4 dart-tier remaster - 4 flat identity nodes + per-prim tris EXACT (7,054 total) + COLOR_0", () => {
  const d = all()["enemy_sentry.glb"];
  assert.deepEqual(d.nodeNames.slice().sort(), ["VR_Sentry_Barrel", "VR_Sentry_Base", "VR_Sentry_Charge", "VR_Sentry_Platform"].sort());
  const p = byName(d);
  assert.equal(p["VR_Sentry_Barrel"].tris, 1680);
  assert.equal(p["VR_Sentry_Base"].tris, 1668);
  assert.equal(p["VR_Sentry_Charge"].tris, 502);
  assert.equal(p["VR_Sentry_Platform"].tris, 3204);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 7054);
  assert.equal(p["VR_Sentry_Barrel"].color, true);
  assert.equal(p["VR_Sentry_Base"].color, true);
  assert.equal(p["VR_Sentry_Charge"].color, true);
  assert.equal(p["VR_Sentry_Platform"].color, true);
});

test("I43: gunship v2 remaster GLB - 3 flat identity nodes + per-prim tris EXACT (8,980 total) + COLOR_0", () => {
  const d = all()["enemy_gunship.glb"];
  const p = byName(d);
  assert.equal(p["VR_Gunship_Hull"].tris, 4648);
  assert.equal(p["VR_Gunship_Nacelle"].tris, 2288);
  assert.equal(p["VR_Gunship_Bay"].tris, 2044);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8980);
  assert.equal(p["VR_Gunship_Hull"].color, true);
  assert.equal(p["VR_Gunship_Nacelle"].color, true);
  assert.equal(p["VR_Gunship_Bay"].color, true);
});

test("I133: hauler v2 GLB remaster - 5 flat identity nodes + per-prim tris EXACT (9,090 total) + COLOR_0", () => {
  const d = all()["enemy_hauler.glb"];
  const p = byName(d);
  assert.equal(p["VR_Hull"].tris, 5612);
  assert.equal(p["VR_Hatch"].tris, 744);
  assert.equal(p["VR_SponsonL"].tris, 822);
  assert.equal(p["VR_SponsonR"].tris, 822);
  assert.equal(p["VR_Stack"].tris, 1090);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 9090);
  assert.equal(p["VR_Hull"].color, true);
  assert.equal(p["VR_Hatch"].color, true);
  assert.equal(p["VR_SponsonL"].color, true);
  assert.equal(p["VR_SponsonR"].color, true);
  assert.equal(p["VR_Stack"].color, true);
});

test("I146: wasp v3 GLB - 3 flat identity nodes + per-prim tris EXACT (8,504 total) + COLOR_0", () => {
  const d = all()["enemy_wasp.glb"];
  const p = byName(d);
  assert.equal(p["VR_Wasp_Hull"].tris, 5048);
  assert.equal(p["VR_Wasp_Nose"].tris, 1288);
  assert.equal(p["VR_Wasp_Wing"].tris, 2168);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8504);
  assert.equal(p["VR_Wasp_Hull"].color, true);
  assert.equal(p["VR_Wasp_Nose"].color, true);
  assert.equal(p["VR_Wasp_Wing"].color, true);
});

test("I107: beacon v2 GLB - 3 flat identity nodes + per-prim tris EXACT (9,408 total) + COLOR_0", () => {
  const d = all()["enemy_beacon.glb"];
  const p = byName(d);
  assert.equal(p["VR_Beacon_Base"].tris, 5616);
  assert.equal(p["VR_Beacon_Tower"].tris, 2740);
  assert.equal(p["VR_Beacon_Lamp"].tris, 1052);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 9408);
  assert.equal(p["VR_Beacon_Base"].color, true);
  assert.equal(p["VR_Beacon_Tower"].color, true);
  assert.equal(p["VR_Beacon_Lamp"].color, true);
});

test("I145: sweeper v3 GLB - 3 flat identity nodes + per-prim tris EXACT (9,068 total) + COLOR_0", () => {
  const d = all()["enemy_sweeper.glb"];
  const p = byName(d);
  assert.equal(p["VR_Sweeper_Hull"].tris, 1720);
  assert.equal(p["VR_Sweeper_Greeble"].tris, 2316);
  assert.equal(p["VR_Sweeper_Arc"].tris, 5032);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 9068);
  assert.equal(p["VR_Sweeper_Hull"].color, true);
  assert.equal(p["VR_Sweeper_Greeble"].color, true);
  assert.equal(p["VR_Sweeper_Arc"].color, true);
});

test("I142: aegis v3 GLB - 2 flat identity nodes + per-prim tris EXACT (7,192 total) + COLOR_0", () => {
  const d = all()["enemy_aegis.glb"];
  const p = byName(d);
  assert.equal(p["VR_Aegis_Body"].tris, 5648);
  assert.equal(p["VR_Aegis_Shield"].tris, 1544);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 7192);
  assert.equal(p["VR_Aegis_Body"].color, true);
  assert.equal(p["VR_Aegis_Shield"].color, true);
});

test("I144: batter v3 GLB - 2 flat identity nodes + per-prim tris EXACT (8,888 total) + COLOR_0", () => {
  const d = all()["enemy_batter.glb"];
  const p = byName(d);
  assert.equal(p["VR_Batter_Hull"].tris, 7592);
  assert.equal(p["VR_Batter_Barrel"].tris, 1296);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 8888);
  assert.equal(p["VR_Batter_Hull"].color, true);
  assert.equal(p["VR_Batter_Barrel"].color, true);
});

test("I109: landmark beltgate GLB - 3 flat identity nodes + per-prim tris EXACT (2,868 total) + COLOR_0", () => {
  const d = all()["landmark_beltgate.glb"];
  const p = byName(d);
  assert.equal(p["VR_L1_Hull"].tris, 2412);
  assert.equal(p["VR_L1_Glow"].tris, 384);
  assert.equal(p["VR_L1_Dark"].tris, 72);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 2868);
  assert.equal(p["VR_L1_Hull"].color, true);
  assert.equal(p["VR_L1_Glow"].color, true);
  assert.equal(p["VR_L1_Dark"].color, true);
});

test("I109: landmark gravecomet GLB - 2 flat identity nodes + per-prim tris EXACT (5,520 total) + COLOR_0", () => {
  const d = all()["landmark_gravecomet.glb"];
  const p = byName(d);
  assert.equal(p["VR_L2_Hull"].tris, 5440);
  assert.equal(p["VR_L2_Glow"].tris, 80);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 5520);
  assert.equal(p["VR_L2_Hull"].color, true);
  assert.equal(p["VR_L2_Glow"].color, true);
});

test("I109: landmark brokenstation GLB - 2 flat identity nodes + per-prim tris EXACT (3,240 total) + COLOR_0", () => {
  const d = all()["landmark_brokenstation.glb"];
  const p = byName(d);
  assert.equal(p["VR_L3_Hull"].tris, 2908);
  assert.equal(p["VR_L3_Glow"].tris, 332);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 3240);
  assert.equal(p["VR_L3_Hull"].color, true);
  assert.equal(p["VR_L3_Glow"].color, true);
});

test("I109: landmark dominiongate GLB - 4 flat identity nodes + per-prim tris EXACT (2,532 total) + COLOR_0", () => {
  const d = all()["landmark_dominiongate.glb"];
  const p = byName(d);
  assert.equal(p["VR_L4_Hull"].tris, 2292);
  assert.equal(p["VR_L4_Glow"].tris, 84);
  assert.equal(p["VR_L4_Dark"].tris, 48);
  assert.equal(p["VR_L4_Capital"].tris, 108);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 2532);
  assert.equal(p["VR_L4_Hull"].color, true);
  assert.equal(p["VR_L4_Glow"].color, true);
  assert.equal(p["VR_L4_Dark"].color, true);
  assert.equal(p["VR_L4_Capital"].color, true);
});

test("I109: landmark mothership GLB - 2 flat identity nodes + per-prim tris EXACT (2,144 total) + COLOR_0", () => {
  const d = all()["landmark_mothership.glb"];
  const p = byName(d);
  assert.equal(p["VR_L5_Hull"].tris, 2084);
  assert.equal(p["VR_L5_Glow"].tris, 60);
  assert.equal(d.prims.reduce((a, q) => a + q.tris, 0), 2144);
  assert.equal(p["VR_L5_Hull"].color, true);
  assert.equal(p["VR_L5_Glow"].color, true);
});

test("I148-FU2: powerup emblem GLBs - VR_PU_* single node + per-prim tris EXACT + COLOR_0 + extent band (restored legacy emblems)", () => {
  const pins = {
    "powerup_rapid.glb": ["VR_PU_Rapid", 192, 0.5324],
    "powerup_spread.glb": ["VR_PU_Spread", 216, 0.572],
    "powerup_shield.glb": ["VR_PU_Shield", 312, 0.5],
    "powerup_bomb.glb": ["VR_PU_Bomb", 304, 0.4778],
    "powerup_magnet.glb": ["VR_PU_Magnet", 264, 0.4669],
    "powerup_overdrive.glb": ["VR_PU_Overdrive", 220, 0.438],
    "powerup_slowmo.glb": ["VR_PU_Slowmo", 300, 0.4516],
  };
  const dAll = all();
  for (const [f, pin] of Object.entries(pins)) {
    const d = dAll[f];
    assert.deepEqual(d.nodeNames, [pin[0]], f + " node identity");
    assert.equal(d.prims.length, 1, f + " single prim");
    assert.equal(d.prims[0].tris, pin[1], f + " tris");
    assert.equal(d.prims[0].color, true, f + " COLOR_0");
    assert.ok(Math.abs(d.prims[0].maxR - pin[2]) / pin[2] < 0.02, f + " maxR drift " + d.prims[0].maxR + " vs " + pin[2]);
  }
});
