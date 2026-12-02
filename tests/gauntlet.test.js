// I121: GAUNTLET mode - config shape pin + the reused time-attack timer helpers at the
// gauntlet duration. The invulnerability siphon + menu wiring are covered by smoke (SERVED
// literals + a live 62 s headless run), not by forced pure logic here.
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { taRemaining, taIsOver, taUrgent, taFormat, taBestRecord } from "../src/core/timeAttack.js";

test("gauntlet: CONFIG.gauntlet shape pin", () => {
  assert.ok(CONFIG.gauntlet, "CONFIG.gauntlet exists");
  assert.equal(CONFIG.gauntlet.duration, 60, "duration 60");
  assert.equal(CONFIG.gauntlet.warn, 10, "warn 10");
  assert.notEqual(CONFIG.gauntlet, CONFIG.timeAttack, "separate key from timeAttack");
});

test("gauntlet: remaining at the gauntlet duration", () => {
  const d = CONFIG.gauntlet.duration;
  assert.equal(taRemaining(0, d), 60);
  assert.ok(Math.abs(taRemaining(59.5, d) - 0.5) < 1e-9);
  assert.equal(taRemaining(61, d), 0, "clamped at 0 after expiry");
});

test("gauntlet: over flips exactly at duration", () => {
  const d = CONFIG.gauntlet.duration;
  assert.equal(taIsOver(59.99, d), false);
  assert.equal(taIsOver(d, d), true);
  assert.equal(taIsOver(120, d), true);
});

test("gauntlet: urgent at the warn threshold", () => {
  const w = CONFIG.gauntlet.warn;
  assert.equal(taUrgent(w, w), true, "inclusive at warn");
  assert.equal(taUrgent(w + 0.01, w), false);
  assert.equal(taUrgent(0, w), true);
});

test("gauntlet: format + best-record at the gauntlet values", () => {
  assert.equal(taFormat(CONFIG.gauntlet.duration), "60.0");
  assert.equal(taFormat(0.4), "0.4");
  assert.deepEqual(taBestRecord(0, 500), { best: 500, record: true });
  assert.deepEqual(taBestRecord(1000, 500), { best: 1000, record: false }, "non-record keeps the prev best");
});
