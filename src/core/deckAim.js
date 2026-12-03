// I124 P3: deck aim - the 2.5D combat-deck pointer pipeline.
//
// The pointer (NDC) is cast as a CAMERA ray. The ray resolves to a concrete
// world point: the nearest target collider (ray-sphere, nearest wins) or, if
// it misses, the combat deck (world y=0). The muzzle->point direction is then
// clamped to the weapon cone (a bounded gun sight, never a free cursor) and
// exponentially smoothed. Bullets fly straight muzzle->reticle point.
//
// Pure: no three.js, no DOM. Deterministic given the dt sequence + inputs.
//
// Reuses the aimCone parametric convention (forward = +z, screen-right =
// world -x, screen-up = world +y):
//   dir(yaw, pitch) = (-sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch))
//   yaw = atan2(-v.x, v.z);  pitch = asin(v.y / |v|)
import { CONFIG } from "./config.js";
import { leadDir } from "./leadAim.js"; // I130 P3: closed-form lead aim

function dirFromYawPitch(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp };
}

// Closest t along [o + t*dir] to the sphere (cx,cy,cz,rad). Returns the nearest
// surface point + its t, or null when the ray misses / the sphere is behind.
function raySphere(o, dir, cx, cy, cz, rad) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - rad * rad;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < 0) t = -b + sq;
  if (t < 0) return null;
  return { t, x: o.x + dir.x * t, y: o.y + dir.y * t, z: o.z + dir.z * t };
}

// Create a stateful deck-aim pipeline. The state holds the smoothed yaw/pitch
// so the reticle glides; reset() recentres it on the nose.
export function createDeckAim() {
  const s = { yaw: 0, pitch: 0 };
  return {
    state: s,
    reset() { s.yaw = 0; s.pitch = 0; return this; },
    /**
     * @param {number} dt seconds
     * @param {{x:number,y:number,z:number,lookX:number,lookY:number,lookZ:number,fov:number,aspect:number}} cam
     *        camera pose (fov in RADIANS); look* is the look target.
     * @param {{x:number,y:number}} ndc pointer NDC in [-1,1]
     * @param {{x:number,y:number,z:number}} ship muzzle position
     * @param {Array<{id?:any,x:number,y:number,z:number,r:number}>} targets colliders
     * @param {{maxYaw:number,maxPitch:number,damp:number}} [coneCfg]
     * @returns {{yaw:number,pitch:number,dir:{x:number,y:number,z:number},
     *   point:{x:number,y:number,z:number},range:number,hitId:any,clamped:boolean,
     *   lead:({x:number,y:number,z:number}|null)}}  // I130 P3: lead direction through the moving hit target centre (null when no target)
     */
    step(dt, cam, ndc, ship, targets, coneCfg = CONFIG.aim) {
      // 1. camera ray from pose + NDC
      let fx = cam.lookX - cam.x, fy = cam.lookY - cam.y, fz = cam.lookZ - cam.z;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl; fy /= fl; fz /= fl;
      let rx = -fz, ry = 0, rz = fx; // right = normalize(cross(fwd, up=(0,1,0)))
      const rl = Math.hypot(rx, ry, rz);
      if (rl < 1e-6) { rx = 1; ry = 0; rz = 0; } else { rx /= rl; rz /= rl; }
      let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx; // upv = cross(right, fwd)
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      // I139 P3: roll the camera frame by the rendered camera's world-z roll so the pointer ray
      // matches the ACTUAL rendered (banked) camera. 0/undefined roll = untouched (bit-identical).
      const th = cam.roll || 0;
      if (th !== 0) {
        const cth = Math.cos(th), sth = Math.sin(th);
        const f0 = fx, r0 = rx, u0 = ux;
        fx = f0 * cth - fy * sth; fy = f0 * sth + fy * cth;
        rx = r0 * cth - ry * sth; ry = r0 * sth + ry * cth;
        ux = u0 * cth - uy * sth; uy = u0 * sth + uy * cth;
      }
      const tf = Math.tan((cam.fov || 1) * 0.5);
      const px = (ndc.x || 0) * (cam.aspect || 1) * tf, py = (ndc.y || 0) * tf;
      let dx = fx + px * rx + py * ux;
      let dy = fy + px * ry + py * uy;
      let dz = fz + px * rz + py * uz;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const ox = cam.x, oy = cam.y, oz = cam.z;

      // 2. resolve: nearest target sphere, else the deck plane y=0
      let hx = null, hy = 0, hz = null, hitId = null, bestT = Infinity, hitTgt = null; // I130 P3: keep the hit TARGET (not just its surface point) for lead aim
      for (const t of (targets || [])) {
        const h = raySphere({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, t.x, t.y, t.z, (t.r == null ? 0.5 : t.r));
        if (h && h.t < bestT) { bestT = h.t; hx = h.x; hy = h.y; hz = h.z; hitId = (t.id == null ? null : t.id); hitTgt = t; }
      }
      // I147 P1: aim snap - the strict ray missed every collider, but if it passed within the
      // snap cone (rad) of a target CENTRE (ahead of the camera only) the player MEANT that
      // target: resolve to it so the shot hits what the reticle reads as pointing at.
      // Resolution point = ray-sphere with the inflated radius (r + snapPad), else the centre.
      // snap = 0 -> bit-identical legacy path. Deterministic: inclusive cone gate, min-angle
      // via strict <, field order first-wins. Powerups never snap; behind-camera never snaps.
      // I147 P1b (erratum vs the frozen scope check, recorded in production/iterations.md):
      // snap is GATED to the combat arena (|t.x - ship.x| <= flight.halfW + 1) - without it a
      // screen-edge ray (49 deg off axis) lands inside the 9 deg cone of an OFF-ARENA rock
      // (x=+60) and kills it, breaking the I134 bounded gun-sight pin. Off-arena rocks keep
      // the legacy free-aim bounds; in-arena rocks get point = hit.
      let snapped = false;
      const snapCone = (coneCfg.snap == null ? 0 : coneCfg.snap) || 0;
      if (hx === null && snapCone > 0) {
        let snapTgt = null, snapId = null, bestAng = Infinity;
        const snapHalfW = (coneCfg.snapHalfW == null ? CONFIG.flight.bounds.halfW + 1 : coneCfg.snapHalfW);
        for (const t of (targets || [])) {
          if (t.kind === "powerup") continue;
          if (Math.abs(t.x - ship.x) > snapHalfW) continue; // I147 P1b: off-arena never snaps
          const wx = t.x - ox, wy = t.y - oy, wz = t.z - oz;
          const wl = Math.hypot(wx, wy, wz) || 1;
          const fwd = wx * dx + wy * dy + wz * dz;
          if (fwd <= 0) continue;
          const ang = Math.acos(Math.min(1, fwd / wl));
          if (ang > snapCone) continue;
          if (ang < bestAng) { bestAng = ang; snapTgt = t; snapId = (t.id == null ? null : t.id); }
        }
        if (snapTgt !== null) {
          snapped = true;
          hitTgt = snapTgt;
          hitId = snapId;
          const sr = (snapTgt.r == null ? 0.5 : snapTgt.r) + (coneCfg.snapPad == null ? 0 : coneCfg.snapPad);
          const h2 = raySphere({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, snapTgt.x, snapTgt.y, snapTgt.z, sr);
          if (h2) { hx = h2.x; hy = h2.y; hz = h2.z; }
          else { hx = snapTgt.x; hy = snapTgt.y; hz = snapTgt.z; }
        }
      }
      if (hx === null && Math.abs(dy) > 1e-6) {
        const td = (0 - oy) / dy;
        if (td > 0) { hx = ox + dx * td; hy = 0; hz = oz + dz * td; }
      }
      // 3. fallback (parallel-to-deck / behind): 90u ahead on the deck
      if (hx === null) { hx = ship.x; hy = 0; hz = ship.z + 90; }

      // 4. muzzle -> resolved point
      const vx = hx - ship.x, vy = hy - ship.y, vz = hz - ship.z;
      const vl = Math.hypot(vx, vy, vz) || 1;
      const R = vl;
      const tYaw = Math.atan2(-vx, vz);
      const tPitch = Math.asin(Math.max(-1, Math.min(1, vy / vl)));

      // 5. cone clamp (I130 P1: a LOCKED target - the ray resolved a collider - gets the wider
      //    lockCone so any in-arena rock is reachable; deck-plane points keep the legacy bounded sight)
      const effCone = (hitTgt !== null && coneCfg.lockCone) ? Object.assign({}, coneCfg, coneCfg.lockCone) : coneCfg;
      const cYaw = Math.max(-effCone.maxYaw, Math.min(effCone.maxYaw, tYaw));
      const cPitch = Math.max(-effCone.maxPitch, Math.min(effCone.maxPitch, tPitch));
      const clamped = Math.abs(cYaw - tYaw) > 1e-9 || Math.abs(cPitch - tPitch) > 1e-9;

      // 6. exponential smoothing toward the clamped target (frame-rate independent)
      const k = 1 - Math.exp(-((coneCfg.damp == null ? 14 : coneCfg.damp) * (dt || 0)));
      s.yaw += (cYaw - s.yaw) * k;
      s.pitch += (cPitch - s.pitch) * k;

      // 7. final gun direction from the smoothed yaw/pitch
      const dir = dirFromYawPitch(s.yaw, s.pitch);

      // 8. range: where this gun ray reaches the combat deck. When the resolved
      //    point is on the deck this equals the muzzle->point distance R; when
      //    the pitch is clamped steep it yields the altitude min-aimable range
      //    (h / tan(maxPitch)). At/near deck level fall back to R.
      let range;
      if (ship.y > 0.25 && dir.y < -1e-4) range = -ship.y / dir.y;
      else range = R;
      range = Math.max(8, Math.min(90, range));

      // 9. the constrained reticle point (what the bullets actually fly toward)
      const point = { x: ship.x + dir.x * range, y: ship.y + dir.y * range, z: ship.z + dir.z * range };

      // 10. I130 P3: closed-form lead aim through the moving hit target centre. The bullet is
      //     fired with WORLD velocity shipVel + d * cannon.speed from the centreline muzzle
      //     (twin offset mirrored -> x=0); leadDir solves d so the trajectory passes the
      //     target centre exactly. null when no target (deck free-aim keeps ra.dir).
      let lead = null;
      if (hitTgt !== null) {
        const CCM = CONFIG.combat.cannon;
        lead = leadDir({ x: ship.x, y: ship.y + CCM.muzzle.y, z: ship.z + CCM.muzzle.z }, { x: ship.vx || 0, y: ship.vy || 0, z: ship.vz || 0 }, hitTgt, CCM.speed);
      }

      return { yaw: s.yaw, pitch: s.pitch, dir, point, range, hitId, clamped, lead, snapped }; // I147 P1: snapped = a snap pass resolved the target
    }
  };
}
