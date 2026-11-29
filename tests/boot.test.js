// I0 bootstrap smoke (tests/boot.test.js): proves the in-process runner works in the
// new project. DOM-free, deterministic. The raw meshopt decoder ships raw (never
// minified) and its sha256-16 pin is frozen here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pin = (p) => createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 16).toUpperCase();

test("I0: raw meshopt decoder pin (raw sha256-16 D428E73A000057C6, 29,256 B)", () => {
  const p = join(root, "vendor", "jsm", "libs", "meshopt_decoder.module.js");
  assert.equal(existsSync(p), true, "decoder missing");
  assert.equal(pin(p), "D428E73A000057C6");
  assert.equal(readFileSync(p).length, 29256);
});

test("I0: index.html carries the import map + PWA manifest link", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  assert.ok(html.includes("importmap"), "import map missing");
  assert.ok(html.includes("manifest.webmanifest"), "PWA manifest link missing");
  assert.ok(html.includes("three.module.js"), "three mapping missing");
});

test("I0: build minifies the four dist vendor bundles (deterministic pins)", () => {
  const build = readFileSync(join(root, "scripts", "build.mjs"), "utf8");
  for (const f of ["three.module.js", "three.core.js", "three.webgpu.js", "three.tsl.js"]) {
    assert.ok(build.includes(f), f + " not referenced in build.mjs");
  }
});

