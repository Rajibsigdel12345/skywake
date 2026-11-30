// Void Runner Flight - chase + cockpit camera rig (I38; I76: look-target full altitude follow yLookFollow + chase bank roll chaseBank).
// Pure: no three.js, no DOM.
//
// CHASE (I1, doc section 3): a constant-rig exponential follower: at constant
// ship speed every offset converges to a constant and stays invariant (doc 3.6:
// do not let camera movement make aiming unpredictable). The z offset of the
// ship never enters the recurrence, so the view is position-invariant by
// construction (pinned in tests: two rigs at z=0 vs z=12345.7 match EXACT).
// The bank response is a subtle lateral shift, less than a meter at full bank
// (doc 3.3).
//
// COCKPIT (I38, first-person): a RIGID ship-attached camera - camera = ship +
// cockpit offset exactly (no smoothing: a first-person camera must not lag the
// ship), looking straight down the flight axis (+z) at a long lookAhead for a
// stable aim picture, rolled by the ship's bank. Entering cockpit mode snaps
// the pose (clean cut); leaving it returns to the chase recurrence, which
// smoothly pulls the camera back behind the ship.
import { CONFIG } from "./config.js";

export class CameraRig {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.mode = "chase";
    this.reset();
  }
  /** Reset to the rest pose of the CURRENT mode. Chase: behind + above the
   *  ship, looking ahead. Cockpit: on the ship, looking down the nose. */
  reset() {
    const c = this.cfg.camera;
    if (this.mode === "cockpit") {
      const k = c.cockpit;
      this.x = 0;
      this.y = k.height;
      this.z = k.z;
      this.lookX = 0;
      this.lookY = 0;
      this.lookZ = k.lookAhead;
      this.roll = 0;
    } else {
      this.x = 0;
      this.y = c.height;
      this.z = -c.followDist;
this.fovCur = c.fov; // I70: damped chase FOV state (rest = base fov)
      this.lookX = 0;
      this.lookY = c.aimUp; // I69: look target biased above the ship (true third-person framing)
      this.lookZ = c.lookAhead;
      this.roll = 0;
    }
    return this;
  }
  /** Switch view mode. 'cockpit' snaps the pose to the cockpit rest pose (a
   *  first-person cut must be instant); 'chase' leaves the pose so the
   *  recurrence below pulls the camera back smoothly. */
  /** The FOV the rig wants right now. Chase: the damped base/boost value (I70).
 *  Cockpit: its own fixed fov - the boost punch deliberately does not apply to
 *  the first-person frame. */
fov() {
  return this.mode === "cockpit" ? this.cfg.camera.cockpit.fov : this.fovCur;
}
setMode(mode) {
    if (mode !== "chase" && mode !== "cockpit") throw new Error("CameraRig.setMode: " + mode);
    this.mode = mode;
    if (mode === "cockpit") {
      const k = this.cfg.camera.cockpit;
      this.roll = 0; // roll tracks the ship's bank from the next step on
    }
    return this;
  }
  /**
   * Advance the rig toward the ship.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,bank:number}} ship
   */
  step(dt, ship, boost = false) {
    const c = this.cfg.camera;
    if (this.mode === "cockpit") {
      const k = c.cockpit;
      // RIGID attachment (no smoothing, no bank shift - the whole frame rolls
      // with the ship instead).
      this.x = ship.x;
      this.y = ship.y + k.height;
      this.z = ship.z + k.z;
      this.lookX = ship.x;
      this.lookY = ship.y;
      this.lookZ = ship.z + k.lookAhead;
      this.roll = ship.bank;
      return this;
    }
    const bankShift = Math.sin(ship.bank) * c.bankResponse * c.followDist;
    const k = 1 - Math.exp(-c.smoothing * dt);
    const F = c.yFollow; // I69: partial altitude follow (camera resists ship altitude -> world parallaxes, ship reads as an altitude meter)
    this.x += (ship.x + bankShift * 0.5 - this.x) * k;
    this.y += (ship.y * F + c.height - this.y) * k;
    this.z += (ship.z - c.followDist - this.z) * k;
    this.lookX += (ship.x + bankShift - this.lookX) * k;
    this.lookY += (ship.y * c.yLookFollow + c.aimUp - this.lookY) * k; // I76: look target fully follows altitude (framing invariant)
    this.lookZ += (ship.z + c.lookAhead - this.lookZ) * k;
    this.roll += (ship.bank * c.chaseBank - this.roll) * k; // I76: subtle chase bank roll (third-person presence; unwinds cockpit roll on return)
this.fovCur += ((boost ? c.fovBoost : c.fov) - this.fovCur) * k; // I70: damped boost FOV punch (projection only - never moves the camera)
    return this;
  }
}
