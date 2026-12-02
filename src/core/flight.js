// Void Runner Flight - forward-flight controller (Phase 1, doc section 2).
// Pure: no three.js, no DOM. The simulation is 2D lateral (x, y) plus a forward z
// scalar (audit phase0-audit.md section 2, fact 1). Bank is VISUAL output, not an
// input (doc 2.1: no 6-DOF in the initial implementation).
//
// Input semantics: left/right/up/down are the player's SCREEN-relative buttons.
// The chase camera looks along +z, so world -x is screen-right: the x axis is
// flipped here so that pressing right always steers the ship to the right on
// screen (the y axis needs no flip: world +y is screen-up).
import { clamp, damp } from "./math.js";
import { CONFIG } from "./config.js";

export class FlightController {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0;
    this.bank = 0;      // rad, visual (positive = the player's right turn, world -x)
    this.boostT = 0;    // s of boost remaining
    this.boostCd = 0;   // s until boost is available again
  }
  get boosting() { return this.boostT > 0; }
  get boostReady() { return this.boostCd <= 0; }
  get speed() {
    const c = this.cfg.flight;
    return c.forwardSpeed * (this.boosting ? c.boost.mult : 1);
  }
  /** Signed soft-boundary factor: 0 inside (1-ramp) of the half extent, 0..1 across
   *  the ramp band, 1 beyond the edge (doc 2.2: smooth forces, not positional clamps). */
  edge(v, half, sign) {
    const t = Math.abs(v) / half;
    const ramp = this.cfg.flight.bounds.ramp;
    const m = t <= ramp ? 0 : t >= 1 ? 1 : (t - ramp) / (1 - ramp);
    return sign * m;
  }
  /**
   * Advance the flight simulation.
   * @param {number} dt seconds
   * @param {{left?:boolean,right?:boolean,up?:boolean,down?:boolean,boost?:boolean}} input
   *        screen-relative buttons (see the header note on the x flip)
   */
  step(dt, input = {}) {
    const c = this.cfg.flight;
    // boost (doc 2.1: temporary forward speed increase)
    if (this.boostCd > 0) this.boostCd -= dt;
    if (input.boost && this.boostT <= 0 && this.boostCd <= 0) {
      this.boostT = c.boost.duration;
      this.boostCd = c.boost.cooldown;
    }
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
    // forward progression (automatic, continuous)
    this.z += this.speed * dt;
    // lateral + vertical steering (screen-relative; x flipped, see header)
    const ix = clamp((input.left ? 1 : 0) - (input.right ? 1 : 0), -1, 1);
    const iy = clamp((input.up ? 1 : 0) - (input.down ? 1 : 0), -1, 1);
    const L = c.lateral, V = c.vertical;
    let ax = ix * L.accel;
    let ay = iy * V.accel;
    const vr = input.viewRoll || 0; // I39: cockpit (FPV) camera roll, rad
    if (vr !== 0) {
      // The cockpit camera rolls with the bank, so screen up/right rotate in world space.
      // Rotate the input acceleration by R_worldz(-viewRoll) (from the camera right/up
      // axes); chase passes viewRoll 0 -> the arithmetic above stays bit-identical.
      const cR = Math.cos(vr), sR = Math.sin(vr);
      const rx = cR * ax + sR * ay;
      const ry = -sR * ax + cR * ay;
      ax = rx; ay = ry;
    }
    if (V.enabled === false) ay = 0; // I129: single-lane flight - vertical input zeroed AFTER the viewRoll rotation (cockpit screen-steer degrades to horizontal-only, not vanishing)
    this.vx += ax * dt;
    this.vy += ay * dt;
    const k = Math.exp(-L.damping * dt);
    this.vx *= k; this.vy *= k;
    const sp = Math.hypot(this.vx, this.vy);
    const maxSp = Math.hypot(L.maxSpeed, V.maxSpeed);
    if (sp > maxSp) { const s = maxSp / sp; this.vx *= s; this.vy *= s; }
    // soft boundary force (ramps to full at the edge; opposes displacement)
    const b = c.bounds;
    const fx = -this.edge(this.x, b.halfW, Math.sign(this.x)) * b.soft;
    const yFloorRamp = b.yFloorRamp > 0 ? b.yFloorRamp : 0; // I124 P2: deck floor ramp band (u)
    const mFloor = yFloorRamp <= 0
      ? (this.y < 0 ? 1 : 0)
      : (this.y <= 0 ? 1 : this.y >= yFloorRamp ? 0 : 1 - this.y / yFloorRamp);
    const fGate = (this.y < 0 || this.vy < 0) ? 1 : 0; // I124 P2: cushion floor - never lifts a resting ship (gate: below deck OR descending)
    const fy = -this.edge(this.y, b.halfH, Math.sign(this.y)) * b.soft + (this.y >= yFloorRamp ? 0 : mFloor * fGate) * b.soft; // I124 P2: asymmetric altitude - deck floor (soft, cushion-gated) + halfH ceiling (unchanged)
    this.vx += fx * dt;
    this.vy += fy * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // hard safety only (guards against tunneling; 15% margin, never felt in play)
    const hw = b.halfW * 1.15, hh = b.halfH * 1.15;
    if (this.x > hw) { this.x = hw; this.vx = Math.min(0, this.vx); }
    else if (this.x < -hw) { this.x = -hw; this.vx = Math.max(0, this.vx); }
    const yf = (b.yFloor || 0) - yFloorRamp * 0.15; // I124 P2: hard floor = deck - 15% ramp margin
    if (this.y > hh) { this.y = hh; this.vy = Math.min(0, this.vy); }
    else if (this.y < yf) { this.y = yf; this.vy = Math.max(0, this.vy); }
    if (V.enabled === false) { this.y = b.yFloor || 0; this.vy = 0; } // I129: single-lane flight - deck re-lock (safety net; the ship stays on the combat deck)
    // bank (visual): tracks lateral velocity, decays when straight
    const bankMax = c.bank.maxDeg * (Math.PI / 180);
    const target = clamp(-this.vx / L.maxSpeed, -1, 1) * bankMax;
    this.bank = damp(this.bank, target, c.bank.response, dt);
    return this;
  }
}