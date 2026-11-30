# Camera research observations (I55)

User request (verbatim):
> "i want some improvement on the camera angles when the player goes to the very far it
> cannot see all the way back can it not be like same view angle wherever the ship moves
> can you do research on that how to improve camera angle, and if possible can you add
> first person view as well."

## What the code already guarantees (verified)
- CHASE camera (src/core/cameraRig.js) is a constant-offset exponential follower. The ship's
  absolute z NEVER enters the recurrence, so the relative pose (camera offset, look-ahead,
  bank shift) is position-invariant BY CONSTRUCTION. tests/cameraRig.test.js pins a rig at
  z=0 vs z=12345.7 -> identical relative pose + view vector to 1e-9.
- => "same view angle wherever the ship moves" is already true and pinned. There is no
  drift/zoom-with-distance bug to fix. The user's real feel is VISIBILITY: the chase cam
  looks forward (+Z, lookAhead 10); the ship flies +Z; threats to the rear/rear-flank go
  off the back edge of the screen and are invisible until on top of the ship.
- FPV ALREADY EXISTS: KeyV toggles cockpit (rigid ship-attached, viewMode, rig.setMode).
  It is in the bottom hint as "V view".
- Firing is SHIP-RELATIVE (combat.js): free fire = +Z / ship forward; lock aims at target.
  The chase aim reticle has a defensive guard: "aim line behind the camera (cannot happen
  in chase)" (src/main.js ~818). A naive 180-degree rear-view would desync that reticle and
  invert the visual of a forward-fire scheme.

## YouTube / reference extractions (distilled)
- GMTK "The Challenge of Cameras": camera serves the gameplay; intimacy (cockpit/FPV) vs
  vision (chase) are the two poles; pick the view that keeps the player in control and aware.
- GMTK "How to Make a Good 2D Camera": look-ahead, damping, framing, and juice are the levers.
  Off-screen indicators (edge arrows / pips) are the standard way to preserve awareness when
  the camera is framed narrowly.
- Racing/techquickie FOV notes: a subtle speed-based FOV kick sells velocity (feel), cheap +
  render-only.
- Asteroids-style refs: classic forward/ship-centric games have no behind-view; awareness is
  supplied by the object model (objects come from all around), so modern port = add edge pips.

## Decision (frozen in .evidence/I55/README.md)
- DO: (C) off-screen hazard pips (rear + side) - the direct "see the way back" awareness fix,
  zero change to camera/controls/aiming. (D) surface the existing cockpit FPV in the hint.
- DEFER (documented): (B) 180-degree rear-view peek (design sketched; conflicts with
  forward-fire + reticle + the user's control-consistency sensitivity -> clean follow-up).
  (A) boost FOV kick (feel pass).
