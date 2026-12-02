// I137 VULNERABLE/EXPOSED state indicator pins (G2): the carrier shield-down
// crossing event (the "convoy exposed" signal) + the additive ev contract.
// Scope: design/scope-check-I137.md. Core-only - the render indicators
// (carrier offline flicker + aegis stun state) are render-side and smoke-tested.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { Combat } from "../src/core/combat.js";
import { FlightController } from "../src/core/flight.js";
import { RNG } from "../src/core/rng.js";

const FS = CONFIG.flight.forwardSpeed;
const SH = CONFIG.enemies.carrier.shield;

function mkField(seed) { const f = new AsteroidField(); f.reset(seed); f.nextSeg = 999999; return f; }
function mkEnemies(seed) { const em = new EnemySystem(); em.reset(seed); em.nextSeg = 999999; return em; }
function mkShip(x, y, z, vx, vy, vz = FS) { return { x, y, z, vx, vy, vz, radius: CONFIG.ship.radius }; }
function mkCarrier(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "carrier", x, y, z, new RNG(seed), 1); }
function mkDrone(field, enemies, x, y, z, seed) { return enemies.spawnEnemy(field, "drone", x, y, z, new RNG(seed), 1); }
function ev137() { return { destroyed: [], hits: 0, missiles: 0, negated: 0, shieldDown: 0 }; }

test("I137: shield-down counts EXACTLY once at the crossing (up -> down)", () => {
  const field = mkField(31); const enemies = mkEnemies(31);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const c1 = mkCarrier(field, enemies, 0, 0, 100, 31);
  const d = mkDrone(field, enemies, 2, 0, 100, 32);
  c1.x = 0; c1.y = 0; c1.z = 100;
  d.x = 2; d.y = 0; d.z = 100;
  assert.ok(Math.hypot(d.x - c1.x, d.y - c1.y, d.z - c1.z) <= SH.radius, "drone is inside the shield radius");
  c1.shield.hp = 2; // two hits left
  const hp0 = d.hp;
  const ev1 = ev137();
  field.damage(d, 1, ev1, ship); // absorbed, shield 2 -> 1 (no crossing)
  assert.equal(ev1.shieldDown, 0, "no crossing on a non-breaking absorbed hit");
  assert.equal(c1.shield.hp, 1, "shield took the hit");
  assert.equal(d.hp, hp0, "victim untouched while the shield holds");
  const ev2 = ev137();
  field.damage(d, 1, ev2, ship); // the breaking hit (1 -> 0 crossing)
  assert.equal(ev2.shieldDown, 1, "the crossing counts exactly once");
  assert.ok(c1.shield.hp <= 0, "shield offline after the breaking hit");
  const hp1 = d.hp;
  const ev3 = ev137();
  field.damage(d, 1, ev3, ship); // offline: the victim takes it - NO re-count
  assert.equal(ev3.shieldDown, 0, "an offline shield never re-counts the cue");
  assert.equal(d.hp, hp1 - 1, "offline shield: the victim takes the hit");
});

test("I137: no carrier -> the field never fabricates shieldDown", () => {
  const field = mkField(37); const enemies = mkEnemies(37);
  field.enemies = enemies;
  const ship = mkShip(0, 0, 0, 0, 0, 0);
  const d = mkDrone(field, enemies, 3, 1, 100, 37);
  const hp0 = d.hp;
  const ev = ev137();
  field.damage(d, 1, ev, ship);
  assert.equal(ev.shieldDown, 0, "no carrier, no cue");
  assert.equal(d.hp, hp0 - 1, "the drone takes the hit directly");
});

test("I137: combat.step ev carries shieldDown: 0 in a carrier-free world (additive contract)", () => {
  const flight = new FlightController();
  const field = mkField(41);
  const combat = new Combat();
  const ev = combat.step(1 / 60, { x: flight.x, y: flight.y, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.speed, radius: CONFIG.ship.radius }, field, { fire: true });
  assert.equal(typeof ev.shieldDown, "number", "ev.shieldDown exists on the combat event");
  assert.equal(ev.shieldDown, 0, "nothing shielded -> zero");
});
