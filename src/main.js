// Void Runner Flight - Phase 2 core + I4 art: forward flight through a
// deterministic asteroid/comet world. The ship auto-flies forward with
// 2-axis steering; the world streams in fixed segments ahead and recycles
// behind; ramming an asteroid fragments it (Asteroids lineage).
// I10 (test enemies): Mine Drone (aimed lead shots) + Stinger (weaving,
// ram-only) stream in with the world; 3 HP, one hit per frame, R restart.
// I4 (GLB art milestone): ship v10 + asteroid L/M/S (+ B silhouette variants)
// + comet GLB swap (Blender, EXT_meshopt_compressed). Render starts procedural
// and each asset swaps in as it resolves (assetLoader.js onAsset); a failed
// load warns and keeps the procedural stand-in - no boot gate.
import * as THREE from "three";
import { CONFIG } from "./core/config.js";
import { FlightController } from "./core/flight.js";
import { createLandmarks } from "./core/landmarks.js"; // I109
import { landmarkAtmo } from "./core/landmarkAtmo.js"; // I117
import { createOnboarding, telegraphText } from "./core/onboarding.js"; // I111
import { bossWindowActive, isNarrow } from "./core/hudFade.js"; // I112: boss-window HUD fade + narrow breakpoint
import { CameraRig } from "./core/cameraRig.js";
import { AsteroidField } from "./core/asteroidField.js";
import { Combat } from "./core/combat.js";
import { Targeting } from "./core/targeting.js";
import { EnemySystem } from "./core/enemies.js";
import { WardenRun } from "./core/boss.js"; // I17
import { runSummary, fmtTime } from "./core/runStats.js"; // I18+I57
import { taRemaining, taIsOver, taUrgent, taFormat, taBestRecord } from "./core/timeAttack.js"; // I114: TA core
import { windowInfo, sectorOf, sectorOfWrap, makeEndlessEnc } from "./core/encounters.js"; // I54: atmo sector index + I63: NG+ wrap
import { telegraphFor } from "./core/telegraph.js"; // I119: encounter telegraph (pure)
import { levelTable, levelAt, levelAtWrap, bossQueue, bossQueueFrom } from "./core/levels.js"; // I57: campaign level table + I58 bossQueueFrom + I63: levelAtWrap
import { zoneAt, zoneHaze } from "./core/zones.js"; // I138: campaign zone modifiers (endless bit-identical)
import { CAMPAIGN_KEY, parseCampaign, campaignToRaw } from "./core/campaignSave.js"; // I58: checkpoint save
import { camBasis, hazardPips } from "./core/hazardPips.js"; // I55: off-screen hazard pips
import { radarBlips } from "./core/radar.js"; // I132: 360-deg threat radar (pure core)
import { aimDir, AimCone } from "./core/aimCone.js"; // I66 P1: bounded-cone pointer aim
import { createDeckAim } from "./core/deckAim.js"; // I124 P3: 2.5D combat-deck pointer pipeline
import { overflightCheck } from "./core/overflight.js"; // I125: close-above pass bonus (pure geometry, no RNG)
import { PowerUpField } from "./core/powerups.js"; // I92: power-up field (drops + timed effects)
import { parseLoadout, weaponDef, fireMulFor, dmgMulFor, boltOffsets } from "./core/loadout.js"; // I115: weapon loadout
import { createPowerupRenderer } from "./render/powerupMesh.js"; // I92: pooled emblems + letter badges
import { createSfx, createMusic } from "./render/audio.js"; // I93: power-up SFX, I95: music bed
import { intensityFor } from "./core/musicStems.js"; // I116: music stem tier
import { createMenuState, menuEvent, canContinue, parseSettings, settingsToRaw, dprCapFor } from "./core/menuState.js"; // I56: title menu state machine + settings
import { RNG } from "./core/rng.js";
import { createAssetLoader } from "./render/assetLoader.js";
import { tierFor, TIER_SPECS, sizeMulFor, DestructionBudget } from "./core/destruction.js"; // I136: archetype-tiered destruction feedback (pure core)

// ---------- renderer + scene ----------
const app = document.getElementById("app");
// I135: dual renderer arm. Default = classic WebGLRenderer (bit-identical behavior; the
// webgpu bundle is never fetched). ?fx=webgpu = experimental opt-in: WebGPURenderer with a
// graceful fallback - ANY failure (no navigator.gpu, init failure) falls back to the standard
// WebGLRenderer so the page can never fail to boot. Visuals on the webgpu arm are a later iter.
const FX_ARM = (new URLSearchParams(location.search).get("fx")) || "webgl";
let renderer;
let rendererArm;
if (FX_ARM === "webgpu") {
  rendererArm = "webgl-fallback";
  try {
    if (!navigator.gpu) throw new Error("navigator.gpu missing");
    const { WebGPURenderer } = await import("three/webgpu"); // dynamic: default arm never parses the 1.35 MB webgpu bundle
    renderer = new WebGPURenderer({ antialias: true });
    await renderer.init();
    rendererArm = "webgpu";
  } catch (err) {
    console.warn("[I135] webgpu arm unavailable, falling back to WebGL:", err && err.message || err);
    renderer = new THREE.WebGLRenderer({ antialias: true });
  }
} else {
  if (FX_ARM !== "webgl") console.warn("[I135] unrecognized ?fx=" + FX_ARM + "; using default WebGL arm");
  renderer = new THREE.WebGLRenderer({ antialias: true });
  rendererArm = "webgl";
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060f);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 600);
const _rollQ = new THREE.Quaternion(); // I39: world-z bank roll, premultiplied onto the lookAt pose
const _rollAxis = new THREE.Vector3();

// Skybox (fails soft to the background color).
new THREE.TextureLoader().load(
  "./assets/skybox_equirect.jpg",
  (tex) => { tex.mapping = THREE.EquirectangularReflectionMapping; scene.background = tex; },
  undefined,
  () => { /* keep the color background */ }
);
scene.backgroundRotation.set(0, 2.0, 0); // I97: skybox yaw 2.0 (sweep97: band sweeps diagonal through forward view; 0=none, 1.5=band right, 2.5=flat, pi=red); debug skyRotSet for A/B

// ---------- lights ----------
const dir = new THREE.DirectionalLight(0xbfd4ff, 1.4);
dir.position.set(10, 14, -12); // I75: sun high BEHIND the chase cam -> camera-facing rock/enemy faces lit (was (6,10,8): rocks ahead backlit, camera side ambient-only = black silhouettes)
scene.add(dir);
const amb = new THREE.AmbientLight(0x223344, 2.2); // I75: readable shadow-side floor (1.2 left rocks ambient-only black)
scene.add(amb);

// ---------- atmosphere (I54, render-only): fog + 3-layer starfield + nebulae + dust ----------
scene.fog = new THREE.Fog(0x04060f, 58, 300); // I69 P3: deeper fog keeps the 40-100 u mid-field readable (depth cue on geometry only; sky layers set fog:false)
const _starSprite = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); // I97: soft round point sprite - the photo skybox (I96) reads cleaner than square gl points
function starLayer(n, span, behind, halfX, halfY, size, opacity, base, seed) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const rp = new RNG(seed);
  const rc = new RNG(seed + 100000);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rp.range(-halfX, halfX);
    pos[i * 3 + 1] = rp.range(-halfY, halfY);
    pos[i * 3 + 2] = rp.range(-behind, span - behind);
    const u = rc.next();
    let cr, cg, cb;
    if (u < 0.55) { cr = 0.75; cg = 0.83; cb = 1.0; }
    else if (u < 0.85) { cr = 1.0; cg = 1.0; cb = 1.0; }
    else { cr = 1.0; cg = 0.85; cb = 0.67; }
    const j = 0.82 + 0.18 * rc.next();
    col[i * 3] = cr * j; col[i * 3 + 1] = cg * j; col[i * 3 + 2] = cb * j;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  ensureUV(geo); // I135 P4: webgpu point-sprite uv compat
  const mat = new THREE.PointsMaterial({ size, transparent: true, opacity, vertexColors: true, color: base, depthWrite: false, fog: false, sizeAttenuation: true, map: _starSprite }); // I97: round sprite
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { pos, geo, mat, pts, span, behind, n };
}
const STAR_FAR = starLayer(650, 700, 250, 340, 300, 0.45, 0.3, 0x8fa8d8, 777001); // I97: photo skybox carries the base starfield // P1: far layer, z -250..450
const STAR_MID = starLayer(900, 600, 250, 300, 250, 0.7, 0.55, 0xcfe0ff, 1234567); // I97: photo skybox carries the base starfield // P1: old 900-pt layout + seed (positions identical to pre-I54)
const STAR_NEAR = starLayer(280, 300, 60, 60, 60, 1.15, 0.9, 0xffffff, 777002); // I97: photo skybox carries the base starfield // P1: near layer, z -60..240
STAR_FAR.driftK = 0.5; STAR_MID.driftK = 1.0; STAR_NEAR.driftK = 1.5; // I72 P1: per-layer drift multipliers (near streams fastest)
STAR_FAR.parK = 0.3; STAR_MID.parK = 0.8; STAR_NEAR.parK = 1.5; // I81: altitude parallax factors - the starfield shears against the ship's climb/dive (near moves most)
const DUST_N = 240, DUST_X = 30, DUST_Y = 22, DUST_ZB = 20, DUST_ZA = 60; // P4: 60x44x80 box following the ship
const dustPos = new Float32Array(DUST_N * 3);
{
  const dr = new RNG(777003);
  for (let i = 0; i < DUST_N; i++) {
    dustPos[i * 3] = dr.range(-DUST_X, DUST_X);
    dustPos[i * 3 + 1] = dr.range(-DUST_Y, DUST_Y);
    dustPos[i * 3 + 2] = dr.range(-DUST_ZB, DUST_ZA);
  }
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
ensureUV(dustGeo); // I135 P4: webgpu point-sprite uv compat
const dustMat = new THREE.PointsMaterial({ size: 0.3, color: 0x9db4ff, transparent: true, opacity: 0.28, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, map: _starSprite }); // I97: round sprite
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
scene.add(dust);
// I124 P6a/P6b: combat-deck cues - faint longitudinal side rails + transverse range ticks (reference
// height, NOT a floor) and soft L/M rock ground shadows (depth cue). Render-only, +3 draw calls.
const DECK_HW = CONFIG.flight.bounds.halfW;
const deckGroup = new THREE.Group();
const deckRails = (() => { const rp = new Float32Array([ -DECK_HW, 0.05, -40, -DECK_HW, 0.05, 140,  DECK_HW, 0.05, -40,  DECK_HW, 0.05, 140 ]); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(rp, 3)); ensureUV(g); const m = new THREE.LineBasicMaterial({ color: 0x35c8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); const rs = new THREE.LineSegments(g, m); rs.frustumCulled = false; return rs; })();
deckGroup.add(deckRails);
const deckTicks = (() => { const g = new THREE.PlaneGeometry(3.2, 0.28); g.rotateX(-Math.PI / 2); const m = new THREE.MeshBasicMaterial({ color: 0x35c8ff, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); const N = 14; const tk = new THREE.InstancedMesh(g, m, N); tk.frustumCulled = false; const mm = new THREE.Matrix4(); for (let i = 0; i < N; i++) { mm.setPosition(0, 0.04, 12 + i * 12); tk.setMatrixAt(i, mm); } tk.instanceMatrix.needsUpdate = true; return tk; })();
deckGroup.add(deckTicks);
scene.add(deckGroup);
const _shadowTex = (function () { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const rg = g.createRadialGradient(32, 32, 2, 32, 32, 32); rg.addColorStop(0, "rgba(0,0,0,0.55)"); rg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t; })();
const _shadowGeo = new THREE.PlaneGeometry(2, 2); _shadowGeo.rotateX(-Math.PI / 2);
const _shadowMat = new THREE.MeshBasicMaterial({ map: _shadowTex, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
const rockShadows = new THREE.InstancedMesh(_shadowGeo, _shadowMat, 16); rockShadows.frustumCulled = false; scene.add(rockShadows);
const _shM4 = new THREE.Matrix4();
// I69 P2: parallax dust belts - world-anchored slabs at fixed altitudes below/above the
// flight plane; the ship climbs/descends past them (stronger height cue than the y=0 dust).
function dustBelt(n, yFix, size, opacity, color, seed) {
  const pos = new Float32Array(n * 3);
  const rp = new RNG(seed);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rp.range(-DUST_X, DUST_X);
    pos[i * 3 + 1] = rp.range(-4, 4); // thin slab around the anchor altitude
    pos[i * 3 + 2] = rp.range(-DUST_ZB, DUST_ZA);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  ensureUV(geo); // I135 P4: webgpu point-sprite uv compat
  const mat = new THREE.PointsMaterial({ size, color, transparent: true, opacity, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { pos, geo, n, yFix, pts };
}
const DUST_DEEP = dustBelt(160, -16, 0.42, 0.22, 0x8aa0c8, 777004); // I69 P2: low belt (below the flight plane)
const DUST_HIGH = dustBelt(120, +14, 0.28, 0.18, 0xb8c8e8, 777005); // I69 P2: high belt (above the flight plane)
const nebCv = document.createElement("canvas"); // I59 P1: shared 256x256 structured nebula (organic clusters + filaments)
nebCv.width = 256; nebCv.height = 256;
{
  const nc = nebCv.getContext("2d");
  const nr2 = new RNG(777101);
  let bx = nr2.range(70, 186), by = nr2.range(70, 186); // loose cluster walk
  for (let i = 0; i < 48; i++) {
    bx += nr2.range(-26, 26); by += nr2.range(-26, 26);
    const r = nr2.range(18, 70), a = nr2.range(0.05, 0.16);
    const g = nc.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, "rgba(255,255,255," + a.toFixed(3) + ")");
    g.addColorStop(0.6, "rgba(255,255,255," + (a * 0.45).toFixed(3) + ")");
    g.addColorStop(1, "rgba(255,255,255,0)");
    nc.fillStyle = g;
    nc.beginPath(); nc.arc(bx, by, r, 0, 6.2832); nc.fill();
  }
  for (let i = 0; i < 3; i++) { // bright star-cluster specks
    const sx = nr2.range(20, 236), sy = nr2.range(20, 236), sr = nr2.range(1.5, 3.5);
    const g2 = nc.createRadialGradient(sx, sy, 0, sx, sy, sr * 4);
    g2.addColorStop(0, "rgba(255,255,255,0.9)");
    g2.addColorStop(0.3, "rgba(255,255,255,0.35)");
    g2.addColorStop(1, "rgba(255,255,255,0)");
    nc.fillStyle = g2;
    nc.beginPath(); nc.arc(sx, sy, sr * 4, 0, 6.2832); nc.fill();
  }
  nc.globalCompositeOperation = "destination-out"; // dark filaments: holes through the glow
  for (let i = 0; i < 3; i++) {
    const fx = nr2.range(30, 226), fy = nr2.range(30, 226), fl = nr2.range(50, 110), fw = nr2.range(4, 9);
    nc.save();
    nc.translate(fx, fy); nc.rotate(nr2.range(0, 6.2832));
    const g3 = nc.createLinearGradient(-fl, 0, fl, 0);
    g3.addColorStop(0, "rgba(255,255,255,0)");
    g3.addColorStop(0.5, "rgba(255,255,255," + nr2.range(0.2, 0.35).toFixed(2) + ")");
    g3.addColorStop(1, "rgba(255,255,255,0)");
    nc.fillStyle = g3;
    nc.fillRect(-fl, -fw, fl * 2, fw * 2);
    nc.restore();
  }
}
const nebTex = new THREE.CanvasTexture(nebCv);
// I59 P2: per-sector procedural vistas - far silhouettes ahead of the ship (unlit vertex colors, 0 lighting cost)
function tintGeo(geo, c1, c2, pattern) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(c1), b = new THREE.Color(c2), tmp = new THREE.Color();
  let miny = Infinity, maxy = -Infinity;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < miny) miny = y; if (y > maxy) maxy = y; }
  const span = Math.max(1e-6, maxy - miny);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (pattern === "band") tmp.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(((y - miny) / span) * 14 + (x + z) * 0.05));
    else if (pattern === "gasband") tmp.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(((y - miny) / span) * 26 + Math.sin(x * 0.12) * 2.2 + Math.sin(z * 0.09) * 1.8)); // I72 P2: gas-giant latitude bands w/ turbulent edges
    else if (pattern === "noise") tmp.copy(a).lerp(b, 0.5 + 0.25 * (Math.sin(x * 0.35) + Math.cos(y * 0.4 + z * 0.3)));
    else if (pattern === "slit") { const t = (y - miny) / span; tmp.copy(a).lerp(b, (t > 0.3 && t < 0.38) || (t > 0.6 && t < 0.68) ? 1 : 0.07); }
    else tmp.copy(a);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}
const VISTA_Z = 460, VISTA_OP = 0.85; // I59 P2: camera-anchored ahead (far 600 keeps full spin-rotated extent in frustum)
const vistas = [];
{
  const vr = new RNG(592026);
  const mkVista = (ox, oy, build) => {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide });
    build(g, m);
    g.userData = { mat: m, op: 0, opTarget: 0, spin: vr.range(0.02, 0.05), ox: ox, oy: oy };
    scene.add(g);
    vistas.push(g);
  };
  mkVista(120, 45, (g, m) => { // V0 OUTER ASTEROID BELT - banded gas giant + 2 rings + moon (I72 P2; no RNG draws - V1-V4 bit-identical)
    const body = new THREE.Mesh(tintGeo(new THREE.IcosahedronGeometry(60, 3), 0xb8c4e0, 0x4a5578, "gasband"), m);
    const ring1 = new THREE.Mesh(tintGeo(new THREE.TorusGeometry(85, 4, 5, 26), 0xc8d0e8, 0x6a7598, "noise"), m);
    ring1.rotation.x = 1.25; ring1.rotation.y = 0.2;
    const ring2 = new THREE.Mesh(tintGeo(new THREE.TorusGeometry(106, 8, 5, 30), 0xa8b2d0, 0x565f80, "noise"), m);
    ring2.rotation.x = 1.22; ring2.rotation.y = 0.18;
    const moon = new THREE.Mesh(tintGeo(new THREE.IcosahedronGeometry(7, 1), 0x8a94b0, 0x525c78, "noise"), m);
    moon.position.set(-95, 28, 40);
    g.add(body, ring1, ring2, moon);
  });
  mkVista(-150, 20, (g, m) => { // V1 COMET GRAVEYARD - shattered mega-comet
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(tintGeo(new THREE.IcosahedronGeometry(vr.range(14, 34), i === 0 ? 1 : 0), 0xd8f4ff, 0x2dd4bf, "noise"), m);
      sh.position.set(vr.range(-70, 70), vr.range(-30, 30), vr.range(-20, 20));
      sh.rotation.set(vr.range(0, 3), vr.range(0, 3), vr.range(0, 3));
      g.add(sh);
    }
  });
  mkVista(140, -35, (g, m) => { // V2 ABANDONED FRONTIER - derelict ring station
    const ring = new THREE.Mesh(tintGeo(new THREE.TorusGeometry(55, 6, 6, 24), 0x8a6a3a, 0xc89050, "noise"), m);
    ring.rotation.x = 1.1;
    const core = new THREE.Mesh(tintGeo(new THREE.CylinderGeometry(12, 12, 44, 10, 4), 0x7a5a30, 0xb07840, "band"), m);
    g.add(ring, core);
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(tintGeo(new THREE.CylinderGeometry(1.5, 2.5, 46, 5, 2), 0x6a5a40, 0x906838, "solid"), m);
      const ang = (i / 3) * Math.PI * 2 + vr.range(-0.3, 0.3);
      st.position.set(Math.cos(ang) * 28, 0, Math.sin(ang) * 28);
      st.rotation.z = (i === 1 ? -0.7 : 0.35) * (i % 2 ? 1 : -1); // broken, snapped off-center
      g.add(st);
    }
  });
  mkVista(-60, 60, (g, m) => { // V3 ENEMY-CONTROLLED - fortress gate: 3 tapered monoliths w/ bright slit bands
    for (let i = 0; i < 3; i++) {
      const mo = new THREE.Mesh(tintGeo(new THREE.CylinderGeometry(10, 22, 120, 4, 6), 0x2a1a3a, 0xc0a0ff, "slit"), m);
      mo.position.set((i - 1) * 55, 0, 0);
      mo.rotation.y = Math.PI / 4;
      g.add(mo);
    }
  });
  mkVista(40, -15, (g, m) => { // V4 MOTHERSHIP TERRITORY - looming mothership wedge + glowing porthole band
    const hull = new THREE.Mesh(tintGeo(new THREE.CylinderGeometry(2, 90, 260, 3, 2), 0x3a1512, 0x8a2a1a, "noise"), m);
    hull.rotation.z = Math.PI / 2;
    const band = new THREE.Mesh(tintGeo(new THREE.BoxGeometry(230, 6, 26), 0xff5a2a, 0xffb08a, "solid"), m);
    band.position.y = 18;
    g.add(hull, band);
  });
}const NEB_ZB = 120, NEB_ZA = 420;
const nebs = [];
{
  const nr = new RNG(777);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex, transparent: true, opacity: 0.06 + 0.02 * (i % 3), depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    sp.scale.setScalar(160 + 100 * nr.next());
    sp.position.set(nr.range(-260, 260), nr.range(-140, 140), nr.range(NEB_ZB, NEB_ZA));
    sp.userData = { sec: -1 };
    scene.add(sp);
    nebs.push(sp);
  }
}
const NEB_PZB = 260, NEB_PZA = 560; // I99: photo nebulae - farther parallax layer (camera.far = 600)
const nebsP = [];
{
  const nebPTex = new THREE.TextureLoader().load("assets/neb_orion.jpg"); // I99: PD Hubble M42 (NASA/ESA/Hubble), white-on-black for sector tint
  const nr = new RNG(888);
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebPTex, transparent: true, opacity: 0.15 + 0.045 * (i % 3), depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    sp.scale.setScalar(340 + 140 * nr.next());
    sp.position.set(nr.range(-320, 320), nr.range(-180, 180), nr.range(NEB_PZB, NEB_PZA));
    sp.userData = { sec: -1 };
    scene.add(sp);
    nebsP.push(sp);
  }
}

const ATMO_T = 1.2; // P6: ~1.2 s time constant, ~2.5 s to 90%
const atmo = {
  sector: -1, force: null, fading: 0,
  drift: 0, // I72 P1: per-sector starfield stream drift (u/s, damped; 0 = no-op)
  fogC: new THREE.Color(0x04060f), fogN: 58, fogF: 300, // I69 P3: deeper fog
  starC: new THREE.Color(0xcfe0ff), dirC: new THREE.Color(0xbfd4ff), dirI: 1.4,
  ambC: new THREE.Color(0x223344), neb1: new THREE.Color(0x2a4a8a), neb2: new THREE.Color(0x8a6a2a), nebO: 1, // I82: per-sector nebula opacity scale
  rockC: new THREE.Color(0x8d8272), cometC: new THREE.Color(0xcfd8e6), // I101: per-sector rock/comet tint (damped, render-only)
  lmW: 0, lmIdx: -1, lmFogC: new THREE.Color(0x000000), lmN: 0, lmF: 0, lmNeb1: new THREE.Color(0x000000), lmNeb2: new THREE.Color(0x000000), // I117: per-landmark accent (pre-allocated, render-only)
  tgt: null,
};
function atmoTarget(sec) {
  const a = CONFIG.encounters.sectors[sec].atmo;
  atmo.tgt = {
    fogC: new THREE.Color(a.fog[0]), fogN: a.fog[1], fogF: a.fog[2],
    starC: new THREE.Color(a.star), dirC: new THREE.Color(a.dir[0]), dirI: a.dir[1],
    ambC: new THREE.Color(a.amb), neb1: new THREE.Color(a.neb[0]), neb2: new THREE.Color(a.neb[1]), nebO: Number.isFinite(a.nebO) ? a.nebO : 1, // I82
    drift: Number.isFinite(a.drift) ? a.drift : 0, // I72 P1: missing/non-number -> 0 (no-op)
    rockC: new THREE.Color(a.rock || 0x8d8272), cometC: new THREE.Color(a.comet || 0xcfd8e6), // I101: fallback = sector-0 base (bit-identity)
  };
}
function atmoStep(dt, sec, shipZ) { // I117: shipZ for landmark accent range
  const s = atmo.force === null ? sec : atmo.force;
  if (s !== atmo.sector) {
    atmo.sector = s;
    atmo.fading = 1;
    atmoTarget(s);
    for (let i = 0; i < vistas.length; i++) vistas[i].userData.opTarget = i === s ? VISTA_OP : 0; // I59 P2: crossfade the sector vista in
    const rr = new RNG(0x5e01000 + s);
    for (let i = 0; i < nebs.length; i++) {
      if (i % 2 === 1) { nebs[i].position.x = rr.range(-260, 260); nebs[i].position.y = rr.range(-140, 140); }
      nebs[i].userData.sec = s;
    }
    for (let i = 0; i < nebsP.length; i++) {
      if (i % 2 === 1) { nebsP[i].position.x = rr.range(-320, 320); nebsP[i].position.y = rr.range(-180, 180); }
      nebsP[i].userData.sec = s;
    }
  }
  atmo.fading = Math.max(0, atmo.fading - dt / 1.5);
  const t = atmo.tgt;
  const k = 1 - Math.exp(-dt / ATMO_T);
  atmo.fogC.lerp(t.fogC, k); atmo.fogN += (t.fogN - atmo.fogN) * k; atmo.fogF += (t.fogF - atmo.fogF) * k;
  atmo.starC.lerp(t.starC, k); atmo.dirC.lerp(t.dirC, k); atmo.dirI += (t.dirI - atmo.dirI) * k;
  atmo.drift += (t.drift - atmo.drift) * k; // I72 P1: damped drift (same ATMO_T time constant)
  atmo.nebO += (t.nebO - atmo.nebO) * k; // I82: damped nebula opacity scale
  atmo.ambC.lerp(t.ambC, k); atmo.neb1.lerp(t.neb1, k); atmo.neb2.lerp(t.neb2, k);
  atmo.rockC.lerp(t.rockC, k); atmo.cometC.lerp(t.cometC, k); // I101: damped per-sector rock/comet tint (same ATMO_T)  const lm = landmarkAtmo(landmarks.items, shipZ, CONFIG); // I117: per-landmark accent (pure core, no RNG)  if (lm && lm.idx !== atmo.lmIdx) {    const a = CONFIG.landmarks.atmo[lm.idx];    atmo.lmIdx = lm.idx;    atmo.lmFogC.setHex(a.fog[0]); atmo.lmN = a.fog[1]; atmo.lmF = a.fog[2];    atmo.lmNeb1.setHex(a.neb[0]); atmo.lmNeb2.setHex(a.neb[1]);  }  const lmWt = lm ? lm.weight : 0;  atmo.lmW += (lmWt - atmo.lmW) * k; if (lmWt === 0 && atmo.lmW < 0.001) atmo.lmW = 0; // I117: snap to exact 0 -> bit-identical when out of range
  scene.fog.color.copy(atmo.fogC); scene.fog.near = atmo.fogN; scene.fog.far = atmo.fogF;  if (atmo.lmW > 0.001) { scene.fog.color.lerp(atmo.lmFogC, atmo.lmW); scene.fog.near = atmo.fogN + (atmo.lmN - atmo.fogN) * atmo.lmW; scene.fog.far = atmo.fogF + (atmo.lmF - atmo.fogF) * atmo.lmW; } // I117
  dir.color.copy(atmo.dirC); dir.intensity = atmo.dirI;
  amb.color.copy(atmo.ambC);
  rockMat.color.copy(atmo.rockC); cometMat.color.copy(atmo.cometC); // I101: shared singletons - 0 extra draw calls, 0 core sim
  STAR_FAR.mat.color.copy(atmo.starC); STAR_MID.mat.color.copy(atmo.starC); STAR_NEAR.mat.color.copy(atmo.starC);
  STAR_NEAR.mat.opacity = 0.9 + 0.05 * Math.sin(performance.now() * 0.0009); // P1: breathing twinkle, ~7 s
  dustMat.color.copy(atmo.starC);
  for (let i = 0; i < nebs.length; i++) {
    const m = nebs[i].material;
    m.color.copy(i % 2 === 0 ? atmo.neb1 : atmo.neb2);
    if (atmo.lmW > 0.001) m.color.lerp(i % 2 === 0 ? atmo.lmNeb1 : atmo.lmNeb2, atmo.lmW); // I117
    m.opacity = (0.06 + 0.02 * (i % 3)) * (i % 2 === 1 ? 1 - 0.65 * atmo.fading : 1) * atmo.nebO; // I82
  }
  for (let i = 0; i < nebsP.length; i++) {
    const m = nebsP[i].material;
    m.color.copy(i % 2 === 0 ? atmo.neb1 : atmo.neb2);
    if (atmo.lmW > 0.001) m.color.lerp(i % 2 === 0 ? atmo.lmNeb1 : atmo.lmNeb2, atmo.lmW); // I117
    m.opacity = (0.15 + 0.045 * (i % 3)) * (i % 2 === 1 ? 1 - 0.65 * atmo.fading : 1) * atmo.nebO; // I99
  }
}

// ---------- ship (procedural stand-in + ship v10 GLB swap, I4) ----------
// Model-space contract (parity with the E:\Game ship v10 GLB): nose = +Z (the
// flight direction of travel), wings along X. The GLB is fitted so its x-span
// equals SHIP_SPAN and re-centered on the origin; no rotation is applied.
const SHIP_SPAN = 4.2;

function ensureUV(geo) { // I135 P4 compat: the webgpu arm samples point-sprite maps through the
  // geometry uv (WebGL uses gl_PointCoord in-fragment). Position-only custom geoms
  // (star/dust layers, deck rails) have no uv -> TSL AttributeNode warns + falls back
  // to const 0 = the sprite transparent corner = invisible points. Fill (0.5,0.5)
  // = sprite center (opaque white); the WebGL path never reads the attribute.
  if (!geo.getAttribute("uv")) {
    const n = geo.getAttribute("position").count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[i * 2] = 0.5; uv[i * 2 + 1] = 0.5; }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  return geo;
}

function ensureWhiteColors(geo) {
  // The ship / rock / comet materials read vertex colors (three GLTFLoader
  // maps the glTF COLOR_0 attribute to the runtime name "color"; Blender bakes
  // per-vertex value fills on some primitives only). White (1,1,1) is the
  // identity multiplier: primitives without a bake render at the material color.
  if (geo.hasAttribute("color")) return;
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = 1; c[i * 3 + 1] = 1; c[i * 3 + 2] = 1; }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
}

const hullMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, roughness: 0.45, metalness: 0.6, vertexColors: true });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a4656, roughness: 0.6, metalness: 0.5, vertexColors: true });
const cockpitMat = new THREE.MeshStandardMaterial({ color: 0x1b3a55, emissive: 0x35c8ff, emissiveIntensity: 1.6, roughness: 0.4, vertexColors: true });
const glowMat = new THREE.MeshStandardMaterial({ color: 0x1b3a55, emissive: 0x35c8ff, emissiveIntensity: 1.6, roughness: 0.4, vertexColors: true });
const consoleTrimMat = new THREE.MeshStandardMaterial({ color: 0x1b3a55, emissive: 0x35c8ff, emissiveIntensity: 0.85, roughness: 0.4, vertexColors: true }); // I81: dim cockpit console trim (the full-bright slab filled the FPV lower frame)

function buildShip() {
  const g = new THREE.Group();
  // I4: the procedural parts live in a shipBody sub-group so the GLB swap
  // replaces the whole stand-in (the point light stays on the parent group).
  const body = new THREE.Group();
  g.add(body);
  const bodyGeo = new THREE.CylinderGeometry(0.55, 0.75, 2.6, 10);
  bodyGeo.rotateX(Math.PI / 2);
  ensureWhiteColors(bodyGeo);
  const bm = new THREE.Mesh(bodyGeo, hullMat);
  body.add(bm);
  const noseGeo = new THREE.ConeGeometry(0.55, 1.4, 10);
  noseGeo.rotateX(Math.PI / 2);
  ensureWhiteColors(noseGeo);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.position.z = 2.0;
  body.add(nose);
  const wingGeo = new THREE.BoxGeometry(5.2, 0.12, 1.5);
  ensureWhiteColors(wingGeo);
  const wing = new THREE.Mesh(wingGeo, darkMat);
  wing.position.set(0, -0.1, 0.2);
  body.add(wing);
  const finGeo = new THREE.BoxGeometry(0.1, 1.0, 1.2);
  ensureWhiteColors(finGeo);
  const fin = new THREE.Mesh(finGeo, darkMat);
  fin.position.set(0, 0.7, -1.0);
  body.add(fin);
  const engGeo = new THREE.CylinderGeometry(0.42, 0.5, 0.5, 10);
  engGeo.rotateX(Math.PI / 2);
  ensureWhiteColors(engGeo);
  const eng = new THREE.Mesh(engGeo, glowMat);
  eng.position.z = -1.6;
  body.add(eng);
  const light = new THREE.PointLight(0x46c8ff, 8, 18, 2);
  light.position.set(0, 0, -2.2);
  g.add(light);
  g.userData.body = body;
  g.userData.light = light;
  return g;
}

// ---------- I39: cockpit frame - the ship's own canopy / console / nose around the FPV eye ----------
// ~7 low-poly boxes in the cockpit-camera local space (eye = origin, looking down +z), reusing
// the ship materials. Placed each frame as an exact copy of the cockpit camera transform (rigid,
// zero lag by construction); hidden entirely in chase mode.
function buildCockpitFrame() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    ensureWhiteColors(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(3.4, 0.5, 1.5), hullMat, 0, -0.82, 1.25, -0.26, 0, 0); // nose deck band (in front of the eye: camera looks down world +z)
  add(new THREE.BoxGeometry(2.3, 0.32, 0.7), darkMat, 0, -0.6, 0.95, -0.18, 0, 0); // instrument console (rises away from the pilot)
  add(new THREE.BoxGeometry(1.9, 0.03, 0.12), consoleTrimMat, 0, -0.412, 1.0, -0.18, 0, 0); // I81: thin glowing trim strip along the console top (the old 2.2x0.5 full-bright slab filled the FPV lower frame with cyan)
  const instAmber = new THREE.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffb04a, emissiveIntensity: 0.9, roughness: 0.5, vertexColors: true }); // I83: warm instrument light
  const instCyan = new THREE.MeshStandardMaterial({ color: 0x0a2a3a, emissive: 0x35c8ff, emissiveIntensity: 1.1, roughness: 0.5, vertexColors: true }); // I83: cool instrument light
  add(new THREE.BoxGeometry(0.06, 0.05, 0.02), instAmber, -0.55, -0.52, 0.99); // I83: amber instrument light (off-center, clear of the aim corridor)
  add(new THREE.BoxGeometry(0.06, 0.05, 0.02), instCyan, 0.55, -0.52, 0.99); // I83: cyan instrument light
  add(new THREE.BoxGeometry(0.22, 1.6, 0.5), darkMat, -1.08, -0.05, 1.0, 0, 0, 0.5); // left canopy pillar
  add(new THREE.BoxGeometry(0.22, 1.6, 0.5), darkMat, 1.08, -0.05, 1.0, 0, 0, -0.5); // right canopy pillar
  add(new THREE.BoxGeometry(2.8, 0.14, 0.35), darkMat, 0, 0.56, 1.0, 0, 0, 0); // top header bar
  add(new THREE.BoxGeometry(0.16, 0.9, 0.3), darkMat, -0.86, -0.05, 1.02, 0, 0, 0.28); // I77 P5: left side strut (leans in, matches the canopy pillar)
  add(new THREE.BoxGeometry(0.16, 0.9, 0.3), darkMat, 0.86, -0.05, 1.02, 0, 0, -0.28); // I77 P5: right side strut
  add(new THREE.BoxGeometry(0.5, 0.34, 0.5), hullMat, -0.78, -0.52, 0.98, 0, 0, -0.12); // I77 P5: left cheek panel (nose presence, clear of the center aim corridor)
  add(new THREE.BoxGeometry(0.5, 0.34, 0.5), hullMat, 0.78, -0.52, 0.98, 0, 0, 0.12); // I77 P5: right cheek panel
const barrelGroup = new THREE.Group(); // I69 P4: gun barrels - bonnet view: the cockpit shows part of your own ship
for (const sx of [-1, 1]) {
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.0, 8), darkMat);
ensureWhiteColors(barrel.geometry);
barrel.position.set(sx * 0.17, -0.30, 0.5);
barrel.rotation.x = Math.PI / 2 + 0.05; // +z, slight down-pitch
barrelGroup.add(barrel);
const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.14), hullMat);
ensureWhiteColors(muzzle.geometry);
muzzle.position.set(sx * 0.17, -0.315, 1.02);
barrelGroup.add(muzzle);
}
g.add(barrelGroup);
g.userData.barrels = barrelGroup;
  g.visible = false;
  return g;
}
const cockpitFrame = buildCockpitFrame();
const _barrelDir = new THREE.Vector3(); const _barrelQuat = new THREE.Quaternion(); // I69 P4: barrel aim scratch
scene.add(cockpitFrame);

const shipMesh = buildShip();
scene.add(shipMesh);

// I4: swap the procedural stand-in for the ship v10 GLB. Disposes the
// procedural geometries (the shared palette materials stay alive - they are
// re-assigned to the GLB primitives below), maps the GLB node names onto the
// in-code ship palette, fits to SHIP_SPAN (x), re-centers on the origin, and
// re-anchors the engine point light behind the scaled hull.
function setShipGLB(object) {
  const body = shipMesh.userData.body;
  while (body.children.length) {
    const c = body.children[0];
    body.remove(c);
    if (c.geometry) c.geometry.dispose();
  }
  object.traverse((n) => {
    if (!n.isMesh) return;
    ensureWhiteColors(n.geometry);
    const nm = n.name || "";
    if (nm.indexOf("Cockpit") !== -1) n.material = cockpitMat;
    else if (nm.indexOf("Wing") !== -1 || nm.indexOf("Fin") !== -1) n.material = darkMat;
    else if (nm.indexOf("Engine") !== -1 || nm.indexOf("Nozzle") !== -1) n.material = glowMat;
    else n.material = hullMat;
  });
  const wrap = new THREE.Group();
  wrap.add(object);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const s = SHIP_SPAN / size.x;
  wrap.scale.setScalar(s);
  wrap.position.set(-center.x * s, -center.y * s, -center.z * s);
  body.add(wrap);
  shipMesh.userData.light.position.set(0, 0, -size.z * s * 0.5 - 0.3);
}

// ---------- hazard pools (one geometry + material per size class / comet) ----------
function rockGeo(v) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.attributes.position;
  const rr = new RNG(777 + v * 13);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const d = 1 + rr.range(-0.18, 0.22);
    p.setXYZ(i, (x / l) * d, (y / l) * d, (z / l) * d);
  }
  geo.computeVertexNormals();
  ensureWhiteColors(geo);
  return geo;
}
const procRock = { L: rockGeo(0), M: rockGeo(1), S: rockGeo(2) };
const procComet = new THREE.OctahedronGeometry(1, 0);
procComet.scale(0.7, 0.7, 2.4);
ensureWhiteColors(procComet);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 0.95, metalness: 0.05, vertexColors: true });
// I100: triplanar CC0 rock albedo detail (assets/rock_albedo.jpg, Poly Haven 'Moon Flat Macro 01' CC0)
const rockAlbedoTex = new THREE.TextureLoader().load("assets/rock_albedo.jpg");
rockAlbedoTex.colorSpace = THREE.SRGBColorSpace;
rockAlbedoTex.wrapS = rockAlbedoTex.wrapT = THREE.ClampToEdgeWrapping;
rockAlbedoTex.anisotropy = 4;
const rockFx = { strength: 0.7, gain: 4.0, scale: 1.2, normalStrength: 0.5 }; // I100 triplanar params + I102 normal detail (normalStrength A/B-tuned in smoke102)
// I102: triplanar CC0 rock NORMAL detail (assets/rock_normal.jpg, Poly Haven 'Moon 02' CC0) - micro-relief ON TOP of the geometry normals
const rockNormalTex = new THREE.TextureLoader().load("assets/rock_normal.jpg");
rockNormalTex.colorSpace = THREE.NoColorSpace;
rockNormalTex.wrapS = rockNormalTex.wrapT = THREE.RepeatWrapping;
rockNormalTex.anisotropy = 4;
let rockShader = null;
const rockVtCommon = `#include <common>
varying vec3 vRockWPos;
varying vec3 vRockWN;`;
const rockVtBeginV = `#include <begin_vertex>
vRockWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`;
const rockVtBeginN = `#include <beginnormal_vertex>
vRockWN = normalize( mat3( modelMatrix ) * objectNormal );`;
const rockFgCommon = `#include <common>
uniform sampler2D uRockTex;
uniform float uRockScale;
uniform float uRockStrength;
uniform float uRockGain;
uniform sampler2D uRockNormalTex;
uniform float uRockNormalStrength;
varying vec3 vRockWPos;
varying vec3 vRockWN;`;
const rockFgColor = `#include <color_fragment>
{
  vec3 rwP = vRockWPos * uRockScale;
  vec3 rwN = abs( normalize( vRockWN ) );
  rwN = rwN / ( rwN.x + rwN.y + rwN.z + 1e-4 );
  vec3 rwTri = texture2D( uRockTex, rwP.yz ).rgb * rwN.x
             + texture2D( uRockTex, rwP.xz ).rgb * rwN.y
             + texture2D( uRockTex, rwP.xy ).rgb * rwN.z;
  diffuseColor.rgb *= mix( vec3(1.0), rwTri * uRockGain, uRockStrength );
}`;
const rockFgNormal = `#include <normal_fragment_maps>
{
  vec3 rwNP = vRockWPos * uRockScale;
  vec3 rwNN = abs( normalize( vRockWN ) );
  rwNN = rwNN / ( rwNN.x + rwNN.y + rwNN.z + 1e-4 );
  float rwS = uRockNormalStrength;
  vec2 rwNYz = ( texture2D( uRockNormalTex, rwNP.yz ).rgb * 2.0 - 1.0 ).xy;
  vec2 rwNXz = ( texture2D( uRockNormalTex, rwNP.xz ).rgb * 2.0 - 1.0 ).xy;
  vec2 rwNXy = ( texture2D( uRockNormalTex, rwNP.xy ).rgb * 2.0 - 1.0 ).xy;
  vec3 rwRND = rwNN.x * vec3( 0.0, rwS * rwNYz.x, rwS * rwNYz.y )
             + rwNN.y * vec3( rwS * rwNXz.x, 0.0, rwS * rwNXz.y )
             + rwNN.z * vec3( rwS * rwNXy.x, rwS * rwNXy.y, 0.0 );
  normal = normalize( ( viewMatrix * vec4( normalize( vRockWN + rwRND ), 0.0 ) ).xyz );
}`;
rockMat.onBeforeCompile = (shader) => {
  shader.uniforms.uRockTex = { value: rockAlbedoTex };
  shader.uniforms.uRockScale = { value: rockFx.scale };
  shader.uniforms.uRockStrength = { value: rockFx.strength };
  shader.uniforms.uRockGain = { value: rockFx.gain };
  shader.uniforms.uRockNormalTex = { value: rockNormalTex };
  shader.uniforms.uRockNormalStrength = { value: rockFx.normalStrength };
  rockShader = shader;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', rockVtCommon)
    .replace('#include <begin_vertex>', rockVtBeginV)
    .replace('#include <beginnormal_vertex>', rockVtBeginN);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', rockFgCommon)
    .replace('#include <color_fragment>', rockFgColor)
    .replace('#include <normal_fragment_maps>', rockFgNormal);
};
const cometMat = new THREE.MeshStandardMaterial({ color: 0xcfd8e6, roughness: 0.5, metalness: 0.1, vertexColors: true, emissive: 0x2255cc, emissiveIntensity: 0.25 });
const goldenRockMat = new THREE.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.35, metalness: 0.7, vertexColors: true, emissive: 0xffa020, emissiveIntensity: 0.8 }); // I22: the golden asteroid

// I4: normalized GLB rock geometries, per size class [variant A, variant B] -
// re-centered + unit bounding sphere, so scale.setScalar(o.radius) renders the
// visual extent = collision radius exactly. Procedural fallback until loaded.
const glbRocks = { L: [null, null], M: [null, null], S: [null, null] };
let glbComet = null;
let glbGolden = null; // I23 (assets/golden_rock.glb - golden-veins rock for the I22 golden asteroid)

function firstGeo(object) {
  let g = null;
  object.traverse((n) => { if (g === null && n.isMesh) g = n.geometry; });
  return g;
}

function unitSphereGeo(geo) {
  const box = new THREE.Box3().setFromBufferAttribute(geo.attributes.position);
  const c = box.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  geo.computeBoundingSphere();
  const s = 1 / geo.boundingSphere.radius;
  geo.scale(s, s, s);
  return geo;
}

function pickRockGeo(o) {
  if (o.golden) return glbGolden || procRock[o.size]; // I23 (procedural fallback until the GLB loads)
  const arr = glbRocks[o.size];
  if (arr) {
    const g = arr[o.variant % arr.length];
    if (g) return g;
  }
  return procRock[o.size];
}

const pools = {};
function makePool(key, count, geo, mat) {
  const meshes = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    scene.add(m);
    meshes.push(m);
  }
  pools[key] = { meshes, free: meshes.map((_, i) => i), bound: new Map() };
}
makePool("L", 18, procRock.L, rockMat);
makePool("M", 18, procRock.M, rockMat);
makePool("S", 18, procRock.S, rockMat);
makePool("C", 6, procComet, cometMat);

// ---------- GLB asset swap (I4, fire-and-forget; procedural until resolved) ----------
const assets = createAssetLoader();
assets.onAsset((name, entry) => {
  if (!entry.ready) return;
  if (DEBUG) console.log("asset ready " + name); // I23 probe: smoke counts distinct ready names
  if (name === "ship") setShipGLB(entry.object);
  else if (name === "rockL") glbRocks.L[0] = unitSphereGeo(firstGeo(entry.object));
  else if (name === "rockL_B") glbRocks.L[1] = unitSphereGeo(firstGeo(entry.object));
  else if (name === "rockM") glbRocks.M[0] = unitSphereGeo(firstGeo(entry.object));
  else if (name === "rockM_B") glbRocks.M[1] = unitSphereGeo(firstGeo(entry.object));
  else if (name === "rockS") { glbRocks.S[0] = unitSphereGeo(firstGeo(entry.object)); dressSetGeo(dressRock, glbRocks.S[0]); } // I4 + I60
  else if (name === "rockS_B") glbRocks.S[1] = unitSphereGeo(firstGeo(entry.object));
  else if (name === "rockComet") glbComet = unitSphereGeo(firstGeo(entry.object));
  else if (name === "goldenRock") glbGolden = unitSphereGeo(firstGeo(entry.object)); // I23
  else if (name === "drone") setEnemyGLB("drone", entry.object);
  else if (name === "stinger") setEnemyGLB("stinger", entry.object);
  else if (name === "seeker") setEnemyGLB("seeker", entry.object); // I19 (assets/seeker.glb pending - procedural stand-in until a Blender art iteration)
  else if (name === "flyer") setEnemyGLB("flyer", entry.object); // I20 (assets/flyer.glb pending - procedural stand-in until a Blender art iteration)
  else if (name === "splitter") setEnemyGLB("splitter", entry.object); // I24 (assets/splitter.glb pending - procedural stand-in until a Blender art iteration)
  else if (name === "artillery") setEnemyGLB("artillery", entry.object); // I26 (assets/artillery.glb pending - I27 Blender art pass)
  else if (name === "carrier") setEnemyGLB("carrier", entry.object); // I29 (assets/carrier.glb - I28 procedural stand-in replaced)
  else if (name === "phantom") setEnemyGLB("phantom", entry.object); // I40 (E:/Game I635 remaster: 8,230 t)
  else if (name === "bulwark") setEnemyGLB("bulwark", entry.object); // I40 (E:/Game I616 remaster: 7,408 t)
  else if (name === "hunter") setEnemyGLB("hunter", entry.object); // I41 (E:/Game ST-418 legacy: 3,366 t)
  else if (name === "sentry") setEnemyGLB("sentry", entry.object); // I42 (E:/Game E68 remaster: 2,934 t)
  else if (name === "gunship") setEnemyGLB("gunship", entry.object); // I43 (E:/Game E84 remaster: 4,912 t)
  else if (name === "hauler") setEnemyGLB("hauler", entry.object); // I44 (E:/Game E69 remaster v4: 7,722 t)
  else if (name === "wasp") setEnemyGLB("wasp", entry.object); // I45 (E:/Game I509 remaster: 4,020 t)
  else if (name === "beacon") setEnemyGLB("beacon", entry.object); // I46 (E:/Game I618 remaster: 4,830 t)
  else if (name === "sweeper") setEnemyGLB("sweeper", entry.object); // I47 (E:/Game I617 remaster: 4,004 t)
  else if (name === "aegis") setEnemyGLB("aegis", entry.object); // I48 (E:/Game ST-666 legacy: 2,046 t)
  else if (name === "batter") setEnemyGLB("batter", entry.object); // I49 (E:/Game ST-665 legacy: 2,176 t)
  else if (name === "landmark0") setLandmarkGLB(0, entry.object); // I109 L1 beltgate
  else if (name === "landmark1") setLandmarkGLB(1, entry.object); // I109 L2 gravecomet
  else if (name === "landmark2") setLandmarkGLB(2, entry.object); // I109 L3 brokenstation
  else if (name === "landmark3") setLandmarkGLB(3, entry.object); // I109 L4 dominiongate
  else if (name === "landmark4") setLandmarkGLB(4, entry.object); // I109 L5 mothership
  else if (name === "debrisChunk") dressSetGeo(dressChunk, unitSphereGeo(firstGeo(entry.object))); // I60
  else if (name === "debrisSliver") dressSetGeo(dressSliver, unitSphereGeo(firstGeo(entry.object))); // I60
  else if (name === "boss") setBossGLB(entry.object); // I17
});
assets.loadAll().catch(() => {});

// ---------- I60 P2: dressing garnish - non-interactive mid-zone debris field (3 draw calls, 16 instances) ----------
const DR = new RNG(601013);
const dressMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.15 });
const _dp = new THREE.Vector3(), _dq = new THREE.Quaternion(), _de = new THREE.Euler(), _ds = new THREE.Vector3(), _dm = new THREE.Matrix4();
function dressWrite(d, i) {
  const it = d.st[i];
  _de.set(it.rx, it.ry, it.rz); _dq.setFromEuler(_de);
  _dp.set(it.x, it.y, it.z);
  _ds.set(it.s, it.s, it.s * d.stretch);
  _dm.compose(_dp, _dq, _ds);
  d.im.setMatrixAt(i, _dm);
  d.im.setColorAt(i, it.tint);
}
function dressSpawn(d, i, cz, ahead) {
  const it = d.st[i];
  it.x = (DR.next() < 0.5 ? -1 : 1) * DR.range(45, 115);
  it.y = (DR.next() < 0.5 ? -1 : 1) * DR.range(25, 75);
  it.z = ahead ? cz + DR.range(380, 440) : cz + DR.range(160, 420);
  it.s = DR.range(d.rLo, d.rHi);
  it.rx = DR.range(0, 6.2832); it.ry = DR.range(0, 6.2832); it.rz = DR.range(0, 6.2832);
  const si = atmo.sector >= 0 ? atmo.sector : 0;
  const sec = CONFIG.encounters.sectors[si].atmo;
  it.tint.set(0x9aa4b8).lerp(new THREE.Color(sec.neb[DR.next() < 0.5 ? 0 : 1]), DR.range(0.25, 0.7)).multiplyScalar(1.0);
}
function dressMakePool(n, fallback, rLo, rHi, stretch) {
  const im = new THREE.InstancedMesh(fallback, dressMat, n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  const st = [];
  for (let i = 0; i < n; i++) st.push({ x: 0, y: 0, z: -1e6, s: rLo, rx: 0, ry: 0, rz: 0, sx: 0.05 + DR.next() * 0.25, sy: 0.05 + DR.next() * 0.25, sz: 0.05 + DR.next() * 0.25, tint: new THREE.Color(0x9aa4b8) });
  scene.add(im);
  return { im, st, rLo, rHi, stretch, glb: false };
}
function dressSetGeo(d, geo) {
  d.im.geometry = geo;
  d.glb = true;
  for (let i = 0; i < d.st.length; i++) dressWrite(d, i);
  d.im.instanceMatrix.needsUpdate = true;
  if (d.im.instanceColor) d.im.instanceColor.needsUpdate = true;
}
const dressChunk = dressMakePool(6, new THREE.TetrahedronGeometry(1, 0), 0.6, 1.4, 1);
const dressSliver = dressMakePool(6, new THREE.BoxGeometry(0.3, 0.3, 1.4), 0.5, 1.1, 2.2);
const dressRock = dressMakePool(4, procRock.S, 1.0, 1.8, 1);
const dressAll = [dressChunk, dressSliver, dressRock];
const DRESS_COUNTS = [[6,4,4],[2,6,4],[4,4,4],[2,2,4],[4,6,4]];
function dressApplySector(s) {
  const row = DRESS_COUNTS[Math.max(0, Math.min(4, s))];
  for (let k = 0; k < 3; k++) dressAll[k].im.count = row[k];
}
let dressSec = -2;
{
  const cz0 = camera.position.z;
  for (const d of dressAll) for (let i = 0; i < d.st.length; i++) { dressSpawn(d, i, cz0, false); dressWrite(d, i); }
  for (const d of dressAll) { d.im.instanceMatrix.needsUpdate = true; if (d.im.instanceColor) d.im.instanceColor.needsUpdate = true; }
}

// ---------- bullets + FX pools (I7) ----------
const BULLET_MAX = CONFIG.combat.bullets.max;
const bulletGeo = new THREE.BoxGeometry(0.14, 0.14, 1.2);
const bulletMat = new THREE.MeshBasicMaterial({ color: 0x7fe0ff });
const bulletsPool = [];
for (let i = 0; i < BULLET_MAX; i++) {
  const m = new THREE.Mesh(bulletGeo, bulletMat);
  m.visible = false;
  scene.add(m);
  bulletsPool.push(m);
}
const ZAXIS = new THREE.Vector3(0, 0, 1);
const SPARK_MAX = 16, SPARK_LIFE = 0.3;
const sparkGeo = new THREE.SphereGeometry(0.3, 6, 4);
const sparks = [];
let sparkCursor = 0;
for (let i = 0; i < SPARK_MAX; i++) {
  const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true }));
  m.visible = false;
  scene.add(m);
  sparks.push({ m, t: -1 });
}
function spawnSpark(x, y, z, color) {
  const s = sparks[sparkCursor];
  sparkCursor = (sparkCursor + 1) % SPARK_MAX;
  s.t = SPARK_LIFE;
  s.m.visible = true;
  s.m.material.opacity = 1;
  s.m.material.color.set(color !== undefined ? color : 0xffc46b); // I22: gold-tinted on a golden kill
  s.m.scale.setScalar(0.5);
  s.m.position.set(x, y, z);
}
const MUZZLE_LIFE = 0.06;
const muzzleGeo = new THREE.SphereGeometry(0.35, 6, 4);
const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff });
const muzzles = [
  { m: new THREE.Mesh(muzzleGeo, muzzleMat), t: -1, side: -1 },
  { m: new THREE.Mesh(muzzleGeo, muzzleMat), t: -1, side: 1 },
];
for (const s of muzzles) { s.m.visible = false; scene.add(s.m); }
function spawnMuzzle() {
  for (const s of muzzles) {
    s.t = MUZZLE_LIFE;
    s.m.visible = true;
    s.m.scale.setScalar(1);
  }
}

// ---------- missile pool (I9) ----------
const MISSILE_MAX = CONFIG.combat.missile.max;
const missileGeo = new THREE.ConeGeometry(0.22, 1.6, 8);
missileGeo.rotateX(Math.PI / 2); // tip to +Z (the velocity direction)
const missileMat = new THREE.MeshBasicMaterial({ color: 0xffa24d });
const missilesPool = [];
for (let i = 0; i < MISSILE_MAX; i++) {
  const m = new THREE.Mesh(missileGeo, missileMat);
  m.visible = false;
  scene.add(m);
  missilesPool.push(m);
}

// ---------- enemy pools + enemy bullets (I10) ----------
// Enemy slots are Groups (the stinger GLB has two nodes: body + core).
// userData.body = procedural stand-in until the GLB swap replaces it.
const X_AXIS = new THREE.Vector3(1, 0, 0); // enemy model forward axis
const Z_AXIS = new THREE.Vector3(0, 0, 1); // I49: model forward axis (batter GLB: +Z)
const droneMat = new THREE.MeshStandardMaterial({ color: 0x5a7089, roughness: 0.45, metalness: 0.55, flatShading: true, vertexColors: true, emissive: 0x37d5ff, emissiveIntensity: 0.7 });
const stingerBodyMat = new THREE.MeshStandardMaterial({ color: 0x54688a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x22344d, emissiveIntensity: 0.35 });
const stingerCoreMat = new THREE.MeshStandardMaterial({ color: 0x16324a, roughness: 0.35, metalness: 0.4, vertexColors: true, emissive: 0x37d5ff, emissiveIntensity: 1.4 });
const seekerMat = new THREE.MeshStandardMaterial({ color: 0x7a4a55, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff5533, emissiveIntensity: 0.8 }); // I19: hot orange-red intercept signature
const flyerMat = new THREE.MeshStandardMaterial({ color: 0x3f6a5a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x33ff99, emissiveIntensity: 0.7 }); // I20: green strafe-fighter signature
const flyerTeleMat = flyerMat.clone(); flyerTeleMat.emissiveIntensity = 2.2; // I20: aim-tele pulse (per-mesh swap, no allocation)
const splitterMat = new THREE.MeshStandardMaterial({ color: 0x5a3f6a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x9933ff, emissiveIntensity: 0.9 }); // I24: violet swarm-carrier signature
const artilleryMat = new THREE.MeshStandardMaterial({ color: 0x4a4f5a, roughness: 0.45, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0xff8833, emissiveIntensity: 0.9 }); // I26: amber long-range gun barge signature
const artilleryTeleMat = artilleryMat.clone(); artilleryTeleMat.emissiveIntensity = 2.2; // I26: aim-tele / burst pulse
const carrierMat = new THREE.MeshStandardMaterial({ color: 0x3a4a52, roughness: 0.55, metalness: 0.55, flatShading: true, vertexColors: true, emissive: 0x37d9b5, emissiveIntensity: 0.7 }); // I28: teal shield-carrier signature
const carrierBubbleMat = new THREE.MeshBasicMaterial({ color: 0x37d9b5, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); // I28: shield bubble (shared material, pulse via opacity)
const carrierBubbleDownMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); // I137 G2: shield OFFLINE (yellow/white = exposed; hard-flickered per frame)
const phantomMat = new THREE.MeshStandardMaterial({ color: 0x6b4a7a, roughness: 0.4, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0x9a4aff, emissiveIntensity: 0.35 }); // I40: ghost-violet cloak signature (research #5: distinct base color)
const phantomTeleMat = phantomMat.clone(); phantomTeleMat.emissive = new THREE.Color(0x9a4aff); phantomTeleMat.emissiveIntensity = 2.2; // I40: decloak flash + strike aim-tele (per-mesh swap, no allocation)
const phantomCloakMat = new THREE.MeshStandardMaterial({ color: 0x6b4a7a, roughness: 0.4, metalness: 0.6, flatShading: true, vertexColors: true, transparent: true, opacity: 0.07, depthWrite: false, emissive: 0x9a4aff, emissiveIntensity: 0.25 }); // I40: cloak shimmer (research #3: never fully invisible)
const bulwarkMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.55, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0xff8833, emissiveIntensity: 0.25 }); // I40: industrial-slate armored signature
const bulwarkCoreMat = new THREE.MeshStandardMaterial({ color: 0x2a3242, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff5522, emissiveIntensity: 0.6 }); // I40: dark core column (stinger-core idiom)
const bulwarkTeleMat = bulwarkMat.clone(); bulwarkTeleMat.emissive = new THREE.Color(0xff5522); bulwarkTeleMat.emissiveIntensity = 2.0; // I40: heavy-bolt tele (research #3: readable pause)
const bulwarkCoreTeleMat = bulwarkCoreMat.clone(); bulwarkCoreTeleMat.emissiveIntensity = 2.2; // I40: core tele
const hunterMat = new THREE.MeshStandardMaterial({ color: 0x9c5a46, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.3 }); // I41: rust recon-stalker signature (legacy ST-418 palette)
const hunterCoreMat = new THREE.MeshStandardMaterial({ color: 0x4a2a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.6 }); // I41: dark threat-red core (stinger-core idiom)
const hunterTeleMat = hunterMat.clone(); hunterTeleMat.emissive = new THREE.Color(0xff4a2a); hunterTeleMat.emissiveIntensity = 2.0; // I41: dash telegraph (readable pause)
const hunterCoreTeleMat = hunterCoreMat.clone(); hunterCoreTeleMat.emissiveIntensity = 2.4; // I41: core tele
const sentryMat = new THREE.MeshStandardMaterial({ color: 0x8a8f7a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.2 }); // I42: warm-sage squad-shooter signature (legacy palette)
const sentryBaseMat = new THREE.MeshStandardMaterial({ color: 0x3a3f34, roughness: 0.55, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x1a1a10, emissiveIntensity: 0.3 }); // I42: dark sage spar
const sentryChargeMat = new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.5 }); // I42: charge-node glow (idle)
const sentryChargeTeleMat = sentryChargeMat.clone(); sentryChargeTeleMat.emissiveIntensity = 2.4; // I42: charge/burst tele (the RM-safe cue)
const gunshipHullMat = new THREE.MeshStandardMaterial({ color: 0x334550, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.15 }); // I43: slate heavy-bomber hull
const gunshipNacelleMat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x1a1a10, emissiveIntensity: 0.3 }); // I43: engine nacelles
const gunshipBayMat = new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.5 }); // I43: payload bay glow (idle)
const gunshipBayTeleMat = gunshipBayMat.clone(); gunshipBayTeleMat.emissiveIntensity = 2.4; // I43: arm/fire tele (the RM-safe cue)
const haulerHullMat = new THREE.MeshStandardMaterial({ color: 0x6e4a28, roughness: 0.55, metalness: 0.45, flatShading: true, vertexColors: true, emissive: 0x2a1808, emissiveIntensity: 0.25 }); // I44: umber ore-truck hull
const haulerSponsonMat = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0f0a05, emissiveIntensity: 0.3 }); // I44: dark sponson rails
const haulerHatchMat = new THREE.MeshStandardMaterial({ color: 0x8a5a26, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xffb45e, emissiveIntensity: 0.5 }); // I44: sponson-bay glow (idle)
const haulerHatchTeleMat = haulerHatchMat.clone(); haulerHatchTeleMat.emissiveIntensity = 2.4; // I44: unloading tele (the RM-safe cue)
const haulerStackMat = new THREE.MeshStandardMaterial({ color: 0x51402c, roughness: 0.7, metalness: 0.35, flatShading: true, vertexColors: true, emissive: 0x000000, emissiveIntensity: 0 }); // I44: cargo stack
const waspHullMat = new THREE.MeshStandardMaterial({ color: 0xb9c34d, roughness: 0.5, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x1a1f06, emissiveIntensity: 0.25 }); // I45: wasp green hull
const waspWingMat = new THREE.MeshStandardMaterial({ color: 0x5a6128, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0d0f04, emissiveIntensity: 0.3 }); // I45: dark wings
const waspNoseMat = new THREE.MeshStandardMaterial({ color: 0xff4a2a, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.5 }); // I45: nose glow (idle)
const waspNoseTeleMat = waspNoseMat.clone(); waspNoseTeleMat.emissiveIntensity = 2.4; // I45: lunge tele (the RM-safe cue)
const beaconBaseMat = new THREE.MeshStandardMaterial({ color: 0x2b3540, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0a0e14, emissiveIntensity: 0.3 }); // I46: dark base hull
const beaconTowerMat = new THREE.MeshStandardMaterial({ color: 0x4a5563, roughness: 0.55, metalness: 0.45, flatShading: true, vertexColors: true, emissive: 0x05070a, emissiveIntensity: 0.2 }); // I46: signal tower
const beaconLampMat = new THREE.MeshStandardMaterial({ color: 0xffb45e, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9030, emissiveIntensity: 0.4 }); // I46: lamp (idle)
const beaconLampTeleMat = beaconLampMat.clone(); beaconLampTeleMat.emissiveIntensity = 2.6; // I46: charge tele (the RM-safe cue)
const sweeperBodyMat = new THREE.MeshStandardMaterial({ color: 0x434a72, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0b1220, emissiveIntensity: 0.3 }); // I47: cobalt steel hull
const sweeperGreebleMat = new THREE.MeshStandardMaterial({ color: 0x1c2c44, roughness: 0.65, metalness: 0.35, flatShading: true, vertexColors: true, emissive: 0x050a12, emissiveIntensity: 0.2 }); // I47: greeble blocks
const sweeperArcMat = new THREE.MeshStandardMaterial({ color: 0x8fd0ff, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x2a7fb8, emissiveIntensity: 0.5 }); // I47: emitter arc (idle)
const sweeperArcTeleMat = sweeperArcMat.clone(); sweeperArcTeleMat.emissiveIntensity = 2.4; // I47: sweep tele (burns while st2, the RM-safe cue)
const aegisBodyMat = new THREE.MeshStandardMaterial({ color: 0x66a8bc, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0b1c20, emissiveIntensity: 0.3 }); // I48: ice-cyan hull
const aegisShieldMat = new THREE.MeshStandardMaterial({ color: 0x8fd8e8, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x2a7fb8, emissiveIntensity: 0.6 }); // I48: shield arc (idle)
const aegisShieldTeleMat = aegisShieldMat.clone(); aegisShieldTeleMat.emissiveIntensity = 2.4; // I48: negation/stun flash
const aegisStunMat = aegisShieldMat.clone(); aegisStunMat.emissive = new THREE.Color(0xffe9a8); // I137 G2: aegis STUN state (yellow/white; emissive hard-flickered per frame)
const vulnPrev = new Map(); // I137 G2: per-item previous aegis FSM state for the one-shot stun cue (render-only, cleared off-play)
const batterBodyMat = new THREE.MeshStandardMaterial({ color: 0xe280a8, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x1c0b10, emissiveIntensity: 0.3 }); // I49: rose hull
const batterBarrelMat = new THREE.MeshStandardMaterial({ color: 0x5c3346, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x200b12, emissiveIntensity: 0.3 }); // I49: gun barrel (idle, low emissive)
const batterTeleMat = batterBarrelMat.clone(); batterTeleMat.emissive = new THREE.Color(0xff3b30); batterTeleMat.emissiveIntensity = 2.4; // I49: charge tele (burns red-hot while charging, the RM-safe cue)
// I136: archetype-tiered destruction FX - 3 instanced pools (flash / shard / ring) = 3 draw calls total.
const ENEMY_FX = {}; // I136: per-archetype destruction tint from the signature emissive (single source of truth)
ENEMY_FX.drone = droneMat.emissive.getHex();
ENEMY_FX.stinger = stingerCoreMat.emissive.getHex();
ENEMY_FX.seeker = seekerMat.emissive.getHex();
ENEMY_FX.flyer = flyerMat.emissive.getHex();
ENEMY_FX.splitter = splitterMat.emissive.getHex();
ENEMY_FX.artillery = artilleryMat.emissive.getHex();
ENEMY_FX.carrier = carrierMat.emissive.getHex();
ENEMY_FX.phantom = phantomMat.emissive.getHex();
ENEMY_FX.bulwark = bulwarkTeleMat.emissive.getHex();
ENEMY_FX.hunter = hunterMat.emissive.getHex();
ENEMY_FX.sentry = sentryMat.emissive.getHex();
ENEMY_FX.gunship = gunshipBayMat.emissive.getHex();
ENEMY_FX.hauler = haulerHatchMat.emissive.getHex();
ENEMY_FX.wasp = waspNoseMat.emissive.getHex();
ENEMY_FX.beacon = beaconLampMat.emissive.getHex();
ENEMY_FX.sweeper = sweeperArcMat.emissive.getHex();
ENEMY_FX.aegis = aegisShieldMat.emissive.getHex();
ENEMY_FX.batter = batterTeleMat.emissive.getHex();
const DFLASH_MAX = 10, DSHARD_MAX = 96, DRING_MAX = 12; // I136: pool caps (the 64-shard per-frame budget keeps occupancy safe)

// I148-C2: data-driven telegraph table for the 10 simple bool-tele types (was: 10 near-identical
// per-type traverse branches in frame()). pairs = interchangeable [base, tele] material sets;
// tele(o) = the per-type FSM-state predicate (identical to the branches this replaces).
// Multi-state (phantom) and animated (carrier/aegis/batter) types keep bespoke branches.
const TELE_TABLE = {
  flyer: { pairs: [[flyerMat, flyerTeleMat]], tele: (o) => !!(o.fly && o.fly.st === 1 && o.fly.teleT > 0) }, // I20: aim-tele (0.5 s aim-brake)
  artillery: { pairs: [[artilleryMat, artilleryTeleMat]], tele: (o) => !!(o.art && (o.art.tele > 0 || o.art.burst > 0)) }, // I26: aim-tele + committed burst
  bulwark: { pairs: [[bulwarkCoreMat, bulwarkCoreTeleMat], [bulwarkMat, bulwarkTeleMat]], tele: (o) => !!(o.bw && o.bw.tele > 0) }, // I40: heavy-bolt tele (hull + core)
  hunter: { pairs: [[hunterCoreMat, hunterCoreTeleMat], [hunterMat, hunterTeleMat]], tele: (o) => !!(o.hu && (o.hu.st === 2 || o.hu.st === 3)) }, // I41: telegraph + dash (hull + core)
  sentry: { pairs: [[sentryChargeMat, sentryChargeTeleMat]], tele: (o) => !!(o.sn && (o.sn.st === 2 || o.sn.st === 3)) }, // I42: charge node
  gunship: { pairs: [[gunshipBayMat, gunshipBayTeleMat]], tele: (o) => !!(o.gs && (o.gs.st === 2 || o.gs.st === 3)) }, // I43: payload bay
  hauler: { pairs: [[haulerHatchMat, haulerHatchTeleMat]], tele: (o) => !!(o.hl && (o.hl.st === 2 || o.hl.st === 3)) }, // I44: sponson bays
  wasp: { pairs: [[waspNoseMat, waspNoseTeleMat]], tele: (o) => !!(o.wp && (o.wp.st === 2 || (o.wp.st === 1 && o.wp.t <= o.wp.tele))) }, // I45: nose (corkscrew tele tail + dash)
  beacon: { pairs: [[beaconLampMat, beaconLampTeleMat]], tele: (o) => !!(o.bc && o.bc.st === 2) }, // I46: lamp while charging
  sweeper: { pairs: [[sweeperArcMat, sweeperArcTeleMat]], tele: (o) => !!(o.sw && o.sw.st === 2) }, // I47: arc while sweeping
};
// I148-C2: shared telegraph swap - meshes outside the pairs are left untouched (same as the old branches).
function applyTelePairs(m, pairs, tele) {
  m.traverse((n) => {
    if (!n.isMesh) return;
    for (let i = 0; i < pairs.length; i++) {
      const b = pairs[i][0], t = pairs[i][1];
      if (n.material === b) { if (tele) n.material = t; return; }
      if (n.material === t) { if (!tele) n.material = b; return; }
    }
  });
}
const dflashIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), DFLASH_MAX); // I136: flash pool
const dshardIM = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), DSHARD_MAX); // I136: shard pool
const dringIM = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1.0, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), DRING_MAX); // I136: ring pool (billboarded)
const dflashSlots = [], dshardSlots = [], dringSlots = []; // I136: slot state
for (let i = 0; i < DFLASH_MAX; i++) dflashSlots.push({ t: -1, life: 1, max: 1, x: 0, y: 0, z: 0, col: new THREE.Color(0, 0, 0) });
for (let i = 0; i < DSHARD_MAX; i++) dshardSlots.push({ t: -1, life: 1, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, size: 1, col: new THREE.Color(0, 0, 0) });
for (let i = 0; i < DRING_MAX; i++) dringSlots.push({ t: -1, life: 1, max: 1, x: 0, y: 0, z: 0, col: new THREE.Color(0, 0, 0) });
let dflashCur = 0, dshardCur = 0, dringCur = 0; // I136: ring-buffer cursors
const _dMat4 = new THREE.Matrix4(), _dPos = new THREE.Vector3(), _dQuat = new THREE.Quaternion(), _dScl = new THREE.Vector3(), _dCol = new THREE.Color(), _dBlack = new THREE.Color(0, 0, 0); // I136: temp state (no per-frame alloc)
const _dRng = (() => { let s = 0xc0ffee; return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(); // I136: seeded shard directions (render-only, deterministic)
const destructionBudget = new DestructionBudget(64); // I136: per-sim-frame shard cap
function _dHide(im, i) { im.setMatrixAt(i, _dMat4.makeScale(0, 0, 0)); im.setColorAt(i, _dBlack); } // I136: hide an instance (additive black + zero scale)
for (let i = 0; i < DFLASH_MAX; i++) _dHide(dflashIM, i);
for (let i = 0; i < DSHARD_MAX; i++) _dHide(dshardIM, i);
for (let i = 0; i < DRING_MAX; i++) _dHide(dringIM, i);
for (const im of [dflashIM, dshardIM, dringIM]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); }
function spawnDestruction(x, y, z, d, quality) { // I136: archetype-tiered destruction (d = the destroyed event)
  const spec = TIER_SPECS[tierFor(d.kind, d.type, d.size)];
  const mul = sizeMulFor(d.kind, d.size);
  const qmul = quality === "low" ? 0.4 : quality === "med" ? 0.75 : 1.0;
  _dCol.setHex(d.kind === "enemy" ? (ENEMY_FX[d.type] != null ? ENEMY_FX[d.type] : 0xffc46b) : d.kind === "boss" ? 0xffe08a : d.kind === "comet" ? 0x8fd8ff : d.golden ? 0xffe08a : 0xffc46b);
  const fl = dflashSlots[dflashCur]; dflashCur = (dflashCur + 1) % DFLASH_MAX; // I136: one flash per destruction
  fl.t = spec.flash.life; fl.life = spec.flash.life; fl.max = spec.flash.size * mul * qmul; fl.x = x; fl.y = y; fl.z = z; fl.col.copy(_dCol);
  let want = Math.round(spec.shards.count * qmul); if (quality === "low") want = Math.min(want, 3); // I136: quality gate
  const got = destructionBudget.take(want);
  for (let i = 0; i < got; i++) {
    const s = dshardSlots[dshardCur]; dshardCur = (dshardCur + 1) % DSHARD_MAX;
    const u = _dRng() * 2 - 1, a = _dRng() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u)); // uniform sphere direction
    s.t = spec.shards.life; s.life = spec.shards.life; s.x = x; s.y = y; s.z = z;
    const sp = spec.shards.speed * (0.6 + 0.8 * _dRng()) * qmul;
    s.dx = r * Math.cos(a) * sp; s.dy = u * sp; s.dz = r * Math.sin(a) * sp; s.size = spec.shards.size * mul; s.col.copy(_dCol);
  }
  if (spec.ring && quality !== "low") { // I136: rings are med/high only
    const s = dringSlots[dringCur]; dringCur = (dringCur + 1) % DRING_MAX;
    s.t = spec.ring.life; s.life = spec.ring.life; s.max = spec.ring.max * mul; s.x = x; s.y = y; s.z = z; s.col.copy(_dCol);
  }
}
function destructionFxStep(dt) { // I136: advance the 3 pools (once per frame; render-only)
  for (let i = 0; i < DFLASH_MAX; i++) {
    const s = dflashSlots[i];
    if (s.t < 0) continue;
    s.t -= dt;
    if (s.t <= 0) { s.t = -1; _dHide(dflashIM, i); continue; }
    const k = 1 - s.t / s.life;
    const rad = s.max * (k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65); // quick bloom, slow fade
    _dPos.set(s.x, s.y, s.z); _dScl.setScalar(Math.max(0.0001, rad)); _dQuat.identity();
    dflashIM.setMatrixAt(i, _dMat4.compose(_dPos, _dQuat, _dScl));
    dflashIM.setColorAt(i, _dCol.copy(s.col).multiplyScalar(1 - k));
  }
  for (let i = 0; i < DSHARD_MAX; i++) {
    const s = dshardSlots[i];
    if (s.t < 0) continue;
    s.t -= dt;
    if (s.t <= 0) { s.t = -1; _dHide(dshardIM, i); continue; }
    const k = 1 - s.t / s.life;
    const age = s.life * k;
    _dPos.set(s.x + s.dx * age, s.y + s.dy * age, s.z + s.dz * age); _dScl.setScalar(s.size); _dQuat.identity();
    dshardIM.setMatrixAt(i, _dMat4.compose(_dPos, _dQuat, _dScl));
    dshardIM.setColorAt(i, _dCol.copy(s.col).multiplyScalar(1 - k));
  }
  for (let i = 0; i < DRING_MAX; i++) {
    const s = dringSlots[i];
    if (s.t < 0) continue;
    s.t -= dt;
    if (s.t <= 0) { s.t = -1; _dHide(dringIM, i); continue; }
    const k = 1 - s.t / s.life;
    _dPos.set(s.x, s.y, s.z); _dScl.setScalar(Math.max(0.0001, s.max * (0.25 + 0.75 * k)));
    _dQuat.copy(camera.quaternion); // billboard: the ring +Z faces the camera
    dringIM.setMatrixAt(i, _dMat4.compose(_dPos, _dQuat, _dScl));
    dringIM.setColorAt(i, _dCol.copy(s.col).multiplyScalar(1 - k));
  }
  dflashIM.instanceMatrix.needsUpdate = true; dshardIM.instanceMatrix.needsUpdate = true; dringIM.instanceMatrix.needsUpdate = true;
  if (dflashIM.instanceColor) dflashIM.instanceColor.needsUpdate = true;
  if (dshardIM.instanceColor) dshardIM.instanceColor.needsUpdate = true;
  if (dringIM.instanceColor) dringIM.instanceColor.needsUpdate = true;
}

function enemyProtoGeo(kind) {
  // E:\Game procedural dart shapes, normalized to a unit bounding sphere so
  // the slot scale (== collision radius) sets the visual extent exactly.
  const geo = new THREE.OctahedronGeometry(1, 0);
  if (kind === "drone") geo.scale(1.6, 0.85, 0.85);
  else if (kind === "seeker") geo.scale(2.0, 0.9, 0.7); // I19: broad delta dart (distinct from the flat stinger)
  else if (kind === "flyer") geo.scale(1.7, 1.3, 0.6); // I20: low-slung wide strafe fighter (broad wings, flat fuselage)
  else if (kind === "splitter") geo.scale(1.4, 1.4, 1.6); // I24: fat ellipsoid carrier (distinct from the flat drone dart)
  else if (kind === "artillery") geo.scale(2.2, 0.7, 1.5); // I26: broad flat gun barge (long nose, wide sponsons)
  else if (kind === "carrier") geo.scale(1.5, 1.1, 1.3); // I28: armored escort (sturdy; distinct from the splitter ellipsoid / artillery barge)
  else if (kind === "phantom") geo.scale(2.2, 0.7, 0.5); // I40: narrow twin-pod dart (fast, flat, low)
  else if (kind === "bulwark") geo.scale(1.5, 1.5, 1.9); // I40: plated slab (armored wall)
  else if (kind === "hunter") geo.scale(1.9, 1.3, 0.7); // I41: dart w/ tall fins (the GLB breaks the silhouette)
  else if (kind === "sentry") geo.scale(1.5, 1.0, 1.4); // I42: turret platform (broad base + barrel)
  else if (kind === "gunship") geo.scale(1.6, 1.1, 1.4); // I43: heavy bomber (broad hull + long nacelles)
  else if (kind === "hauler") geo.scale(1.5, 1.1, 1.5); // I44: broad truck
  else if (kind === "wasp") geo.scale(1.1, 0.9, 1.3); // I45: small dart
  else if (kind === "beacon") geo.scale(1.8, 1.6, 1.6); // I46: big signal island
  else if (kind === "sweeper") geo.scale(1.6, 1.3, 1.4); // I47: the arc triangle
  else if (kind === "aegis") geo.scale(1.6, 1.2, 1.3); // I48: shield escort
  else if (kind === "batter") geo.scale(1.7, 1.3, 1.5); // I49: artillery kiter (long gun hull)
  else geo.scale(2.3, 0.55, 0.55);
  unitSphereGeo(geo);
  return geo;
}
const procEnemy = { drone: enemyProtoGeo("drone"), stinger: enemyProtoGeo("stinger"), seeker: enemyProtoGeo("seeker"), flyer: enemyProtoGeo("flyer"), splitter: enemyProtoGeo("splitter"), artillery: enemyProtoGeo("artillery"), carrier: enemyProtoGeo("carrier"), phantom: enemyProtoGeo("phantom"), bulwark: enemyProtoGeo("bulwark"), hunter: enemyProtoGeo("hunter"), sentry: enemyProtoGeo("sentry"), gunship: enemyProtoGeo("gunship"), hauler: enemyProtoGeo("hauler"), wasp: enemyProtoGeo("wasp"), beacon: enemyProtoGeo("beacon"), sweeper: enemyProtoGeo("sweeper"), aegis: enemyProtoGeo("aegis"), batter: enemyProtoGeo("batter") }; // I48 // I20 + I24 + I26 + I28 + I40 + I41 + I42 + I43 + I44 + I45

function makeGroupPool(key, count, mat) {
  const meshes = [];
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(procEnemy[key], mat);
    g.add(body);
    g.userData.body = body;
    g.visible = false;
    scene.add(g);
    meshes.push(g);
  }
  pools[key] = { meshes, free: meshes.map((_, i) => i), bound: new Map() };
}
makeGroupPool("drone", 12, droneMat);
makeGroupPool("stinger", 12, stingerBodyMat);
makeGroupPool("seeker", 12, seekerMat); // I19
makeGroupPool("flyer", 10, flyerMat); // I20
makeGroupPool("splitter", 6, splitterMat); // I24: parent only (children render as small drones)
makeGroupPool("artillery", 8, artilleryMat); // I26: long-range gun barge pool
makeGroupPool("carrier", 8, carrierMat); // I28: tanky convoy escort
makeGroupPool("phantom", 8, phantomMat); // I40: cloak/ambush dart pool
makeGroupPool("bulwark", 6, bulwarkMat); // I40: heavy armored enforcer pool
makeGroupPool("hunter", 6, hunterMat); // I41: recon-stalker pool
makeGroupPool("sentry", 6, sentryMat); // I42: deliberate squad-shooter pool
makeGroupPool("gunship", 6, gunshipHullMat); // I43: slow heavy-bomber pool
makeGroupPool("hauler", 6, haulerHullMat); // I44: slow armored ore-truck pool
makeGroupPool("wasp", 10, waspHullMat); // I45: swarm-darter pool (packs of 3)
makeGroupPool("beacon", 6, beaconBaseMat); // I46: slow armored signal-island pool
makeGroupPool("sweeper", 6, sweeperBodyMat); // I47: arc-triangle pool
makeGroupPool("aegis", 4, aegisBodyMat); // I48: shield-escort pool
makeGroupPool("batter", 2, batterBodyMat); // I49: artillery-kiter pool
{ // I28: shield bubble child (child scale is relative to the group: world radius = shield.radius)
  const bubGeo = new THREE.IcosahedronGeometry(1, 1);
  const bubScale = CONFIG.enemies.carrier.shield.radius / CONFIG.enemies.carrier.radius;
  for (const g of pools["carrier"].meshes) {
    const bub = new THREE.Mesh(bubGeo, carrierBubbleMat);
    bub.name = "vrCarrierBubble";
    bub.scale.setScalar(bubScale);
    bub.visible = false;
    g.add(bub);
    g.userData.bubble = bub; // I148-C2: cached ref (frame() telegraph reads it directly - no name-lookup traverse)
  }
}

function setEnemyGLB(kind, object) {
  object.traverse((n) => {
    if (!n.isMesh) return;
    ensureWhiteColors(n.geometry);
    const nm = n.name || "";
    if (kind === "stinger" && nm.indexOf("Core") !== -1) n.material = stingerCoreMat;
    else if (kind === "bulwark" && nm.indexOf("Core") !== -1) n.material = bulwarkCoreMat;
    else if (kind === "hunter" && nm.indexOf("Core") !== -1) n.material = hunterCoreMat; // I41: Core node
    else if (kind === "sentry" && nm.indexOf("Charge") !== -1) n.material = sentryChargeMat; // I42: charge-glow node
    else if (kind === "sentry" && nm.indexOf("Base") !== -1) n.material = sentryBaseMat; // I42: dark sage spar
    else if (kind === "sentry") n.material = sentryMat; // I42: body (Barrel + Platform)
    else if (kind === "gunship" && nm.indexOf("Nacelle") !== -1) n.material = gunshipNacelleMat; // I43: engine nacelles
    else if (kind === "gunship" && nm.indexOf("Bay") !== -1) n.material = gunshipBayMat; // I43: payload bay (glows while armed)
    else if (kind === "gunship") n.material = gunshipHullMat; // I43: hull
    else if (kind === "hauler" && nm.indexOf("Hatch") !== -1) n.material = haulerHatchMat; // I44: sponson bay (glows while unloading)
    else if (kind === "hauler" && nm.indexOf("Sponson") !== -1) n.material = haulerSponsonMat; // I44: dark sponsons
    else if (kind === "hauler" && nm.indexOf("Stack") !== -1) n.material = haulerStackMat; // I44: cargo stack
    else if (kind === "hauler") n.material = haulerHullMat; // I44: hull
    else if (kind === "wasp" && nm.indexOf("Nose") !== -1) n.material = waspNoseMat; // I45: nose (glows during the lunge tele)
    else if (kind === "wasp" && nm.indexOf("Wing") !== -1) n.material = waspWingMat; // I45: wings
    else if (kind === "wasp") n.material = waspHullMat; // I45: hull
    else if (kind === "beacon" && nm.indexOf("Lamp") !== -1) n.material = beaconLampMat; // I46: the lamp (burns while charging)
    else if (kind === "beacon" && nm.indexOf("Tower") !== -1) n.material = beaconTowerMat; // I46: signal tower
    else if (kind === "beacon") n.material = beaconBaseMat; // I46: base + hull
    else if (kind === "sweeper" && nm.indexOf("Greeble") !== -1) n.material = sweeperGreebleMat; // I47: greeble blocks
else if (kind === "sweeper" && nm.indexOf("Arc") !== -1) n.material = sweeperArcMat; // I47: emitter arc (burns while sweeping)
else if (kind === "sweeper") n.material = sweeperBodyMat; // I47: hull
    else if (kind === "aegis" && nm.indexOf("Shield") !== -1) n.material = aegisShieldMat; // I48: the shield arc
    else if (kind === "aegis") n.material = aegisBodyMat; // I48: hull
    else if (kind === "batter" && nm.indexOf("Barrel") !== -1) n.material = batterBarrelMat; // I49: gun barrel (burns while charging)
    else if (kind === "batter") n.material = batterBodyMat; // I49: hull
    else n.material = kind === "drone" ? droneMat : kind === "seeker" ? seekerMat : kind === "flyer" ? flyerMat : kind === "splitter" ? splitterMat : kind === "artillery" ? artilleryMat : kind === "carrier" ? carrierMat : kind === "phantom" ? phantomMat : kind === "bulwark" ? bulwarkMat : kind === "hunter" ? hunterMat : stingerBodyMat; // I20 + I24 + I26 + I28 + I29 + I40 + I41
  });
  const wrap = new THREE.Group();
  wrap.add(object);
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const s = 1 / sphere.radius;
  wrap.scale.setScalar(s);
  wrap.position.set(-center.x * s, -center.y * s, -center.z * s);
  const p = pools[kind];
  for (const m of p.meshes) {
    m.remove(m.userData.body); // procedural stand-in; shared geo - no dispose
    m.add(wrap.clone(true));
    m.userData.teleKey = undefined; // I148-C2: GLB swap invalidates the tele gate (fresh meshes carry base mats)
  }
}

// ---------- I109: per-sector scrolling landmarks (one signature megastructure per sector) ----------
// Non-interactive, world-space, scrolls past at flight speed (fog-reveal). 5 sector material
// sets + shared dark. Node-name vocabulary (LOAD-BEARING, substring, order matters):
// Glow -> sector emissive, Dark -> shared dark, Capital -> L4 capital hull, else -> sector Hull.
const lmDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true });
const LM_SECTOR_MATS = [
  { hull: { color: 0x9aa4b8, roughness: 0.55, metalness: 0.5 }, glow: { color: 0x33200f, emissive: 0xffb347, emissiveIntensity: 0.9 } },   // L1 beltgate
  { hull: { color: 0xbfd4dc, roughness: 0.7, metalness: 0.05 }, glow: { color: 0x0f2a28, emissive: 0x2dd4bf, emissiveIntensity: 1.2 } },   // L2 gravecomet
  { hull: { color: 0x9a7a52, roughness: 0.75, metalness: 0.35 }, glow: { color: 0x2a1a0f, emissive: 0xffa040, emissiveIntensity: 0.7 } },  // L3 brokenstation
  { hull: { color: 0x4a3a6a, roughness: 0.5, metalness: 0.6, capital: { color: 0x241a38, roughness: 0.6, metalness: 0.4 } }, glow: { color: 0x1a1030, emissive: 0xc0a0ff, emissiveIntensity: 1.0 } }, // L4 dominiongate
  { hull: { color: 0x4a3030, roughness: 0.55, metalness: 0.5 }, glow: { color: 0x2a0f0a, emissive: 0xff5a2a, emissiveIntensity: 1.0 } },  // L5 mothership
];
const lmMats = LM_SECTOR_MATS.map((sm) => ({
  hull: new THREE.MeshStandardMaterial({ color: sm.hull.color, roughness: sm.hull.roughness, metalness: sm.hull.metalness, flatShading: true, vertexColors: true }),
  capital: sm.hull.capital ? new THREE.MeshStandardMaterial({ color: sm.hull.capital.color, roughness: sm.hull.capital.roughness, metalness: sm.hull.capital.metalness, flatShading: true, vertexColors: true }) : null,
  glow: new THREE.MeshStandardMaterial({ color: sm.glow.color, emissive: sm.glow.emissive, emissiveIntensity: sm.glow.emissiveIntensity, roughness: 0.4, metalness: 0.0, flatShading: true, vertexColors: true }),
}));
const lmBodies = [null, null, null, null, null]; // unit-sphere normalized wrap per sector, or null until loaded
const landmarks = createLandmarks(CONFIG); // I109 core windowing
const LM_POOL = CONFIG.landmarks.pool;
const lmPool = []; // LM_POOL groups, each holds one cloned body
for (let i = 0; i < LM_POOL; i++) { const g = new THREE.Group(); g.visible = false; scene.add(g); lmPool.push(g); }

function setLandmarkGLB(sector, object) {
  object.traverse((n) => {
    if (!n.isMesh) return;
    ensureWhiteColors(n.geometry);
    const nm = n.name || "";
    const sm = lmMats[sector];
    if (nm.indexOf("Glow") !== -1) n.material = sm.glow;
    else if (nm.indexOf("Dark") !== -1) n.material = lmDarkMat;
    else if (nm.indexOf("Capital") !== -1 && sm.capital) n.material = sm.capital;
    else n.material = sm.hull;
  });
  const wrap = new THREE.Group();
  wrap.add(object);
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const s = 1 / (sphere.radius || 1);
  wrap.scale.setScalar(s);
  wrap.position.set(-center.x * s, -center.y * s, -center.z * s);
  lmBodies[sector] = wrap;
  for (const g of lmPool) { // point every pooled slot at this sector's body (re-bound on the next setLandmarkGLB)
    if (g.userData.body) g.remove(g.userData.body);
    const c = wrap.clone(true);
    c.userData.sector = sector;
    g.add(c);
    g.userData.body = c;
  }
  syncLandmarks(); // a GLB may resolve before the first frame hook
}

function syncLandmarks() {
  const items = landmarks.items;
  for (let i = 0; i < LM_POOL; i++) {
    const g = lmPool[i];
    const it = items[i];
    if (!it || !lmBodies[it.sector]) { g.visible = false; continue; }
    let body = g.userData.body;
    if (!body || body.userData.sector !== it.sector) { // (re)bind the pooled slot to this sector's body
      if (body) g.remove(body);
      body = lmBodies[it.sector].clone(true);
      body.userData.sector = it.sector;
      g.add(body);
      g.userData.body = body;
    }
    g.visible = true;
    g.position.set(it.x, it.y, it.z);
    g.scale.setScalar(it.scale);
    g.rotation.y = it.yaw + it.ang;
  }
}
// Enemy bullets: stretched octahedra, Z-axis-aligned like the player bullets.
const eBulletGeo = new THREE.OctahedronGeometry(0.3, 0);
eBulletGeo.scale(1, 1, 1.8);
const eBulletMat = new THREE.MeshBasicMaterial({ color: 0xff6655 });
const eBulletsPool = [];
for (let i = 0; i < CONFIG.enemies.bullet.max; i++) {
  const m = new THREE.Mesh(eBulletGeo, eBulletMat);
  m.visible = false;
  scene.add(m);
  eBulletsPool.push(m);
}

// ---------- Warden mini-boss (I17) ----------
// Procedural stand-in (jittered icosa hull + octahedron core facing the ship
// at -Z + torus crown) until assets/boss.glb swaps in via setBossGLB.
const bossHullMat = new THREE.MeshStandardMaterial({ color: 0x51486b, flatShading: true, vertexColors: true });
const bossCrownMat = new THREE.MeshStandardMaterial({ color: 0x3a3352, flatShading: true, vertexColors: true });
const bossCoreMat = new THREE.MeshStandardMaterial({ color: 0x1a1424, emissive: 0xff8c3a, emissiveIntensity: 0.15, vertexColors: true });
function buildBossStandIn() {
  const g = new THREE.Group();
  const r = new RNG(4242);
  const hullGeo = new THREE.IcosahedronGeometry(1, 1);
  const pos = hullGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i,
      pos.getX(i) * (0.9 + r.next() * 0.25),
      pos.getY(i) * 0.85 * (0.9 + r.next() * 0.25),
      pos.getZ(i) * 0.9 * (0.9 + r.next() * 0.25));
  }
  hullGeo.computeVertexNormals();
  g.add(new THREE.Mesh(hullGeo, bossHullMat));
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), bossCoreMat);
  core.scale.set(1, 1, 1.4);
  core.position.z = -0.95; // faces the approaching ship
  g.add(core);
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 6, 18), bossCrownMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 0.85;
  g.add(crown);
  return g;
}
const bossMesh = buildBossStandIn();
bossMesh.visible = false;
scene.add(bossMesh);
function setBossGLB(object) {
  object.rotation.y = Math.PI; // GLB Core sits at model +Z (bbox probe); the ship approaches from -Z
  object.traverse((n) => {
    if (!n.isMesh) return;
    ensureWhiteColors(n.geometry);
    const nm = n.name || "";
    if (nm.indexOf("Core") !== -1) n.material = bossCoreMat;
    else if (nm.indexOf("Crown") !== -1) n.material = bossCrownMat;
    else n.material = bossHullMat;
  });
  for (const child of [...bossMesh.children]) { // procedural stand-in out
    if (child.isMesh) child.geometry.dispose();
    bossMesh.remove(child);
  }
  const wrap = new THREE.Group();
  wrap.add(object);
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const s = 1 / sphere.radius;
  wrap.scale.setScalar(s);
  wrap.position.set(-center.x * s, -center.y * s, -center.z * s);
  bossMesh.add(wrap);
}

// ---------- lock marker (I8) ----------
const lockRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color: 0xff5577 }));
lockRing.visible = false;
scene.add(lockRing);
const chargeRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 6, 24), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.8 }));
chargeRing.visible = false;
scene.add(chargeRing);

// ---------- simulation ----------
const SEED = (Date.now() % 1000000007) | 0;
const flight = new FlightController();
// I76 P4: cloud decks - soft translucent height-reference sheets at y = +/-14, following the ship x/z
// (never cull, never clip: the ship hard-clamps at +/-10.35 -> min gap 3.65u). +2 draw calls total.
const CD = CONFIG.camera.cloudDeck;
const deckTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const cx = cv.getContext("2d"); const g = cx.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); cx.fillStyle = g; cx.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(cv); })();
const deckMat = new THREE.MeshBasicMaterial({ map: deckTex, color: 0x8fa8c8, transparent: true, opacity: CD.opacity, side: THREE.DoubleSide, depthWrite: false });
const deckGeo = new THREE.PlaneGeometry(CD.size, CD.size);
const deckUp = new THREE.Mesh(deckGeo, deckMat); deckUp.rotation.x = -Math.PI / 2; scene.add(deckUp);
const deckMatDn = deckMat.clone(); const deckDn = new THREE.Mesh(deckGeo, deckMatDn); deckDn.rotation.x = -Math.PI / 2; scene.add(deckDn); // I81: own material (independent proximity-ramp opacity)
const rig = new CameraRig();
let swT = 0; let recoil = 0; // I77 P1/P2: render-side cockpit sway clock + recoil energy
let simFrozen = false; // I77 R4: debug-only sim freeze for deterministic smoke windows (ff() drives simStep directly, unaffected)
const _swayV = new THREE.Vector3(); const _kickQ = new THREE.Quaternion(); const _kickX = new THREE.Vector3(1, 0, 0); // I77 P1/P2 scratch
const _camDirV = new THREE.Vector3(); // I77 K2 scratch (camDir probe)
const _shipScreenV = new THREE.Vector3(); // I78 shipScreen probe scratch
let aheadN = 0; // I78 P5: live count of live threats ahead (rear AHEAD counter)
const field = new AsteroidField();
field.reset(SEED);
const combat = new Combat();
const targeting = new Targeting();
const enemies = new EnemySystem();
field.enemies = enemies; // I24: splitter death hook (weapon-kill releases children)
const warden = new WardenRun(SEED, CONFIG.boss, bossQueue()); // I17+I57: the 5-boss campaign queue (level = sector)
const powerups = new PowerUpField(new RNG(920001)); // I92: dedicated seed (drop table + drift)
const puRenders = createPowerupRenderer(scene); // I92: pooled emblem meshes + badge sprites
let bombInvulnT = 0, shieldPopT = 0, puBannerT = 0, magnetTrailT = 0, __vrHurt = false; // I92: shield/bomb/banner state
let __vrSip = null; // I92: debug siphon trace (off by default)
const shieldDomeMat = new THREE.MeshBasicMaterial({ color: 0x53d8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }); // I92
const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 14), shieldDomeMat);
shieldDome.visible = false;
scene.add(shieldDome);
// I134 P2: approach streaks - the 'coming at you / passing you by' illusion (render-only, 0 core sim).
// ONE shared unit cone (apex = +Y, open-ended taper) + one MeshBasicMaterial template cloned per streak
// for per-mesh opacity (same program). 24 meshes, 1 draw call each while visible, 0 at rest; skipped on quality 'low'.
const STREAK_MAX = 24;
const streakConeGeo = new THREE.ConeGeometry(0.15, 1, 6, 1, true);
const streakMatTpl = new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const streakPool = { meshes: [] };
for (let i = 0; i < STREAK_MAX; i++) { const sm = new THREE.Mesh(streakConeGeo, streakMatTpl.clone()); sm.visible = false; sm.frustumCulled = false; scene.add(sm); streakPool.meshes.push(sm); }
let streakCount = 0; // I134 P2: live visible-streak count (debug + smoke probe)
let lastBoostKey = ""; // I148-C2: hudTR boost/missile readout change key (render-only; was: unconditional per-frame assemble + write)
let lastBossW = ""; // I148-C2: boss HP fill width change gate (render-only)
const _streakV = new THREE.Vector3();
const _STREAK_Y = new THREE.Vector3(0, 1, 0);
const nearWhoosh = new Map(); // I134 P3: per-item near-band armed state (render-only whoosh)
// I148-C1: per-frame render churn pools (render-only; values overwritten every frame, no state carried).
// aimTg/cand pools truncate to the live count each frame: steady state = zero allocation, fluctuating
// load allocates only the delta. Consumers (deckAim.step / streak bind / whoosh prune) read within-frame
// only - no references survive a frame, so entry reuse is safe.
const _aimTgPool = [];    // simStep: deckAim target entries
const _ofLive = new Set();     // simStep: overflight live-id set
const _seenBind = new Set();   // frame(): hazard pool-bind seen set
const _candPool = [];    // frame(): approach-streak candidates
const _whooshSeen = new Set(); // frame(): near-pass whoosh seen set
const Q = new URLSearchParams(location.search);
const AUTOFIRE = Q.get("autofire") === "1";
const DEBUG = Q.get("debug") === "1";
const TOUCH_PARAM = Q.get("touch"); // I51: ?touch=1 force-show, ?touch=0 force-hide
const TOUCH_UI = TOUCH_PARAM === "0" ? false
  : TOUCH_PARAM === "1" ? true
  : (matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
const touch = { up: false, down: false, left: false, right: false, boost: false, fire: false, lock: false }; // I51: touch input state
const touchBtns = {}; // I51: button refs for the __vr probe

// ---------- HUD ----------
function el(style) {
  const d = document.createElement("div");
  d.style.cssText = style;
  document.body.appendChild(d);
  return d;
}
const hudTL = el("position:fixed;top:12px;left:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#cfe0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);");
const hudTL1 = document.createElement("div");
hudTL.appendChild(hudTL1);
const hudTL2 = document.createElement("div");
hudTL2.style.cssText = "font-size:12px;line-height:1.3;letter-spacing:.06em;color:rgba(170,205,255,.8);margin-top:2px;";
hudTL2.id = "vr-hud-tl2"; // I112: boss-fade target
hudTL.appendChild(hudTL2);
const PU_LABEL = { rapid: "RAPID FIRE", spread: "SWARM SHOT", shield: "SHIELD", bomb: "BOMB", magnet: "MAGNET", overdrive: "OVERDRIVE", slowmo: "SLOW-MO" }; // I92
const PU_CHIPS = { rapid: "RAPID", spread: "SWARM", shield: "SHIELD", magnet: "MAGNET", overdrive: "OVRDR", slowmo: "SLOW" }; // I92
const PU_COLORS = { rapid: 0xffc300, spread: 0xff9f43, shield: 0x53d8ff, bomb: 0xffa84a, magnet: 0x69f0ae, overdrive: 0xff4dd8, slowmo: 0x9fe8ff }; // I92
const puChips = document.createElement("div"); // I92: active power-up chips (string write on change only)
puChips.style.cssText = "font-size:11px;line-height:1.3;letter-spacing:.08em;margin-top:2px;white-space:nowrap;color:rgba(255,215,106,.9);";
puChips.id = "vr-pu-chips";
hudTL.appendChild(puChips);
const grazeChip = document.createElement("div"); // I118: graze counter chip (pale cyan; hidden at 0)
grazeChip.style.cssText = "font-size:11px;letter-spacing:.08em;white-space:nowrap;color:rgba(159,232,255,.85);display:none;margin-top:2px;";
grazeChip.id = "vr-graze-chip";
hudTL.appendChild(grazeChip);
const ofChip = document.createElement("div"); // I125: overflight bonus chip (pale gold; 1 s flash)
ofChip.style.cssText = "font-size:11px;letter-spacing:.08em;white-space:nowrap;color:rgba(255,224,138,.9);display:none;margin-top:2px;"
ofChip.id = "vr-overflight-chip";
hudTL.appendChild(ofChip);
const telegraphChip = el("position:fixed;top:124px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;font:700 13px Consolas,monospace;letter-spacing:.18em;white-space:nowrap;text-shadow:0 0 10px rgba(0,0,0,.6),0 1px 3px rgba(0,0,0,.8);"); // I119: encounter telegraph chip (top-center, below bossBanner 44 / puBanner 88)
telegraphChip.id = "vr-telegraph";
const TELEGRAPH_LABEL = { corridor: "OPEN CORRIDOR", rockfield: "ROCK FIELD", cometstorm: "COMET STORM", formation: "ENEMY FORMATION", ambush: "AMBUSH" }; // I119
const TELEGRAPH_COLOR = { corridor: "rgba(159,232,255,.85)", rockfield: "rgba(159,232,255,.85)", cometstorm: "rgba(159,232,255,.85)", formation: "rgba(255,215,106,.9)", ambush: "rgba(255,138,122,.9)" }; // I119
const puBanner = el("position:fixed;top:88px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;font:800 20px Consolas,monospace;letter-spacing:.22em;color:#ffd76a;text-shadow:0 0 12px rgba(255,180,40,.55),0 1px 3px rgba(0,0,0,.8);"); // I92 pickup banner
puBanner.id = "vr-pu-banner";
const hudTR = el("position:fixed;top:12px;right:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#8fd0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);text-align:right;");
hudTR.id = "vr-hud-tr"; // I112: boss-fade target
// I76 P3: altitude gauge - thin vertical meter at the left edge; needle = ship.y over the +/-10.35 hard clamp (halfH 9 * 1.15).
const ALT_HALF = 9 * 1.15;
const altTrack = el("position:fixed;left:14px;top:50%;transform:translateY(-50%);width:5px;height:170px;z-index:10;pointer-events:none;display:none;background:rgba(143,208,255,.12);border:1px solid rgba(143,208,255,.35);");
const altTick = el("position:absolute;left:-3px;top:50%;width:11px;height:1px;background:rgba(207,224,255,.55);");
const altNeedle = el("position:absolute;left:-2px;top:50%;width:9px;height:3px;margin-top:-1.5px;background:#8fd0ff;box-shadow:0 0 6px rgba(143,208,255,.8);");
altTrack.appendChild(altTick); altTrack.appendChild(altNeedle);
const altText = document.createElement("span"); altText.style.cssText = "position:absolute;left:10px;top:50%;transform:translateY(-50%);font:700 12px Consolas,monospace;color:#8fd0ff;letter-spacing:.1em;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;"; altText.id = "vr-alt-text"; // I78 P3: ALT numeric readout
altTrack.appendChild(altText);
document.body.appendChild(altTrack);
const bossBanner = el("position:fixed;top:44px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;text-align:center;"); // I17
const bossLabel = document.createElement("div");
bossLabel.style.cssText = "font:700 16px Consolas,monospace;color:#ffcf8f;letter-spacing:.25em;text-shadow:0 1px 3px rgba(0,0,0,.8);";
bossBanner.appendChild(bossLabel);
const bossHpBar = document.createElement("div");
bossHpBar.style.cssText = "width:220px;height:5px;margin:4px auto 0;background:rgba(255,255,255,.15);";
const bossHpFill = document.createElement("div");
bossHpFill.style.cssText = "height:100%;width:100%;background:#ff8c3a;";
bossHpBar.appendChild(bossHpFill);
bossBanner.appendChild(bossHpBar);
const hint = el("position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:10;pointer-events:none;font:13px/1.4 Consolas,monospace;color:rgba(207,224,255,.75);text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;");
hint.id = "vr-hint"; // I112: boss-fade target
hint.textContent = "A / D or <- / -> steer  -  SHIFT boost  -  LMB / SPACE fire + missile  -  RMB lock-on  -  V cockpit  -  hold C look back  -  R restart  -  ESC pause"; // I55+I77
if (TOUCH_UI) hint.textContent = "D-PAD steer  -  BST boost  -  FIRE fire  -  LOCK lock-on  -  VIEW view  -  II pause"; // I51
// I39: cockpit crosshair (visible only in cockpit view - the FPV aiming reference)
const crosshair = el("position:fixed;left:0;top:0;z-index:10;pointer-events:none;display:none;color:#8fd0ff;"); crosshair.id = "vr-crosshair"; // I66 P5: positioned by updateAimReticle (was fixed-center); I147 P3: root color so the ticks inherit via currentColor
crosshair.innerHTML =
  '<div style="position:absolute;left:-15px;top:-1px;width:10px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:5px;top:-1px;width:10px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;top:-15px;left:-1px;width:2px;height:10px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;top:5px;left:-1px;width:2px;height:10px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-2px;top:-2px;width:4px;height:4px;border-radius:50%;background:#dff4ff;box-shadow:0 0 6px #35c8ff;"></div>' +
  '<div id="vr-gunsight" style="position:absolute;left:-18px;top:-18px;width:36px;height:36px;border:1.5px solid rgba(143,208,255,.5);border-radius:50%;"></div>' + // I74 P4: gun-sight ring (DOM only, 0 draw calls)
  '<div style="position:absolute;left:-1px;top:-27px;width:2px;height:9px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-1px;top:18px;width:2px;height:9px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-27px;top:-1px;width:9px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:18px;top:-1px;width:9px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>'; // I74 P4: long N/S/W/E ticks
const vignette = el("position:fixed;inset:0;z-index:9;pointer-events:none;display:none;background:radial-gradient(ellipse 72% 66% at 50% 46%, rgba(0,0,0,0) 52%, rgba(2,4,10,0.5) 100%);"); // I77 P4: windshield vignette (cockpit presence; under the crosshair z10)
vignette.id = "vr-vignette";
const streakA = el("position:fixed;inset:0;z-index:9;pointer-events:none;display:none;background:linear-gradient(115deg, rgba(0,0,0,0) 30%, rgba(190,230,255,0.055) 46%, rgba(240,250,255,0.09) 50%, rgba(190,230,255,0.055) 54%, rgba(0,0,0,0) 70%);"); streakA.id = "vr-streak-a"; // I78 P4: cockpit windshield glare streak A
const streakB = el("position:fixed;inset:0;z-index:9;pointer-events:none;display:none;background:linear-gradient(245deg, rgba(0,0,0,0) 55%, rgba(160,220,255,0.05) 68%, rgba(210,240,255,0.08) 72%, rgba(160,220,255,0.05) 76%, rgba(0,0,0,0) 90%);"); streakB.id = "vr-streak-b"; // I78 P4: cockpit windshield glare streak B
let streakScaleT = 0; // I127: damped boost streak width ramp (1 = rest, 1.05 = full boost; render-only)
const viewFadeEl = el("position:fixed;inset:0;z-index:8;pointer-events:none;background:#04060c;opacity:0;"); viewFadeEl.id = "vr-view-fade"; // I128 P3: view-toggle dark-dip overlay (render-only; masks the chase<->cockpit cut)
let viewFadeT = 0; // I128 P3: 1 at the mode cut, decays to 0 over ~220 ms (render-only)
const aheadEl = el("position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:10;pointer-events:none;display:none;font:700 14px Consolas,monospace;color:#ffd28f;letter-spacing:.2em;text-shadow:0 1px 3px rgba(0,0,0,.8);"); aheadEl.id = "vr-ahead"; // I78 P5: rear AHEAD threat counter
// I124 P6c: vertical HUD altitude gauge - DECK marker (bottom, bright) + ceiling tick (top); symbol-only (no i18n).
const altGauge = el("position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:10;pointer-events:none;display:none;width:20px;height:140px;"); altGauge.id = "vr-alt-gauge";
{ const G = "position:absolute;"; altGauge.innerHTML = '<div style="' + G + 'left:5px;top:0;width:2px;height:140px;background:rgba(143,208,255,.22);"></div><div style="' + G + 'left:1px;top:0;width:10px;height:3px;background:rgba(143,208,255,.5);"></div><div style="' + G + 'left:1px;top:137px;width:10px;height:3px;background:#ffd28f;box-shadow:0 0 6px #35c8ff;"></div>'; }
const altMark = el("position:absolute;left:-3px;top:137px;width:16px;height:4px;background:#ffd28f;box-shadow:0 0 6px rgba(255,210,143,.7);"); altMark.id = "vr-alt-mark"; altGauge.appendChild(altMark);
// I52: chase-view aim reticle - projects the ACTUAL cannon aim line (DOM, render-only).
// Bullet velocity direction (combat.js): ship.v + cannon.speed*aim (locked) or +Z (free).
const reticleEl = el("position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;z-index:10;pointer-events:none;display:none;color:#8fd0ff;");
reticleEl.id = "aimreticle";
{
  const AR_T = "position:absolute;background:currentColor;box-shadow:0 0 6px currentColor;";
  reticleEl.innerHTML =
    '<div style="' + AR_T + 'left:13px;top:0;width:2px;height:8px;"></div>' +
    '<div style="' + AR_T + 'left:13px;top:20px;width:2px;height:8px;"></div>' +
    '<div style="' + AR_T + 'left:0;top:13px;width:8px;height:2px;"></div>' +
    '<div style="' + AR_T + 'left:20px;top:13px;width:8px;height:2px;"></div>' +
    '<div style="' + AR_T + 'left:12px;top:12px;width:4px;height:4px;border-radius:50%;"></div>';
}
const reticleState = { on: false, x: 0, y: 0, state: "free", edge: false };
const aimRangeEl = el("position:fixed;left:0;top:0;z-index:10;pointer-events:none;display:none;font:700 11px Consolas,monospace;color:#ffd28f;text-shadow:0 1px 3px rgba(0,0,0,.8);"); aimRangeEl.id = "aimrange"; // I124 P6d: constrained-aim distance readout

// I55: off-screen hazard pips - screen-edge arrows for threats outside the frustum
// (render-only DOM + pure core hazardPips.js; zero draw calls, zero assets).
const PIP_MAX = CONFIG.pips.maxCount;
const pipEls = [];
for (let i = 0; i < PIP_MAX; i++) {
  const p = el("position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:10;pointer-events:none;display:none;font-size:13px;line-height:22px;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.8);");
  p.textContent = "\u25B6";
  pipEls.push(p);
}
const pipsState = { count: 0, rear: 0 };
function updateHazardPips(tg) {
  if (!tg) {
    for (const p of pipEls) if (p.style.display !== "none") p.style.display = "none";
    pipsState.count = 0; pipsState.rear = 0;
    return;
  }
  const RW = renderer.domElement.clientWidth;
  const RH = renderer.domElement.clientHeight;
  const b = camBasis({ x: rig.x, y: rig.y, z: rig.z }, { x: rig.lookX, y: rig.lookY, z: rig.lookZ }, rig.roll);
  const threats = [];
  for (const o of field.items) if (!o.dead) threats.push(o);
  for (const bl of enemies.bullets) threats.push(bl);
  const pips = hazardPips({ camPos: { x: rig.x, y: rig.y, z: rig.z }, fwd: b.fwd, rgt: b.rgt, up: b.up, fovY: camera.fov, aspect: RW / RH, threats, maxCount: PIP_MAX });
  let rear = 0;
  for (let i = 0; i < PIP_MAX; i++) {
    const p = pips[i];
    if (!p) { if (pipEls[i].style.display !== "none") pipEls[i].style.display = "none"; continue; }
    const px = (p.nx * 0.5 + 0.5) * RW;
    const py = (-p.ny * 0.5 + 0.5) * RH;
    const ang = Math.atan2(py - RH / 2, px - RW / 2);
    pipEls[i].style.left = px + "px";
    pipEls[i].style.top = py + "px";
    pipEls[i].style.transform = "translate(-50%,-50%) rotate(" + ang + "rad)";
    pipEls[i].style.color = p.behind ? CONFIG.pips.rearColor : CONFIG.pips.sideColor;
    if (pipEls[i].style.display !== "block") pipEls[i].style.display = "block";
    if (p.behind) rear++;
  }
  pipsState.count = pips.length;
  pipsState.rear = rear;
}
// I132: 360-degree threat radar - small persistent dial below hudTR (right-50% zone is free:
// altGauge is I129-retired, showAlt=false). Ship center, forward (+z) UP. Render-only: reads the
// same set as the pips (field.items + enemies.bullets), zero 3D draw calls, no assets.
const RADAR = CONFIG.radar;
const radarCanvas = document.createElement("canvas");
radarCanvas.id = "vr-radar";
radarCanvas.style.cssText = "position:fixed;top:60px;right:14px;z-index:10;pointer-events:none;display:none;";
document.body.appendChild(radarCanvas);
radarCanvas.width = RADAR.size * 2; // 2x for crispness
radarCanvas.height = RADAR.size * 2;
radarCanvas.style.width = RADAR.size + "px";
radarCanvas.style.height = RADAR.size + "px";
const radarCtx = radarCanvas.getContext("2d");
const radarState = { count: 0, nearest: -1, shown: false };
const RADAR_STYLE = {
  asteroid: { r: 3, c: "#9fb4cc" }, fragment: { r: 2, c: "#8494ab" }, golden: { r: 3, c: "#ffd76a" },
  comet: { r: 4, c: "#5fe0ff" }, bullet: { r: 2, c: "#ff8f8f" }, enemy: { r: 5, c: "#ff5d5d" }, boss: { r: 7, c: "#ff3b3b" },
};
function updateRadar(tg) {
  if (!tg) {
    if (radarState.shown) { radarCanvas.style.display = "none"; radarState.shown = false; }
    radarState.count = 0; radarState.nearest = -1;
    return;
  }
  if (!radarState.shown) { radarCanvas.style.display = "block"; radarState.shown = true; }
  const S = RADAR.size * 2; // canvas px
  const cx = S / 2, cy = S / 2, R = cx - 6; // dial radius
  radarCtx.clearRect(0, 0, S, S);
  radarCtx.fillStyle = "rgba(6,14,26,.55)";
  radarCtx.beginPath(); radarCtx.arc(cx, cy, R + 2, 0, Math.PI * 2); radarCtx.fill();
  radarCtx.strokeStyle = "rgba(143,208,255,.45)"; radarCtx.lineWidth = 2;
  radarCtx.beginPath(); radarCtx.arc(cx, cy, R, 0, Math.PI * 2); radarCtx.stroke();
  radarCtx.strokeStyle = "rgba(143,208,255,.16)"; radarCtx.lineWidth = 1;
  radarCtx.beginPath(); radarCtx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); radarCtx.stroke();
  radarCtx.strokeStyle = "rgba(143,208,255,.7)"; radarCtx.lineWidth = 2; // forward tick (top)
  radarCtx.beginPath(); radarCtx.moveTo(cx, cy - R + 2); radarCtx.lineTo(cx, cy - R + 10); radarCtx.stroke();
  radarCtx.strokeStyle = "rgba(255,122,90,.35)"; radarCtx.lineWidth = 3; // rear arc (bottom = behind)
  radarCtx.beginPath(); radarCtx.arc(cx, cy, R - 2, Math.PI * 0.72, Math.PI * 0.28, false); radarCtx.stroke();
  radarCtx.fillStyle = "#dff4ff"; // ship marker (up = forward)
  radarCtx.beginPath(); radarCtx.moveTo(cx, cy - 5); radarCtx.lineTo(cx - 4, cy + 4); radarCtx.lineTo(cx + 4, cy + 4); radarCtx.closePath(); radarCtx.fill();
  const blips = radarBlips({ ship: flight, items: field.items, bullets: enemies.bullets, range: RADAR.range, maxBlips: RADAR.maxBlips });
  let nearest = -1;
  for (const b of blips) {
    if (nearest < 0 || b.dist < nearest) nearest = b.dist;
    const st = RADAR_STYLE[b.kind] || RADAR_STYLE.asteroid;
    const bx = cx + b.nx * R, by = cy + b.ny * R;
    radarCtx.fillStyle = st.c;
    if (b.kind === "enemy" || b.kind === "boss") radarCtx.fillRect(bx - st.r, by - st.r, st.r * 2, st.r * 2);
    else { radarCtx.beginPath(); radarCtx.arc(bx, by, st.r, 0, Math.PI * 2); radarCtx.fill(); }
  }
  radarState.count = blips.length;
  radarState.nearest = nearest;
}
const _retV = new THREE.Vector3();
const _retW = new THREE.Vector3();
const _retCamDir = new THREE.Vector3();
function updateAimReticle(tg, aim, aimPoint, aimRange) {
  if (!tg) return; // paused / game over / not playing: freeze the last pose
  const inChase = viewMode === "chase";
  const sp = CONFIG.combat.cannon.speed;
  const ax = aim ? aim.x : 0, ay = aim ? aim.y : 0, az = aim ? aim.z : 1;
  const ddx = flight.vx + ax * sp, ddy = flight.vy + ay * sp, ddz = flight.speed + az * sp;
  const dl = Math.hypot(ddx, ddy, ddz) || 1;
  let D = 30; // free aim: a fixed readable range
  if (aimPoint) { // I124 P6d: the constrained deck-aim point is what the bullets actually fly to
    _retV.set(aimPoint.x, aimPoint.y, aimPoint.z);
    D = aimRange || 30;
  } else {
    if (tg.aim) { // locked: the clamped distance to the locked target
      for (const o2 of field.items) if (o2.id === tg.lockedId && !o2.dead) {
        const qx = o2.x - flight.x, qy = o2.y - flight.y, qz = o2.z - flight.z;
        D = Math.min(45, Math.max(10, Math.hypot(qx, qy, qz)));
        break;
      }
    }
    _retV.set(flight.x + (ddx / dl) * D, flight.y + (ddy / dl) * D, flight.z + (ddz / dl) * D);
  }
  camera.updateMatrixWorld(); // same-frame camera pose for the projection
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); // the renderer refreshes this later in the frame
  camera.getWorldDirection(_retCamDir);
  _retW.copy(_retV).sub(camera.position);
  const behind = _retW.dot(_retCamDir) <= 0; // defensive: aim line behind the camera
  const RW = renderer.domElement.clientWidth, RH = renderer.domElement.clientHeight;
  if (inChase) {
    if (behind) {
      if (reticleEl.style.display !== "none") reticleEl.style.display = "none";
      reticleState.on = false;
      return;
    }
    _retV.project(camera);
    let rpx = (_retV.x * 0.5 + 0.5) * RW, rpy = (-_retV.y * 0.5 + 0.5) * RH;
    let rEdge = false;
    const RM = 24;
    if (rpx < RM || rpx > RW - RM || rpy < RM || rpy > RH - RM) {
      rEdge = true;
      rpx = Math.min(RW - RM, Math.max(RM, rpx));
      rpy = Math.min(RH - RM, Math.max(RM, rpy));
    }
    const rState = tg.aim ? "lock" : (tg.best ? "track" : "free");
    reticleEl.style.color = rState === "lock" ? "#9dffb0" : deckAimHitId !== null ? "#ffd28f" : rState === "track" ? "#ffd28a" : "#8fd0ff"; // I147 P3: amber = a shot fired now lands (aim-snap resolved a target)
    reticleState.tint = reticleEl.style.color; // I147 P3: probe hook
    reticleEl.style.opacity = rEdge ? "0.55" : "1";
    reticleEl.style.transform = "translate(" + rpx.toFixed(1) + "px," + rpy.toFixed(1) + "px)";
    if (reticleEl.style.display !== "block") reticleEl.style.display = "block";
    if (crosshair.style.display !== "none") crosshair.style.display = "none"; // I66 P5: crosshair is cockpit-only
    if (aimPoint) { if (aimRangeEl.style.display !== "block") aimRangeEl.style.display = "block"; aimRangeEl.style.transform = "translate(" + (rpx + 18).toFixed(1) + "px," + (rpy + 8).toFixed(1) + "px)"; if (aimRangeEl.textContent !== aimRange.toFixed(1)) aimRangeEl.textContent = aimRange.toFixed(1); } // I124 P6d: distance readout (chase)
    else if (aimRangeEl.style.display !== "none") aimRangeEl.style.display = "none";
    reticleState.on = true;
    reticleState.x = Math.round(rpx);
    reticleState.y = Math.round(rpy);
    reticleState.state = rState;
    reticleState.edge = rEdge;
  } else {
    // I66 P5: cockpit - the crosshair (was fixed-center) moves to the projected aim point.
    // aim null (no lock, no pointer) -> +Z -> the nose point, i.e. the screen center.
    if (reticleEl.style.display !== "none") reticleEl.style.display = "none";
    if (behind) { crosshair.style.transform = "translate(-9999px,-9999px)"; return; }
    _retV.project(camera);
    const cpx = (_retV.x * 0.5 + 0.5) * RW, cpy = (-_retV.y * 0.5 + 0.5) * RH;
    crosshair.style.transform = "translate(" + cpx.toFixed(1) + "px," + cpy.toFixed(1) + "px)";
    const cht = deckAimHitId !== null ? "#ffd28f" : "#8fd0ff"; if (crosshair.style.color !== cht) crosshair.style.color = cht; // I147 P3: cockpit crosshair amber when a shot lands
    if (aimPoint) { if (aimRangeEl.style.display !== "block") aimRangeEl.style.display = "block"; aimRangeEl.style.transform = "translate(" + (cpx + 20).toFixed(1) + "px," + (cpy + 14).toFixed(1) + "px)"; if (aimRangeEl.textContent !== aimRange.toFixed(1)) aimRangeEl.textContent = aimRange.toFixed(1); } // I124 P6d: distance readout (cockpit)
    else if (aimRangeEl.style.display !== "none") aimRangeEl.style.display = "none";
    if (crosshair.style.display !== "block") crosshair.style.display = "block";
  }
}
// I56: shared menu button (title / pause / game-over / settings stacks).
const MENU_BTN = "display:block;width:230px;margin:10px auto;padding:10px 0;background:rgba(207,224,255,.08);border:1.5px solid rgba(207,224,255,.4);color:#cfe0ff;font:700 15px Consolas,monospace;letter-spacing:.18em;cursor:pointer;text-align:center;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;";
function makeMenuBtn(label, onTap) {
  const b = document.createElement("div");
  b.style.cssText = MENU_BTN;
  b.textContent = label;
  b.addEventListener("pointerenter", () => { if (b.style.pointerEvents !== "none") b.style.background = "rgba(207,224,255,.2)"; });
  b.addEventListener("pointerleave", () => { b.style.background = "rgba(207,224,255,.08)"; });
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); onTap(); });
  return b;
}
const pauseOv = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.55);"); // I56: button-stack pause (was text + tap-to-resume)
{
  const pt = document.createElement("div");
  pt.style.cssText = "font:700 30px Consolas,monospace;color:#cfe0ff;letter-spacing:.3em;margin-bottom:22px;text-shadow:0 1px 3px rgba(0,0,0,.8);";
  pt.textContent = "PAUSED";
  pauseOv.appendChild(pt);
  pauseOv.appendChild(makeMenuBtn("RESUME", () => menuGo("resume")));
  pauseOv.appendChild(makeMenuBtn("RESTART", () => { restart(); menuGo("restart"); }));
  pauseOv.appendChild(makeMenuBtn("QUIT TO TITLE", () => menuGo("quit-title")));
}
const goOv = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.7);"); // I56: RUN OVER + button stack (was tap-to-restart)
const goTitle = document.createElement("div");
goTitle.style.cssText = "font:700 34px Consolas,monospace;color:#ff5577;letter-spacing:.15em;";
goTitle.textContent = "RUN OVER";
const goStats = document.createElement("div");
goStats.style.cssText = "margin-top:16px;font:600 15px/1.8 Consolas,monospace;color:#cfe0ff;text-align:center;letter-spacing:.08em;white-space:pre-line;";
goOv.appendChild(goTitle);
goOv.appendChild(goStats);
goOv.appendChild(makeMenuBtn("RETRY", () => { restart(); menuGo("retry"); }));
goOv.appendChild(makeMenuBtn("TITLE", () => menuGo("to-title")));
const taTimerEl = document.createElement("div"); // I114: time-attack timer (top center, TA runs only)
taTimerEl.id = "vr-ta-timer";
taTimerEl.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;font:700 26px Consolas,monospace;color:#8fd0ff;letter-spacing:.2em;text-shadow:0 1px 4px rgba(0,0,0,.9);";
taTimerEl.textContent = "60.0";
document.body.appendChild(taTimerEl); // I114: mount timer (fixed overlay, hidden until a TA run)
const clearOv = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.6);"); // I57: LEVEL CLEAR interlude
const clearTitle = document.createElement("div");
clearTitle.style.cssText = "font:700 30px Consolas,monospace;color:#8fd0ff;letter-spacing:.15em;text-shadow:0 1px 4px rgba(0,0,0,.8);";
clearTitle.textContent = "LEVEL 1 CLEAR";
const clearSub = document.createElement("div");
clearSub.style.cssText = "margin-top:8px;font:600 14px Consolas,monospace;color:#cfe0ff;letter-spacing:.3em;";
clearSub.textContent = "";
const clearStats = document.createElement("div");
clearStats.style.cssText = "margin-top:16px;font:600 15px/1.8 Consolas,monospace;color:#cfe0ff;text-align:center;letter-spacing:.08em;white-space:pre-line;";
clearOv.appendChild(clearTitle);
clearOv.appendChild(clearSub);
clearOv.appendChild(clearStats);
clearOv.appendChild(makeMenuBtn("CONTINUE", () => menuGo("next-level")));
const victOv = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.72);"); // I57: CAMPAIGN COMPLETE
const victTitle = document.createElement("div");
victTitle.style.cssText = "font:700 32px Consolas,monospace;color:#ffe08a;letter-spacing:.12em;text-shadow:0 1px 4px rgba(0,0,0,.8);";
victTitle.textContent = "CAMPAIGN COMPLETE";
const victStats = document.createElement("div");
victStats.style.cssText = "margin-top:16px;font:600 15px/1.8 Consolas,monospace;color:#cfe0ff;text-align:center;letter-spacing:.08em;white-space:pre-line;";
victOv.appendChild(victTitle);
victOv.appendChild(victStats);
victOv.appendChild(makeMenuBtn("NEW GAME +", () => { startNGPlus(); menuGo("ng-plus"); })); // I63: endless flight (the same run continues)
victOv.appendChild(makeMenuBtn("NEW GAME", () => { restart(); menuGo("restart"); }));
victOv.appendChild(makeMenuBtn("TITLE", () => menuGo("to-title")));
const toastEl = document.createElement("div");
toastEl.style.cssText = "position:fixed;top:18%;left:0;right:0;z-index:10;display:none;pointer-events:none;text-align:center;font:700 22px Consolas,monospace;color:#cfe0ff;letter-spacing:.3em;text-shadow:0 1px 4px rgba(0,0,0,.9);";
document.body.appendChild(toastEl); // I138: mount (I57 created it unmounted - the level toast was never visible)
// I138: zone first-entry card (below the level toast; campaign only, render-only)
const zoneBanner = el("position:fixed;top:30%;left:50%;transform:translate(-50%,-50%);z-index:10;display:none;pointer-events:none;text-align:center;");
const zoneName = document.createElement("div");
zoneName.style.cssText = "font:700 30px Consolas,monospace;color:#dce8ff;letter-spacing:.35em;text-shadow:0 0 18px rgba(120,170,255,.55),0 1px 4px rgba(0,0,0,.9);";
const zoneSub = document.createElement("div");
zoneSub.style.cssText = "margin-top:8px;font:400 12px Consolas,monospace;color:rgba(180,200,230,.75);letter-spacing:.3em;",
zoneBanner.appendChild(zoneName);
zoneBanner.appendChild(zoneSub);
// ---------- I51: touch controls (mobile) + visual-viewport sizing ----------
if (TOUCH_UI) {
  document.body.classList.add("touch-ui");
  const touchRoot = el("position:fixed;inset:0;z-index:12;pointer-events:none;");
  touchRoot.id = "touchui";
  const BTN = "position:absolute;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(207,224,255,.14);border:1.5px solid rgba(207,224,255,.5);color:rgba(207,224,255,.85);font:700 11px Consolas,monospace;letter-spacing:.08em;text-align:center;line-height:1.15;";
  function mkBtn(name, label, w, posCss, onDown, onUp, tap) {
    const b = document.createElement("div");
    b.className = "tbtn";
    b.style.cssText = BTN + "width:" + w + "px;height:" + w + "px;" + posCss + ";";
    b.textContent = label;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      b.classList.add("active"); b.style.background = "rgba(207,224,255,.34)";
      onDown();
    });
    const release = () => { b.classList.remove("active"); b.style.background = "rgba(207,224,255,.14)"; if (!tap) onUp(); };
    b.addEventListener("pointerup", release);
    b.addEventListener("pointercancel", release);
    touchRoot.appendChild(b);
    touchBtns[name] = b;
    return b;
  }
  const holdK = (k) => ({ dn: () => { touch[k] = true; }, up: () => { touch[k] = false; } });
  const PB = "calc(env(safe-area-inset-bottom,0px) + ";
  const PBL = "calc(env(safe-area-inset-left,0px) + ";
  const PBR = "calc(env(safe-area-inset-right,0px) + ";
  const PT = "calc(env(safe-area-inset-top,0px) + ";
  const TW = 64, TG = 6;
  // D-PAD cross (left thumb):  [LEFT][DOWN][RIGHT] bottom row, UP above DOWN, BOOST above UP
  const hL = holdK("left"), hR = holdK("right"), hB = holdK("boost"); // I129: single-lane - up/down D-pad removed; touch.up/down stay in state, flight ignores them
  mkBtn("left", "\u25c0", TW, "left:" + PBL + "18px);bottom:" + PB + "18px)", hL.dn, hL.up);
  mkBtn("right", "\u25b6", TW, "left:" + PBL + (18 + TW + TG) + "px);bottom:" + PB + "18px)", hR.dn, hR.up);
  mkBtn("boost", "BST", 48, "left:" + PBL + (18 + (2 * TW + TG) / 2 - 48 / 2) + "px);bottom:" + PB + (18 + TW + TG) + "px)", hB.dn, hB.up);
  // right thumb: FIRE big, then a LOCK + VIEW row above it
  const hF = holdK("fire"), hK = holdK("lock");
  mkBtn("fire", "FIRE", 104, "right:" + PBR + "18px);bottom:" + PB + "18px)", hF.dn, hF.up);
  mkBtn("lock", "LOCK", 56, "right:" + PBR + "18px);bottom:" + PB + (18 + 104 + 12) + "px)", hK.dn, hK.up);
  mkBtn("view", "VIEW", 48, "right:" + PBR + (18 + 56 + 10) + "px);bottom:" + PB + (18 + 104 + 12) + "px)", () => toggleView(), () => {}, true);
  mkBtn("rear", "REAR", 48, "right:" + PBR + (18 + 56 + 10 + 48 + 10) + "px);bottom:" + PB + (18 + 104 + 12) + "px)", () => setRear(true), () => setRear(false));
  mkBtn("pause", "II", 44, "right:" + PBR + "14px);top:" + PT + "12px)", () => togglePause(), () => {}, true);
}
const flashEl = document.getElementById("flash");

// ---------- input + restart ----------
const keys = new Set();
let paused = false;
let flashOp = 0;
let pullCur = 0, revealT = 0, bossStopT = 0, bossStopScale = 1, lastWardenObj = null, lastWardenPhase = 0, lastWardenStatus = "none"; // I140 G4b: accel pullback + boss reveal/cine state
let grazeCount = 0, kickT = 0; // I118: graze run counter (HUD chip) + heavy-hit camera kick (render-only)
let ofCount = 0, ofScore = 0, ofT = 0, ofLast = null; const ofState = new Map(); // I125: overflight tally + per-rock crossing state + chip flash
let hudWin = -1;
let lastBwOn = false; // I112: boss-window fade state (render-only)
// I18: run stats + end-of-run score summary state
let runTime = 0, bossKilled = false, wardenDownT = 0, goShown = false, timeAttackOn = false, gauntletOn = false; // I114: TA flag (title entry, boss-free chase); I121: GAUNTLET flag (invuln chase)
const LEVELS = levelTable(); // I57
let curLevel = -1, levelBase = { score: 0, kills: 0, time: 0 }; // I57: stats base = start of current level
let ngPlusOn = false, endlessEnc = null; // I63: NG+ run scope (the endless encounter config; null on base)
const bossDown = LEVELS.map(() => false); // I57: per-level boss-destroyed flags
let pendingClear = -1, pendingVictory = false; // I57: interlude queued; fires when wardenDownT <= 0
let toastT = 0, toastText = ""; // I57: level intro toast (render-only)
let zoneT = 0; const zoneSeen = []; // I138: zone first-entry flags (campaign only; render-only state)
let onb = null; const ONB_KEY = "skywake.onboard1"; // I111: first-run script (null = seen/done)
let onbSeen = (() => { try { return localStorage.getItem(ONB_KEY) === "1"; } catch (e) { return true; } })();
let telegraphedZEnd = null; // I111: boundary already announced this run
function onbStart() { onb = onbSeen ? null : createOnboarding(CONFIG.onboarding.steps); telegraphedZEnd = null; }
function onbFire(s) { if (s && toastT <= 0.3 && menu.screen === "play") { toastText = s.text; toastT = 3; } } // I111 (skip-if-busy: level/NG+/flyby toasts win)
function onbTelegraph(lvFull) { if (ngPlusOn || !lvFull.next || telegraphedZEnd === lvFull.zEnd || toastT > 0.3) return; if (!telegraphText(flight.z, flight.speed, lvFull.next, lvFull.zEnd, CONFIG.onboarding.telegraphLead)) return; toastText = "INCOMING \u00B7 " + lvFull.next.toUpperCase(); toastT = 2.5; telegraphedZEnd = lvFull.zEnd; sfx.play("chime", lvFull.idx); } // I111 (I113: sector motif)
let bossPaletteIdx = -1; // I57: last applied variant tint
let bestScore = 0;
try { bestScore = Number(localStorage.getItem("voidrunner-flight.best")) || 0; } catch (e) { bestScore = 0; }
// I38: view modes - chase (default) <-> cockpit (first-person, KeyV).
let viewMode = "chase";
// I66 P1: bounded-cone pointer aim - the crosshair is a gun sight, not a free pointer
const deckAim = createDeckAim(); // I124 P3: camera-ray deck aim (supersedes the AimCone pointer cone)
let deckAimPoint = null; // I124 P6d: constrained reticle point (null = no live pointer)
let deckAimRange = 0;
let deckAimHitId = null; // I139 debug (debug-only): unsmeared camera-ray collider id under the aim
let pointerNdc = { x: 0, y: 0 }; // pointer NDC in [-1,1], y flipped to world-up
let pointerAim = null; // smoothed aim from the deck cone (null = no pointer this frame)
let curAim = null; // the combined aim fed to combat + the reticle/crosshair (lock wins, else pointer, else null)
function applyView(v) { // I56: set a specific view mode (chase|cockpit); toggleView + settings share this
  const wasMode = viewMode; // I128 P3: capture the mode before the switch (fade fires only on a real change)
  if (rearOn && v !== "chase") { rearOn = false; } // I77 P6: leaving chase drops the rear look-behind
  viewMode = v;
  if (wasMode !== v) viewFadeT = 1; // I128 P3: trigger the dark-dip on a real chase<->cockpit cut (not a re-apply)
  rig.setMode(viewMode);
  camera.fov = rig.fov(); // I70: the rig owns the fov per mode (chase = damped boost value; cockpit = fixed)
  camera.updateProjectionMatrix();
  shipMesh.visible = viewMode !== "cockpit"; // the cockpit camera sits inside the hull
  cockpitFrame.visible = viewMode === "cockpit"; // I39: the ship frame around the FPV eye
  crosshair.style.display = viewMode === "cockpit" ? "block" : "none"; // I39: crosshair only in cockpit
  streakA.style.display = viewMode === "cockpit" ? "block" : "none"; streakB.style.display = viewMode === "cockpit" ? "block" : "none"; // I78 P4: windshield streaks cockpit-only
  crosshair.style.filter = viewMode === "cockpit" ? "drop-shadow(0 0 6px rgba(143,208,255,.55))" : ""; // I78 P4: gun-sight glow (cockpit only)
}
function toggleView() { applyView(viewMode === "chase" ? "cockpit" : "chase"); } // I38: chase <-> cockpit
let rearOn = false; // I77 P6: rear look-behind (hold C, chase mode only)
function setRear(on) { on = !!on && viewMode === "chase"; if (on === rearOn) return rearOn; rearOn = on; rig.setMode(on ? "rear" : "chase"); return rearOn; } // I77 P6: look-behind cut + back-cut (rig snaps, viewMode untouched)
// I56: settings (VIEW + QUALITY) persisted to localStorage; applied at boot.
const SETTINGS_KEY = "voidrunner-flight.settings";
let settings = parseSettings((() => { try { return localStorage.getItem(SETTINGS_KEY); } catch (e) { return null; } })());
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, settingsToRaw(settings)); } catch (e) {} }
const LOADOUT_KEY = "skywake.loadout"; // I115: menu-chosen starting weapon (separate key; persists across runs, not reset on restart)
let loadoutId = parseLoadout((() => { try { return localStorage.getItem(LOADOUT_KEY); } catch (e) { return null; } })());
function saveLoadout() { try { localStorage.setItem(LOADOUT_KEY, loadoutId); } catch (e) {} }
const sfx = createSfx(); // I93: SFX bus (off/half/full via settings.sfx)
sfx.setLevel(settings.sfx); // I93: boot - apply saved level
const music = createMusic(); // I95: music bus (off/half/full via settings.music)
let lastMusicInt = -1; // I116: stem-tier latch (simStep re-asserts on change)
music.setLevel(settings.music); // I95: boot - apply saved level
let campaignCleared = (() => { try { return parseCampaign(localStorage.getItem(CAMPAIGN_KEY)).cleared; } catch (e) { return 0; } })(); // I58: highest cleared level (checkpoint)
function saveCampaign() { try { localStorage.setItem(CAMPAIGN_KEY, campaignToRaw({ cleared: campaignCleared })); } catch (e) {} } // I58
const TA_KEY = "skywake.timeattack.best"; // I114: TA best (separate from the campaign best)
function readTaBest() { try { const r = JSON.parse(localStorage.getItem(TA_KEY) || "null"); return r && Number.isFinite(r.score) ? r : { score: 0, distance: 0, kills: 0 }; } catch (e) { return { score: 0, distance: 0, kills: 0 }; } }
function writeTaBest(o) { try { localStorage.setItem(TA_KEY, JSON.stringify(o)); } catch (e) {} }
const GA_KEY = "skywake.gauntlet.best"; // I121: GAUNTLET best (separate from the TA + campaign bests)
function readGaBest() { try { const r = JSON.parse(localStorage.getItem(GA_KEY) || "null"); return r && Number.isFinite(r.score) ? r : { score: 0, distance: 0, kills: 0 }; } catch (e) { return { score: 0, distance: 0, kills: 0 }; } }
function writeGaBest(o) { try { localStorage.setItem(GA_KEY, JSON.stringify(o)); } catch (e) {} }
function applyCheckpoint(n) { const c = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(n) || 0)); if (c > 0) { flight.z = LEVELS[c].zStart; } warden.queue = bossQueueFrom(c); warden.i = 0; warden.rebase(); } // I58: resume at the level after the highest cleared (cleared 5 -> replays L5)
function applyQuality() { renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCapFor(settings.quality))); }
applyView(settings.view); // I56: boot - sync the saved view
applyQuality(); // I56: boot - sync the saved pixel-ratio cap
// I56: title menu + settings sub-screen (render-layer DOM) + the pure-core menu
// state machine (menuState.js). The sim only runs when the screen is "play".
let menu = createMenuState();
let inTitle = true;
const titleEl = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.62);");
const titleName = document.createElement("div");
titleName.style.cssText = "font:700 44px Consolas,monospace;color:#8fd0ff;letter-spacing:.35em;text-shadow:0 0 18px rgba(53,200,255,.5);margin-bottom:6px;";
titleName.textContent = "SKYWAKE";
const titleBest = document.createElement("div");
titleBest.style.cssText = "font:600 14px Consolas,monospace;color:rgba(207,224,255,.75);letter-spacing:.15em;margin-bottom:18px;min-height:16px;";
const contBtn = makeMenuBtn("CONTINUE", () => { if (menu.screen === "title" && !menu.runAlive && campaignCleared >= 1) { restart(); applyCheckpoint(campaignCleared); menuGo("start-new"); } else { menuGo("start-continue"); } }); // I58: checkpoint fallback when no in-memory run
const newBtn = makeMenuBtn("NEW GAME", () => { restart(); menuGo("start-new"); });
const taBtn = makeMenuBtn("TIME ATTACK", () => { restart(); timeAttackOn = true; menuGo("start-new"); }); // I114: 60 s score chase
const gaBtn = makeMenuBtn("GAUNTLET", () => { restart(); gauntletOn = true; menuGo("start-new"); }); // I121: 60 s invulnerable score chase
const setBtn = makeMenuBtn("SETTINGS", () => menuGo("settings"));
const titleHint = document.createElement("div");
titleHint.style.cssText = "font:13px Consolas,monospace;color:rgba(207,224,255,.55);letter-spacing:.08em;margin-top:16px;text-align:center;line-height:1.5;";
titleHint.textContent = TOUCH_UI ? "D-PAD steer \u00B7 BST boost \u00B7 FIRE fire \u00B7 VIEW view" : "A / D steer \u00B7 SHIFT boost \u00B7 LMB fire \u00B7 RMB lock-on \u00B7 V view";
titleEl.appendChild(titleName);
titleEl.appendChild(titleBest);
titleEl.appendChild(newBtn);
titleEl.appendChild(taBtn); // I114
titleEl.appendChild(gaBtn); // I121
titleEl.appendChild(contBtn);
titleEl.appendChild(setBtn);
titleEl.appendChild(titleHint);
const settingsEl = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:20;background:rgba(4,6,15,.74);");
const setHead = document.createElement("div");
setHead.style.cssText = "font:700 26px Consolas,monospace;color:#8fd0ff;letter-spacing:.3em;margin-bottom:20px;text-shadow:0 0 12px rgba(53,200,255,.4);";
setHead.textContent = "SETTINGS";
settingsEl.appendChild(setHead);
const viewSegs = {}, qSegs = {}, sfxSegs = {}, musicSegs = {}, loadoutSegs = {}; // I93: + sfx, I95: + music, I115: + loadout
function makeSeg(label, vals, onPick, store) {
  const row = document.createElement("div");
  row.style.cssText = "display:flex;align-items:center;gap:10px;margin:12px 0;";
  const lbl = document.createElement("div");
  lbl.style.cssText = "width:96px;font:600 14px Consolas,monospace;color:rgba(207,224,255,.8);letter-spacing:.12em;";
  lbl.textContent = label;
  row.appendChild(lbl);
  for (const v of vals) {
    const b = document.createElement("div");
    b.style.cssText = "padding:8px 16px;border:1.5px solid rgba(207,224,255,.4);color:#cfe0ff;font:700 13px Consolas,monospace;letter-spacing:.1em;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;";
    b.textContent = v.toUpperCase();
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); onPick(v); saveSettings(); syncSettingsUI(); });
    store[v] = b;
    row.appendChild(b);
  }
  settingsEl.appendChild(row);
}
makeSeg("VIEW", ["chase", "cockpit"], (v) => { settings.view = v; applyView(v); }, viewSegs);
makeSeg("QUALITY", ["high", "med", "low"], (v) => { settings.quality = v; applyQuality(); }, qSegs);
makeSeg("SFX", ["off", "half", "full"], (v) => { settings.sfx = v; sfx.setLevel(v); }, sfxSegs); // I93: SFX bus volume
  makeSeg("MUSIC", ["off", "half", "full"], (v) => { settings.music = v; music.setLevel(v); }, musicSegs); // I95: music bus volume
  makeSeg("LOADOUT", ["standard", "heavy", "rail"], (v) => { loadoutId = parseLoadout(v); saveLoadout(); }, loadoutSegs); // I115: starting weapon
settingsEl.appendChild(makeMenuBtn("BACK", () => menuGo("back")));
function syncSettingsUI() {
  for (const v in viewSegs) viewSegs[v].style.background = (settings.view === v) ? "rgba(53,200,255,.35)" : "rgba(207,224,255,.08)";
  for (const q in qSegs) qSegs[q].style.background = (settings.quality === q) ? "rgba(53,200,255,.35)" : "rgba(207,224,255,.08)";
  for (const v in sfxSegs) sfxSegs[v].style.background = (settings.sfx === v) ? "rgba(53,200,255,.35)" : "rgba(207,224,255,.08)"; // I93
  for (const v in musicSegs) musicSegs[v].style.background = (settings.music === v) ? "rgba(53,200,255,.35)" : "rgba(207,224,255,.08)"; // I95
  for (const v in loadoutSegs) loadoutSegs[v].style.background = (loadoutId === v) ? "rgba(53,200,255,.35)" : "rgba(207,224,255,.08)"; // I115
}
function applyMenu() {
  const s = menu.screen;
  inTitle = (s === "title" || s === "settings");
  const menuHidden = inTitle || s === "levelclear" || s === "victory"; // I57: interludes hide the play HUD like the title
  titleEl.style.display = s === "title" ? "flex" : "none";
  settingsEl.style.display = s === "settings" ? "flex" : "none";
  pauseOv.style.display = s === "pause" ? "flex" : "none";
  goOv.style.display = s === "gameover" ? "flex" : "none";
  clearOv.style.display = s === "levelclear" ? "flex" : "none"; // I57
  victOv.style.display = s === "victory" ? "flex" : "none"; // I57
  const contOn = canContinue(menu) || (menu.screen === "title" && campaignCleared >= 1); // I58: checkpoint continue
  contBtn.style.opacity = contOn ? "1" : ".38";
  contBtn.style.pointerEvents = contOn ? "auto" : "none";
  titleBest.textContent = bestScore > 0 ? "BEST " + bestScore : "";
  const hudShow = menuHidden ? "none" : "block"; // I57
  hudTL.style.display = hudShow;
  hudTR.style.display = hudShow;
  altTrack.style.display = "none"; // I129: single-lane - ALT gauge retired (ship stays on the deck) // I76 P3
  hint.style.display = hudShow;
  crosshair.style.display = (!menuHidden && viewMode === "cockpit") ? "block" : "none"; // I57
  if (menuHidden) { // I57: hide reticle/pips on ALL menu screens
    if (reticleEl.style.display !== "none") reticleEl.style.display = "none";
    reticleState.on = false;
    for (const p of pipEls) if (p.style.display !== "none") p.style.display = "none";
    if (radarState.shown) { radarCanvas.style.display = "none"; radarState.shown = false; } // I132: radar hidden on ALL menu screens
  }
  syncSettingsUI();
}
function menuGo(ev) {
  menu = menuEvent(menu, ev);
  paused = (menu.screen === "pause");
  if (paused) { sfx.suspend(); music.suspend(); } else { sfx.resume(); if (menu.screen === "play") music.start(); else music.stop(); } // I93: SFX follows the sim; I95: music plays on the play screen only
  document.body.style.cursor = (menu.screen === "play" && !paused && !TOUCH_UI) ? "none" : ""; // I66 P2: hide the OS cursor during play
renderer.domElement.style.cursor = (menu.screen === "play" && !paused && !TOUCH_UI) ? "none" : ""; // I76 P5: canvas element cursor too (some platforms honor the element value over body inheritance)
  applyMenu();
  return menu;
}
function togglePause() { // I56: menu-aware (ESC + touch II share this)
  const s = menu.screen;
  if (s === "play") menuGo("pause");
  else if (s === "pause") menuGo("resume");
  else if (s === "settings") menuGo("back");
}
applyMenu(); // I56: boot - show the title, freeze the sim behind it
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Escape") { togglePause(); return; } // I51: shared toggle
  if (e.code === "KeyR") { const ms = menu.screen; if (ms === "play" || ms === "pause") { restart(); menuGo("restart"); } else if (ms === "gameover") { restart(); menuGo("retry"); } else if (ms === "victory") { restart(); menuGo("restart"); } else if (ms === "title" && menu.runAlive) { restart(); menuGo("start-new"); } return; } // I56+I57: R acts on a live run / gameover / victory / titled run only
  if (e.code === "KeyV") { toggleView(); return; } // I38: chase <-> cockpit
  if (e.code === "KeyC") { setRear(true); return; } // I77 P6: hold C = look back (chase only; ignored in cockpit)
  if (e.code === "Space") e.preventDefault();
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => { keys.delete(e.code); if (e.code === "KeyC") setRear(false); }); // I77 P6: release C = face forward
if (DEBUG) window.__vr = { get viewMode() { return viewMode; }, get fov() { return camera.fov; }, viewFade() { return { t: +viewFadeT.toFixed(3), opacity: parseFloat(viewFadeEl.style.opacity) || 0 }; }, // I128 P3 view-toggle fade probe (debug-only)
get boosting() { return flight.boosting; }, get shipVisible() { return shipMesh.visible; }, get frameVisible() { return cockpitFrame.visible; }, get crosshairDisplay() { return crosshair.style.display; },
  get sky() { const b = scene.background; if (b && b.isTexture) return { tex: true, w: (b.image && b.image.width) || 0, h: (b.image && b.image.height) || 0, map: b.mapping }; if (b && b.isColor) return { color: b.getHexString() }; return "none"; }, // I96 skybox probe (debug-only)
    get skyRot() { return scene.backgroundRotation ? { x: Number(scene.backgroundRotation.x.toFixed(3)), y: Number(scene.backgroundRotation.y.toFixed(3)), z: Number(scene.backgroundRotation.z.toFixed(3)) } : null; }, skyRotSet(x, y, z) { if (scene.backgroundRotation) scene.backgroundRotation.set(x || 0, y || 0, z || 0); return __vr.skyRot; }, // I97 skybox orientation probe/tuner (debug-only)
  get nebP() { const t = nebsP[0] && nebsP[0].material && nebsP[0].material.map; return { n: nebsP.length, tex: (t && t.image) ? { w: t.image.width, h: t.image.height } : null, cz: +flight.z.toFixed(1), zs: nebsP.map(function(x){ return +x.position.z.toFixed(1); }), op: nebsP.map(function(x){ return +x.material.opacity.toFixed(3); }) }; }, // I99 nebula parallax probe (debug-only)
  nebOSet(v) { atmo.tgt.nebO = Number(v); atmo.nebO = Number(v); return atmo.nebO; }, // I99 live nebula brightness tuner (debug-only)
  seed() { return SEED; }, // I120: boot-seed probe (debug-only) - smoke prediction walk matches the live enemy stream
  get fieldTypes() { const m = {}; for (const o of field.items) if (o.kind === "enemy" && !o.dead) m[o.type] = (m[o.type] || 0) + 1; return m; }, // I40 smoke probe (debug-only)
  get phantoms() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "phantom" && !o.dead) a.push({ st: o.ph.st, cloaked: o.cloaked, fired: o.ph.fired }); return a; },
  get bulwarkTele() { let t = 0, n = 0; for (const o of field.items) if (o.kind === "enemy" && o.type === "bulwark" && !o.dead) { n++; if (o.bw.tele > t) t = o.bw.tele; } return { n, t: Number(t.toFixed(3)) }; },
  get hunters() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "hunter" && !o.dead) a.push({ st: o.hu.st, charges: o.hu.charges, gap: Number((o.hu.az - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((h) => h.st), tele: a.some((h) => h.st === 2 || h.st === 3) }; }, // I41 smoke probe (debug-only)
  get sentries() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "sentry" && !o.dead) a.push({ st: o.sn.st, bursts: o.sn.bursts, gap: Number((o.z - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((s) => s.st), tele: a.some((s) => s.st === 2 || s.st === 3) }; }, // I42 smoke probe (debug-only)
  get gunships() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "gunship" && !o.dead) a.push({ st: o.gs.st, bursts: o.gs.bursts, gap: Number((o.z - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((s) => s.st), tele: a.some((s) => s.st === 2 || s.st === 3) }; }, // I43 smoke probe (debug-only)
  get haulers() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "hauler" && !o.dead) a.push({ st: o.hl.st, drops: o.hl.drops, gap: Number((o.z - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((s) => s.st), tele: a.some((s) => s.st === 2 || s.st === 3) }; }, // I44 smoke probe (debug-only)
  get wasps() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "wasp" && !o.dead) a.push({ st: o.wp.st, t: Number(o.wp.t.toFixed(2)), gap: Number((o.z - flight.z).toFixed(1)), tele: o.wp.tele }); return { n: a.length, sts: a.map((s) => s.st), tele: a.some((s) => s.st === 2 || (s.st === 1 && s.t <= s.tele)) }; }, // I45 smoke probe (debug-only)
  get beacons() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "beacon" && !o.dead) a.push({ st: o.bc.st, releases: o.bc.releases, charge: Number(o.bc.charge.toFixed(2)), gap: Number((o.z - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((b) => b.st), charging: a.some((b) => b.st === 2), rel: a.reduce((m, b) => Math.max(m, b.releases), 0) }; }, // I46: +rel (max releases attempted)
  get beaconEscorts() { let e = 0; for (const o of field.items) if (o.kind === "enemy" && o.type === "drone" && o.beaconEscort && !o.dead) e++; return e; }, // I46 smoke probe (debug-only)
  get fieldLen() { return field.items.length; }, // I46 smoke probe (debug-only): total field density vs world.hardCap
  get beaconDebug() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "beacon") a.push({ st: o.bc.st, t: o.bc.t === undefined ? "U" : Number(o.bc.t.toFixed(3)), charge: Number((o.bc.charge || 0).toFixed(2)), gap: Number((o.z - flight.z).toFixed(1)), age: Number(o.bc.age.toFixed(1)), dead: !!o.dead, vz: Number(o.vz.toFixed(1)) }); return a; }, // I46 debug probe (debug-only): per-entry FSM state
    get sweepers() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "sweeper" && !o.dead) a.push({ st: o.sw.st, fans: o.sw.fans, facing: Number(o.sw.facing.toFixed(2)), gap: Number((o.z - flight.z).toFixed(1)) }); return { n: a.length, sts: a.map((x) => x.st), fans: a.reduce((m, x) => Math.max(m, x.fans), 0), sweeping: a.some((x) => x.st === 2) }; }, // I47 smoke probe (debug-only)
    get sweeperDebug() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "sweeper") a.push({ st: o.sw.st, t: o.sw.t === undefined ? "U" : Number(o.sw.t.toFixed(3)), facing: Number(o.sw.facing.toFixed(2)), gap: Number((o.z - flight.z).toFixed(1)), age: Number(o.sw.age.toFixed(1)), dead: !!o.dead, vz: Number(o.vz.toFixed(1)) }); return a; }, // I47 debug probe (debug-only): per-entry FSM state
    get aegises() { const a = []; let negs = 0, maxAge = 0; for (const o of field.items) if (o.kind === "enemy" && o.type === "aegis" && !o.dead) { a.push(o.ae.st); if (o.ae.negations > negs) negs = o.ae.negations; if (o.ae.age > maxAge) maxAge = o.ae.age; } return { n: a.length, sts: a, negs, maxAge: Number(maxAge.toFixed(1)) }; }, // I48 smoke probe (debug-only): OBJECT shape (I47 lesson)
    get aegisDebug() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "aegis") a.push({ st: o.ae.st, t: o.ae.t === undefined ? "U" : Number(o.ae.t.toFixed(3)), neg: o.ae.negations, age: Number(o.ae.age.toFixed(1)), dead: !!o.dead, vz: Number(o.vz.toFixed(1)) }); return a; }, // I48 debug probe (debug-only): per-entry FSM state
    get batter() { const a = []; let ch = false; for (const o of field.items) if (o.kind === "enemy" && o.type === "batter" && !o.dead) { a.push(o.bt.st); if (o.bt.charged) ch = true; } return { n: a.length, sts: a, charged: ch, bolts: enemies.bullets.length }; }, // I49 smoke probe (debug-only): OBJECT shape (I47 lesson)
    get batterDebug() { const a = []; for (const o of field.items) if (o.kind === "enemy" && o.type === "batter") a.push({ st: o.bt.st, age: Number(o.bt.age.toFixed(1)), charged: o.bt.charged, ring: Number(o.bt.ring.toFixed(1)), exit: !!o.bt.exit, dead: !!o.dead, vz: Number(o.vz.toFixed(1)) }); return a; }, // I49 debug probe (debug-only): per-entry FSM state
  teleProbe(type) { // I148-C2: telegraph verification probe (debug-only): FSM tele predicate vs rendered tele-material mesh count on bound pool meshes
    const p = pools[type]; if (!p) return null;
    let o = null; for (const it of field.items) if (it.kind === "enemy" && it.type === type && !it.dead) { o = it; break; }
    const pairs = TELE_TABLE[type] ? TELE_TABLE[type].pairs : type === "phantom" ? [[phantomMat, phantomTeleMat]] : type === "batter" ? [[batterBarrelMat, batterTeleMat]] : null;
    const fsm = o ? (TELE_TABLE[type] ? TELE_TABLE[type].tele(o) : type === "phantom" ? !!(o.ph && (o.ph.st === 1 || o.ph.st === 2)) : type === "batter" ? !!(o.bt && o.bt.charged) : false) : false;
    let teleN = 0;
    for (const m of p.meshes) { if (!m.visible) continue; m.traverse((x) => { if (x.isMesh) for (const pr of pairs || []) if (x.material === pr[1]) teleN++; }); }
    let bub = null;
    if (type === "carrier") { for (const m of p.meshes) { if (!m.visible || !m.userData.bubble) continue; bub = { vis: m.userData.bubble.visible, down: m.userData.bubble.material === carrierBubbleDownMat, scale: +m.userData.bubble.scale.x.toFixed(3) }; break; } }
    return { bound: o ? 1 : 0, fsm, teleN, bub };
  },
  get powerups() { const a = {}; for (const t of ["rapid", "spread", "shield", "magnet", "overdrive", "slowmo"]) if (powerups.timeLeft[t] > 0) a[t] = +powerups.timeLeft[t].toFixed(2); return { active: a, drops: powerups.drops.map((d) => ({ id: d.id, type: d.type, z: +d.z.toFixed(1), pull: !!d.magnetPull, life: +d.life.toFixed(1) })), shieldHits: powerups.shieldHits, bombInvuln: +bombInvulnT.toFixed(2) }; }, // I92 smoke probe (debug-only)
  get score() { return combat.score; }, // I92 smoke probe (debug-only)
  get kills() { return combat.kills; }, // I92 smoke probe (debug-only)
  get shots() { return combat.shots; }, // I92 smoke probe (debug-only)
  clearBullets() { combat.bullets.length = 0; return true; }, // I92 debug hook (debug-only)
  fieldClear() { field.items.length = 0; return true; }, // I92 debug hook (debug-only)
  powerupApply(type) { powerups.apply(type); sfx.play(type === "slowmo" ? "slowmo" : type === "overdrive" ? "overdrive" : "pickup"); return { active: powerups.active(type) || null, instant: powerups.pendingInstant, shieldHits: powerups.shieldHits }; }, // I92 debug hook (I93: + cue)
  powerupDrop(type) { const d = powerups.forceDrop({ x: flight.x, y: flight.y, z: flight.z + 20 }, type || null); return d ? { id: d.id, type: d.type, z: d.z } : null; }, // I92 debug hook (debug-only): force-drop at ship z+20, zero drift
  powerupClear() { powerups.clear(); return true; }, // I92 debug hook (debug-only)
  hurt() { __vrHurt = true; return true; }, // I92 debug hook (debug-only): damage lands in the next simStep siphon window
  sip(on) { if (on === true) __vrSip = []; else if (on === false) __vrSip = null; return __vrSip; }, // I92 debug siphon trace toggle
  get shieldDome() { return { vis: shieldDome.visible, op: +shieldDomeMat.opacity.toFixed(3) }; }, // I92 smoke probe (debug-only)
  rockIds() { const a = []; for (const o of field.items) if (o.kind === "asteroid" && !o.golden && !o.frag && !o.dead && Math.abs(o.vz) > 0.5 && Math.abs(o.x - flight.x) > 3 && a.length < 8) a.push(o.id); return a; }, // I92 smoke probe (debug-only)
  rockById(id) { const o = field.items.find((i) => i.id === id); return o ? { x: +o.x.toFixed(2), y: +o.y.toFixed(2), z: +o.z.toFixed(2), vz: +o.vz.toFixed(2), hp: o.hp, dead: !!o.dead } : null; }, // I92 smoke probe (debug-only)
  get touch() { return { ui: TOUCH_UI, up: touch.up, down: touch.down, left: touch.left, right: touch.right, boost: touch.boost, fire: touch.fire, lock: touch.lock }; }, // I51 debug probe (debug-only): touch state
  get paused() { return paused; }, // I51 debug probe (debug-only): pause state
  get aimReticle() { return { on: reticleState.on, x: reticleState.x, y: reticleState.y, state: reticleState.state, edge: reticleState.edge, tint: reticleState.tint || null }; }, // I52 debug probe (debug-only): reticle state; I147 P3: tint
  deckMaxY() { let m = 0; for (const o of field.items) if (!o.dead && !(o.kind === "enemy" && o.type === "hunter")) m = Math.max(m, Math.abs(o.y)); return +m.toFixed(4); }, // I124 P1 debug probe (debug-only): max |y| over deck-anchored field items (smoke asserts <= 0.26)
  get deckCues() { return { rails: deckGroup.visible, ticks: deckTicks.visible, shadows: rockShadows.count, gauge: altGauge.style.display === "block" }; }, // I124 P6 debug probe (debug-only): deck cue visibility
  get pips() { return pipsState; }, // I55 debug probe (debug-only): off-screen hazard pips state
  get radar() { return { count: radarState.count, nearest: radarState.nearest, shown: radarState.shown }; }, // I132 debug probe (debug-only): threat radar state
  get arm() { return { arm: rendererArm, fx: FX_ARM, webgpu: !!(navigator.gpu) }; }, // I135 debug probe (debug-only): renderer arm state
  touchBtn(name) { const b = touchBtns[name]; if (!b) return null; const rc = b.getBoundingClientRect(); return { x: rc.left + rc.width / 2, y: rc.top + rc.height / 2, w: rc.width, h: rc.height }; }, // I51 debug hook (debug-only): button center for CDP touch dispatch
camSet(patch) { const c = CONFIG.camera; const out = {}; for (const k of Object.keys(patch)) { if (typeof c[k] === "number" && Number.isFinite(patch[k])) { c[k] = patch[k]; out[k] = patch[k]; } } return out; }, // I81 debug hook (debug-only): live chase-camera config override for feel sweeps
  get ship() { return { hp: enemies.hp, over: enemies.over, maxHp: enemies.cfg.playerHp }; }, // I46 debug probe (debug-only): ship survival state (root-cause of the smoke freeze)
  get pos() { return { x: +flight.x.toFixed(2), y: +flight.y.toFixed(2), z: +flight.z.toFixed(1), vx: +flight.vx.toFixed(2), vy: +flight.vy.toFixed(2), bank: +flight.bank.toFixed(3), roll: +rig.roll.toFixed(3) }; }, // I65 debug probe (debug-only): cockpit steering measurement
  get vp() { const c = renderer.domElement.getBoundingClientRect(); const vv = window.visualViewport; return { cw: +c.width.toFixed(1), ch: +c.height.toFixed(1), cl: +c.left.toFixed(1), ct: +c.top.toFixed(1), iw: window.innerWidth, ih: window.innerHeight, vv: vv ? { w: Math.round(vv.width), h: Math.round(vv.height) } : null }; }, // I65 debug probe (debug-only): mobile viewport fill check
  starZ(k, i) { const L = [STAR_FAR, STAR_MID, STAR_NEAR][k]; return +L.pos[i * 3 + 2].toFixed(4); }, // I72 debug hook (debug-only): world z of a physical star index (drift measurement)
  holdKey(code) { keys.add(code); return Array.from(keys); }, // I65 debug hook (debug-only): direct keys-set write (synthetic KeyboardEvent was flaky in headless)
  releaseKey(code) { keys.delete(code); return Array.from(keys); }, // I65 debug hook (debug-only)
  god() { enemies.hp = 1e9; return enemies.hp; }, // I46 debug hook (debug-only): make the ship effectively invincible for smoke runs
  spawn(type) { const r = new RNG(4040); if (type === "aegis") return enemies.spawnAegis(field, new RNG(4040), 1); // I48: the escort pick needs the live field, not a fixed slot
    return enemies.spawnEnemy(field, type, 0, 0, type === "phantom" ? flight.z + 40 : type === "hunter" ? flight.z + 60 : type === "sentry" ? flight.z + 40 : type === "gunship" ? flight.z + 50 : type === "hauler" ? flight.z + 36 : type === "wasp" ? flight.z + 40 : type === "sweeper" ? flight.z + 50 : type === "beacon" ? flight.z + 50 : type === "batter" ? flight.z + 40 : flight.z - 10, r, 1); },
  get atmo() { return { sector: atmo.sector, force: atmo.force, curFog: [scene.fog.color.getHexString(), Number(scene.fog.near.toFixed(1)), Number(scene.fog.far.toFixed(1))], starC: STAR_MID.mat.color.getHexString(), dirC: dir.color.getHexString(), ambC: amb.color.getHexString(), neb: [atmo.neb1.getHexString(), atmo.neb2.getHexString()], nebO: +atmo.nebO.toFixed(3), drift: +atmo.drift.toFixed(3), rockC: atmo.rockC.getHexString(), cometC: atmo.cometC.getHexString(), starSample: [STAR_FAR, STAR_MID, STAR_NEAR].map(function (L) { const c = (L.span - 2 * L.behind) / 2; let bi = 0, bd = 1e9; for (let i = 0; i < L.n; i++) { const d = Math.abs(L.pos[i * 3 + 2] - camera.position.z - c); if (d < bd) { bd = d; bi = i; } } return +(L.pos[bi * 3 + 2] - camera.position.z).toFixed(2); }), starPick: [STAR_FAR, STAR_MID, STAR_NEAR].map(function (L) { const c = (L.span - 2 * L.behind) / 2; let bi = 0, bd = 1e9; for (let i = 0; i < L.n; i++) { const d = Math.abs(L.pos[i * 3 + 2] - camera.position.z - c); if (d < bd) { bd = d; bi = i; } } return { i: bi, w: +L.pos[bi * 3 + 2].toFixed(4) }; }), starBox: [STAR_FAR, STAR_MID, STAR_NEAR].map(function (L) { let mn = 1e18, mx = -1e18; for (let i = 0; i < L.n; i++) { const r = L.pos[i * 3 + 2] - camera.position.z; if (r < mn) mn = r; if (r > mx) mx = r; } return [+mn.toFixed(2), +mx.toFixed(2)]; }), cz: +camera.position.z.toFixed(3), nebSize: nebCv.width }; }, // I54 + I72 debug probe (debug-only)
  get vista() { return { cur: atmo.sector, op: vistas.map(v => Number(v.userData.op.toFixed(3))), n: vistas[0].children.length, size: nebCv.width }; }, // I72: n = V0 mesh count
  get dress() { return { n: 16, counts: dressAll.map(d => d.im.count), sector: atmo.sector, glb: { chunk: dressChunk.glb, sliver: dressSliver.glb, rock: dressRock.glb }, zs: dressAll.flatMap(d => d.st.map((it) => Number(it.z.toFixed(1)))), xs: dressAll.flatMap(d => d.st.map((it) => Number(it.x.toFixed(1)))) }; }, // I60 debug probe // I59 P2 debug probe (debug-only)
  atmoJump(n) { const i = Math.max(0, Math.min(CONFIG.encounters.sectors.length - 1, n - 1)); atmo.force = i; atmo.sector = -1; atmo.fading = 1; atmoTarget(i); return i; }, // I54 debug hook (debug-only): force a sector's atmosphere
  endlessOn() { if (endlessEnc) return false; ngPlusOn = true; endlessEnc = makeEndlessEnc(CONFIG.encounters, CONFIG.endless); field.enc = endlessEnc; enemies.enc = endlessEnc; warden.endless = CONFIG.endless; warden.endlessN = 0; return true; }, // I138 debug: NG+ control for smoke (Z01 density differential)
  view() { toggleView(); return viewMode; }, // I55 debug hook (debug-only): chase <-> cockpit
  shipScreenSpan() { if (!shipMesh || !shipMesh.visible) return null; const box = new THREE.Box3().setFromObject(shipMesh); if (box.isEmpty()) return null; const el = renderer.domElement; const W = el.clientWidth, H = el.clientHeight; const v = new THREE.Vector3(); let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, nc = 0; const cs = [[box.min.x, box.min.y, box.min.z], [box.max.x, box.min.y, box.min.z], [box.min.x, box.max.y, box.min.z], [box.max.x, box.max.y, box.min.z], [box.min.x, box.min.y, box.max.z], [box.max.x, box.min.y, box.max.z], [box.min.x, box.max.y, box.max.z], [box.max.x, box.max.y, box.max.z]]; for (const q of cs) { v.set(q[0], q[1], q[2]).project(camera); if (v.z > 1 || v.z < -1) continue; const px = (v.x * 0.5 + 0.5) * W, py = (1 - (v.y * 0.5 + 0.5)) * H; if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py; nc++; } if (nc < 2) return null; return { w: +(maxX - minX).toFixed(1), h: +(maxY - minY).toFixed(1), n: nc }; }, // I104 debug probe (debug-only): on-screen ship bbox span in px
  get menu() { return { screen: menu.screen, runAlive: menu.runAlive, over: menu.over, inTitle, view: settings.view, quality: settings.quality, dpr: Number(renderer.getPixelRatio().toFixed(2)) }; }, // I56 debug probe (debug-only): menu state + applied settings
  menuNew() { restart(); return menuGo("start-new"); }, // I56 debug hook (debug-only)
  grazeFire() { const cb = CONFIG.enemies.bullet; const rs = CONFIG.ship.radius + cb.radius; const band = CONFIG.ship.graze.band; if (enemies.bullets.length >= cb.max) return false; enemies.bullets.push({ x: flight.x + rs + band / 2, y: flight.y, z: flight.z + 30, vx: 0, vy: 0, vz: -34, life: cb.life }); return true; }, boltProbe() { return enemies.bullets.map(x => ({ x: +x.x.toFixed(2), y: +x.y.toFixed(2), z: +x.z.toFixed(2), life: +x.life.toFixed(2), g: !!x.grazed })); }, // I118 debug hook (debug-only): enemy bolt state
  winProbe() { const segLen = CONFIG.world.segmentLen; const k = Math.floor(flight.z / segLen); const winIdx = Math.floor(k / CONFIG.encounters.winSegs); return { z: +flight.z.toFixed(2), speed: +flight.speed.toFixed(2), k, winIdx, winSeg: k - winIdx * CONFIG.encounters.winSegs, next: telegraphFor(field.seed, field.enc, flight.z, flight.speed, CONFIG.encounters.telegraph.lead, segLen) }; }, // I119 debug probe (debug-only): window/telegraph state
  get graze() { return { n: grazeCount }; }, // I118 debug probe (debug-only)
  get overflight() { return { n: ofCount, score: ofScore, live: ofState.size, last: ofLast }; }, // I125 debug probe (debug-only)
ofInject() { const r = field.makeAsteroid("L", flight.x, 0, flight.z + 12, 0, 0, -8, new RNG(1250)); r.radius = 2.6; r.hp = 1e6; field.items.push(r); return { id: r.id, x: r.x, y: r.y, z: r.z, radius: r.radius }; }, // I125 debug hook: synthetic deck-anchored L rock ahead (own RNG; shielded hp)
ofClimb(y) { const bd = CONFIG.flight.bounds; flight.y = Math.max(bd.yFloor, Math.min(bd.halfH, +y || 0)); return flight.y; }, // I125 debug hook: set the altitude directly (deck band; bounds live on CONFIG.flight.bounds)
ofClearL() { const before = field.items.length; field.items = field.items.filter(o => !(o.kind === "asteroid" && o.size === "L")); return before - field.items.length; }, // I125 debug hook: remove natural L rocks (deterministic smoke window)
menuTA() { restart(); timeAttackOn = true; return menuGo("start-new"); }, // I114 debug hook (debug-only)
menuGA() { restart(); gauntletOn = true; return menuGo("start-new"); }, // I121 debug hook (debug-only)
get ta() { return { on: timeAttackOn, runTime: +runTime.toFixed(2), remaining: +taRemaining(runTime, CONFIG.timeAttack.duration).toFixed(2), over: taIsOver(runTime, CONFIG.timeAttack.duration) }; }, // I114 debug hook
get ga() { return { on: gauntletOn, runTime: +runTime.toFixed(2), remaining: +taRemaining(runTime, CONFIG.gauntlet.duration).toFixed(2), over: taIsOver(runTime, CONFIG.gauntlet.duration) }; }, // I121 debug hook
  get screen() { return menu.screen; }, // I121 debug hook (menu screen probe)
  menuCont() { return menuGo("start-continue"); },
  menuSettings() { return menuGo("settings"); },
  menuBack() { return menuGo("back"); },
  menuPause() { return menuGo("pause"); },
  menuResume() { return menuGo("resume"); },
  menuQuit() { return menuGo("quit-title"); },
  menuRetry() { restart(); return menuGo("retry"); },
  menuToTitle() { return menuGo("to-title"); },
  menuNext() { return menuGo("next-level"); }, // I57 debug hook
  ngPlus() { startNGPlus(); return menuGo("ng-plus"); }, // I63 debug hook
  ff(steps, dt) { let n = 0; for (let i = 0; i < steps; i++) { if (menu.screen !== "play" || paused || enemies.over) break; simStep(dt > 0 ? dt : 0.1); n++; } return n; }, // I57: real sim substeps (dt 0.1; I137: optional dt param for substep precision)
  renderFrame() { frame(); return true; }, // I57 smoke: deterministic render tick (labels are set in the render pass)
  bossKill() { const b = warden.warden; if (!b || b.dead) return false; b.hp = 0; b.dead = true; onBossDestroyed({ x: b.x, y: b.y, z: b.z }); return true; }, // I57 debug hook
  bossDmg(frac) { const b = warden.warden; if (!b || b.dead) return false; b.hp = Math.max(0.001, b.maxHp * frac); return b.hp; }, // I73 debug hook (set the hp fraction; no RNG, no kill)
  get level() { const lvFull = ngPlusOn ? levelAtWrap(flight.z) : levelAt(flight.z); return { idx: lvFull.idx, ngPlus: ngPlusOn, cycle: lvFull.cycle, z: Math.round(flight.z), status: warden.status, killed: warden.killed, down: Number(wardenDownT.toFixed(2)), pendingClear, pendingVictory }; }, // I57 + I63 probe
  get boss() { const b = warden.warden; if (!b) return null; return { status: warden.status, name: b.name, phase: b.phase, hp: b.hp, x: +b.x.toFixed(3), streamN: b.streamN, tele: +b.barrageTele > 0, stream: !!b.cfg.barrage.stream, sway: !!b.cfg.sway, ringFrom: b.cfg.ring.from, ringShots: b.ringShots }; }, // I62/I73 debug probe (debug-only)  get lmAtmo() { return { w: +atmo.lmW.toFixed(3), idx: atmo.lmIdx, items: landmarks.items.length }; }, // I117 probe (debug-only)
  get campaign() { let raw = null; try { raw = localStorage.getItem(CAMPAIGN_KEY); } catch (e) {} return { cleared: campaignCleared, raw }; }, // I58 debug probe (debug-only)
  get toast() { return { t: Number(toastT.toFixed(2)), text: toastText }; }, // I57 probe
  get zones() { return { seen: zoneSeen.slice(), t: Number(zoneT.toFixed(2)), fogFar: Number(scene.fog.far.toFixed(1)), warden: warden.status }; }, // I138 probe (debug-only)
  get onb() { return { seen: onbSeen, active: onb ? { fired: onb.ids().join(","), done: onb.done() } : null, tele: telegraphedZEnd }; }, // I111 probe (debug-only)
  setView(v) { settings.view = v; saveSettings(); applyView(v); syncSettingsUI(); return viewMode; }, // I56 debug hook (debug-only)
  setQuality(q) { settings.quality = q; saveSettings(); applyQuality(); syncSettingsUI(); return settings.quality; },
  get sfx() { return sfx.state(); }, // I93 debug probe (debug-only): SFX bus state + last cue
  setSfx(v) { settings.sfx = sfx.setLevel(v); saveSettings(); syncSettingsUI(); return settings.sfx; }, // I93 debug hook (debug-only): clamps through the bus
  get music() { return music.state(); }, // I95 debug probe (debug-only): music bus state
  setMusic(v) { settings.music = music.setLevel(v); saveSettings(); syncSettingsUI(); return settings.music; }, // I95 debug hook (debug-only): clamps through the bus
  get loadout() { const w = weaponDef(loadoutId); return { id: loadoutId, name: w.name, fireMul: fireMulFor(w), dmgMul: dmgMulFor(w), bolts: boltOffsets(w) }; }, // I115 debug probe
  setLoadout(id) { loadoutId = parseLoadout(id); saveLoadout(); syncSettingsUI(); return loadoutId; }, // I115 debug hook
  musicStart() { return music.start(); }, // I95 debug hook
  musicStop() { return music.stop(); }, // I95 debug hook
  musicBar() { return music.bar(); }, // I95 debug hook: schedule one bar now
  get musicIntensity() { return lastMusicInt; }, // I116 debug probe (debug-only)
  musicSetIntensity(n) { const r = music.setIntensity(n); lastMusicInt = r; return r; }, // I116 debug hook (debug-only)
  forceOver() { enemies.hp = 0; enemies.over = true; return true; },
  get aim() { return curAim ? { x: +curAim.x.toFixed(3), y: +curAim.y.toFixed(3), z: +curAim.z.toFixed(3) } : null; }, // I66 debug probe (debug-only): the combined aim
  get ndc() { return { x: +pointerNdc.x.toFixed(3), y: +pointerNdc.y.toFixed(3) }; }, // I66 debug probe (debug-only): pointer NDC
  setNdc(x, y) { pointerNdc.x = x; pointerNdc.y = y; return { x: pointerNdc.x, y: pointerNdc.y }; }, // I66 debug hook (debug-only): drive the pointer cone
  get cam() { return { x: +rig.x.toFixed(2), y: +rig.y.toFixed(2), z: +rig.z.toFixed(2), lookX: +rig.lookX.toFixed(2), lookY: +rig.lookY.toFixed(2), lookZ: +rig.lookZ.toFixed(2), roll: +rig.roll.toFixed(4), bank: +flight.bank.toFixed(4) }; },
  setVx(v) { flight.vx = v; return +flight.vx.toFixed(3); }, // I139 smoke hook (debug-only): drive lateral velocity for the bank/lateral-follow gates
  projectWorld(x, y, z) { const _pv = new THREE.Vector3(x, y, z).project(camera); return { x: +_pv.x.toFixed(4), y: +_pv.y.toFixed(4), z: +_pv.z.toFixed(4) }; }, // I139 smoke hook (debug-only): ACTUAL rendered camera matrix ground truth
  get aimPt() { return deckAimPoint ? { x: +deckAimPoint.x.toFixed(3), y: +deckAimPoint.y.toFixed(3), z: +deckAimPoint.z.toFixed(3) } : null; }, // I139 smoke hook (debug-only): the constrained reticle point // I66 debug probe (debug-only): camera pose
  get aimHit() { return deckAimHitId; }, // I139 smoke hook (debug-only): the unsmeared ray collider id (P3 liveness)
  get starPar() { return [STAR_FAR, STAR_MID, STAR_NEAR].map((L) => +L.pts.position.y.toFixed(3)); }, // I81 debug hook (debug-only): altitude parallax offsets
  frameInfo() { const g = cockpitFrame; let trim = null; g.traverse((n) => { if (n.isMesh && n.material && n.material.emissiveIntensity === 0.85) trim = n; }); return { children: g.children.length, trim: trim ? { w: trim.geometry.parameters.width, d: trim.geometry.parameters.depth, ei: trim.material.emissiveIntensity } : null, shipVisible: shipMesh.visible, frameVisible: g.visible }; }, // I81 debug hook (debug-only): cockpit trim + ship visibility
  get dustY() { return +dust.position.y.toFixed(3); }, // I66 debug probe (debug-only): dust parallax anchor
  get rockVz() { const base = [], all = []; for (const o of field.items) if (o.kind === "asteroid" && !o.dead) { all.push(+o.vz.toFixed(2)); if (!o.golden && !o.frag) base.push(+o.vz.toFixed(2)); } return { base, all }; }, // I66 debug probe (debug-only): live rock approach speeds (base = non-golden non-frag)
  get crosshairT() { return crosshair.style.transform; }, // I66 debug probe (debug-only): cockpit crosshair transform
  setRear(on) { setRear(on); return rearOn; }, // I77 debug probe (debug-only): rear look-behind control
  setFrozen(b) { simFrozen = !!b; return simFrozen; }, // I77 R4 debug probe (debug-only): freeze the background sim for deterministic windows
  get rear() { return rearOn; }, // I77 debug probe (debug-only): rear state
  get vignetteState() { return { shown: vignette.style.display === "block", pe: getComputedStyle(vignette).pointerEvents }; }, // I77 debug probe (debug-only): windshield vignette
  get frameKids() { return cockpitFrame.children.length; }, // I77 debug probe (debug-only): cockpit frame child count
  get camPos() { return { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) }; }, // I77 debug probe (debug-only): swayed camera position (camPose() reads the rig)
  cursor() { return getComputedStyle(document.body).cursor; }, // I74 debug probe (debug-only): OS cursor state
  camPose() { return { dx: +(rig.x - flight.x).toFixed(2), dy: +(rig.y - flight.y).toFixed(2), dz: +(rig.z - flight.z).toFixed(2), lookY: +(rig.lookY - flight.y).toFixed(2) }; }, // I74 debug probe (debug-only): camera offsets relative to the ship
  camFwd() { const dx = rig.lookX - rig.x, dy = rig.lookY - rig.y, dz = rig.lookZ - rig.z; const l = Math.hypot(dx, dy, dz) || 1; return { x: +(dx / l).toFixed(3), y: +(dy / l).toFixed(3), z: +(dz / l).toFixed(3) }; }, // I76 debug probe (debug-only): camera forward unit vector
  camDir() { camera.getWorldDirection(_camDirV); return { x: +_camDirV.x.toFixed(3), y: +_camDirV.y.toFixed(3), z: +_camDirV.z.toFixed(3) }; }, // I77 K2 debug probe (debug-only): the RENDERED camera forward (recoil/sway visible; camFwd reads the rig)
  altGauge() { return { shown: altTrack.style.display !== "none", needleTop: altNeedle.style.top }; }, // I76 debug probe (debug-only): altitude gauge state
  deckState() { return [deckUp, deckDn].map((d) => ({ y: +d.position.y.toFixed(1), opacity: d.material.opacity, size: d.geometry.parameters.width, inScene: !!d.parent })); }, // I76 debug probe (debug-only): cloud deck state
  shipScreen() { _shipScreenV.set(flight.x, flight.y, flight.z).project(camera); return { x: +_shipScreenV.x.toFixed(2), y: +_shipScreenV.y.toFixed(2) }; }, // I78 debug probe (debug-only): ship world pos in NDC (lower-third framing check)
  streaks() { return { shown: streakA.style.display !== "none", n: 2, scale: streakScaleT }; }, // I78 P4 debug probe + I127 streak scale (debug-only)
  ahead() { return { shown: aheadEl.style.display !== "none", n: aheadN, text: aheadEl.textContent }; }, // I78 P5 debug probe (debug-only)
  crosshairState() { return { shown: crosshair.style.display !== "none", glow: /drop-shadow/.test(crosshair.style.filter), tint: crosshair.style.color || null }; }, // I78 K12 debug probe (debug-only); I147 P3: tint
  fieldApproach() { const a = [], c = []; for (const o of field.items) { if (o.dead) continue; if (o.kind === "asteroid") a.push(-o.vz); else if (o.kind === "comet") c.push(-o.vz); } const st = (v) => v.length ? { n: v.length, min: +Math.min.apply(null, v).toFixed(2), max: +Math.max.apply(null, v).toFixed(2) } : { n: 0, min: null, max: null }; return { asteroids: st(a), comets: st(c) }; }, // I74 debug probe (debug-only): live approach-speed bands
  rockProbe() { const out = { rocks: [] }; scene.traverse((o) => { if (o.isMesh && o.material === rockMat && o.visible && out.rocks.length < 3) { const g = o.geometry; const c = g.getAttribute("color"); const n = g.getAttribute("normal"); let col = null; if (c) { let s = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < c.count; i++) { const r = c.getX(i), gg = c.getY(i), b = c.getZ(i); s += r + gg + b; if (r < mn[0]) mn[0] = r; if (r > mx[0]) mx[0] = r; if (gg < mn[1]) mn[1] = gg; if (gg > mx[1]) mx[1] = gg; if (b < mn[2]) mn[2] = b; if (b > mx[2]) mx[2] = b; } col = { mean: +(s / (c.count * 3)).toFixed(3), mn: mn.map((v) => +v.toFixed(3)), mx: mx.map((v) => +v.toFixed(3)) }; } else col = "ABSENT"; let norm = null; if (n) { let s = 0, zero = 0; for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (l < 1e-6) zero++; s += l; } norm = { meanLen: +(s / n.count).toFixed(3), zero: zero }; } out.rocks.push({ x: o.position.x.toFixed(1), y: o.position.y.toFixed(1), z: o.position.z.toFixed(1), verts: g.attributes.position.count, indexed: g.index !== null, col: col, norm: norm }); } }); out.glb = { L: !!glbRocks.L[0], M: !!glbRocks.M[0], S: !!glbRocks.S[0], comet: !!glbComet, golden: !!glbGolden }; out.mat = { color: rockMat.color.getHexString(), vc: rockMat.vertexColors }; return out; }, // I75 debug probe (debug-only): live rock geometry/material state
  rockProbe2() { const out = {}; const f = scene.fog; out.fog = f ? { type: f.isFog ? "linear" : "exp2", near: f.near, far: f.far, density: f.density, color: f.color.getHexString() } : null; const lights = []; scene.traverse((o) => { if (o.isLight) lights.push({ t: o.type, i: o.intensity, c: o.color.getHexString(), p: [o.position.x, o.position.y, o.position.z].map((v) => +v.toFixed(1)), vis: o.visible }); }); out.lights = lights; out.renderer = { tm: renderer.toneMapping, cs: renderer.outputColorSpace, exp: renderer.toneMappingExposure }; const m = rockMat; out.rockMat = { color: m.color.getHexString(), emissive: m.emissive.getHexString(), side: m.side, flat: m.flatShading, obc: !!m.onBeforeCompile, op: m.opacity, tr: m.transparent, env: m.envMapIntensity }; let best = null; scene.traverse((o) => { if (o.isMesh && o.material === rockMat && o.visible && !best) best = o; }); if (best) { const g = best.geometry; const pos = g.getAttribute("position"); const nrm = g.getAttribute("normal"); const c = [0, 0, 0]; for (let i = 0; i < pos.count; i++) { c[0] += pos.getX(i); c[1] += pos.getY(i); c[2] += pos.getZ(i); } c[0] /= pos.count; c[1] /= pos.count; c[2] /= pos.count; let ssum = 0, neg = 0; for (let i = 0; i < pos.count; i++) { const vx = pos.getX(i) - c[0], vy = pos.getY(i) - c[1], vz = pos.getZ(i) - c[2]; const l = Math.hypot(vx, vy, vz) || 1; const d = (nrm.getX(i) * vx + nrm.getY(i) * vy + nrm.getZ(i) * vz) / l; ssum += d; if (d < 0) neg++; } out.rock0 = { outward: +(ssum / pos.count).toFixed(3), negFrac: +(neg / pos.count).toFixed(3) }; } return out; }, // I75 debug probe (debug-only): fog/lights/material/normal-orientation
  rockTex() { const im = rockAlbedoTex ? rockAlbedoTex.image : null; return { loaded: !!(im && im.width), w: (im && im.width) || 0, h: (im && im.height) || 0, compiled: !!rockShader, fx: { strength: rockFx.strength, gain: rockFx.gain, scale: rockFx.scale, normalStrength: rockFx.normalStrength }, live: rockShader ? { strength: +rockShader.uniforms.uRockStrength.value.toFixed(3), gain: +rockShader.uniforms.uRockGain.value.toFixed(3), scale: +rockShader.uniforms.uRockScale.value.toFixed(3), normalStrength: +rockShader.uniforms.uRockNormalStrength.value.toFixed(3) } : null }; }, // I100 triplanar rock-texture probe + I102 normalStrength (debug-only)
  rockTexSet(strength, gain, scale, normalStrength) { if (strength != null) rockFx.strength = +strength; if (gain != null) rockFx.gain = +gain; if (scale != null) rockFx.scale = +scale; if (normalStrength != null) rockFx.normalStrength = +normalStrength; if (rockShader) { rockShader.uniforms.uRockStrength.value = rockFx.strength; rockShader.uniforms.uRockGain.value = rockFx.gain; rockShader.uniforms.uRockScale.value = rockFx.scale; rockShader.uniforms.uRockNormalStrength.value = rockFx.normalStrength; } return rockTex(); }, // I100 live triplanar rock-texture tuner + I102 normalStrength (debug-only)
  nodeProbe(prefix) { const tot = {}; const vis = {}; const em = {}; (function walk(n, hid) { const h = hid || !n.visible; if (n.isMesh && (n.name || "").indexOf(prefix) === 0) { tot[n.name] = (tot[n.name] || 0) + 1; if (!h) { vis[n.name] = (vis[n.name] || 0) + 1; if (n.material && n.material.emissive) em[n.name] = n.material.emissive.getHexString(); } } for (let i = 0; i < n.children.length; i++) walk(n.children[i], h); })(scene, false); return { tot: tot, vis: vis, emissive: em }; }, // I84 debug probe (debug-only): GLB node set + world-visible count + per-node material emissive (fleet remaster gate)
  addTestRock(dz = 30, dx = 6, kind = "asteroid") { if (window.__vr._testRock) return "already"; const ts = new THREE.Mesh(new THREE.SphereGeometry(2, 20, 14), rockMat); ts.name = "vr_testrock"; ts.position.set(flight.x + dx, flight.y, flight.z + dz - 14); scene.add(ts); window.__vr._testRock = ts; field.items.push({ id: 999999, kind, size: "M", x: flight.x + dx, y: flight.y, z: flight.z + dz, vx: 0, vy: 0, vz: 0, radius: 1.6, rot: 0, spin: 0, variant: 0, hp: 2, dead: false, frag: false, golden: false, rng: new RNG(1) }); return "added"; },
  injectFastRock() { const o = { id: 888888, kind: "asteroid", size: "M", x: flight.x, y: flight.y, z: flight.z + 20, vx: 0, vy: 0, vz: -40, radius: 1.6, rot: 0, spin: 0, variant: 0, hp: 1e6, dead: false, frag: false, golden: false, rng: new RNG(1) }; field.items.push(o); return o.id; }, // I134 P2 debug hook (debug-only): fast-closing rock (vz -40 -> closing ~54) to force a live streak bind for the SMOKE probe // I75 + I92 (dz/dx/kind opts, default-identical): isolated same-material sphere
  rmTestRock() { const t = window.__vr._testRock; if (!t) return "none"; scene.remove(t); t.geometry.dispose(); const ii = field.items.findIndex((o) => o.id === 999999); if (ii !== -1) field.items.splice(ii, 1); window.__vr._testRock = null; return "removed"; }, // I75 debug probe (debug-only)
  setLights(px, py, pz, ai) { dir.position.set(px, py, pz); amb.intensity = ai; return "set " + dir.position.toArray().join(",") + " amb " + amb.intensity; }, // I75 debug probe (debug-only): live light experiment
  rockScreen() { const out = []; scene.traverse((o) => { if (o.isMesh && o.material === rockMat && o.visible && out.length < 10) { const v = o.position.clone().project(camera); if (v.z < 1) out.push({ x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight), d: +o.position.distanceTo(camera.position).toFixed(1) }); } }); return out; }, // I75 debug probe (debug-only): rock screen positions + camera distance
  get landmarks() { return { n: landmarks.items.length, zs: landmarks.items.map((it) => +it.z.toFixed(1)), glb: [0, 1, 2, 3, 4].map((s) => !!lmBodies[s]) }; }, // I109 smoke probe (debug-only)
  zTele(z) { flight.z = z; return +flight.z.toFixed(1); }, // I109 smoke hook (debug-only)
  xTele(x) { flight.x = x; flight.vx = 0; return +flight.x.toFixed(2); }, // I137 smoke hook (debug-only; vx zeroed: soft-boundary drift fix)
  bullets() { const a = combat.bullets; return { n: a.length, f: a.length ? { x: +a[0].x.toFixed(2), y: +a[0].y.toFixed(2), z: +a[0].z.toFixed(2), vx: +a[0].vx.toFixed(2), vy: +a[0].vy.toFixed(2), vz: +a[0].vz.toFixed(2) } : null }; }, // I137 smoke probe (debug-only)
taSet(t) { runTime = Math.max(0, Number(t) || 0); return +runTime.toFixed(2); }, // I114 smoke hook (debug-only)
  scoreAdd(n) { combat.score += Math.max(0, Math.round(Number(n) || 0)); return combat.score; }, // I114 smoke hook (debug-only)
  get bossFade() { return { on: lastBwOn, cls: document.body.classList.contains("bossfade"), tl1: hudTL1.textContent, narrow: isNarrow(window.innerWidth) }; }, // I112 debug probe (debug-only)
  get streakCount() { return streakCount; }, // I134 P2 debug probe (debug-only): live approach-streak count
  get pull() { return { cur: Number(pullCur.toFixed(3)), reveal: Number(revealT.toFixed(3)), stop: { t: Number(bossStopT.toFixed(3)), scale: bossStopScale }, phase: lastWardenPhase, ws: warden.status }; }, // I140 G4b debug probe (debug-only)
  get destruction() { let f = 0, s = 0, r = 0; for (const x of dflashSlots) if (x.t >= 0) f++; for (const x of dshardSlots) if (x.t >= 0) s++; for (const x of dringSlots) if (x.t >= 0) r++; return { flash: f, shard: s, ring: r, budgetMax: 64 }; }, // I136 debug probe (debug-only): live destruction FX counts
  testDestruction(kind, type) { spawnDestruction(flight.x, flight.y, flight.z + 8, { kind: kind || "enemy", type: type || "gunship", size: "M", golden: false }, settings.quality); return this.destruction; }, // I136 debug probe (debug-only): synthetic tiered destruction at the ship
}; // I38/I39/I40/I44/I45/I54 smoke probe (debug-only)
window.addEventListener("blur", () => { keys.clear(); mouseFire = false; lockHeld = false; for (const k in touch) touch[k] = false; });
let mouseFire = false;
let lockHeld = false;
renderer.domElement.addEventListener("mousedown", (e) => { if (e.button === 0) mouseFire = true; if (e.button === 2) lockHeld = true; });
window.addEventListener("mouseup", (e) => { if (e.button === 0) mouseFire = false; if (e.button === 2) lockHeld = false; });
renderer.domElement.addEventListener("pointermove", (e) => { // I66 P1: bounded-cone pointer aim
  const rc = renderer.domElement.getBoundingClientRect();
  if (rc.width < 1 || rc.height < 1) return;
  pointerNdc.x = (e.clientX - rc.left) / rc.width * 2 - 1;
  pointerNdc.y = -((e.clientY - rc.top) / rc.height * 2 - 1);
});
renderer.domElement.addEventListener("mouseleave", () => { mouseFire = false; pointerNdc.x = 0; pointerNdc.y = 0; });
renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault()); // prep for I8 RMB lock-on

function restart() {
  setRear(false); // I77 P6: a restart faces forward
  flight.reset();
  rig.reset();
  field.reset(SEED);
  landmarks.reset(); // I109: clear the scroll window + spin continuity
  combat.reset();
  targeting.reset();
  enemies.reset(SEED);
  warden.reset(SEED); // I17
  runTime = 0; bossKilled = false; wardenDownT = 0; goShown = false; timeAttackOn = false, gauntletOn = false; // I18: per-run summary state (bestScore persists); I114: TA off by default; I121: GAUNTLET off by default
  onbStart(); // I111: (re)arm first-run script + level telegraph
  powerups.clear(); bombInvulnT = 0; shieldPopT = 0; puBannerT = 0; magnetTrailT = 0; __vrHurt = false; // I92
  grazeCount = 0; kickT = 0; grazeChip.textContent = ""; grazeChip.style.display = "none"; // I118: graze counter + kick reset telegraphChip.style.display = "none"; // I119: hide the coming-up chip on a fresh run
ofCount = 0; ofScore = 0; ofT = 0; ofLast = null; ofState.clear(); ofChip.textContent = ""; ofChip.style.display = "none"; // I125: overflight state reset
  puBanner.style.display = "none"; puChips.textContent = ""; shieldDome.visible = false; // I92
  flashOp = 0;
  pullCur = 0; revealT = 0; bossStopT = 0; bossStopScale = 1; lastWardenObj = null; lastWardenPhase = 0; lastWardenStatus = "none"; // I140 G4b
  paused = false;
  pauseOv.style.display = "none";
  goOv.style.display = "none";
  curLevel = -1; levelBase = { score: 0, kills: 0, time: 0 }; for (let i = 0; i < bossDown.length; i++) bossDown[i] = false; // I57
  lastMusicInt = -1; // I116: re-derive the tier on the first simStep of a fresh run
  pendingClear = -1; pendingVictory = false; toastT = 0; toastText = ""; bossPaletteIdx = -1; // I57
  ngPlusOn = false; endlessEnc = null; field.enc = CONFIG.encounters; enemies.enc = CONFIG.encounters; warden.endless = null; warden.rebase(); // I63: NG+ off on a fresh run
  clearOv.style.display = "none"; victOv.style.display = "none"; toastEl.style.display = "none"; // I57
  zoneT = 0; zoneSeen.length = 0; zoneBanner.style.display = "none"; // I138: zone card reset
}

function startNGPlus() { // I63: arm NG+ (victory screen). The SAME run continues: swap the encounter
  // config for the wrapping one and arm the warden's lazy append. Base stays dead against it.
  if (ngPlusOn) return;
  ngPlusOn = true;
  endlessEnc = makeEndlessEnc(CONFIG.encounters, CONFIG.endless);
  field.enc = endlessEnc; // the asteroid field reads its per-segment budget from .enc
  enemies.enc = endlessEnc; // the enemy system the same
  warden.endless = CONFIG.endless; // the 6th Warden appends lazily after the 5th death
  warden.endlessN = 0;
  toastText = "NEW GAME + \u00B7 ENDLESS FLIGHT"; toastT = 3;
}

function onBossDestroyed(d) { // I17+I57: kill ring + down beat + queue the interlude (DOM pre-filled NOW - at death the ship is ~30u short of the level boundary, so levelBase still holds this level's start stats)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; spawnSpark(d.x + Math.cos(a) * 2.5, d.y + Math.sin(a) * 2.5, d.z); } // I17 kill ring
  bossKilled = true;
  bossStopT = CONFIG.camera.bossCine.stopDeath.t; bossStopScale = CONFIG.camera.bossCine.stopDeath.scale; kickT = Math.max(kickT, 0.6); flashOp = Math.max(flashOp, 0.5); // I140 G4b: destruction hit-stop + flash + kick
  wardenDownT = 1.8; // I18 down beat
  const li = warden.i - 1; // I57: the boss that just died (warden.i already points past it)
  if (li < 0 || li >= LEVELS.length) return;
  bossDown[li] = true;
  campaignCleared = Math.max(campaignCleared, li + 1); saveCampaign(); // I58: checkpoint = highest level cleared
  if (li < LEVELS.length - 1) {
    const L = LEVELS[li];
    clearTitle.textContent = "LEVEL " + (li + 1) + " CLEAR";
    clearSub.textContent = L.name.toUpperCase();
    clearStats.textContent = "TIME " + fmtTime(runTime - levelBase.time) + "\nKILLS " + (combat.kills - levelBase.kills) + "\nSCORE +" + (combat.score - levelBase.score);
    pendingClear = li;
  } else {
    const sum = runSummary({ z: flight.z, score: combat.score, kills: combat.kills, time: runTime, bossKilled: true, best: bestScore, seed: field.seed, enc: field.enc });
    commitBest(sum);
    victStats.textContent = "SCORE " + sum.score + (sum.newBest ? "   * NEW BEST *" : "   BEST " + sum.best) +
      "\nDISTANCE " + sum.distance + "   TIME " + sum.time +
      "\nKILLS " + sum.kills + "   WARDENS " + (li + 1) + " / " + LEVELS.length;
    pendingVictory = true;
  }
}
function commitBest(sum) { // I57: best-score commit (victory + game-over share it)
  if (sum.newBest) { bestScore = sum.best; try { localStorage.setItem("voidrunner-flight.best", String(bestScore)); } catch (e) {} }
}

// ---------- loop ----------
const NEG_X = new THREE.Vector3(-1, 0, 0); // comet model head axis
const tmpDir = new THREE.Vector3();
let last = performance.now() / 1000;
function simStep(dt) { // I57: the sim body (frame() calls it once per play frame; __vr.ff drives real 0.1s substeps)
  runTime += dt; // I18: run clock (frozen while paused or over)
  destructionBudget.beginFrame(); // I136: per-sim-frame shard budget
  flight.step(dt, {
    left: keys.has("KeyA") || keys.has("ArrowLeft") || touch.left,
    right: keys.has("KeyD") || keys.has("ArrowRight") || touch.right,
    up: keys.has("KeyW") || keys.has("ArrowUp") || touch.up,
    down: keys.has("KeyS") || keys.has("ArrowDown") || touch.down,
    boost: keys.has("ShiftLeft") || keys.has("ShiftRight") || touch.boost,
    viewRoll: viewMode === "cockpit" ? -rig.roll : 0, // I39: view-relative steering (F3 applies R_worldz(-viewRoll) to the input; the fixed premultiply camera rotates the screen axes by +bank, so viewRoll = -bank)
  });
  let sm = powerups.active("slowmo") ? CONFIG.powerup.types.slowmo.scale : 1; // I92: world-time scale (ship keeps full speed)
  if (bossStopT > 0) { sm *= bossStopScale; bossStopT = Math.max(0, bossStopT - dt); } // I140 G4b: boss hit-stop (phase change / destruction) scales world time
  const wdt = dt * sm;
  const hp0 = enemies.hp; // I92: shield siphon baseline (all damage lands as hp deltas this frame)
  const hits = field.step(wdt, { x: flight.x, y: flight.y, z: flight.z, radius: CONFIG.ship.radius });
  if (hits.length) flashOp = 1;
  for (const h of hits) if (h.kind === "enemy") { enemies.ramDamage(); break; } // I14: hostile contact costs 1 hp (one per frame); asteroid rams stay free
  const combatShip = { x: flight.x, y: flight.y, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.speed, radius: CONFIG.ship.radius, graze: CONFIG.ship.graze };
  const tg = targeting.step(dt, combatShip, field, { lock: lockHeld || touch.lock });
  const pointerActive = !TOUCH_UI && (Math.abs(pointerNdc.x) > 1e-6 || Math.abs(pointerNdc.y) > 1e-6); // I66 P1: a live pointer drives the bounded cone
  if (pointerActive) { // I124 P3: camera-ray aim against the live field (nearest collider wins, else the deck)
    // I148-C1: pooled entries (was: fresh 9-prop object literal per field item per frame)
    let aimN = 0;
    for (const o of field.items) {
      if (o.dead) continue;
      let e = _aimTgPool[aimN];
      if (e === undefined) e = _aimTgPool[aimN] = { x: 0, y: 0, z: 0, r: 0, id: null, kind: null, vx: 0, vy: 0, vz: 0 };
      e.x = o.x; e.y = o.y; e.z = o.z; e.r = o.radius; e.id = o.id; e.kind = o.kind; // I147 P1: kind feeds the powerup snap exclusion
      e.vx = o.vx || 0; e.vy = o.vy || 0; e.vz = o.vz || 0; // I130 P3: velocities feed the lead aim
      aimN++;
    }
    _aimTgPool.length = aimN;
    const aimTg = _aimTgPool;
    const ra = deckAim.step(dt, { x: rig.x, y: rig.y, z: rig.z, lookX: rig.lookX, lookY: rig.lookY, lookZ: rig.lookZ, fov: rig.fov() * (Math.PI / 180), aspect: camera.aspect, roll: rig.roll }, { x: pointerNdc.x, y: pointerNdc.y }, { x: flight.x, y: flight.y, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.speed }, aimTg); // I130 P3: ship velocity for the lead aim
    pointerAim = ra.lead || ra.dir; // I130 P3: lead aim wins on a locked collider; deck free-aim keeps the sight direction
    deckAimPoint = ra.point;
    deckAimRange = ra.range;
    deckAimHitId = ra.hitId; // I139: the ray-locked collider id
  } else {
    deckAim.reset();
    pointerAim = null;
    deckAimPoint = null;
  }
  curAim = tg.aim || pointerAim; // I124 P3: lock-on wins; else the deck-cone pointer aim; else null (free +Z)
  const ev = combat.step(dt, combatShip, field, { fire: AUTOFIRE || mouseFire || keys.has("Space") || touch.fire, aim: curAim, missile: keys.has("Space"), missileTarget: tg.lockedId !== null ? tg.lockedId : (tg.best ? tg.best.id : null), rateMul: (powerups.active("rapid") ? CONFIG.powerup.types.rapid.rate : 1) * fireMulFor(weaponDef(loadoutId)), spreadArc: powerups.active("spread") ? CONFIG.powerup.types.spread.arc : 0, scoreMul: powerups.active("overdrive") ? CONFIG.powerup.types.overdrive.mult : 1, dmgMul: dmgMulFor(weaponDef(loadoutId)), bolts: boltOffsets(weaponDef(loadoutId)) }); // I92 seams (bit-identical when inactive) + I115 loadout
  if (ev.shots > 0) spawnMuzzle();
  if (ev.shots > 0) sfx.play("shot"); // I94
  if (ev.shots > 0 && viewMode === "cockpit") recoil = 1; // I77 P2: fire recoil (capped, not additive; render-only)
  if (ev.hits > 0) sfx.play("hit"); // I94
  if (ev.destroyed.length > 0) sfx.play("boom"); // I94
if (ev.shieldDown > 0) sfx.play("shieldDown"); // I137 G2: carrier shield crossing offline -> convoy-exposed cue (core event, fires exactly once)
  for (const d of ev.destroyed) {
    spawnDestruction(d.x, d.y, d.z, d, settings.quality); // I136: archetype-tiered destruction (golden keeps gold; boss keeps its kill ring)
    if (d.kind === "boss") onBossDestroyed(d); // I17+I57: kill ring + down beat + interlude
    if (d.kind !== "enemy" && d.kind !== "boss") powerups.maybeDrop(d); // I92: rock/comet kills drop
  }
  const eEv = enemies.step(wdt, combatShip, field);
  if (eEv.hits > 0) flashOp = 1;
  if (eEv.grazes > 0) { // I118: graze reward (flat survival cue; NO overdrive scaling)
    combat.score += eEv.grazes * CONFIG.ship.graze.score;
    grazeCount += eEv.grazes;
    grazeChip.textContent = "GRAZE " + grazeCount;
    grazeChip.style.display = "";
    sfx.play("graze");
    for (const gp of eEv.grazePts) spawnSpark(gp.x, gp.y, gp.z, 0x9fe8ff);
  }
  { // I125: overflight bonus - a close pass above a large rock's crown (pure geometry, NO RNG, once per rock)
    const OFC = CONFIG.world.overflight;
    _ofLive.clear(); // I148-C1: pooled (was: per-frame new Set)
    const live = _ofLive;
    for (const o of field.items) {
      if (o.kind !== "asteroid" || OFC.sizes.indexOf(o.size) === -1) continue;
      live.add(o.id);
      let st = ofState.get(o.id);
      if (!st) { st = { prevDz: null, done: false }; ofState.set(o.id, st); }
      const r = overflightCheck(combatShip, o, st, OFC);
      if (r.triggered) {
        combat.score += r.score; // flat; NO overdrive scaling (I118 graze precedent)
        ofCount++; ofScore += r.score; ofT = 1.0;
        ofLast = { id: o.id, x: +o.x.toFixed(1), y: +o.y.toFixed(1), z: +o.z.toFixed(1) };
        ofChip.textContent = "OVER +" + r.score;
        ofChip.style.display = "";
        sfx.play("overflight");
      }
    }
    if (ofState.size > 0) for (const k of ofState.keys()) if (!live.has(k)) ofState.delete(k); // prune culled rocks
  }
  if (ofT > 0) { ofT -= dt; if (ofT <= 0) ofChip.style.display = "none"; } // I125: chip flash decay
  if (!timeAttackOn && !gauntletOn) warden.step(wdt, combatShip, field, (x, y, z, vx, vy, vz) => enemies.spawnBossBolt(x, y, z, vx, vy, vz)); // I17; I114: TA = boss-free score chase; I121: GAUNTLET boss-free
  { const bw = warden.warden; const BOC = CONFIG.camera.bossCine; // I140 G4b: reveal + phase-change cinematics
    if (bw !== lastWardenObj) { lastWardenObj = bw; lastWardenPhase = bw ? bw.phase : 0; }
    if (warden.status === "active" && lastWardenStatus === "ahead") revealT = BOC.revealT;
    if (bw && !bw.dead && bw.phase !== lastWardenPhase) {
      if (bw.phase > lastWardenPhase && lastWardenPhase >= 1) { bossStopT = BOC.stopPhase.t; bossStopScale = BOC.stopPhase.scale; kickT = Math.max(kickT, BOC.kick); flashOp = Math.max(flashOp, BOC.flash); }
      lastWardenPhase = bw.phase; }
    lastWardenStatus = warden.status; }
  const __hurtPre = __vrHurt; // I92 trace
  if (DEBUG && __vrHurt) { __vrHurt = false; enemies.ramDamage(); } // I92 debug hook: damage inside the siphon window
  if (bombInvulnT > 0 || gauntletOn) { enemies.hp = hp0; enemies.over = false; } // I92: bomb invuln siphon; I121: GAUNTLET invuln siphon
  else if (enemies.hp < hp0 && powerups.consumeShieldHit()) { enemies.hp = hp0; enemies.over = false; shieldPopT = 1; sfx.play("shieldPop"); } // I92: shield absorbs (I93: + cue)
  else if (enemies.hp < hp0) { sfx.play("hurt"); if (eEv.heavy) { sfx.play("hurtHeavy"); kickT = 1; } } // I94; I118: heavy-tier deep cue + camera kick
  if (onb && (enemies.hp < hp0 || shieldPopT > 0)) { const sH = onb.onEvent("hurt"); if (sH) onbFire(sH); } // I111: first hit teaches dodge (bomb invuln restored hp above - no false teach)
  if (__vrSip) __vrSip.push({ hp0: hp0, hp: enemies.hp, bomb: +bombInvulnT.toFixed(3), sh: powerups.shieldHits, hurt: __hurtPre }); // I92 trace
  bombInvulnT -= dt; if (bombInvulnT <= 1e-6) bombInvulnT = 0; // I92: snap to zero (fp residue 1.4e-16 must not extend the invuln siphon a frame)
  for (const pk of powerups.step(dt, { x: flight.x, y: flight.y, z: flight.z })) { // I92: pickups (player-side dt)
    spawnSpark(pk.x, pk.y, pk.z, PU_COLORS[pk.type]);
    puBanner.textContent = PU_LABEL[pk.type];
    puBanner.style.display = "block";
    puBannerT = 1.2;
    sfx.play(pk.type === "slowmo" ? "slowmo" : pk.type === "overdrive" ? "overdrive" : "pickup"); // I93
    if (onb) { const sP = onb.onEvent("pickup"); if (sP) onbFire(sP); } // I111: first pickup teaches
  }
  const puInst = powerups.takeInstant();
  if (puInst === "bomb") doBomb(combatShip); // I92: forward blast
  { const cP = CONFIG.camera.pull; // I140 G4b: damped pullback (accel | reveal)
    const accelOn = flight.boosting || powerups.active("overdrive");
    let pullTarget = accelOn ? cP.accel : 0;
    if (revealT > 0) pullTarget = Math.max(pullTarget, cP.reveal);
    pullCur += (pullTarget - pullCur) * (1 - Math.exp(-cP.rate * dt));
    if (revealT > 0) revealT = Math.max(0, revealT - dt); }
  rig.step(dt, { x: flight.x, y: flight.y, z: flight.z, bank: flight.bank }, flight.boosting, pullCur); // I70: boost drives the FOV punch; I140 G4b: pull drives the dolly
camera.fov = rig.fov(); camera.updateProjectionMatrix(); // I127: the rig owns the fov per mode every frame (chase/rear damped boost value; cockpit damped punch)
  const lvFull = ngPlusOn ? levelAtWrap(flight.z) : levelAt(flight.z); // I63: NG+ wraps the level table
  const lvPrev = curLevel; // I138: zone first-entry detection
  const lv = lvFull.idx; // I57: level crossing (continuous flight; the boundary is a marker, not a wall)
  if (lv !== curLevel) {
    if (curLevel >= 0) levelBase = { score: combat.score, kills: combat.kills, time: runTime };
    if (ngPlusOn) { toastText = "NG+" + (lvFull.cycle + 1) + " \u00B7 " + LEVELS[lv].name.toUpperCase(); toastT = 2.5; } // I63: NG+ crossing (either direction)
    else if (lv > curLevel && curLevel >= 0) { sfx.play("levelup"); toastText = "LEVEL " + (lv + 1) + " \u00B7 " + LEVELS[lv].name.toUpperCase(); toastT = 2.5; }
    curLevel = lv;
  }
  { // I138: zone first-entry card (campaign only; Z01 also cards at run start)
    if (!ngPlusOn && lv !== lvPrev) {
      const zi = zoneAt(lv, CONFIG);
      if (zi >= 0 && !zoneSeen[zi]) {
        zoneSeen[zi] = true;
        zoneName.textContent = CONFIG.zones.zones[zi].name;
        zoneSub.textContent = CONFIG.zones.zones[zi].tagline;
        zoneT = 3.4;
      }
    }
  }
  const mInt = intensityFor({ levelIdx: lv, bossAhead: warden.status === "ahead", bossActive: warden.status === "active", taOn: timeAttackOn || gauntletOn }); // I116: music stem tier; I121: GAUNTLET chase tier
  if (mInt !== lastMusicInt) { lastMusicInt = mInt; music.setIntensity(mInt); } // I116: set only on change
  if (onb) { // I111: first-run script (time/fallback steps)
    const sT = onb.tick(runTime); if (sT) onbFire(sT);
    if (onb.done()) { onb = null; onbSeen = true; try { localStorage.setItem(ONB_KEY, "1"); } catch (e) {} }
  }
  onbTelegraph(lvFull); // I111: INCOMING lead before each level boundary
  wardenDownT = Math.max(0, wardenDownT - dt); // I18: down-beat decay (in the sim so __vr.ff substeps drive it)
  if (pendingClear >= 0 && wardenDownT <= 0) { pendingClear = -1; menuGo("level-clear"); } // I57: LEVEL CLEAR interlude (DOM pre-filled at boss death)
  else if (pendingVictory && wardenDownT <= 0) { pendingVictory = false; menuGo("victory"); } // I57: CAMPAIGN COMPLETE
  return tg;
}
function doBomb(ship) { // I92: forward blast - live field items within radius (boss excluded; carrier shield redirect applies naturally)
  const r = CONFIG.powerup.types.bomb.radius;
  const evB = { destroyed: [] };
  for (const o of field.items) {
    if (o.dead || o.kind === "boss") continue;
    const dx = o.x - flight.x, dy = o.y - flight.y, dz = o.z - flight.z;
    if (dx * dx + dy * dy + dz * dz <= (r + o.radius) * (r + o.radius)) field.damage(o, 1e9, evB, ship);
  }
  for (const d of evB.destroyed) {
    combat.score += d.score * (powerups.active("overdrive") ? CONFIG.powerup.types.overdrive.mult : 1);
    combat.kills++;
    spawnDestruction(d.x, d.y, d.z, d, settings.quality); // I136: bomb kill -> tiered destruction (replaces the orange spark)
  }
  bombInvulnT = CONFIG.powerup.types.bomb.invuln;
  sfx.play("bomb"); // I93
  flashOp = 1;
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 1 / 30);
  last = now;
  let tg = null;
  if (menu.screen === "play" && !paused && !enemies.over && !simFrozen) { // I57: the sim steps ONLY on the play screen (levelclear/victory freeze it; title/settings were already frozen via inTitle)
    tg = simStep(dt);
  }
  // render side
  camera.position.set(rig.x, rig.y, rig.z);
  glowMat.emissiveIntensity = 1.6 * (1 + 1.4 * Math.min(1, pullCur / CONFIG.camera.pull.reveal)); // I140 G4b: engine glow up with the pullback (render-only)
  if (kickT > 0) { camera.position.x += (Math.random() - 0.5) * 0.35 * kickT; camera.position.y += (Math.random() - 0.5) * 0.35 * kickT; kickT = Math.max(0, kickT - dt * 3.2); } // I118: heavy-hit kick (render-only decay)
  deckUp.position.set(flight.x, CD.y, flight.z); deckDn.position.set(flight.x, -CD.y, flight.z); const _dU = CD.y - flight.y, _dD = flight.y + CD.y; deckMat.opacity = CD.opacity * (1 + Math.max(0, 1 - _dU / 14) * 3.4); deckMatDn.opacity = CD.opacity * (1 + Math.max(0, 1 - _dD / 14) * 3.4); // I83: stronger proximity ramp (2.2 -> 3.4) - a clearer near-ceiling/floor altitude cue
  camera.lookAt(rig.lookX, rig.lookY, rig.lookZ);
  if (rig.roll !== 0) { _rollAxis.set(0, 0, 1); _rollQ.setFromAxisAngle(_rollAxis, rig.roll); camera.quaternion.premultiply(_rollQ); } // I39 FIX: bank = world-z roll premultiplied on the lookAt pose (I38 rotation.z write clobbered lookAt Euler z=-pi -> 180-deg view flip in both modes)
  if (viewMode === "cockpit") { // I77 P1: idle engine sway (camera-local wobble, applied AFTER the roll premultiply)
    const sw = CONFIG.camera.cockpit.sway;
    _swayV.set(sw.x * Math.sin(1.3 * swT), sw.y * Math.sin(2.1 * swT + 1.7), 0).applyQuaternion(camera.quaternion);
    camera.position.add(_swayV);
    if (recoil > 1e-3) { _kickQ.setFromAxisAngle(_kickX, -recoil * 0.02); camera.quaternion.premultiply(_kickQ); } // I77 P2: fire recoil nose dip (local-X pitch)
  }
  swT += dt; if (!simFrozen) recoil *= Math.exp(-8 * dt); // I77 P1/P2: sway clock + recoil decay (render-side only; decay HELD while simFrozen - debug window - so smoke K2 measures the kick pose without the real-time CDP decay race)
  shipMesh.position.set(flight.x, flight.y, flight.z);
  shipMesh.rotation.z = flight.bank;
  puRenders.sync(powerups, dt); // I92: power-up emblems (pool + badges)
  { // I92: shield dome (visible while shielding; scale-pop + opacity pulse on absorb)
    const shUp = powerups.isShielding() && (menu.screen === "play" || menu.screen === "pause");
    shieldDome.visible = shUp;
    if (shUp) {
      shieldDome.position.set(flight.x, flight.y, flight.z);
      shieldDome.scale.setScalar(1 + shieldPopT * 0.5);
      shieldDomeMat.opacity = 0.12 + 0.05 * (0.5 + 0.5 * Math.sin(runTime * 4)) + shieldPopT * 0.25;
    }
  }
  if (shieldPopT > 0) shieldPopT = Math.max(0, shieldPopT - dt * 3); // I92: pop decay (render-only)
  if (powerups.active("magnet") && menu.screen === "play" && !paused) { // I92: magnet trail (throttled ~20 Hz)
    magnetTrailT += dt;
    if (magnetTrailT > 0.05) {
      magnetTrailT = 0;
      for (const d of powerups.drops) if (d.magnetPull && !d.dead) spawnSpark(d.x, d.y, d.z, 0x69f0ae);
    }
  }
  if (viewMode === "cockpit") { // I39: rigid cockpit frame = exact copy of the cockpit camera transform
    cockpitFrame.visible = true;
    cockpitFrame.position.copy(camera.position); // I77 P3: rigid position copy (includes the I77 sway offset)
    cockpitFrame.rotation.set(recoil > 1e-3 ? -recoil * 0.02 : 0, 0, rig.roll); // I77 P2: frame kicks with the eye (local-X pitch) + I39 roll
if (cockpitFrame.userData.barrels) { // I69 P4: barrels track the aim (camera-local, clamped +/-0.12 rad); rest pose when unaimed
const b = cockpitFrame.userData.barrels;
if (curAim) {
_barrelDir.set(curAim.x - flight.x, curAim.y - (flight.y + CONFIG.camera.cockpit.height), curAim.z - (flight.z + CONFIG.camera.cockpit.z));
_barrelDir.normalize();
_barrelQuat.copy(camera.quaternion).invert();
_barrelDir.applyQuaternion(_barrelQuat);
const yaw = Math.atan2(_barrelDir.x, _barrelDir.z);
const pitch = Math.atan2(_barrelDir.y, Math.hypot(_barrelDir.x, _barrelDir.z));
b.rotation.y = THREE.MathUtils.clamp(yaw, -0.12, 0.12);
b.rotation.x = -THREE.MathUtils.clamp(pitch, -0.12, 0.12);
} else { b.rotation.set(0, 0, 0); }
}
    streakScaleT += ((flight.boosting ? 1 : 0) - streakScaleT) * (1 - Math.exp(-6 * dt)); // I127: damped boost streak width ramp (render-only; 1 at rest)
    const _s1 = (1 + 0.05 * streakScaleT).toFixed(4); // I127: streaks widen up to 5% while boosting
    streakA.style.transform = "scale(" + _s1 + ")";
    streakB.style.transform = "scale(" + _s1 + ")";
  } else if (cockpitFrame.visible) {
    cockpitFrame.visible = false;
  }
  { const vigShow = cockpitFrame.visible && (menu.screen === "play" || menu.screen === "pause"); // I77 P4: windshield vignette (cockpit + live run only)
    const vdisp = vigShow ? "block" : "none";
    if (vignette.style.display !== vdisp) vignette.style.display = vdisp; }
  if (viewFadeT > 0) { viewFadeT = Math.max(0, viewFadeT - dt / 0.22); viewFadeEl.style.opacity = (viewFadeT * 0.4).toFixed(3); } // I128 P3: dark-dip decay (render-only, ~220 ms)
  // bind hazards to pools by stable id (per-class geometry -> no 1:1 index map)
if (menu.screen !== "play") vulnPrev.clear(); // I137 G2: render-only prev-state reset off-play
  _seenBind.clear(); // I148-C1: pooled (was: per-frame new Set)
  const seen = _seenBind;
  for (const o of field.items) {
    if (o.dead || o.kind === "boss") continue; // I17: the Warden renders via its own mesh (below)
    seen.add(o.id);
    const p = o.kind === "enemy" ? pools[o.type] : pools[o.kind === "comet" ? "C" : o.size];
    let idx = p.bound.get(o.id);
    if (idx === undefined) { idx = p.free.pop(); if (idx === undefined) continue; p.bound.set(o.id, idx); }
    const m = p.meshes[idx];
    m.visible = true;
    m.position.set(o.x, o.y, o.z);
    m.scale.setScalar(o.radius);
    if (o.kind === "comet") {
      // I4: the comet model head is -X (warm verts), tail extends +X: align
      // model -X with the velocity vector so it flies head-first.
      m.geometry = glbComet || procComet;
      tmpDir.set(o.vx, o.vy, o.vz);
      if (tmpDir.lengthSq() > 1e-6) m.quaternion.setFromUnitVectors(NEG_X, tmpDir.normalize());
      else m.quaternion.identity();
    } else if (o.kind === "enemy") {
      // I10: align the model's +X (forward) with the velocity vector.
      tmpDir.set(o.vx, o.vy, o.vz);
      if (tmpDir.lengthSq() > 1e-9) m.quaternion.setFromUnitVectors(X_AXIS, tmpDir.normalize());
      else m.quaternion.identity();
const vpSt = vulnPrev.get(o.id); // I137 G2: previous aegis FSM state (undefined on first sight)
      const tbl = TELE_TABLE[o.type]; // I148-C2: table-driven telegraph for the 10 simple bool types (was: per-type traverse branches)
      if (tbl) {
        const key = tbl.tele(o) ? 1 : 0;
        if (m.userData.teleKey !== key) { applyTelePairs(m, tbl.pairs, key === 1); m.userData.teleKey = key; } // state-change gate: steady-state enemies cost zero per frame
      } else if (o.type === "carrier") { // I28: the shield bubble tracks shield.hp; I137 G2: offline = yellow-white hard flicker (the convoy is exposed)
        const sh = o.shield;
        const bub = m.userData.bubble; // I148-C2: cached bubble child (was: per-frame name-lookup traverse)
        const up = !!(sh && sh.hp > 0);
        if (bub) {
          if (up) {
            carrierBubbleMat.opacity = 0.09 + 0.05 * (0.5 + 0.5 * Math.sin(runTime * 3.0));
            bub.visible = true; bub.material = carrierBubbleMat; bub.scale.setScalar(1);
          } else {
            carrierBubbleDownMat.opacity = 0.05 + 0.09 * (Math.sin(runTime * 18.0) > 0 ? 1 : 0.22); // I137: hard flicker (stepped, not a smooth pulse)
            bub.visible = true; bub.material = carrierBubbleDownMat; bub.scale.setScalar(1 + 0.05 * Math.sin(runTime * 14.0));
          }
        }
      } else if (o.type === "phantom") { // I40: cloak shimmer / decloak flash / strike aim-tele
        const ph = o.ph;
        const mode = ph && (ph.st === 1 || ph.st === 2) ? "tele" : ph && o.cloaked ? "cloak" : "base";
        if (m.userData.teleKey !== mode) { // I148-C2: state-change gate (3-way mode key)
          m.traverse((n) => { if (n.isMesh && (n.material === phantomMat || n.material === phantomTeleMat || n.material === phantomCloakMat)) n.material = mode === "tele" ? phantomTeleMat : mode === "cloak" ? phantomCloakMat : phantomMat; });
          m.userData.teleKey = mode;
        }
        // I148-C2: bulwark/hunter/sentry/gunship/hauler/wasp/beacon/sweeper moved to TELE_TABLE above (same predicates, same material pairs, state-gated)
      } else if (o.type === "aegis") { // I48: the shield faces the escort (+X through it); the arc flashes on negation; I137 G2: stunned = its own yellow-white flicker state
        const a48 = o.ae;
        if (a48) {
          if (a48.st === 2) tmpDir.set(a48.fvx || 0, a48.fvy || 0, 0);
          else tmpDir.set(a48.fx || 0, a48.fy || 0, 0);
          if (tmpDir.lengthSq() > 1e-9) m.quaternion.setFromUnitVectors(X_AXIS, tmpDir.normalize());
          const stun = a48.st === 1; // I137 G2: stunned = cannot negate = the escort is exposed (the VULNERABLE window)
          if (menu.screen === "play" && vpSt !== 1 && stun) sfx.play("aegisStun"); // I137 G2: entering the stun window (one-shot, render-tracked)
          vulnPrev.set(o.id, a48.st);
          aegisStunMat.emissiveIntensity = Math.sin(runTime * 16.0) > 0 ? 2.6 : 0.5; // I137: hard flicker (animated state, not color alone)
          const pick = stun ? aegisStunMat : a48.negFlash > 0 ? aegisShieldTeleMat : aegisShieldMat;
          m.traverse((n) => { if (!n.isMesh) return; if (n.material === aegisShieldMat || n.material === aegisShieldTeleMat || n.material === aegisStunMat) n.material = pick; });
        }
      } else if (o.type === "batter") { // I49: the gun barrel faces the ship (+Z model forward); the barrel burns while charging
        const b49 = o.bt;
        if (b49) {
          tmpDir.set(b49.fx || 0, b49.fy || 0, 0);
          if (tmpDir.lengthSq() > 1e-9) m.quaternion.setFromUnitVectors(Z_AXIS, tmpDir.normalize());
          const key = b49.charged ? 1 : 0; // I148-C2: state-change gate (aim stays per-frame)
          if (m.userData.teleKey !== key) {
            m.traverse((n) => { if (!n.isMesh) return; if (n.material === batterBarrelMat || n.material === batterTeleMat) n.material = b49.charged ? batterTeleMat : batterBarrelMat; });
            m.userData.teleKey = key;
          }
        }
      }
    } else {
      m.geometry = pickRockGeo(o);
      m.material = o.golden ? goldenRockMat : rockMat; // I22: goldens burn gold
      m.rotation.set(o.rot * 0.7, o.rot, 0);
    }
  }
  for (const key of Object.keys(pools)) {
    const p = pools[key];
    for (const [id, idx] of p.bound) {
      if (!seen.has(id)) { p.meshes[idx].visible = false; p.bound.delete(id); p.free.push(idx); }
    }
  }
  { // I134 P2: bind approach streaks (render-only; 0 core sim; self-clears off-play)
    // I148-C1: pooled candidate array + entries (was: per-frame array + object literals);
    // consumed within this block only (streak bind), so reuse is safe.
    let candN = 0;
    if (settings.quality !== "low" && menu.screen === "play" && !paused && !enemies.over) {
      const s = flight;
      const pushCand = (o) => {
        const rx = o.x - s.x, ry = o.y - s.y, rz = o.z - s.z;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 <= 1e-4 || d2 > 3025) return; // 55u range gate
        const d = Math.sqrt(d2), inv = 1 / d;
        const rlx = (o.vx || 0) - s.vx, rly = (o.vy || 0) - s.vy, rlz = (o.vz || 0) - s.vz;
        const closing = -(rlx * rx + rly * ry + rlz * rz) * inv; // -dot(relVel, dirShipToObj)
        if (closing <= 30) return;
        let c = _candPool[candN];
        if (c === undefined) c = _candPool[candN] = { o: null, d: 0, closing: 0, rlx: 0, rly: 0, rlz: 0 };
        c.o = o; c.d = d; c.closing = closing; c.rlx = rlx; c.rly = rly; c.rlz = rlz;
        candN++;
      };
      for (const o of field.items) if (!o.dead && o.kind !== "boss" && (o.kind === "asteroid" || o.kind === "comet")) pushCand(o);
      for (const b of enemies.bullets) pushCand(b);
      _candPool.length = candN;
      _candPool.sort((a, b) => (b.closing * (1 - b.d / 55)) - (a.closing * (1 - a.d / 55))); // nearest-fastest first
    } else _candPool.length = 0;
    const cands = _candPool;
    const sn = Math.min(streakPool.meshes.length, cands.length);
    for (let i = 0; i < streakPool.meshes.length; i++) {
      const m = streakPool.meshes[i];
      if (i >= sn) { if (m.visible) m.visible = false; continue; }
      const c = cands[i], o = c.o;
      const vl = Math.sqrt(c.rlx * c.rlx + c.rly * c.rly + c.rlz * c.rlz) || 1;
      const ux = c.rlx / vl, uy = c.rly / vl, uz = c.rlz / vl; // relVel unit (points toward ship)
      const pullN = Math.min(1, pullCur / CONFIG.camera.pull.reveal); // I140 G4b
      const L = Math.max(1.5, Math.min(9, c.closing * 0.22)) * (1 + 0.3 * pullN); // I140 G4b: longer streaks under the pullback
      m.position.set(o.x - ux * L * 0.5, o.y - uy * L * 0.5, o.z - uz * L * 0.5); // cone centre; apex at o
      _streakV.set(ux, uy, uz);
      m.quaternion.setFromUnitVectors(_STREAK_Y, _streakV);
      m.scale.set(1, L, 1);
      m.material.opacity = Math.max(0, Math.min(1, (c.closing - 30) / 40)) * 0.35 * (1 + 0.9 * pullN); // I140 G4b: brighter streaks under the pullback
      m.visible = true;
    }
    streakCount = sn;
  }
  { // I134 P3: whoosh on near-pass (render-only; 0 core sim; the audio twin of the P2 streak)
    if (menu.screen === "play" && !paused && !enemies.over) {
      const s = flight; _whooshSeen.clear(); const seen = _whooshSeen; // I148-C1: pooled (was: per-frame new Set)
      for (const o of field.items) {
        if (o.dead || (o.kind !== "asteroid" && o.kind !== "comet")) continue;
        if (typeof o.id !== "number") continue;
        seen.add(o.id);
        const rx = o.x - s.x, ry = o.y - s.y, rz = o.z - s.z;
        const d = Math.sqrt(rx * rx + ry * ry + rz * rz);
        const wasNear = nearWhoosh.has(o.id) ? nearWhoosh.get(o.id) : false;
        nearWhoosh.set(o.id, d < 20);
        if (wasNear || d >= 20) continue; // fire only on the >=20 -> <20 crossing
        const rlx = (o.vx || 0) - s.vx, rly = (o.vy || 0) - s.vy, rlz = (o.vz || 0) - s.vz;
        const closing = -(rlx * rx + rly * ry + rlz * rz) / (d || 1);
        if (closing > 30) sfx.play("whoosh"); // rate-limited by MIN_GAPS.whoosh (450ms)
      }
      for (const k of nearWhoosh.keys()) if (!seen.has(k)) nearWhoosh.delete(k); // prune items that left the field
    } else { nearWhoosh.clear(); } // reset off-play so a fresh run starts clean
  }
  // I17: the Warden - dedicated mesh; core emissive tracks the weak cycle
  {
    const b = warden.warden;
    if (b && !b.dead) {
      if (b.palette && b.paletteIdx !== bossPaletteIdx) { bossHullMat.color.set(b.palette.hull); bossCrownMat.color.set(b.palette.crown); bossCoreMat.emissive.set(b.palette.core); bossPaletteIdx = b.paletteIdx; } // I57: variant tint (0 assets, 0 draw calls)
      bossMesh.visible = true;
      bossMesh.position.set(b.x, b.y, b.z);
      bossMesh.rotation.y += dt * 0.3;
      bossMesh.scale.setScalar(b.radius);
      let ei = 0.15;
      if (b.weakState === "open") ei = 1.0;
      else if (b.weakState === "tele") ei = 0.15 + 0.85 * (1 - b.weakT / CONFIG.boss.weak.tele);
      bossCoreMat.emissiveIntensity = ei + b.hitFlash;
    } else bossMesh.visible = false;
  }
  for (let i = 0; i < bulletsPool.length; i++) {
    const b = combat.bullets[i];
    const m = bulletsPool[i];
    if (!b) { m.visible = false; continue; }
    m.visible = true;
    m.position.set(b.x, b.y, b.z);
    tmpDir.set(b.vx, b.vy, b.vz).normalize();
    m.quaternion.setFromUnitVectors(ZAXIS, tmpDir);
  }
  for (let i = 0; i < missilesPool.length; i++) {
    const msl = combat.missiles[i];
    const m = missilesPool[i];
    if (!msl) { m.visible = false; continue; }
    m.visible = true;
    m.position.set(msl.x, msl.y, msl.z);
    tmpDir.set(msl.vx, msl.vy, msl.vz).normalize();
    m.quaternion.setFromUnitVectors(ZAXIS, tmpDir);
  }
  for (let i = 0; i < eBulletsPool.length; i++) {
    const b = enemies.bullets[i];
    const m = eBulletsPool[i];
    if (!b) { m.visible = false; continue; }
    m.visible = true;
    m.position.set(b.x, b.y, b.z);
    m.scale.setScalar(b.r !== undefined ? b.r / 0.3 : 1); // I26: heavy bolts render at their hit radius (0.3 = the drone bolt)
    tmpDir.set(b.vx, b.vy, b.vz).normalize();
    m.quaternion.setFromUnitVectors(ZAXIS, tmpDir);
  }
  for (const s of sparks) {
    if (s.t < 0) continue;
    s.t -= dt;
    if (s.t < 0) { s.m.visible = false; continue; }
    const k = 1 - s.t / SPARK_LIFE;
    s.m.scale.setScalar(0.5 + k * 2.5);
    s.m.material.opacity = 1 - k;
  }
  destructionFxStep(dt); // I136: archetype-tiered destruction FX (3 draw calls)
  for (const s of muzzles) {
    if (s.t < 0) continue;
    s.t -= dt;
    if (s.t < 0) { s.m.visible = false; continue; }
    const mz = CONFIG.combat.cannon.muzzle;
    s.m.position.set(flight.x + s.side * mz.x, flight.y + mz.y, flight.z + mz.z);
  }
  let lockO = null;
  if (tg && tg.lockedId !== null) {
    for (const o of field.items) { if (o.id === tg.lockedId && !o.dead) { lockO = o; break; } }
  }
  if (lockO) {
    lockRing.visible = true;
    lockRing.position.set(lockO.x, lockO.y, lockO.z);
    lockRing.lookAt(camera.position);
    lockRing.scale.setScalar(lockO.radius * 1.35 + 0.3);
  } else {
    lockRing.visible = false;
    if (tg && tg.best && lockHeld && tg.charge > 0 && tg.lockedId === null) {
      chargeRing.visible = true;
      chargeRing.position.set(tg.best.x, tg.best.y, tg.best.z);
      chargeRing.lookAt(camera.position);
      chargeRing.scale.setScalar((tg.best.radius * 1.35 + 0.3) * (1 + (1 - tg.charge) * 1.5));
    } else chargeRing.visible = false;
  }
  updateAimReticle(tg, curAim, deckAimPoint, deckAimRange); // I52+I66+I124: chase reticle / cockpit crosshair project the constrained deck-aim point
  { const showAlt = false; if (showAlt) { if (altGauge.style.display !== "block") altGauge.style.display = "block"; const ay = Math.max(0, Math.min(9, flight.y)); altMark.style.top = (137 - (ay / 9) * 137).toFixed(1) + "px"; } else if (altGauge.style.display !== "none") altGauge.style.display = "none"; } // I129: single-lane - deck gauge retired (no altitude axis); I124 P6c altitude gauge (deck marker at bottom)
  updateHazardPips(tg); // I55: off-screen hazard pips (DOM, render-only)
  updateRadar(tg); // I132: 360-deg threat radar dial (canvas, render-only)
  const cz = camera.position.z;
  for (const L of [STAR_FAR, STAR_MID, STAR_NEAR]) {
    let d2 = false;
    const dv = atmo.drift * L.driftK * dt; // I72 P1: per-sector stream drift (dv == 0 at sector 0 = no-op, bit-identical)
    for (let i = 0; i < L.n; i++) {
      let z = L.pos[i * 3 + 2];
      if (dv !== 0) z -= dv;
      if (z < cz - L.behind) { z += L.span; d2 = true; }
      else if (z > cz + L.span - L.behind) { z -= L.span; d2 = true; } // I72 P1: symmetric front-wrap (fires only under negative drift)
      L.pos[i * 3 + 2] = z;
    }
    if (d2) L.geo.attributes.position.needsUpdate = true;
    L.pts.position.y = -flight.y * L.parK; // I81: altitude parallax (background shifts as the ship climbs; view-independent, no wrap needed in the wide bands)
  }
  dust.position.set(0, 0, flight.z); // I66 P4: world-anchored cloud layer (the height cue) - the ship climbs/descends past it
  deckGroup.position.set(0, 0, flight.z); // I124 P6a: rails/ticks track the ship's forward z (like the dust)
  { let sn = 0; for (const o of field.items) { if (o.kind === "asteroid" && !o.dead && (o.size === "L" || o.size === "M")) { const s = o.radius * 1.6; _shM4.makeScale(s, 1, s); _shM4.setPosition(o.x, 0.025, o.z); rockShadows.setMatrixAt(sn++, _shM4); } } rockShadows.count = sn; rockShadows.instanceMatrix.needsUpdate = true; } // I124 P6b: L/M rock ground shadows
  for (let i = 0; i < DUST_N; i++) {
    let dz = dustPos[i * 3 + 2] - 2.0 * dt;
    if (dz < -DUST_ZB) dz += DUST_ZA + DUST_ZB;
    dustPos[i * 3 + 2] = dz;
  }
  dustGeo.attributes.position.needsUpdate = true;
for (const belt of [DUST_DEEP, DUST_HIGH]) { // I69 P2: parallax belts - track the ship in z only; altitude is fixed (the cue)
  belt.pts.position.set(0, belt.yFix, flight.z);
  for (let i = 0; i < belt.n; i++) {
    let dz = belt.pos[i * 3 + 2] - 2.0 * dt;
    if (dz < -DUST_ZB) dz += DUST_ZA + DUST_ZB;
    belt.pos[i * 3 + 2] = dz;
  }
  belt.geo.attributes.position.needsUpdate = true;
}
  for (const sp of nebs) { // I54 P3: slow drift; respawn ahead of the ship (beyond fog far, pop invisible)
    sp.position.z -= 1.5 * dt;
    if (sp.position.z < cz - NEB_ZB) sp.position.z = cz + NEB_ZA;
  }
  for (const sp of nebsP) { // I99: slower, farther parallax
    sp.position.z -= 0.8 * dt;
    if (sp.position.z < cz - NEB_PZB) sp.position.z = cz + NEB_PZA;
  }
  for (let vi = 0; vi < vistas.length; vi++) { // I59 P2: camera-anchored vistas - crossfade (ATMO_T) + slow idle spin
    const vu = vistas[vi].userData;
    vu.op += (vu.opTarget - vu.op) * (1 - Math.exp(-dt / ATMO_T));
    if (vu.opTarget === 0 && vu.op < 0.005) vu.op = 0;
    if (vu.op <= 0.01) { vistas[vi].visible = false; continue; }
    vistas[vi].visible = true;
    vu.mat.opacity = vu.op;
    vistas[vi].position.set(vu.ox, vu.oy, cz + VISTA_Z);
    vistas[vi].rotation.y += vu.spin * dt;
  }
  if (atmo.sector !== dressSec) { dressSec = atmo.sector; dressApplySector(atmo.sector); } // I61: per-sector dressing density
  for (const d of dressAll) { // I60 P2: dressing drift (world space, 2.2 u/s) + spin + wrap + re-tint on respawn
    for (let i = 0; i < d.st.length; i++) {
      const it = d.st[i];
      it.z -= 2.2 * dt;
      it.rx += it.sx * dt; it.ry += it.sy * dt; it.rz += it.sz * dt;
      if (it.z < cz - 80) dressSpawn(d, i, cz, true);
      dressWrite(d, i);
    }
    d.im.instanceMatrix.needsUpdate = true;
    d.im.instanceColor.needsUpdate = true;
  }
  landmarks.materialize(flight.z); landmarks.step(dt, flight.z); syncLandmarks(); // I109: per-sector scrolling landmarks (scenery, all screens)
  const lmX = landmarks.crossed(flight.z); // I110: flyby crossing (pure core; monotonic flight.z)
  if (lmX.length > 0 && toastT <= 0.3 && menu.screen === "play") { toastText = lmX[0].label.toUpperCase(); toastT = 2; sfx.play("chime", (ngPlusOn ? levelAtWrap : levelAt)(flight.z).idx); } // I110: landmark flyby beat (I113: sector motif) (skip-if-busy: level/NG+ toasts win)
  const wNowAtmo = Math.floor(Math.floor(flight.z / CONFIG.world.segmentLen) / CONFIG.encounters.winSegs); // I63
  atmoStep(dt, (field.enc.endless ? sectorOfWrap : sectorOf)(field.enc, wNowAtmo), flight.z); // I54 P6: sector atmosphere (I63: NG+ wrap; base is bit-identical - field.enc IS CONFIG.encounters)
  { // I138: Z02 haze pulse (campaign only, render-only; suspended during boss combat)
    if (!ngPlusOn && warden.status !== "ahead" && warden.status !== "active") {
      const hz = zoneHaze(runTime, (field.enc.endless ? sectorOfWrap : sectorOf)(field.enc, wNowAtmo), CONFIG);
      if (hz.p > 0) {
        scene.fog.far *= 1 - hz.fogDip;
        STAR_FAR.mat.color.multiplyScalar(1 - hz.starDim);
        STAR_MID.mat.color.multiplyScalar(1 - hz.starDim);
        STAR_NEAR.mat.color.multiplyScalar(1 - hz.starDim);
      }
    }
  }
  if (flashOp > 0) {
    flashEl.style.opacity = String(flashOp);
    flashOp = Math.max(0, flashOp - dt * 1.6);
  }
  if (toastT > 0 && menu.screen === "play") { // I57: level intro toast (render-only decay)
    toastEl.style.display = "block";
    toastEl.style.opacity = String(Math.min(1, toastT / 0.5));
    toastEl.textContent = toastText;
    toastT = Math.max(0, toastT - dt);
  } else if (toastEl.style.display !== "none") toastEl.style.display = "none";
  if (zoneT > 0 && menu.screen === "play") { // I138: zone card (render-only decay)
    zoneBanner.style.display = "block";
    zoneBanner.style.opacity = String(Math.min(1, zoneT / 0.6, (3.4 - zoneT) / 0.6));
    zoneT = Math.max(0, zoneT - dt);
  } else if (zoneBanner.style.display !== "none") zoneBanner.style.display = "none";
  if (puBannerT > 0 && menu.screen === "play") { // I92: pickup banner (render-only decay)
    puBanner.style.display = "block";
    puBanner.style.opacity = String(Math.min(1, puBannerT / 0.4));
    puBannerT = Math.max(0, puBannerT - dt);
  } else if (puBanner.style.display !== "none") puBanner.style.display = "none";
  { // I92: active power-up chips (string write on change only)
    // I148-C2: idle gate - nothing active + chip already empty = skip the per-frame concat
    let anyPu = false;
    for (const t of ["rapid", "spread", "shield", "magnet", "overdrive", "slowmo"]) if (powerups.timeLeft[t] > 0) { anyPu = true; break; }
    if (anyPu || puChips.textContent !== "") {
      let chips = "";
      for (const t of ["rapid", "spread", "shield", "magnet", "overdrive", "slowmo"]) {
        if (powerups.timeLeft[t] > 0) chips += (chips ? "   " : "") + PU_CHIPS[t] + " " + powerups.timeLeft[t].toFixed(1);
      }
      if (chips !== puChips.textContent) puChips.textContent = chips;
    }
  }
  // I114: time-attack timer (render-only; hidden outside TA runs)
  const _taMode = timeAttackOn ? CONFIG.timeAttack : gauntletOn ? CONFIG.gauntlet : null; // I121: GAUNTLET shares the TA timer (own duration)
  const _taActive = !!_taMode && (menu.screen === "play" || menu.screen === "pause");
  { const td = _taActive ? "block" : "none"; if (taTimerEl.style.display !== td) taTimerEl.style.display = td; } // I148-C2: write guard (was: unconditional per-frame)
  if (_taActive) {
    const _taRem = taRemaining(runTime, _taMode.duration);
    const _taTxt = taFormat(_taRem);
    if (taTimerEl.textContent !== _taTxt) taTimerEl.textContent = _taTxt;
    const _taCol = taUrgent(_taRem, _taMode.warn) ? "#ff8a5e" : "#8fd0ff";
    if (taTimerEl.style.color !== _taCol) taTimerEl.style.color = _taCol;
  }
  if ((timeAttackOn || gauntletOn) && menu.screen === "play" && !paused && !enemies.over && !goShown && taIsOver(runTime, (gauntletOn ? CONFIG.gauntlet : CONFIG.timeAttack).duration)) { // I114: TIME UP ends the chase; I121: GAUNTLET too
    goShown = true;
    goTitle.textContent = "TIME UP";
    const _taB = gauntletOn ? readGaBest() : readTaBest(); // I121: separate best
    const _taR = taBestRecord(_taB.score, combat.score);
    if (_taR.record) (gauntletOn ? writeGaBest : writeTaBest)({ score: combat.score, distance: Math.round(flight.z), kills: combat.kills }); // I121
    goStats.textContent = "SCORE " + combat.score + (_taR.record ? "   * NEW BEST *" : "   BEST " + _taR.best) +
      "\nDISTANCE " + Math.round(flight.z) + "   KILLS " + combat.kills +
      "\nTIME " + (gauntletOn ? CONFIG.gauntlet.duration : CONFIG.timeAttack.duration) + "s of " + (gauntletOn ? CONFIG.gauntlet.duration : CONFIG.timeAttack.duration) + "s"; // I121
    pendingClear = -1; pendingVictory = false; // I114: boss-free -> nothing queued, be safe
    menuGo("over");
  }
  if (enemies.over && !goShown) { // I18: end-of-run score summary (once per run; sim halts on over so values are frozen)
    goShown = true;
    goTitle.textContent = timeAttackOn ? "SHOT DOWN" : "RUN OVER"; // I114
    const sum = runSummary({ z: flight.z, score: combat.score, kills: combat.kills, time: runTime, bossKilled, best: bestScore, seed: field.seed, enc: field.enc });
    if (timeAttackOn) { // I114: TA death - separate TA best, campaign best untouched
      const _taB2 = readTaBest();
      const _taR2 = taBestRecord(_taB2.score, sum.score);
      if (_taR2.record) writeTaBest({ score: sum.score, distance: sum.distance, kills: sum.kills });
      goStats.textContent = "SCORE " + sum.score + (_taR2.record ? "   * NEW BEST *" : "   BEST " + _taR2.best) +
        "\nDISTANCE " + sum.distance + "   KILLS " + sum.kills +
        "\nTIME " + sum.time;
      pendingClear = -1; pendingVictory = false;
      menuGo("over");
    } else {
      commitBest(sum); // I57: shared best-score commit
      const goFull = ngPlusOn ? levelAtWrap(flight.z) : levelAt(flight.z); // I63: the level the run ended on (NG+ wraps)
      const goLv = goFull.idx;
      const gv = CONFIG.boss.variants ? CONFIG.boss.variants[goLv] : null;
      const gName = gv && gv.name ? gv.name : "WARDEN";
      goStats.textContent = "SCORE " + sum.score + (sum.newBest ? "   * NEW BEST *" : "   BEST " + sum.best) +
        "\nDISTANCE " + sum.distance + "   " + (ngPlusOn ? "NG+" + (goFull.cycle + 1) + " L" + (goLv + 1) : "LEVEL " + (goLv + 1)) + " " + LEVELS[goLv].name.toUpperCase() +
        "\nTIME " + sum.time + "   KILLS " + sum.kills +
        "\n" + (bossDown[goLv] ? gName + " DESTROYED" : gName + " INTACT");
      pendingClear = -1; pendingVictory = false; // I57: death supersedes any queued interlude
      menuGo("over"); // I56: menu -> gameover (RETRY / TITLE button stack)
    }
  }
  { // I112: boss window -> de-emphasize secondary HUD (render-only; same window as the boss banner)
    const bwOn = bossWindowActive({ screen: menu.screen, wardenDownT, status: warden.status, bossAlive: !!(warden.warden && !warden.warden.dead) });
    if (bwOn !== lastBwOn) { lastBwOn = bwOn; document.body.classList.toggle("bossfade", bwOn); }
    const line = lastBwOn ? "HP " + enemies.hp : "Z " + Math.round(flight.z) + "   SPD " + flight.speed.toFixed(1) + "   H " + field.items.length + "   SCORE " + combat.score + "   K " + combat.kills + "   HP " + enemies.hp;
    if (hudTL1.textContent !== line) hudTL1.textContent = line;
  }
  if (altTrack.style.display !== "none") { // I148-C2: ALT gauge retired I129 (track stays display:none) - skip the dead per-frame needle/text writes; a re-show would restore them
    altNeedle.style.top = (50 - (flight.y / ALT_HALF) * 49).toFixed(1) + "%"; // I76 P3: altitude needle (center = y 0; top = +max; bottom = -max)
    { const altS = "ALT " + (flight.y >= 0 ? "+" : "-") + String(Math.abs(Math.round(flight.y))).padStart(2, "0"); if (altText.textContent !== altS) altText.textContent = altS; } // I78 P3: ALT numeric readout (string write on change only)
  }
  { const aheadShow = rearOn && menu.screen === "play" && !paused; let an = 0; // I78 P5: rear AHEAD threat counter (live field threats z > ship+6, + warden)
    if (aheadShow) { const az = flight.z + 6;
      for (const o of field.items) { if (!o.dead && (o.kind === "asteroid" || o.kind === "comet" || o.kind === "enemy") && o.z > az) an++; }
      const bw = warden.warden; if (bw && !bw.dead && (warden.status === "ahead" || warden.status === "active") && bw.z > az) an++; }
    aheadN = an;
    if (aheadShow && an > 0) { if (aheadEl.style.display !== "block") aheadEl.style.display = "block"; const at = "\u25B2 " + an + " AHEAD"; if (aheadEl.textContent !== at) aheadEl.textContent = at; }
    else if (aheadEl.style.display !== "none") aheadEl.style.display = "none"; }
  { // I17+I57: Warden banner (ahead -> phase + hp bar -> DESTROYED beat -> hidden); hidden on ALL non-play screens (was title-only, I56)
    // I148-C2: write guards (display/label/width on change only - was: unconditional per-frame writes)
    if (menu.screen !== "play") { if (bossBanner.style.display !== "none") bossBanner.style.display = "none"; }
    else {
      const b = warden.warden;
      if (wardenDownT > 0) {
        if (bossBanner.style.display !== "block") bossBanner.style.display = "block";
        if (bossHpBar.style.display !== "none") bossHpBar.style.display = "none";
        const dl = (warden.lastName || "WARDEN") + " DESTROYED"; if (bossLabel.textContent !== dl) bossLabel.textContent = dl; // I57: variant name
      } else if (warden.status === "ahead" || (warden.status === "active" && b && !b.dead)) {
        if (bossBanner.style.display !== "block") bossBanner.style.display = "block";
        if (bossHpBar.style.display !== "block") bossHpBar.style.display = "block";
        if (!b) { const pl = (warden.pendingName || "WARDEN") + " AHEAD"; if (bossLabel.textContent !== pl) bossLabel.textContent = pl; if (lastBossW !== "100%") { lastBossW = "100%"; bossHpFill.style.width = "100%"; } }
        else { const bl = (b.name || "WARDEN") + "  PHASE " + b.phase; if (bossLabel.textContent !== bl) bossLabel.textContent = bl; const bw = (100 * b.hp / b.maxHp).toFixed(1) + "%"; if (bw !== lastBossW) { lastBossW = bw; bossHpFill.style.width = bw; } }
      } else { if (bossBanner.style.display !== "none") bossBanner.style.display = "none"; }
    }
  }
  const wNow = Math.floor(Math.floor(flight.z / CONFIG.world.segmentLen) / CONFIG.encounters.winSegs);
  if (wNow !== hudWin) {
    hudWin = wNow;
    const wi = windowInfo(field.seed, field.enc, wNow);
    hudTL2.textContent = (ngPlusOn ? "NG+" + (wi.cycle + 1) + " " : "LV" + (wi.sector + 1) + " ") + wi.sectorName.toUpperCase() + " \u00B7 " + wi.type.toUpperCase(); // I57 + I63: LV line (NG+ shows the cycle)
  }
  { // I119: encounter telegraph - preview the next window type within the lead; play + unpaused only
    const tgr = (menu.screen === "play" && !paused) ? telegraphFor(field.seed, field.enc, flight.z, flight.speed, CONFIG.encounters.telegraph.lead, CONFIG.world.segmentLen) : null;
    if (tgr) {
      const txt = (TELEGRAPH_LABEL[tgr.type] || tgr.type.toUpperCase()) + "  " + tgr.eta.toFixed(1) + "s";
      const clr = TELEGRAPH_COLOR[tgr.type] || "rgba(159,232,255,.85)";
      if (telegraphChip.style.display !== "block") telegraphChip.style.display = "block";
      if (telegraphChip.style.color !== clr) telegraphChip.style.color = clr;
      if (telegraphChip.textContent !== txt) telegraphChip.textContent = txt;
    } else if (telegraphChip.style.display !== "none") telegraphChip.style.display = "none";
  }
  { // I148-C2: boost/missile readout - key-gated assemble + write (was: unconditional per-frame)
    const bk = (flight.boosting ? "B" : flight.boostReady ? "R" : "C" + Math.max(0, flight.boostCd).toFixed(1)) + (tg && tg.locked ? "L" : "") + (combat.missileCd > 0 ? "M" + Math.max(0, combat.missileCd).toFixed(1) : "K");
    if (bk !== lastBoostKey || DEBUG) { // DEBUG (?debug=1, smoke runs): force the write so diagnostic counts stay live
      lastBoostKey = bk;
      let boost = flight.boosting ? "BOOST" : flight.boostReady ? "BOOST READY" : "BOOST " + Math.max(0, flight.boostCd).toFixed(1) + "s";
      if (tg && tg.locked) boost = "LOCK   " + boost;
      boost = (combat.missileCd > 0 ? "M " + Math.max(0, combat.missileCd).toFixed(1) : "M OK") + "   " + boost;
      if (DEBUG) {
        let ec = 0;
        for (const o of field.items) if (o.kind === "enemy" && !o.dead) ec++;
        boost = "E " + ec + " Eb " + enemies.bullets.length + " B " + combat.bullets.length + " Ml " + combat.missiles.length + "   " + boost;
      }
      hudTR.textContent = boost;
    }
  }
  if (rendererArm === "webgpu") { const _rr = renderer.render(scene, camera); if (_rr && _rr.catch) _rr.catch((e) => console.warn("[I135] webgpu render:", e && e.message || e)); } // I135: r187 webgpu render is sync (undefined) - guard so older/newer promise shapes stay safe
  else renderer.render(scene, camera);
}
frame();

function placeApp() { // I51: the legacy CSS comment referenced this (never migrated); reposition <body> under a shifted visual viewport
  const vv = window.visualViewport;
  if (!vv) return;
  document.body.style.transform = vv.pageLeft === 0 && vv.pageTop === 0 ? "" : "translate(" + vv.pageLeft + "px," + vv.pageTop + "px)";
}
function applyNarrowUI() { // I112: narrow-viewport readability pass (render-only; re-applied on resize)
  const n = isNarrow(window.innerWidth);
  hudTL1.style.fontSize = n ? "12px" : "15px";
  hudTL1.style.maxWidth = n ? "54vw" : "";
  hudTL1.style.whiteSpace = n ? "normal" : "nowrap";
  hudTR.style.fontSize = n ? "12px" : "15px";
  hint.style.fontSize = n ? "11px" : "13px";
  hint.style.whiteSpace = n ? "normal" : "nowrap";
  hint.style.maxWidth = n ? "94vw" : "";
  altTrack.style.height = n ? "120px" : "170px";
  bossHpBar.style.width = n ? "58vw" : "220px";
}
function fitViewport() { // I51: size renderer + camera to the VISUAL viewport only when it differs from window (mobile browser chrome); desktop path bit-identical
  const vv = window.visualViewport;
  const useVV = !!(vv && (Math.round(vv.width) !== window.innerWidth || Math.round(vv.height) !== window.innerHeight));
  const fw = useVV ? Math.round(vv.width) : window.innerWidth;
  const fh = useVV ? Math.round(vv.height) : window.innerHeight;
  camera.aspect = fw / fh;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(fw, fh);
}
window.addEventListener("resize", () => { fitViewport(); placeApp(); applyNarrowUI(); });
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => { fitViewport(); placeApp(); applyNarrowUI(); });
  window.visualViewport.addEventListener("scroll", placeApp);
}
fitViewport(); // I51: initial size (also picks up devicePixelRatio on load)
applyNarrowUI(); // I112: initial narrow check

// Service worker in prod builds only (carried rule from the old main).
{
  const meta = document.querySelector("meta[name=vr-build]");
  if (meta && meta.content === "prod" && "serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("./sw.js").catch(() => {}); });
  }
}
