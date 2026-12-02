# I115 scope-check — weapon slot model (power-up slots + 3-weapon loadout)

Source: design/roadmap-integration.md MORE-CONTENT P1 — explicit power-up
SLOTS + a menu LOADOUT (3 starting weapons), config-driven.

## 1. Shape (decided)
- Three starting weapons in CONFIG.loadout.weapons, selected on the settings
  screen (new LOADOUT row after the MUSIC row), persisted to localStorage
  'skywake.loadout' (separate key, NOT part of the settings object, NOT
  reset on restart()).
  | id       | fireMul | dmgMul | bolts   | feel                                    |
  |----------|---------|--------|---------|-----------------------------------------|
  | standard | 1.0     | 1.0    | [-1,1]  | bit-identical base twin cannon          |
  | heavy    | 0.55    | 2.0    | [0]     | slow single center bolt, 2x dmg         |
  | rail     | 0.40    | 1.5    | [-1,1]  | punchy rail twin, 1.5x dmg (new arch.)  |
- fireMul folds into rateMul at the main.js combat call site
  (rateMul = rapidRate * fireMul); combat.js only gains bolts + dmgMul inputs
  (defaults [-1,1] / 1 -> bit-identical).
- Power-up SLOTS: CONFIG.powerup.maxActiveSlots = 2 + per-type slot field:
  rapid/spread = "weapon", overdrive/slowmo = "tempo", magnet = "utility",
  shield/bomb = null (not slot members; their timed/instant effects keep
  working as before).
  Slot queue rules (PowerUpField.slotQueue, FIFO):
  1. applying a slot member zeros + removes every queued entry of the SAME
     slot first (newest wins — rapid and spread can no longer coexist);
  2. while queue.length >= maxSlots, shift the oldest (its timeLeft is
     zeroed);
  3. push the new entry. Natural expiry splices on timeLeft -> 0 in step().
- Behavior re-pin (intentional, documented): previously up to 5 timed
  power-ups could coexist; now <= 2 slot power-ups. No prior test asserted
  rapid+spread coexistence, so the old suite stays green.

## 2. Causal / playframe discipline
- Standard loadout: fireMul 1, dmgMul 1, bolts [-1,1]; 1 * 1.0 === 1 and
  dmg * 1 === dmg exactly in IEEE754 -> the default weapon path is
  bit-identical to the base twin cannon.
- combat.js bolts/dmgMul inputs fall back to [-1,1] / 1 for missing/junk ->
  every existing call site is unchanged in behavior.
- parseLoadout: case-sensitive exact match; null/""/garbage/unknown ->
  "standard".
- The slot model only engages when a power-up with a non-null slot is
  applied; shield/bomb (slot null) bypass it entirely.

## 3. Files
- NEW src/core/loadout.js (pure, LF): parseLoadout / weaponDef / fireMulFor /
  dmgMulFor / boltOffsets. No RNG, no three, no DOM.
- NEW tests/loadout.test.js (8 tests).
- src/core/config.js (CRLF): + loadout { weapons: [standard, heavy, rail] };
  powerup.maxActiveSlots: 2; powerup.types.*.slot field.
- src/core/powerups.js (LF): slotQueue init/clear; apply() slot block; step()
  expiry splice.
- src/core/combat.js (CRLF): fire block takes input.bolts + input.dmgMul.
- src/main.js (CRLF): import; LOADOUT_KEY read/save; LOADOUT settings seg;
  syncSettingsUI highlight; combat call site (rateMul*fireMul, dmgMul,
  bolts); __vr.loadout + __vr.setLoadout probes.
- tests/powerups.test.js (CRLF): +4 slot tests. tests/combat.test.js (LF):
  +3 weapon tests.
- design/scope-check-I115.md (this file).

## 4. Ceiling
dist ceiling 15,000,000 B (re-pinned I90); running 10,689,889 B pre-I115.
Code-only change (~+2.5 KB, +1 file). No GLB. No ceiling renegotiation.

## 5. Out of scope (this iteration)
- Weapon-specific SFX/particles (muzzle flash stays loadout-agnostic),
  loadout unlock progression (later polish), per-weapon upgrade tracks,
  TA-specific loadout rules (a TA run uses the selected loadout -
  acceptable, documented).
