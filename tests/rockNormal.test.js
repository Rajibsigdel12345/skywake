import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// I102 contract: CC0 rock normal-detail asset + triplanar normal hook wiring.
// The shader behavior itself is verified headless (smoke102); these pins keep
// the asset within the dist budget and the main.js wiring intact.
test("I102 rock_normal asset exists within budget", () => {
  const p = join(root, "assets", "rock_normal.jpg");
  const st = statSync(p);
  assert.ok(st.size > 20000, "rock_normal.jpg implausibly small: " + st.size);
  assert.ok(st.size < 100000, "rock_normal.jpg over budget: " + st.size);
});

test("I102 main.js normal-detail wiring present", () => {
  const s = readFileSync(join(root, "src", "main.js"), "utf8");
  assert.ok(s.includes("assets/rock_normal.jpg"), "normal tex load");
  assert.ok(s.includes("rockNormalTex.colorSpace = THREE.NoColorSpace"), "NoColorSpace on normal map");
  assert.ok(s.includes("uniform sampler2D uRockNormalTex;"), "normal uniform decl");
  assert.ok(s.includes("uniform float uRockNormalStrength;"), "strength uniform decl");
  assert.ok(s.includes("shader.uniforms.uRockNormalStrength = { value: rockFx.normalStrength };"), "uniform set in onBeforeCompile");
  assert.ok(s.includes(".replace('#include <normal_fragment_maps>', rockFgNormal)"), "normal_fragment_maps hook");
  assert.ok(/normalStrength: 0\.\d+/.test(s), "rockFx.normalStrength numeric");
  assert.ok(s.includes("rockTexSet(strength, gain, scale, normalStrength)"), "tuner 4-arg");
});
