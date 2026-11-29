// Void Runner Flight - central config (Phase 1). One file, commented, data-driven
// (convention carried from E:\Game). Forward-flight blocks only - NO arena values
// (audit phase0-audit.md section 7.2: do not copy the old 107 KB config).
export const CONFIG = Object.freeze({
  // doc 2.3 movement tuning list
  flight: {
    forwardSpeed: 14,   // world units / s along +Z (doc 2.1: automatic, continuous)
    boost: {
      mult: 1.6,        // forward speed multiplier while boosting
      duration: 1.6,    // s of boost
      cooldown: 4.0,    // s until boost is available again
    },
    lateral: { accel: 42, maxSpeed: 22, damping: 3.2 },
    vertical: { accel: 42, maxSpeed: 20, damping: 3.2 },
    bounds: {
      halfW: 14,        // flight volume half-width (doc 2.2)
      halfH: 9,         // flight volume half-height
      soft: 120,        // soft boundary force (doc 2.2: smooth forces, no clamps; must exceed lateral.accel so a full-throttle steer is held by force, not by the hard clamp)
      ramp: 0.8,        // force ramps 0->1 between 80% and 100% of the half extent
    },
    bank: { maxDeg: 34, response: 6.0 }, // visual bank from lateral velocity (doc 2.1)
  },
  // doc 3 camera tuning list
  camera: {
    followDist: 16,     // behind the ship
    height: 7,          // above the ship
    lookAhead: 10,      // in front of the ship (doc 3.2: threats visible early)
    smoothing: 7.0,     // damper lambda (frame-rate independent exponential)
    bankResponse: 0.22, // camera shift per radian of bank (doc 3.3 subtle response)
    fov: 68,
  },
  // Phase 1 test obstacles (forward-spawn pattern, audit fact 2)
  obstacles: {
    maxConcurrent: 36,
    spawnEvery: [0.55, 0.95],  // s between spawns
    spawnAhead: [45, 90],      // z distance in front of the ship at spawn
    lateral: { halfW: 13, halfH: 8 },
    speedToward: [16, 26],     // own approach speed toward the player (adds to closing)
    drift: [0, 4],             // lateral/vertical drift speed
    radius: [0.8, 2.2],
    cullBehind: 24,            // remove once safely behind the player (doc 8.2 pooling)
  },
  ship: { radius: 1.4 },       // collision radius (lateral plane)
});