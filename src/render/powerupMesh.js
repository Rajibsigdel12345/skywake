// Skywake - power-up rendering (I92). 3D forward-flight port of the Void Runner
// 2D powerupMesh.js (E:\Game, ST-020). Drops live at flat x/y/z in the flight
// corridor (no floor bob); pooled meshes + shared per-type geo/materials.
// Distinct silhouette + color per type, colorblind letter badge (R/S/H/B/M/O/T)
// as a billboard sprite above each drop so a pickup reads by letter, not just
// shape + color. Zero per-frame allocation.
import * as THREE from 'three';
import { CONFIG } from '../core/config.js';

// Colorblind-friendly letter badge - draws a letter on a small canvas,
// used as a billboard sprite above each power-up.
function letterTexture(letter, ringHex) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,10,22,0.80)';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = ringHex;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 68px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const TYPES = {
  rapid:  { color: 0xffc300, emissive: 0x7a5a00, make: () => new THREE.OctahedronGeometry(0.45) },
  spread: { color: 0xff9f43, emissive: 0x7a4a00, make: () => new THREE.ConeGeometry(0.35, 0.85, 3) },
  shield: { color: 0x53d8ff, emissive: 0x0e5a75, make: () => new THREE.TorusGeometry(0.34, 0.13, 3, 6) },
  bomb:   { color: 0xffa84a, emissive: 0x7a4210, make: () => new THREE.BoxGeometry(0.58, 0.58, 0.58) },
  magnet: { color: 0x69f0ae, emissive: 0x0f5c37, make: () => new THREE.TorusGeometry(0.29, 0.13, 6, 10, Math.PI) },
  overdrive: { color: 0xff4dd8, emissive: 0x6d0f52, make: () => new THREE.CylinderGeometry(0.42, 0.42, 0.3, 6) },
  slowmo: { color: 0x9fe8ff, emissive: 0x1a5a7a, make: () => new THREE.IcosahedronGeometry(0.45) },
};

const LETTERS = { rapid: 'R', spread: 'S', shield: 'H', bomb: 'B', magnet: 'M', overdrive: 'O', slowmo: 'T' };

export function createPowerupRenderer(scene) {
  const max = 4; // pool headroom over maxActiveDrops
  const geos = {}, mats = {};
  const glbGeo = {}; // I148-FU2: per-type GLB emblem geometry, swapped in when the asset resolves (E:\Game I211 pattern restored)
  for (const [t, def] of Object.entries(TYPES)) {
    geos[t] = def.make();
    { // white value identity for the procedural fallback geos (material uses vertexColors)
      const col = new Float32Array(geos[t].attributes.position.count * 3).fill(1);
      geos[t].setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    mats[t] = new THREE.MeshStandardMaterial({
      color: def.color, emissive: def.emissive, emissiveIntensity: 0.9,
      roughness: 0.35, metalness: 0.15, vertexColors: true,
    });
  }
  const pool = [];
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geos.rapid, mats.rapid);
    m.visible = false;
    scene.add(m);
    pool.push(m);
  }

  // Letter badges - one shared SpriteMaterial per type (shared canvas texture),
  // pooled to the mesh size; depthTest off so the label always reads.
  const badgeMats = {};
  for (const tt of Object.keys(TYPES)) {
    const ringHex = '#' + TYPES[tt].color.toString(16).padStart(6, '0');
    badgeMats[tt] = new THREE.SpriteMaterial({ map: letterTexture(LETTERS[tt], ringHex), transparent: true, depthTest: false });
  }
  const badges = [];
  for (let i = 0; i < max; i++) {
    const s = new THREE.Sprite(badgeMats.rapid);
    s.scale.set(0.7, 0.7, 1);
    s.renderOrder = 5;
    s.visible = false;
    scene.add(s);
    badges.push(s);
  }

  let t = 0;
  function sync(powerups, dt) {
    t += dt;
    let i = 0;
    for (const d of powerups.drops) {
      if (d.dead || i >= max) continue;
      const idx = i++;
      const m = pool[idx];
      m.geometry = glbGeo[d.type] || geos[d.type]; // I148-FU2: GLB emblem when loaded
      m.material = mats[d.type];
      m.position.set(d.x, d.y, d.z); // I92 3D: drops at flat corridor coords (no floor bob)
      m.rotation.y = t * 1.4 + d.id;
      m.rotation.x = d.type === 'shield' ? Math.PI / 2.6 : 0;
      const fade = Math.max(0, Math.min(1, d.life / CONFIG.powerup.fadeTime));
      const pulse = (1 + Math.sin(t * 3.1 + d.id * 1.7) * 0.07) * fade;
      m.scale.setScalar(Math.max(0.001, pulse));
      m.visible = true;
      const b = badges[idx]; // letter badge above the orb (always readable)
      b.material = badgeMats[d.type];
      b.position.set(d.x, d.y + 0.72, d.z); // I92 3D: badge above the orb in corridor space
      b.scale.set(0.7 * fade, 0.7 * fade, 1);
      b.visible = fade > 0.02;
    }
    for (; i < max; i++) { pool[i].visible = false; badges[i].visible = false; }
  }

  // Swap a type's geometry to its GLB emblem (first mesh of the loaded scene). I148-FU2 restored
  // (E:\Game I211 pattern). In-code per-type materials stay authoritative (GLB materials unused); a
  // no-COLOR_0 GLB is kept safe under vertexColors by the white-identity guard (the 7 restored
  // emblems all carry grayscale COLOR_0 shading bakes - measured WITH MEASUREMENT).
  function setGLB(type, obj) {
    let g = null;
    obj.traverse((o) => {
      if (!g && o.isMesh) g = o.geometry;
    });
    if (!g) return;
    if (!g.hasAttribute('color')) {
      const col = new Float32Array(g.attributes.position.count * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    glbGeo[type] = g;
  }
  function glbTypes() { return Object.keys(glbGeo); } // I148-FU2: smoke probe surface (resolved emblem types)

  return { sync, pool, badges, setGLB, glbTypes };
}
