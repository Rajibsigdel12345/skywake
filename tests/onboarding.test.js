// I111: onboarding first-run script + level telegraph (pure core).
import test from "node:test";
import assert from "node:assert/strict";
import { createOnboarding, telegraphText } from "../src/core/onboarding.js";
import { CONFIG } from "../src/core/config.js";

const STEPS = [
  { id: "fly", at: 1.5, text: "STEER - WASD / ARROWS" },
  { id: "shoot", at: 7.0, text: "FIRE - LMB / SPACE" },
  { id: "dodge", event: "hurt", fallback: 60, text: "DODGE - STEER AROUND ASTEROIDS" },
  { id: "pickup", event: "pickup", fallback: 120, text: "GRAB ORBS - POWER-UPS" },
];

test("onboarding: time step fires when due, not before", () => {
  const ob = createOnboarding(STEPS);
  assert.equal(ob.tick(1.4), null);
  const s = ob.tick(1.5);
  assert.ok(s && s.id === "fly");
  assert.deepEqual(ob.ids(), ["fly"]);
});

test("onboarding: strict order (pending step only fires)", () => {
  const ob = createOnboarding(STEPS);
  ob.tick(1.5); // fly
  assert.equal(ob.tick(6.9), null); // shoot not due
  assert.equal(ob.onEvent("hurt"), null); // dodge not pending
  const s = ob.tick(7.0);
  assert.ok(s && s.id === "shoot");
});

test("onboarding: event step fires on its event only", () => {
  const ob = createOnboarding(STEPS);
  ob.tick(1.5); ob.tick(7.0); // fly, shoot
  assert.equal(ob.onEvent("pickup"), null); // wrong event (dodge pending)
  const s = ob.onEvent("hurt");
  assert.ok(s && s.id === "dodge");
});

test("onboarding: fallback un-stalls a never-fired event step", () => {
  const ob = createOnboarding(STEPS);
  ob.tick(1.5); ob.tick(7.0); // fly, shoot
  assert.equal(ob.tick(59.9), null);
  const s = ob.tick(60);
  assert.ok(s && s.id === "dodge"); // auto-fired, no hurt event
});

test("onboarding: completes the script (pickup last)", () => {
  const ob = createOnboarding(STEPS);
  ob.tick(1.5); ob.tick(7.0); ob.tick(60); // fly, shoot, dodge via fallback
  const s = ob.onEvent("pickup");
  assert.ok(s && s.id === "pickup");
  assert.ok(ob.done());
  assert.equal(ob.tick(1e9), null); // nothing left
});

test("onboarding: seen is inert", () => {
  const ob = createOnboarding(STEPS, true);
  assert.equal(ob.tick(1e9), null);
  assert.equal(ob.onEvent("hurt"), null);
  assert.equal(ob.onEvent("pickup"), null);
});

test("onboarding: empty steps -> immediately done", () => {
  const ob = createOnboarding([]);
  assert.ok(ob.done());
  assert.equal(ob.tick(1e9), null);
});

test("onboarding: telegraph within lead / beyond / no next", () => {
  assert.equal(telegraphText(1384, 14, "Drift Fields", 1440, 4.0), "Drift Fields");
  assert.equal(telegraphText(1383.9, 14, "Drift Fields", 1440, 4.0), null);
  assert.equal(telegraphText(0, 14, null, 1440, 4.0), null);
  assert.equal(telegraphText(0, 0, "X", 10, 4.0), null);
});

test("config: onboarding table shape (I111)", () => {
  const o = CONFIG.onboarding;
  assert.ok(o.telegraphLead > 0);
  assert.equal(o.steps.length, 4);
  assert.deepEqual(o.steps.map((s) => s.id), ["fly", "shoot", "dodge", "pickup"]);
  for (const s of o.steps) assert.ok(typeof s.text === "string" && s.text.length > 0);
  assert.ok(o.steps[0].at !== undefined && o.steps[1].at !== undefined);
  assert.ok(o.steps[2].event && o.steps[2].fallback !== undefined);
  assert.ok(o.steps[3].event && o.steps[3].fallback !== undefined);
});
