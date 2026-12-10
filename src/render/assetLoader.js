// Void Runner Flight - asset loader (I4). Fire-and-forget async load of the
// twenty-eight GLBs (ship v10 + asteroid L/M/S + B silhouette variants + comet +
// Warden boss + drone/stinger/seeker/flyer/golden_rock/splitter/artillery enemies) in assets/ with procedural fallback: the render layer starts
// procedural and each asset swaps in (via onAsset) as it resolves. A failed
// load warns and keeps the procedural stand-in - no boot gate (E:\Game I104
// pattern, trimmed to the flight asset set).
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"; // EXT_meshopt_compression (carried from E:\Game I609)

const ASSETS = {
  ship: "assets/ship.glb",
  rockL: "assets/asteroid_L.glb",
  rockM: "assets/asteroid_M.glb",
  rockS: "assets/asteroid_S.glb",
  rockL_B: "assets/asteroid_L_B.glb",
  rockM_B: "assets/asteroid_M_B.glb",
  rockS_B: "assets/asteroid_S_B.glb",
  rockComet: "assets/asteroid_comet.glb",
  drone: "assets/drone.glb",
  stinger: "assets/stinger.glb",
  seeker: "assets/seeker.glb",
  flyer: "assets/flyer.glb",
  boss: "assets/boss.glb",
  bossArchon: "assets/boss_archon.glb", // I148-E: L5 THE ARCHON mesh (zenith violet; renders for mesh archon variants)
  goldenRock: "assets/golden_rock.glb", // I23
  splitter: "assets/splitter.glb", // I25
  artillery: "assets/artillery.glb", // I27
  carrier: "assets/carrier.glb", // I29
  phantom: "assets/enemy_phantom.glb", // I40 (E:/Game I635 remaster: 8,230 t)
  bulwark: "assets/enemy_bulwark.glb", // I40 (E:/Game I616 remaster: 7,408 t)
  hunter: "assets/enemy_hunter.glb", // I41 (E:/Game ST-418 legacy: 3,366 t)
  sentry: "assets/enemy_sentry.glb", // I42 (E:/Game E68 remaster: 2,934 t)
  gunship: "assets/enemy_gunship.glb", // I43 (E:/Game E84 remaster: 4,912 t)
  hauler: "assets/enemy_hauler.glb", // I44 (E:/Game E69 remaster v4: 7,722 t)
  wasp: "assets/enemy_wasp.glb", // I45 (E:/Game I509 remaster: 4,020 t)
  beacon: "assets/enemy_beacon.glb", // I46 (E:/Game I554 remaster: 4,830 t)
  sweeper: "assets/enemy_sweeper.glb", // I47 (E:/Game I617 remaster: 4,004 t)
  aegis: "assets/enemy_aegis.glb", // I48 (E:/Game ST-666 legacy: 2,046 t)
  batter: "assets/enemy_batter.glb", // I49 (E:/Game ST-665 legacy: 2,176 t)
  debrisChunk: "assets/debris_chunk.glb", // I60 dressing (already in dist)
  debrisSliver: "assets/debris_sliver.glb", // I60 dressing (already in dist)
  puRapid: "assets/powerup_rapid.glb", // I148-FU2: powerup emblem GLBs restored from git history + wired (E:\Game I211 pattern; the I148-L1 deletion removed a dead setGLB path + its orphan assets)
  puSpread: "assets/powerup_spread.glb",
  puShield: "assets/powerup_shield.glb",
  puBomb: "assets/powerup_bomb.glb",
  puMagnet: "assets/powerup_magnet.glb",
  puOverdrive: "assets/powerup_overdrive.glb",
  puSlowmo: "assets/powerup_slowmo.glb",
  landmark0: "assets/landmark_beltgate.glb", // I109 per-sector scrolling landmark L1
  landmark1: "assets/landmark_gravecomet.glb", // I109 L2
  landmark2: "assets/landmark_brokenstation.glb", // I109 L3
  landmark3: "assets/landmark_dominiongate.glb", // I109 L4
  landmark4: "assets/landmark_mothership.glb", // I109 L5
};

export function createAssetLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder); // decode the meshopt-compressed buffer views
  const ready = {};
  const listeners = [];

  function notify(name, entry) {
    for (const fn of listeners) fn(name, entry);
  }

  function loadOne(name, url) {
    return new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          const entry = { object: gltf.scene, ready: true };
          ready[name] = entry;
          notify(name, entry);
          resolve(entry);
        },
        undefined,
        (err) => {
          console.warn("assetLoader: failed to load " + url, err);
          const entry = { object: null, ready: false };
          ready[name] = entry;
          notify(name, entry);
          resolve(entry); // never reject: procedural fallback stays
        }
      );
    });
  }

  async function loadAll() {
    await MeshoptDecoder.ready; // wasm ready before the decode burst
    return Promise.all(Object.keys(ASSETS).map((n) => loadOne(n, ASSETS[n])));
  }

  function onAsset(fn) {
    listeners.push(fn);
    for (const n of Object.keys(ready)) fn(n, ready[n]); // replay already-ready
  }

  function get(name) {
    return ready[name] || null;
  }

  return { loadAll, onAsset, get, names: Object.keys(ASSETS) };
}