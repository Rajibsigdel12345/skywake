// I24 Splitter pins: the doc-6 "Splitter" archetype - a big slow target that
// releases two fast one-shot children on death (Asteroids L->M lineage).
// Pins: budget wiring, the sector-3 spawn gate, the split-on-death contract
// (exactly 2 children, a child kill never re-splits), parked-ship fairness
// (minGap), the child contract (speed/hp/radius), the live-children cap,
// score/threat wiring, and twin-run determinism of the split.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { RNG } from "../src/core/rng.js";
import { budgetFor } from "../src/core/encounters.js";

const DT = 1 / 60;
const enc = CONFIG.encounters;
const FS = CONFIG.flight.forwardSpeed;
const sp = CONFIG.enemies.splitter;
const spl = sp.split;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkSplitter(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "splitter", x, y, z, new RNG(seed), 1); }
function ev0() { return { destroyed: [], hits: 0, missiles: 0 }; }
function liveChildren(field) { return field.items.filter((o) => !o.dead && o.kind === "enemy" && o.splitterChild); }

test("I24: budgetFor carries the splitter chance per template", () => {
  const seen = {};
  for (let k = 0; k < 1000; k++) {
    const b = budgetFor(42, enc, k);
    assert.ok(typeof b.splitter === "number", "splitter field at seg " + k);
    if (!(b.type in seen)) seen[b.type] = b.splitter;
  }
  assert.deepEqual(seen, { corridor: 0, rockfield: 0, cometstorm: 0, formation: 0.35, ambush: 0.3 });
});

test("I24: no splitter below the sector-3 gate, some above", () => {
  let below = 0, above = 0;
  for (const seed of [1, 7, 42, 123, 777, 1000, 2024, 4242]) {
    const field = new AsteroidField(); field.reset(seed);
    const enemies = new EnemySystem(); enemies.reset(seed);
    enemies.materialize(4800, field); // winIdx <= 26 (sector <= 2): no splitters
    for (const o of field.items) if (o.kind === "enemy" && o.type === "splitter") below++;
    enemies.materialize(5200, field); // +winIdx 28+ (sector 3, z 5040+): splitters from here
    for (const o of field.items) if (o.kind === "enemy" && o.type === "splitter") above++;
  }
  assert.equal(below, 0, "no splitters before the sector-3 gate");
  assert.ok(above >= 1, "splitters appear from sector 3 across seeds: " + above);
});

test("I24: a weapon kill releases exactly 2 children; a child kill releases none", () => {
  const field = mkField(11); const enemies = mkEnemies(11);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0); // parked
  const s = mkSplitter(field, enemies, 0, 0, 100, 11);
  const before = field.items.length;
  field.damage(s, 99, ev0(), ship);
  assert.ok(s.dead, "the parent is dead");
  assert.equal(liveChildren(field).length, 2, "exactly 2 live children");
  assert.equal(field.items.length, before + 2, "item count grew by exactly 2");
  for (const k of liveChildren(field)) {
    assert.equal(k.type, "drone", "children reuse the drone AI");
    assert.equal(k.splitterChild, true, "tagged as a splitter child");
  }
  const kid = liveChildren(field)[0];
  field.damage(kid, 99, ev0(), ship);
  assert.ok(kid.dead, "the child died");
  assert.equal(liveChildren(field).length, 1, "killing a child never re-splits");
});

test("I24: every child spawns >= minGap ahead of the ship (parked fairness)", () => {
  let minGap = Infinity;
  for (const seed of [1, 7, 42, 123, 777]) {
    const field = mkField(seed); const enemies = mkEnemies(seed);
    field.enemies = enemies;
    const ship = mkShip(0, 0, 50, 0, 0, 0);
    const s = mkSplitter(field, enemies, 3, -4, 100, seed);
    field.damage(s, 99, ev0(), ship);
    const kids = liveChildren(field);
    assert.equal(kids.length, 2, "seed " + seed + ": 2 children");
    for (const k of kids) {
      const gap = k.z - ship.z;
      minGap = Math.min(minGap, gap);
      assert.ok(gap >= spl.minGap - 1e-9, "seed " + seed + ": child z " + k.z + " < ship.z + minGap");
    }
  }
  assert.ok(minGap < Infinity, "measured min gap " + minGap.toFixed(3) + " (floor " + spl.minGap + ")");
});

test("I24: child contract - faster than the parent, hp 1, radius 0.9", () => {
  const field = mkField(23); const enemies = mkEnemies(23);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const s = mkSplitter(field, enemies, 0, 0, 100, 23);
  const parentSpeed = Math.abs(s.vz);
  assert.ok(parentSpeed >= sp.speed[0] - 1e-9 && parentSpeed <= sp.speed[1] + 1e-9, "parent speed in band");
  field.damage(s, 99, ev0(), ship);
  const kids = liveChildren(field);
  assert.equal(kids.length, 2);
  for (const k of kids) {
    assert.ok(Math.abs(k.vz) >= spl.childSpeed[0] - 1e-9, "child in the childSpeed band: |vz| " + Math.abs(k.vz).toFixed(2));
    assert.ok(Math.abs(k.vz) > parentSpeed, "child faster than THIS parent: " + Math.abs(k.vz).toFixed(2) + " > " + parentSpeed.toFixed(2));
    assert.equal(k.hp, spl.childHp);
    assert.equal(k.radius, spl.childRadius);
  }
});

test("I24: the live-children cap (maxConcurrent 6) blocks further splits", () => {
  const field = mkField(31); const enemies = mkEnemies(31);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const r = new RNG(900);
  for (let i = 0; i < spl.maxConcurrent; i++) {
    const d = enemies.spawnEnemy(field, "drone", r.range(-10, 10), r.range(-10, 10), 80 + i * 3, r, 1);
    d.splitterChild = true;
  }
  assert.equal(liveChildren(field).length, spl.maxConcurrent, "6 live children pre-seeded");
  const s = mkSplitter(field, enemies, 0, 0, 100, 31);
  field.damage(s, 99, ev0(), ship);
  assert.ok(s.dead, "parent killed");
  assert.equal(liveChildren(field).length, spl.maxConcurrent, "no children above the cap");
});

test("I24: score 60 (parent) / 40 (child), threat 1.3, kill event carries it", () => {
  const s = CONFIG.combat.score, t = CONFIG.targeting.threat;
  assert.equal(s.splitter, 60, "parent score");
  assert.equal(s.drone, 40, "child score (drone)");
  assert.equal(t.splitter, 1.3, "threat");
  const field = mkField(37); const enemies = mkEnemies(37);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 50, 0, 0, 0);
  const p = mkSplitter(field, enemies, 0, 0, 100, 37);
  const ev = ev0();
  field.damage(p, 99, ev, ship);
  assert.equal(ev.destroyed.length, 1, "one destruction event");
  assert.equal(ev.destroyed[0].score, 60, "event score");
  assert.equal(ev.destroyed[0].kind, "enemy");
});

test("I24: twin runs - same-seed split is frame-identical", () => {
  function run() {
    const field = mkField(53); const enemies = mkEnemies(53);
    field.enemies = enemies;
    const ship = mkShip(0, 0, 50, 0, 0, 0);
    const s = mkSplitter(field, enemies, 0, 0, 100, 53);
    field.damage(s, 99, ev0(), ship);
    return liveChildren(field).map((k) => [k.id, k.x, k.y, k.z, k.vz, k.hp, k.radius]);
  }
  const a = run();
  const b = run();
  assert.equal(a.length, 2, "2 children per run");
  assert.deepEqual(a, b, "children identical across twin runs");
});
