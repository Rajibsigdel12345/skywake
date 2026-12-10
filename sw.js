// ST-319 (I348): Void Runner service worker (root scope in dist - scripts/build.mjs copies
// public/sw.js -> dist/sw.js so its scope covers index.html + src + vendor + assets + public).
// Versioned cache-first: the app is an import-map module graph (no bundle), so the shell is
// precached and every same-origin GET is runtime-cached after the first online load;
// navigation is network-first with a cached-shell offline fallback. Dev/probes never register
// this - registration is prod-gated in src/main.js via <meta vr-build=prod> (R-E37-2).
// I148-B1: build.mjs STAMPS this file in dist/ - CACHE gets a content-hash version over every
// dist file (auto-invalidation on deploy) and PRECACHE gets the injected boot-shell list
// (index + src + vendor + public). The placeholders below are dev-only; dev never registers the SW.
const CACHE = 'vr-shell-f34ed72e'; // I148-B1: content-hash stamped by build.mjs
const PRECACHE = ["./","./index.html","./public/favicon.svg","./public/icon-192.png","./public/icon-512.png","./public/manifest.webmanifest","./public/sw.js","./src/core/aimCone.js","./src/core/asteroidField.js","./src/core/boss.js","./src/core/cameraRig.js","./src/core/campaignSave.js","./src/core/chimeScale.js","./src/core/combat.js","./src/core/config.js","./src/core/deckAim.js","./src/core/destruction.js","./src/core/encounters.js","./src/core/enemies.js","./src/core/flight.js","./src/core/graze.js","./src/core/hazardPips.js","./src/core/hudFade.js","./src/core/landmarkAtmo.js","./src/core/landmarks.js","./src/core/leadAim.js","./src/core/levels.js","./src/core/loadout.js","./src/core/math.js","./src/core/menuState.js","./src/core/musicStems.js","./src/core/onboarding.js","./src/core/overflight.js","./src/core/powerups.js","./src/core/radar.js","./src/core/rng.js","./src/core/runStats.js","./src/core/segmentSeed.js","./src/core/targeting.js","./src/core/telegraph.js","./src/core/timeAttack.js","./src/core/zones.js","./src/main.js","./src/render/assetLoader.js","./src/render/audio.js","./src/render/enemyVisuals.js","./src/render/geoUtils.js","./src/render/hud.js","./src/render/powerupMesh.js","./vendor/jsm/libs/meshopt_decoder.module.js","./vendor/jsm/loaders/GLTFLoader.js","./vendor/jsm/postprocessing/EffectComposer.js","./vendor/jsm/postprocessing/MaskPass.js","./vendor/jsm/postprocessing/OutputPass.js","./vendor/jsm/postprocessing/Pass.js","./vendor/jsm/postprocessing/RenderPass.js","./vendor/jsm/postprocessing/ShaderPass.js","./vendor/jsm/postprocessing/UnrealBloomPass.js","./vendor/jsm/shaders/CopyShader.js","./vendor/jsm/shaders/LuminosityHighPassShader.js","./vendor/jsm/shaders/OutputShader.js","./vendor/jsm/tsl/display/BloomNode.js","./vendor/jsm/tsl/display/ChromaticAberrationNode.js","./vendor/jsm/tsl/display/DepthOfFieldNode.js","./vendor/jsm/tsl/display/FilmNode.js","./vendor/jsm/tsl/display/GaussianBlurNode.js","./vendor/jsm/tsl/display/LensflareNode.js","./vendor/jsm/utils/BufferGeometryUtils.js","./vendor/jsm/utils/SkeletonUtils.js","./vendor/three.core.js","./vendor/three.module.js","./vendor/three.tsl.js","./vendor/three.webgpu.js"]; // I148-B1: boot-shell precache injected by build.mjs

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('vr-shell-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
