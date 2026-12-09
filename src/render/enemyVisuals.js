// I148-D1: enemy visual layer extracted from src/main.js (I148-L5) - PURE CODE MOVE:
// enemy materials + telegraph table (I148-C2), procedural stand-in geometry, group pools
// (incl. the carrier shield-bubble child + the I148-C2 bubble cache), and the GLB swap.
// Render-only; ZERO sim change. createEnemyPools(pools, scene) populates the SHARED pool
// map (the hazard section in main.js owns it; frame()'s bind loop indexes one map by
// type/size). Init order preserved: module imports evaluate before the main.js body and
// createEnemyPools runs at the former pool-creation site.
// Enemy slots are Groups (the stinger GLB has two nodes: body + core).
// userData.body = procedural stand-in until the GLB swap replaces it.
import * as THREE from "three";
import { CONFIG } from "../core/config.js";
import { ensureWhiteColors, unitSphereGeo } from "./geoUtils.js";

export const X_AXIS = new THREE.Vector3(1, 0, 0); // enemy model forward axis
export const Z_AXIS = new THREE.Vector3(0, 0, 1); // I49: model forward axis (batter GLB: +Z)

const droneMat = new THREE.MeshStandardMaterial({ color: 0x5a7089, roughness: 0.45, metalness: 0.55, flatShading: true, vertexColors: true, emissive: 0x37d5ff, emissiveIntensity: 0.7 });
const stingerBodyMat = new THREE.MeshStandardMaterial({ color: 0x54688a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x22344d, emissiveIntensity: 0.35 });
const stingerCoreMat = new THREE.MeshStandardMaterial({ color: 0x16324a, roughness: 0.35, metalness: 0.4, vertexColors: true, emissive: 0x37d5ff, emissiveIntensity: 1.4 });
const seekerMat = new THREE.MeshStandardMaterial({ color: 0x7a4a55, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff5533, emissiveIntensity: 0.8 }); // I19: hot orange-red intercept signature
const flyerMat = new THREE.MeshStandardMaterial({ color: 0x3f6a5a, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x33ff99, emissiveIntensity: 0.7 }); // I20: green strafe-fighter signature
const flyerTeleMat = flyerMat.clone(); flyerTeleMat.emissiveIntensity = 2.2; // I20: aim-tele pulse (per-mesh swap, no allocation)
const splitterMat = new THREE.MeshStandardMaterial({ color: 0x5a3f6a, roughness: 0.5, metalness: 0.55, flatShading: true, vertexColors: true, emissive: 0x9933ff, emissiveIntensity: 0.9 }); // I24: violet swarm-carrier signature
const artilleryMat = new THREE.MeshStandardMaterial({ color: 0x4a4f5a, roughness: 0.45, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0xff8833, emissiveIntensity: 0.9 }); // I26: amber long-range gun barge signature
const artilleryTeleMat = artilleryMat.clone(); artilleryTeleMat.emissiveIntensity = 2.2; // I26: aim-tele / burst pulse
const carrierMat = new THREE.MeshStandardMaterial({ color: 0x3a4a52, roughness: 0.55, metalness: 0.55, flatShading: true, vertexColors: true, emissive: 0x37d9b5, emissiveIntensity: 0.7 }); // I28: teal shield-carrier signature
export const carrierBubbleMat = new THREE.MeshBasicMaterial({ color: 0x37d9b5, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); // I28: shield bubble (shared material, pulse via opacity)
export const carrierBubbleDownMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); // I137 G2: shield OFFLINE (yellow/white = exposed; hard-flickered per frame)
export const phantomMat = new THREE.MeshStandardMaterial({ color: 0x6b4a7a, roughness: 0.4, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0x9a4aff, emissiveIntensity: 0.35 }); // I40: ghost-violet cloak signature (research #5: distinct base color)
export const phantomTeleMat = phantomMat.clone(); phantomTeleMat.emissive = new THREE.Color(0x9a4aff); phantomTeleMat.emissiveIntensity = 2.2; // I40: decloak flash + strike aim-tele (per-mesh swap, no allocation)
export const phantomCloakMat = new THREE.MeshStandardMaterial({ color: 0x6b4a7a, roughness: 0.4, metalness: 0.6, flatShading: true, vertexColors: true, transparent: true, opacity: 0.07, depthWrite: false, emissive: 0x9a4aff, emissiveIntensity: 0.25 }); // I40: cloak shimmer (research #3: never fully invisible)
const bulwarkMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.55, metalness: 0.6, flatShading: true, vertexColors: true, emissive: 0xff8833, emissiveIntensity: 0.25 }); // I40: industrial-slate armored signature
const bulwarkCoreMat = new THREE.MeshStandardMaterial({ color: 0x2a3242, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff5522, emissiveIntensity: 0.6 }); // I40: dark core column (stinger-core idiom)
const bulwarkTeleMat = bulwarkMat.clone(); bulwarkTeleMat.emissive = new THREE.Color(0xff5522); bulwarkTeleMat.emissiveIntensity = 2.0; // I40: heavy-bolt tele (research #3: readable pause)
const bulwarkCoreTeleMat = bulwarkCoreMat.clone(); bulwarkCoreTeleMat.emissiveIntensity = 2.2; // I40: core tele
const hunterMat = new THREE.MeshStandardMaterial({ color: 0x9c5a46, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.3 }); // I41: rust recon-stalker signature (legacy ST-418 palette)
const hunterCoreMat = new THREE.MeshStandardMaterial({ color: 0x4a2a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.6 }); // I41: dark threat-red core (stinger-core idiom)
const hunterTeleMat = hunterMat.clone(); hunterTeleMat.emissive = new THREE.Color(0xff4a2a); hunterTeleMat.emissiveIntensity = 2.0; // I41: dash telegraph (readable pause)
const hunterCoreTeleMat = hunterCoreMat.clone(); hunterCoreTeleMat.emissiveIntensity = 2.4; // I41: core tele
const sentryMat = new THREE.MeshStandardMaterial({ color: 0x8a8f7a, roughness: 0.55, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.2 }); // I42: warm-sage squad-shooter signature (legacy palette)
const sentryBaseMat = new THREE.MeshStandardMaterial({ color: 0x3a3f34, roughness: 0.55, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x1a1a10, emissiveIntensity: 0.3 }); // I42: dark sage spar
const sentryChargeMat = new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.5 }); // I42: charge-node glow (idle)
const sentryChargeTeleMat = sentryChargeMat.clone(); sentryChargeTeleMat.emissiveIntensity = 2.4; // I42: charge/burst tele (the RM-safe cue)
const gunshipHullMat = new THREE.MeshStandardMaterial({ color: 0x334550, roughness: 0.5, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.15 }); // I43: slate heavy-bomber hull
const gunshipNacelleMat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.6, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x1a1a10, emissiveIntensity: 0.3 }); // I43: engine nacelles
const gunshipBayMat = new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xff9a3d, emissiveIntensity: 0.5 }); // I43: payload bay glow (idle)
const gunshipBayTeleMat = gunshipBayMat.clone(); gunshipBayTeleMat.emissiveIntensity = 2.4; // I43: arm/fire tele (the RM-safe cue)
const haulerHullMat = new THREE.MeshStandardMaterial({ color: 0x6e4a28, roughness: 0.55, metalness: 0.45, flatShading: true, vertexColors: true, emissive: 0x2a1808, emissiveIntensity: 0.25 }); // I44: umber ore-truck hull
const haulerSponsonMat = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.6, metalness: 0.45, flatShading: true, vertexColors: true, emissive: 0x0f0a05, emissiveIntensity: 0.3 }); // I44: dark sponsons rails
const haulerHatchMat = new THREE.MeshStandardMaterial({ color: 0x8a5a26, roughness: 0.4, metalness: 0.5, vertexColors: true, emissive: 0xffb45e, emissiveIntensity: 0.5 }); // I44: sponson-bay glow (idle)
const haulerHatchTeleMat = haulerHatchMat.clone(); haulerHatchTeleMat.emissiveIntensity = 2.4; // I44: unloading tele (the RM-safe cue)
const haulerStackMat = new THREE.MeshStandardMaterial({ color: 0x51402c, roughness: 0.7, metalness: 0.35, flatShading: true, vertexColors: true, emissive: 0x000000, emissiveIntensity: 0 }); // I44: cargo stack
const waspHullMat = new THREE.MeshStandardMaterial({ color: 0xb9c34d, roughness: 0.4, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x1a1f06, emissiveIntensity: 0.25 }); // I45: wasp green hull
const waspWingMat = new THREE.MeshStandardMaterial({ color: 0x5a6128, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0d0f04, emissiveIntensity: 0.3 }); // I45: dark wings
const waspNoseMat = new THREE.MeshStandardMaterial({ color: 0xff4a2a, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff4a2a, emissiveIntensity: 0.5 }); // I45: nose glow (idle)
const waspNoseTeleMat = waspNoseMat.clone(); waspNoseTeleMat.emissiveIntensity = 2.4; // I45: lunge tele (the RM-safe cue)
const beaconBaseMat = new THREE.MeshStandardMaterial({ color: 0x2b3540, roughness: 0.6, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x0a0e14, emissiveIntensity: 0.3 }); // I46: dark base hull
const beaconTowerMat = new THREE.MeshStandardMaterial({ color: 0x4a5563, roughness: 0.55, metalness: 0.45, flatShading: true, vertexColors: true, emissive: 0x05070a, emissiveIntensity: 0.2 }); // I46: signal tower
const beaconLampMat = new THREE.MeshStandardMaterial({ color: 0xffb45e, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0xff9030, emissiveIntensity: 0.4 }); // I46: lamp (idle)
const beaconLampTeleMat = beaconLampMat.clone(); beaconLampTeleMat.emissiveIntensity = 2.6; // I46: charge tele (the RM-safe cue)
const sweeperBodyMat = new THREE.MeshStandardMaterial({ color: 0x434a72, roughness: 0.6, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x0b1220, emissiveIntensity: 0.3 }); // I47: cobalt steel hull
const sweeperGreebleMat = new THREE.MeshStandardMaterial({ color: 0x1c2c44, roughness: 0.65, metalness: 0.35, flatShading: true, vertexColors: true, emissive: 0x050a12, emissiveIntensity: 0.2 }); // I47: greeble blocks
const sweeperArcMat = new THREE.MeshStandardMaterial({ color: 0x8fd0ff, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x2a7fb8, emissiveIntensity: 0.5 }); // I47: emitter arc (idle)
const sweeperArcTeleMat = sweeperArcMat.clone(); sweeperArcTeleMat.emissiveIntensity = 2.4; // I47: sweep tele (burns while st2, the RM-safe cue)
const aegisBodyMat = new THREE.MeshStandardMaterial({ color: 0x66a8bc, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x0b1c20, emissiveIntensity: 0.3 }); // I48: ice-cyan hull
export const aegisShieldMat = new THREE.MeshStandardMaterial({ color: 0x8fd8e8, roughness: 0.4, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x2a7fb8, emissiveIntensity: 0.6 }); // I48: shield arc (idle)
export const aegisShieldTeleMat = aegisShieldMat.clone(); aegisShieldTeleMat.emissiveIntensity = 2.4; // I48: negation/stun flash
export const aegisStunMat = aegisShieldMat.clone(); aegisStunMat.emissive = new THREE.Color(0xffe9a8); // I137 G2: aegis STUN state (yellow/white; emissive hard-flickered per frame)
const batterBodyMat = new THREE.MeshStandardMaterial({ color: 0xe280a8, roughness: 0.6, metalness: 0.4, flatShading: true, vertexColors: true, emissive: 0x1c0b10, emissiveIntensity: 0.3 }); // I49: rose hull
export const batterBarrelMat = new THREE.MeshStandardMaterial({ color: 0x5c3346, roughness: 0.45, metalness: 0.5, flatShading: true, vertexColors: true, emissive: 0x200b12, emissiveIntensity: 0.3 }); // I49: gun barrel (idle, low emissive)
export const batterTeleMat = batterBarrelMat.clone(); batterTeleMat.emissive = new THREE.Color(0xff3b30); batterTeleMat.emissiveIntensity = 2.4; // I49: charge tele (burns red-hot while charging, the RM-safe cue)

// I136: per-archetype destruction tint from the signature emissive (single source of truth)
export const ENEMY_FX = {};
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

// I148-C2: data-driven telegraph table for the 10 simple bool-tele types (was: 10 near-identical
// per-type traverse branches in frame()). pairs = interchangeable [base, tele] material sets;
// tele(o) = the per-type FSM-state predicate (identical to the branches this replaces).
// Multi-state (phantom) and animated (carrier/aegis/batter) types keep bespoke branches.
export const TELE_TABLE = {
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
export function applyTelePairs(m, pairs, tele) {
  m.traverse((n) => {
    if (!n.isMesh) return;
    for (let i = 0; i < pairs.length; i++) {
      const b = pairs[i][0], t = pairs[i][1];
      if (n.material === b) { if (tele) n.material = t; return; }
      if (n.material === t) { if (!tele) n.material = b; return; }
    }
  });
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

let _pools = null, _scene = null; // shared pool map + scene, set by createEnemyPools (main.js owns both)

function makeGroupPool(key, count, mat) {
  const meshes = [];
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(procEnemy[key], mat);
    g.add(body);
    g.userData.body = body;
    g.visible = false;
    _scene.add(g);
    meshes.push(g);
  }
  _pools[key] = { meshes, free: meshes.map((_, i) => i), bound: new Map() };
}

export function createEnemyPools(pools, scene) {
  _pools = pools; _scene = scene;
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
}

export function setEnemyGLB(kind, object) {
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
  const p = _pools[kind];
  for (const m of p.meshes) {
    m.remove(m.userData.body); // procedural stand-in; shared geo - no dispose
    m.add(wrap.clone(true));
    m.userData.teleKey = undefined; // I148-C2: GLB swap invalidates the tele gate (fresh meshes carry base mats)
  }
}
