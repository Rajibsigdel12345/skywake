// Void Runner Flight - Phase 2 entry: forward flight through a deterministic
// asteroid/comet world. The ship auto-flies forward with 2-axis steering; the
// world streams in fixed segments ahead and recycles behind; ramming an asteroid
// fragments it (Asteroids lineage). Placeholder procedural rocks + comets render
// now; the ship v10 + asteroid + comet GLB swap is I4 (zero dist bytes - the
// assets are already migrated into dist/).
import * as THREE from "three";
import { CONFIG } from "./core/config.js";
import { FlightController } from "./core/flight.js";
import { CameraRig } from "./core/cameraRig.js";
import { AsteroidField } from "./core/asteroidField.js";
import { RNG } from "./core/rng.js";

// ---------- renderer + scene ----------
const app = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060f);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 600);

// Skybox (fails soft to the background color).
new THREE.TextureLoader().load(
  "./assets/skybox_equirect.jpg",
  (tex) => { tex.mapping = THREE.EquirectangularReflectionMapping; scene.background = tex; },
  undefined,
  () => { /* keep the color background */ }
);

// ---------- lights ----------
const dir = new THREE.DirectionalLight(0xbfd4ff, 1.4);
dir.position.set(6, 10, 8);
scene.add(dir);
scene.add(new THREE.AmbientLight(0x223344, 1.2));

// ---------- starfield (fixed in world; z-wrapped for the endless corridor) ----------
const STARS = 900, STAR_BEHIND = 250, STAR_SPAN = 600;
const starPos = new Float32Array(STARS * 3);
const starRng = new RNG(1234567);
for (let i = 0; i < STARS; i++) {
  starPos[i * 3] = starRng.range(-300, 300);
  starPos[i * 3 + 1] = starRng.range(-250, 250);
  starPos[i * 3 + 2] = starRng.range(-STAR_BEHIND, STAR_SPAN - STAR_BEHIND);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
  color: 0xcfe0ff, size: 0.7, transparent: true, opacity: 0.85, depthWrite: false,
}));
stars.frustumCulled = false;
scene.add(stars);

// ---------- placeholder ship (the ship v10 GLB swap is I4) ----------
function buildShip() {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, roughness: 0.45, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a4656, roughness: 0.6, metalness: 0.5 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x1b3a55, emissive: 0x35c8ff, emissiveIntensity: 1.6, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.6, 10), hull);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 10), hull);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 2.0;
  g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.5), dark);
  wing.position.set(0, -0.1, 0.2);
  g.add(wing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 1.2), dark);
  fin.position.set(0, 0.7, -1.0);
  g.add(fin);
  const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 10), glow);
  eng.rotation.x = Math.PI / 2;
  eng.position.z = -1.6;
  g.add(eng);
  const light = new THREE.PointLight(0x46c8ff, 8, 18, 2);
  light.position.set(0, 0, -2.2);
  g.add(light);
  return g;
}
const shipMesh = buildShip();
scene.add(shipMesh);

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
  return geo;
}
const cometGeo = new THREE.OctahedronGeometry(1, 0);
cometGeo.scale(0.7, 0.7, 2.4);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 0.95, metalness: 0.05 });
const cometMat = new THREE.MeshStandardMaterial({ color: 0x1b3a55, emissive: 0x35c8ff, emissiveIntensity: 1.1, roughness: 0.4, metalness: 0.3 });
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
makePool("L", 18, rockGeo(0), rockMat);
makePool("M", 18, rockGeo(1), rockMat);
makePool("S", 18, rockGeo(2), rockMat);
makePool("C", 6, cometGeo, cometMat);

// ---------- simulation ----------
const SEED = (Date.now() % 1000000007) | 0;
const flight = new FlightController();
const rig = new CameraRig();
const field = new AsteroidField();
field.reset(SEED);

// ---------- HUD ----------
function el(style) {
  const d = document.createElement("div");
  d.style.cssText = style;
  document.body.appendChild(d);
  return d;
}
const hudTL = el("position:fixed;top:12px;left:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#cfe0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);");
const hudTR = el("position:fixed;top:12px;right:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#8fd0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);text-align:right;");
const hint = el("position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:10;pointer-events:none;font:13px/1.4 Consolas,monospace;color:rgba(207,224,255,.75);text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;");
hint.textContent = "WASD / arrows steer  -  SHIFT boost  -  R restart  -  ESC pause";
const pauseOv = el("position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:20;background:rgba(4,6,15,.55);font:700 28px Consolas,monospace;color:#cfe0ff;letter-spacing:.2em;");
pauseOv.textContent = "PAUSED - ESC TO RESUME";
const flashEl = document.getElementById("flash");

// ---------- input + restart ----------
const keys = new Set();
let paused = false;
let flashOp = 0;
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Escape") {
    paused = !paused;
    pauseOv.style.display = paused ? "flex" : "none";
    return;
  }
  if (e.code === "KeyR") { restart(); return; }
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

function restart() {
  flight.reset();
  rig.reset();
  field.reset(SEED);
  flashOp = 0;
  paused = false;
  pauseOv.style.display = "none";
}

// ---------- loop ----------
let last = performance.now() / 1000;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 1 / 30);
  last = now;
  if (!paused) {
    flight.step(dt, {
      left: keys.has("KeyA") || keys.has("ArrowLeft"),
      right: keys.has("KeyD") || keys.has("ArrowRight"),
      up: keys.has("KeyW") || keys.has("ArrowUp"),
      down: keys.has("KeyS") || keys.has("ArrowDown"),
      boost: keys.has("ShiftLeft") || keys.has("ShiftRight"),
    });
    const hits = field.step(dt, { x: flight.x, y: flight.y, z: flight.z, radius: CONFIG.ship.radius });
    if (hits.length) flashOp = 1;
    rig.step(dt, { x: flight.x, y: flight.y, z: flight.z, bank: flight.bank });
  }
  // render side
  camera.position.set(rig.x, rig.y, rig.z);
  camera.lookAt(rig.lookX, rig.lookY, rig.lookZ);
  shipMesh.position.set(flight.x, flight.y, flight.z);
  shipMesh.rotation.z = flight.bank;
  // bind hazards to pools by stable id (per-class geometry -> no 1:1 index map)
  const seen = new Set();
  for (const o of field.items) {
    seen.add(o.id);
    const p = pools[o.kind === "comet" ? "C" : o.size];
    let idx = p.bound.get(o.id);
    if (idx === undefined) { idx = p.free.pop(); if (idx === undefined) continue; p.bound.set(o.id, idx); }
    const m = p.meshes[idx];
    m.visible = true;
    m.position.set(o.x, o.y, o.z);
    m.scale.setScalar(o.radius);
    if (o.kind === "comet") m.rotation.set(0, 0, o.rot * 0.3);
    else m.rotation.set(o.rot * 0.7, o.rot, 0);
  }
  for (const key of Object.keys(pools)) {
    const p = pools[key];
    for (const [id, idx] of p.bound) {
      if (!seen.has(id)) { p.meshes[idx].visible = false; p.bound.delete(id); p.free.push(idx); }
    }
  }
  const cz = camera.position.z;
  let dirty = false;
  for (let i = 0; i < STARS; i++) {
    const z = starPos[i * 3 + 2];
    if (z < cz - STAR_BEHIND) { starPos[i * 3 + 2] = z + STAR_SPAN; dirty = true; }
  }
  if (dirty) starGeo.attributes.position.needsUpdate = true;
  if (flashOp > 0) {
    flashEl.style.opacity = String(flashOp);
    flashOp = Math.max(0, flashOp - dt * 1.6);
  }
  hudTL.textContent = "Z " + Math.round(flight.z) + "   SPD " + flight.speed.toFixed(1) + "   H " + field.items.length;
  hudTR.textContent = flight.boosting ? "BOOST" : flight.boostReady ? "BOOST READY" : "BOOST " + Math.max(0, flight.boostCd).toFixed(1) + "s";
  renderer.render(scene, camera);
}
frame();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Service worker in prod builds only (carried rule from the old main).
{
  const meta = document.querySelector("meta[name=vr-build]");
  if (meta && meta.content === "prod" && "serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("./sw.js").catch(() => {}); });
  }
}