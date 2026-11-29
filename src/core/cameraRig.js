// Void Runner Flight - third-person chase camera rig (Phase 1, doc section 3).
// Pure: no three.js, no DOM. A constant-rig exponential follower: at constant
// ship speed every offset converges to a constant and stays invariant (doc 3.6:
// do not let camera movement make aiming unpredictable). The bank response is a
// subtle lateral shift, less than a meter at full bank (doc 3.3).
import { CONFIG } from "./config.js";

export class CameraRig {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.reset();
  }
  /** Reset to the rest pose: behind + above the ship, looking ahead. */
  reset() {
    const c = this.cfg.camera;
    this.x = 0;
    this.y = c.height;
    this.z = -c.followDist;
    this.lookX = 0;
    this.lookY = 0;
    this.lookZ = c.lookAhead;
    return this;
  }
  /**
   * Advance the rig toward the ship.
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,bank:number}} ship
   */
  step(dt, ship) {
    const c = this.cfg.camera;
    const bankShift = Math.sin(ship.bank) * c.bankResponse * c.followDist;
    const k = 1 - Math.exp(-c.smoothing * dt);
    this.x += (ship.x + bankShift * 0.5 - this.x) * k;
    this.y += (ship.y + c.height - this.y) * k;
    this.z += (ship.z - c.followDist - this.z) * k;
    this.lookX += (ship.x + bankShift - this.lookX) * k;
    this.lookY += (ship.y - this.lookY) * k;
    this.lookZ += (ship.z + c.lookAhead - this.lookZ) * k;
    return this;
  }
}