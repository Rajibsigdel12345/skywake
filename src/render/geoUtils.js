// I148-D1: shared GLB geometry helpers extracted from src/main.js (I148-L5) - pure THREE
// utilities used by the ship/cockpit/hazard/landmark/boss GLB swaps AND the enemy visual
// layer (enemyVisuals.js). No game imports; no cycles.
import * as THREE from "three";

export function ensureWhiteColors(geo) {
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

export function unitSphereGeo(geo) {
  const box = new THREE.Box3().setFromBufferAttribute(geo.attributes.position);
  const c = box.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  geo.computeBoundingSphere();
  const s = 1 / geo.boundingSphere.radius;
  geo.scale(s, s, s);
  return geo;
}
