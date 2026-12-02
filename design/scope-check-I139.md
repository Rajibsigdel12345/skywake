# I139 scope-check ? camera damped lateral follow + banking + aim-projection roll invariant (FROZEN)

Status: FROZEN ? design + code iteration (G4a). Source: design/i136-combat-presentation.md
section 4 (camera-effects architecture) + section 4 IN-VARIANT (point-to-hit uses a stable
gameplay projection computed from the ACTUAL rendered camera matrix). No new GLB this
iteration (code + tests + smoke only).

## 1. Goal
Make the chase camera read as a third-person follow (not a 1:1 lock) and keep the aim ray
EXACTLY aligned with what the rendered camera shows, even while banking.

- **P1 damped lateral follow:** a dedicated lambda (xSmoothing) for the camera lateral x and
  lookX so the ship stays centred on strafes but the camera still damps (spatial continuity),
  tighter than the vertical/depth follow. Not 1:1.
- **P2 banking:** pin the existing I76 chase roll (ship.bank x chaseBank, damped) + smooth
  recovery. TEST-ONLY ? no code change (already implemented at I76).
- **P3 aim-projection roll invariant (THE correctness fix):** deckAim builds its pointer ray
  from an UNROLLED camera frame. The rendered camera (main.js render pass) rolls the lookAt
  pose by rig.roll (world-z premultiply). So when the camera is banked, the ray deckAim uses
  diverges from the ray actually under the pointer -> visual aim and hit registration diverge.
  Fix: rotate the three deckAim frame vectors (fwd/right/up) by R_worldz(roll) before building
  the ray. This is an EXACT match because rendered ray = R_worldz(roll) x (unrolled ray).
  0/undefined roll = bit-identical to today.

## 2. IN-VARIANT (i136 section 4)
Aim ray must come from the ACTUAL rendered camera. Test: aim a stationary target through a
bank and confirm the hit lands where the crosshair says (gate c in SMOKE139 + unit negative
control). The DOM reticle already projects via camera.matrixWorld (includes roll); only
deckAim's ray was unrolled. The heavy-hit kickT position jitter (render-only, decays) is
out of scope (pre-existing, sub-frame, transient).

## 3. Bit-identical guarantee
- P1: when c.xSmoothing is absent, xS falls back to c.smoothing -> kx === k -> chase/rear
  lateral update is bit-identical. No existing cameraRig test pins a nonzero lateral
  steady-state lag; x/z invariance unaffected (x depends only on ship.x+bank, same k both rigs).
- P3: when cam.roll is 0/undefined, th===0 -> the three vectors are left untouched ->
  deckAim output is bit-identical (unit test c pins this: roll:0 explicit vs roll omitted).
- Endless/NG+ bit-identity: cameraRig + deckAim are view-layer (render-side); they are not in
  the core-sim causal/playframe/closegate pins. No core-sim change.

## 4. Implementation
1. `src/core/config.js` camera block: add `xSmoothing: 9.0` right after `smoothing: 7.0`
   (dedicated lateral lambda; tighter than 7.0 so less steady-state lag on strafes).
2. `src/core/cameraRig.js`: chase step + rear step - compute `kx = 1-exp(-xS*dt)` and apply
   kx to this.x and this.lookX ONLY; keep k for y/z/lookY/lookZ/roll/fovCur.
3. `src/core/deckAim.js` step(): after up-normalization, `th = cam.roll || 0`; if th!==0
   rotate fwd/right/up by R_worldz(th): v' = (v.x*cos - v.y*sin, v.x*sin + v.y*cos, v.z).
4. `src/main.js` L2187 deckAim.step call: add `roll: rig.roll` to the cam object.
5. `src/main.js` __vr probe block (debug-only, 4 hooks for SMOKE139): cam getter gains
   roll+bank; new setVx(v); new projectWorld(x,y,z) (ACTUAL rendered matrix); new aimPt getter.

## 5. R_worldz derivation (P3)
three.js setFromAxisAngle((0,0,1), th) = rotation about world +z:
  (x,y,z) -> (x cos th - y sin th,  x sin th + y cos th,  z)
main.js premultiplies this onto the lookAt quaternion (world-space left multiply), so
rendered_dir = R_worldz(roll) x unrolled_dir. Rotating the unrolled frame's fwd/right/up
by the same matrix reproduces the rendered ray EXACTLY (no forward-axis rotation, no
approximation). Verified against the render pass at main.js L2324-2325.

## 6. Tests to add
`tests/deckAim.test.js` - new helper ndcAtRoll(cam, px, py, pz) that inverts the ROLLED ray
(mirror of the render convention); 5 tests:
  (a) CHASE cam + roll:0.15, rock ahead, ndc = ndcAtRoll -> hitId === rock, point within r, clamped false.
  (b) NEGATIVE control: same scene but ndc from the UNROLLED ndcAt while roll is applied ->
      resolved point visibly offset from the rock (proves the fix is load-bearing).
  (c) backward compat: roll:0 explicit vs roll omitted -> deepEqual output.
  (d) z-invariance: scene at ship z=0 vs z=12345.7 -> identical point/hitId.
  (e) cockpit-style cam (on-ship, +z, short) + roll 0.3, rock in front -> hits centre.

`tests/cameraRig.test.js` - P1 + P2:
  P1: ship constant vx=10, converge -> |cam.x - ship.x - (-10/xSmoothing)| < 1e-3 (steady
      lag = vx/lambda_x). Control rig with xSmoothing deleted -> lag = 10/7.0.
  P2: bank 0.4 held -> roll -> 0.35*0.4; bank -> 0 -> after ~1s roll < 1e-3; band: bank 0.25
      -> roll approx 0.0875 rad.

## 7. SMOKE139 (headless Chrome, .evidence/I139/smoke139.cjs, PORT 4405 / CDP 9405)
Boots VR + arms webgl; one page load; gates:
  a boot VR + arm webgl.
  b setVx(-10) -> ff settle -> cam.bank > 0.05 and cam.roll/cam.bank in (0.30, 0.40);
    setVx(0) -> ff -> cam.roll < 0.01 (banking + smooth recovery, render side).
  c ofInject() (invincible L rock at flight.z+12, r 2.6) + small bank -> setNdc =
    projectWorld(rock) (the ACTUAL rendered matrix) -> ff ~0.5s -> |aimPt - rock| small
    (aim lands where the crosshair says, THROUGH a bank).
  d setVx(10) -> ff -> camPose().dx finite, expected sign (vx>0 -> dx<0), |dx| in (0.05, 3.0)
    (lateral follow present + damped; precision in the unit test).
  e zTele(1000) settle vs zTele(12345.7) settle -> camPose + camFwd identical (z-invariance live).
  f noNaN + console 0-0 + arm webgl.

## 8. Quality bar
1. `npm test` GREEN (expect 630 + ~8-10).
2. `npm run build` + dist re-measure WITH MEASUREMENT (code-only, no new dist files -> expect
   ~11,010-11,015 KB / 122; ceiling 15,000,000 B).
3. SMOKE139 PASS (headless).
4. commit + push main; deploy gh-pages (robocopy /MIR) + LIVEVERIFY139 (16 x 15s).

FROZEN - do not change scope without a new scope-check.
