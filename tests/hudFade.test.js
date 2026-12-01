// I112: boss-window HUD fade + narrow breakpoint (pure core).
import test from "node:test";
import assert from "node:assert/strict";
import { bossWindowActive, isNarrow } from "../src/core/hudFade.js";

test("bossWindowActive: not open on non-play screens", () => {
  assert.equal(bossWindowActive({ screen: "menu", status: "active", bossAlive: true, wardenDownT: 1.8 }), false);
  assert.equal(bossWindowActive({ screen: "over", status: "ahead", bossAlive: false, wardenDownT: 0 }), false);
});

test("bossWindowActive: idle play state is not the boss window", () => {
  assert.equal(bossWindowActive({ screen: "play", status: "none", bossAlive: false, wardenDownT: 0 }), false);
  assert.equal(bossWindowActive({ screen: "play", status: "clear", bossAlive: false, wardenDownT: 0 }), false);
});

test("bossWindowActive: approach (ahead) opens the window", () => {
  assert.equal(bossWindowActive({ screen: "play", status: "ahead", bossAlive: false, wardenDownT: 0 }), true);
});

test("bossWindowActive: active needs a living boss", () => {
  assert.equal(bossWindowActive({ screen: "play", status: "active", bossAlive: true, wardenDownT: 0 }), true);
  assert.equal(bossWindowActive({ screen: "play", status: "active", bossAlive: false, wardenDownT: 0 }), false);
});

test("bossWindowActive: destroyed down-beat keeps the window open", () => {
  assert.equal(bossWindowActive({ screen: "play", status: "none", bossAlive: false, wardenDownT: 1.8 }), true);
  assert.equal(bossWindowActive({ screen: "play", status: "clear", bossAlive: false, wardenDownT: 0.05 }), true);
});

test("bossWindowActive: screen gate beats everything", () => {
  assert.equal(bossWindowActive({ screen: "paused", status: "ahead", bossAlive: true, wardenDownT: 1.8 }), false);
  assert.equal(bossWindowActive({ screen: "replay", status: "active", bossAlive: true, wardenDownT: 0.1 }), false);
});

test("bossWindowActive: missing fields default closed", () => {
  assert.equal(bossWindowActive({}), false);
  assert.equal(bossWindowActive({ screen: "play" }), false);
  assert.equal(bossWindowActive({ screen: "play", wardenDownT: undefined }), false);
});

test("isNarrow: breakpoint at 560 css px", () => {
  assert.equal(isNarrow(360), true);
  assert.equal(isNarrow(559), true);
  assert.equal(isNarrow(560), false);
  assert.equal(isNarrow(640), false);
  assert.equal(isNarrow(1280), false);
  assert.equal(isNarrow(0), true);
});
