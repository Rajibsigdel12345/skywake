// I148-FU2: the noSpawn pin gate (AsteroidField.materialize + EnemySystem.materialize).
// The cockpit-P3 smoke recipe pins the gate so a wall-clock-spawned rock cannot win the
// min-angle snap contest mid-read (the I147-L2 id-14 / I148-L6 id-22 flake class). Default
// off = bit-identical to the pre-gate code path.
import test from "node:test";
import assert from "node:assert/strict";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";

test("I148-FU2: AsteroidField noSpawn gate - pinned materialize adds nothing, unpin catches up", () => {
  const f = new AsteroidField();
  f.reset(7);
  assert.equal(f.noSpawn, false, "default off");
  f.materialize(40000);
  const n1 = f.items.length, seg1 = f.nextSeg;
  assert.ok(n1 > 0 && seg1 > 1, "unpinned materialize spawns segments");
  f.noSpawn = true;
  f.materialize(80000);
  assert.equal(f.items.length, n1, "pinned: no new items");
  assert.equal(f.nextSeg, seg1, "pinned: nextSeg held");
  f.noSpawn = false;
  f.materialize(80000);
  assert.ok(f.nextSeg > seg1, "unpinned: catch-up advances nextSeg");
  assert.ok(f.items.length >= n1, "unpinned: catch-up spawns (or caps)");
});

test("I148-FU2: EnemySystem noSpawn gate - pinned materialize adds nothing, unpin catches up", () => {
  const f = new AsteroidField();
  f.reset(7);
  const e = new EnemySystem();
  e.reset(7);
  assert.equal(e.noSpawn, false, "default off");
  e.materialize(40000, f);
  const seg1 = e.nextSeg;
  assert.ok(seg1 > 1, "unpinned enemy segments advance");
  const n1 = f.items.length;
  e.noSpawn = true;
  e.materialize(80000, f);
  assert.equal(e.nextSeg, seg1, "pinned: nextSeg held");
  assert.equal(f.items.length, n1, "pinned: no new enemy items");
  e.noSpawn = false;
  e.materialize(80000, f);
  assert.ok(e.nextSeg > seg1, "unpinned: catch-up advances nextSeg");
});
