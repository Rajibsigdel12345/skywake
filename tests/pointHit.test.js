// I134 P1: Point = Hit, end-to-end (the user scenario pinned as a chain).
//
// User direction: flat combat deck - 'if I point and hit at one it will get
// hit'; depth must read as approach / pass-by, not a vertical axis. This file
// pins the EXACT browser chain as one deterministic run:
//
//   chase camera pose (CameraRig, converged)
//     -> pinhole projection of the rock centre -> pointer NDC
//     -> deckAim.step (camera-ray collider resolve + cone clamp + lead aim)
//     -> combat.step (aim-fed twin bolts) -> field.damage -> rock destroyed
//
// Pure core: no three.js, no DOM. The projection helper below is test-local
// (the browser has its own three.js projection for the reticle); it mirrors
// deckAim.step's basis math (right = cross(fwd, up=(0,1,0))) and the
// pointerNdc convention (y up, [-1,1]).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { FlightController } from '../src/core/flight.js';
import { Combat } from '../src/core/combat.js';
import { AsteroidField } from '../src/core/asteroidField.js';
import { CameraRig } from '../src/core/cameraRig.js';
import { createDeckAim } from '../src/core/deckAim.js';
import { RNG } from '../src/core/rng.js';

const DT = 1 / 60;
const ASPECT = 16 / 9; // the deckAim test convention

function shipOf(f) {
  return { x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.speed, speed: f.speed, radius: CONFIG.ship.radius };
}

// Pinhole projection of a world point into camera NDC (y up).
function projectNdc(cam, px, py, pz) {
  let fx = cam.lookX - cam.x, fy = cam.lookY - cam.y, fz = cam.lookZ - cam.z;
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-6) { rx = 1; ry = 0; rz = 0; } else { rx /= rl; rz /= rl; }
  let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
  const dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
  const zv = dx * fx + dy * fy + dz * fz;
  if (zv <= 0) return null;
  const xv = dx * rx + dy * ry + dz * rz;
  const yv = dx * ux + dy * uy + dz * uz;
  const tf = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
  return { x: xv / (zv * tf * ASPECT), y: yv / (zv * tf) };
}

function camOf(rig) {
  return { x: rig.x, y: rig.y, z: rig.z, lookX: rig.lookX, lookY: rig.lookY, lookZ: rig.lookZ, fov: rig.fov(), aspect: ASPECT };
}

// Run the full chain: the chase rig converges (240 frames @ 60 fps,
// smoothing 7 -> residual ~1e-11; the rig is z-invariant so the converged
// pose is exact), then the rock (crafted deck-relative) is aimed at from its
// projected screen position every frame while firing.
function runChain({ seed, rock, frames, pointer }) {
  const flight = new FlightController();
  const field = new AsteroidField();
  field.reset(seed);
  field.nextSeg = 999999; // crafted world only (no natural segment spawns)
  const combat = new Combat();
  const rig = new CameraRig();
  const deckAim = createDeckAim();
  for (let i = 0; i < 240; i++) {
    flight.step(DT, {});
    rig.step(DT, { x: flight.x, y: flight.y, z: flight.z, bank: flight.bank }, false);
  }
  const rockObj = field.makeAsteroid(rock.size, flight.x + rock.dx, 0, flight.z + rock.dz, rock.vx || 0, 0, rock.vz || 0, new RNG(seed + 1));
  field.items.push(rockObj);
  let destroyedAt = -1;
  let last = null;
  let leadFrames = 0;
  for (let f = 0; f < frames; f++) {
    const cam = camOf(rig);
    const ndc = pointer(cam, rockObj);
    const targets = [];
    for (const o of field.items) if (!o.dead) targets.push({ x: o.x, y: o.y, z: o.z, r: o.radius, id: o.id, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0 });
    const ra = deckAim.step(DT, Object.assign({}, cam, { fov: cam.fov * Math.PI / 180 }), ndc, { x: flight.x, y: flight.y, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.speed }, targets);
    last = ra;
    if (ra.lead) leadFrames++;
    const aim = ra.lead || ra.dir;
    const ev = combat.step(DT, shipOf(flight), field, { fire: true, aim });
    if (destroyedAt < 0 && ev.destroyed.some((d) => d.id === rockObj.id)) destroyedAt = f;
    flight.step(DT, {});
    field.step(DT, shipOf(flight));
    if (rockObj.dead) { field.step(DT, shipOf(flight)); break; } // let the cull run
  }
  return { rock: rockObj, destroyedAt, last, leadFrames };
}

test('I134 P1: point = hit - a static on-axis deck rock dies when aimed at its screen position', () => {
  const r = runChain({
    seed: 134, frames: 180,
    rock: { size: 'M', dx: 0, dz: 30, vx: 0, vz: 0 },
    pointer: (cam, o) => projectNdc(cam, o.x, o.y, o.z),
  });
  assert.ok(r.destroyedAt >= 0, 'the rock is destroyed');
  assert.ok(r.destroyedAt < 120, 'killed inside two seconds');
  assert.ok(r.leadFrames > 0, 'the lead aim locked the collider while live');
  assert.ok(r.last.clamped === false, 'an on-axis rock is inside the gun sight cone');
});

test('I134 P1: point = hit - a fast closing, drifting rock dies via the lead aim (deterministic)', () => {
  const cfg = {
    seed: 909, frames: 240,
    rock: { size: 'M', dx: 6, dz: 34, vx: -4, vz: -18 },
    pointer: (cam, o) => projectNdc(cam, o.x, o.y, o.z),
  };
  const a = runChain(cfg);
  const b = runChain(cfg);
  assert.ok(a.destroyedAt >= 0, 'the moving rock is destroyed');
  assert.equal(a.destroyedAt, b.destroyedAt, 'the kill frame is deterministic');
  assert.ok(a.leadFrames > 0, 'lead aim was live on the locked collider');
});

test('I134 P1: point = hit - an arena-edge off-axis rock (x = +13, inside bounds halfW 14) dies', () => {
  const r = runChain({
    seed: 77, frames: 240,
    rock: { size: 'S', dx: 13, dz: 30, vx: 0, vz: -10 },
    pointer: (cam, o) => projectNdc(cam, o.x, o.y, o.z),
  });
  assert.ok(r.destroyedAt >= 0, 'the arena-edge rock is destroyed');
});

test('I134 P1: bounded gun sight - an off-arena rock (x = +60) survives full-screen-edge free aim', () => {
  const r = runChain({
    seed: 515, frames: 300,
    rock: { size: 'S', dx: 60, dz: 30, vx: 0, vz: 0 },
    // the rock is off-screen (ndc |x| > 1); the player pushes to the screen
    // edge on its side - the best possible free-aim at it
    pointer: (cam, o) => { const n = projectNdc(cam, o.x, o.y, o.z); return { x: n && n.x < 0 ? -1 : 1, y: 0 }; },
  });
  assert.ok(r.destroyedAt < 0, 'no pointer position on screen can hit an off-arena rock');
  assert.ok(!r.rock.dead, 'the rock survives the full run');
  assert.ok(r.last.clamped === true, 'screen-edge free aim pins to the legacy cone (bounded gun sight)');
});
