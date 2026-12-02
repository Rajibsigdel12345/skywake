// Void Runner Flight - chase + cockpit camera rig (I38; I76: look-target full altitude follow yLookFollow + chase bank roll chaseBank); I77: rear look-behind mode.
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
    this.fovCurCockpit = cfg.camera.cockpit.fov; // I127: cockpit boost FOV state (rest = base cockpit fov)
    this.reset();
  }
  /** Reset to the rest pose of the CURRENT mode. Chase: behind + above the
   *  ship, looking ahead. Cockpit: on the ship, looking down the nose. */
  reset() {
    const c = this.cfg.camera;
    this._snap = false; // I77 P6: a manual reset is a fresh rest pose (no pending cut)
    if (this.mode === "cockpit") {
      const k = c.cockpit;
      this.x = 0;
      this.y = k.height;
      this.z = k.z;
      this.lookX = 0;
      this.lookY = 0;
      this.lookZ = k.lookAhead;
      this.roll = 0;
      this.fovCurCockpit = k.fov; // I127: manual reset = fresh cockpit rest pose (base fov)
    } else if (this.mode === "rear") { // I77 P6: rear rest = mirrored chase (camera in FRONT, looking back)
      this.x = 0;
      this.y = c.height;
      this.z = c.followDist;
      this.fovCur = c.fov; // I77 P6: fov state carries (mirrors chase rest)
      this.lookX = 0;
      this.lookY = -c.aimUp; // I77 P6: mirrored aimUp bias (ship upper-third)
      this.lookZ = -c.lookAhead;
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
 *  Cockpit: the damped cockpit boost state (I127: rest = base fov, damps to fovBoost
 *  while boosting - the punch once deliberately off the FPV frame, now on). */
fov() {
  return this.mode === "cockpit" ? this.fovCurCockpit : this.fovCur; // I127: cockpit = damped boost state (I70 fixed-fov decision superseded)
}
setMode(mode) {
    if (mode !== "chase" && mode !== "cockpit" && mode !== "rear") throw new Error("CameraRig.setMode: " + mode);
    const fromRear = this.mode === "rear"; // I77 P6: remember we left rear (for the back-cut snap)
    this.mode = mode;
    if (mode === "cockpit") {
      const k = this.cfg.camera.cockpit;
      this.roll = 0; // roll tracks the ship's bank from the next step on
    }
    if (mode === "rear" || (mode === "chase" && fromRear)) this._snap = true; // I77 P6: look-behind cut / back-cut (no z pass-through)
    return this;
  }
  /**
   * Advance the rig toward the ship.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,bank:number}} ship
   */
  step(dt, ship, boost = false, pull = 0) { // I140 G4b: damped pullback (accel + boss reveal); pull=0 bit-identical to I139
    const c = this.cfg.camera;
    const fd = c.followDist + pull; // I140 G4b: x+0 exact when pull=0
    const h = c.height + pull * (c.pull ? c.pull.rise : 0); // I140 G4b: height gain per pull unit (0 exact when pull=0)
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
      this.fovCurCockpit += ((boost ? k.fovBoost : k.fov) - this.fovCurCockpit) * (1 - Math.exp(-c.smoothing * dt)); // I127: damped cockpit boost FOV punch (projection only - the frame stays rigid)
      return this;
    }
    if (this.mode === "rear") { // I77 P6: mirrored chase - camera IN FRONT of the ship, looking back
      if (this._snap) {
        this._snap = false; // I77 P6: SHIP-RELATIVE snap (an origin-relative rest pose would teleport for z != 0)
        this.x = ship.x;
        this.y = ship.y + h; // I140 G4b
        this.z = ship.z + fd; // I140 G4b
        this.lookX = ship.x;
        this.lookY = ship.y - c.aimUp;
        this.lookZ = ship.z - c.lookAhead;
        this.roll = 0;
        return this;
      }
      const kR = 1 - Math.exp(-c.smoothing * dt);
      const xSR = (c.xSmoothing == null ? c.smoothing : c.xSmoothing);
      const kxR = 1 - Math.exp(-xSR * dt); // I139 P1: mirrored lateral kx (rear)
      const bankShiftR = Math.sin(ship.bank) * c.bankResponse * c.followDist;
      this.x += (ship.x + bankShiftR * 0.5 - this.x) * kxR; // I139 P1: lateral kxR
      this.y += (ship.y * c.yFollow + h - this.y) * kR; // I140 G4b
      this.z += (ship.z + fd - this.z) * kR; // I140 G4b
      this.lookX += (ship.x + bankShiftR - this.lookX) * kxR; // I139 P1: lateral kxR
      this.lookY += (ship.y * c.yLookFollow - c.aimUp - this.lookY) * kR; // I77 P6: mirrored aimUp bias (framing invariant in rear too)
      this.lookZ += (ship.z - c.lookAhead - this.lookZ) * kR;
      this.roll += (ship.bank * c.chaseBank - this.roll) * kR; // I77 P6: same subtle roll as chase
      this.fovCur += ((boost ? c.fovBoost : c.fov) - this.fovCur) * kR; // I77 P6: same damped FOV as chase
      return this;
    }
    if (this._snap) {
      this._snap = false; // I77 P6: SHIP-RELATIVE back-cut snap (rear->chase, no z pass-through); fovCur left alone (damped recurrence smooths it)
      this.x = ship.x;
      this.y = ship.y * c.yFollow + h; // I140 G4b
      this.z = ship.z - fd; // I140 G4b
      this.lookX = ship.x;
      this.lookY = ship.y * c.yLookFollow + c.aimUp;
      this.lookZ = ship.z + c.lookAhead;
      this.roll = 0;
      return this;
    }
    const bankShift = Math.sin(ship.bank) * c.bankResponse * c.followDist;
    const k = 1 - Math.exp(-c.smoothing * dt);
    const xS = (c.xSmoothing == null ? c.smoothing : c.xSmoothing);
    const kx = 1 - Math.exp(-xS * dt); // I139 P1: dedicated lateral (x/lookX) follow; bit-identical when xSmoothing absent
    const F = c.yFollow; // I69: partial altitude follow (camera resists ship altitude -> world parallaxes, ship reads as an altitude meter)
    this.x += (ship.x + bankShift * 0.5 - this.x) * kx; // I139 P1: lateral kx
    this.y += (ship.y * F + h - this.y) * k; // I140 G4b
    this.z += (ship.z - fd - this.z) * k; // I140 G4b
    this.lookX += (ship.x + bankShift - this.lookX) * kx; // I139 P1: lateral kx
    this.lookY += (ship.y * c.yLookFollow + c.aimUp - this.lookY) * k; // I76: look target fully follows altitude (framing invariant)
    this.lookZ += (ship.z + c.lookAhead - this.lookZ) * k;
    this.roll += (ship.bank * c.chaseBank - this.roll) * k; // I76: subtle chase bank roll (third-person presence; unwinds cockpit roll on return)
this.fovCur += ((boost ? c.fovBoost : c.fov) - this.fovCur) * k; // I70: damped boost FOV punch (projection only - never moves the camera)
    return this;
  }
}
