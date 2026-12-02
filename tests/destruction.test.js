// Skywake - I136: archetype-tiered destruction feedback (tierFor / TIER_SPECS /
// sizeMulFor / DestructionBudget). Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import { tierFor, TIER_SPECS, sizeMulFor, DestructionBudget, ENEMY_TIER } from "../src/core/destruction.js";

test("I136: boss always maps to the boss tier regardless of type/size", () => {
  assert.equal(tierFor("boss", undefined, undefined), "boss");
  assert.equal(tierFor("boss", "phantom", "L"), "boss");
});

test("I136: every enemy archetype resolves to its frozen tier", () => {
  assert.equal(tierFor("enemy", "drone"), "spark");
  assert.equal(tierFor("enemy", "seeker"), "spark");
  assert.equal(tierFor("enemy", "wasp"), "spark");
  assert.equal(tierFor("enemy", "stinger"), "shred");
  assert.equal(tierFor("enemy", "flyer"), "shred");
  assert.equal(tierFor("enemy", "sentry"), "shred");
  assert.equal(tierFor("enemy", "beacon"), "shred");
  assert.equal(tierFor("enemy", "sweeper"), "shred");
  assert.equal(tierFor("enemy", "artillery"), "heavy");
  assert.equal(tierFor("enemy", "gunship"), "heavy");
  assert.equal(tierFor("enemy", "hauler"), "heavy");
  assert.equal(tierFor("enemy", "bulwark"), "heavy");
  assert.equal(tierFor("enemy", "carrier"), "shield");
  assert.equal(tierFor("enemy", "aegis"), "shield");
  assert.equal(tierFor("enemy", "phantom"), "cloak");
  assert.equal(tierFor("enemy", "batter"), "charge");
});

test("I136: unknown enemy type falls back to shred (never null/throws)", () => {
  assert.equal(tierFor("enemy", "does-not-exist"), "shred");
  assert.equal(tierFor("enemy", undefined), "shred");
});

test("I136: rocks/comets map to rock; unknown kind falls back to shred", () => {
  assert.equal(tierFor("asteroid", undefined, "L"), "rock");
  assert.equal(tierFor("asteroid", undefined, "S"), "rock");
  assert.equal(tierFor("comet", undefined, undefined), "rock");
  assert.equal(tierFor("mystery-kind"), "shred");
});

test("I136: sizeMulFor scales by asteroid size only (comet/enemy/boss are 1.0)", () => {
  assert.equal(sizeMulFor("asteroid", "L"), 1.8);
  assert.equal(sizeMulFor("asteroid", "M"), 1.2);
  assert.equal(sizeMulFor("asteroid", "S"), 0.8);
  assert.equal(sizeMulFor("asteroid", undefined), 1.2); // M is the default
  assert.equal(sizeMulFor("comet", "L"), 1.0);
  assert.equal(sizeMulFor("enemy", "L"), 1.0);
  assert.equal(sizeMulFor("boss", undefined), 1.0);
});

test("I136: TIER_SPECS is complete and well-formed (8 tiers, finite, non-negative)", () => {
  const keys = Object.keys(TIER_SPECS).sort();
  assert.deepEqual(keys, ["boss", "charge", "cloak", "heavy", "rock", "shield", "shred", "spark"]);
  for (const k of keys) {
    const s = TIER_SPECS[k];
    assert.ok(isFinite(s.flash.size) && s.flash.size > 0 && isFinite(s.flash.life) && s.flash.life > 0, k + " flash");
    assert.ok(isFinite(s.shards.count) && s.shards.count >= 0 && isFinite(s.shards.speed) && s.shards.speed >= 0 && isFinite(s.shards.life) && s.shards.life > 0 && isFinite(s.shards.size) && s.shards.size > 0, k + " shards");
    if (s.ring) assert.ok(isFinite(s.ring.max) && s.ring.max > 0 && isFinite(s.ring.life) && s.ring.life > 0, k + " ring");
  }
  assert.equal(TIER_SPECS.spark.ring, null);
  assert.equal(TIER_SPECS.cloak.ring, null);
  assert.equal(TIER_SPECS.rock.ring, null);
  for (const t of Object.values(ENEMY_TIER)) assert.ok(TIER_SPECS[t], "tier " + t + " resolves to a spec");
  const maxEnemy = Math.max(...Object.values(ENEMY_TIER).map((t) => TIER_SPECS[t].shards.count));
  assert.ok(TIER_SPECS.boss.shards.count > maxEnemy, "boss is the biggest burst");
});

test("I136: DestructionBudget clamps, exhausts, resets each frame", () => {
  const b = new DestructionBudget(10);
  assert.equal(b.take(4), 4);
  assert.equal(b.take(8), 6); // partial: only 6 left
  assert.equal(b.take(2), 0); // exhausted
  assert.equal(b.take(-3), 0); // negative -> 0
  b.beginFrame();
  assert.equal(b.take(10), 10); // reset to max
});

test("I136: zero-size budget never spawns", () => {
  const b = new DestructionBudget(0);
  assert.equal(b.take(5), 0);
  b.beginFrame();
  assert.equal(b.take(1), 0);
});
