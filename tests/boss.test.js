// Void Runner Flight - Warden mini-boss tests (I17, Phase 5 step 8, doc 6).
// Every pin measured with .evidence/I17/probe17*.cjs (seed 7, DT 1/60,
// straight ship vz 14, field.nextSeg = enemies.nextSeg = 999999).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { Targeting } from "../src/core/targeting.js";
import { WardenRun, Warden, variantCfg } from "../src/core/boss.js";
import { bossQueue } from "../src/core/levels.js"; // I57

const DT = 1 / 60;
const SEED = 7;

function fresh() {
  const field = new AsteroidField(); field.reset(SEED); field.nextSeg = 999999;
  const enemies = new EnemySystem(); enemies.reset(SEED); enemies.nextSeg = 999999;
  const warden = new WardenRun(SEED);
  return { field, enemies, warden };
}

function setup() {
  const t = fresh();
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
  let fired = 0;
  function frame() {
    t.field.step(DT, ship);
    t.enemies.step(DT, ship, t.field);
    t.warden.step(DT, ship, t.field, (x, y, z, vx, vy, vz) => { fired++; return t.enemies.spawnBossBolt(x, y, z, vx, vy, vz); });
    ship.z += ship.vz * DT;
  }
  return { field: t.field, enemies: t.enemies, warden: t.warden, ship, frame, firedCount: () => fired };
}

function runToActive(s) {
  let f = 0;
  while (!s.warden.warden || s.warden.warden.state !== "active") { s.frame(); f++; }
  return f;
}

test("I17-1 lifecycle: ahead 5744 -> spawn 5916 (entering at z 1520) -> active 6301 at gap 50", () => {
  const s = setup();
  let aheadF = -1, spawnF = -1, activeF = -1, stateAtSpawn = null, spawnZ = -1, inFieldAtSpawn = false, gapAtTransition = -1;
  for (let f = 1; f <= 7000; f++) {
    s.field.step(DT, s.ship);
    s.enemies.step(DT, s.ship, s.field);
    s.warden.step(DT, s.ship, s.field, (x, y, z, vx, vy, vz) => s.enemies.spawnBossBolt(x, y, z, vx, vy, vz));
    const b = s.warden.warden;
    if (aheadF < 0 && s.warden.status === "ahead") aheadF = f;
    if (spawnF < 0 && b) { spawnF = f; stateAtSpawn = b.state; spawnZ = b.z; inFieldAtSpawn = s.field.items.includes(b); }
    if (b && b.state === "active" && activeF < 0) { activeF = f; gapAtTransition = b.z - s.ship.z; }
    s.ship.z += s.ship.vz * DT;
    if (activeF > 0 && f >= activeF + 2) break;
  }
  assert.equal(aheadF, 5744);
  assert.equal(spawnF, 5916);
  assert.equal(stateAtSpawn, "entering");
  assert.equal(spawnZ, 1520);
  assert.ok(inFieldAtSpawn);
  assert.equal(s.warden.warden.id, 10000000);
  assert.equal(activeF, 6301);
  assert.ok(Math.abs(gapAtTransition - 50) < 1e-9);
});

test("I17-2 entry: stationary at z 1520, zero bolts, never below standoff before the flip", () => {
  const s = setup();
  let minGap = Infinity, firedAtActive = -1, activeF = -1, zAtActive = -1;
  for (let f = 1; f <= 7000; f++) {
    s.field.step(DT, s.ship);
    s.enemies.step(DT, s.ship, s.field);
    s.warden.step(DT, s.ship, s.field, (x, y, z, vx, vy, vz) => s.enemies.spawnBossBolt(x, y, z, vx, vy, vz));
    const b = s.warden.warden;
    if (b) {
      if (b.state === "entering") { const gap = b.z - s.ship.z; if (gap < minGap) minGap = gap; }
      if (b.state === "active" && activeF < 0) { activeF = f; firedAtActive = s.firedCount(); zAtActive = b.z; }
    }
    s.ship.z += s.ship.vz * DT;
    if (activeF > 0 && f >= activeF + 2) break;
  }
  assert.equal(firedAtActive, 0);
  assert.equal(zAtActive, 1520);
  assert.ok(minGap > 50 && minGap < 50.3);
});

test("I17-3 standoff: gap constant (speed match) over 120 frames post-active", () => {
  const s = setup();
  const gaps = [];
  for (let f = 1; f <= 7000 && gaps.length < 120; f++) {
    s.frame();
    const b = s.warden.warden;
    if (b && b.state === "active") gaps.push(b.z - s.ship.z);
  }
  assert.equal(gaps.length, 120);
  assert.ok(gaps[0] > 49.7 && gaps[0] < 50.01);
  for (const g of gaps) assert.ok(Math.abs(g - gaps[0]) < 1e-9);
});

test("I17-4 phase 1: first burst rel 343 (size 3); straight-ship hits 404 / 749 / 1092 -> over", () => {
  const s = setup();
  let activeF = -1, firstBurstF = -1, burstSizes = [], hpDrops = [];
  for (let f = 1; f <= 7500; f++) {
    const hp0 = s.enemies.hp, fired0 = s.firedCount();
    s.frame();
    const b = s.warden.warden;
    if (b && b.state === "active" && activeF < 0) activeF = f;
    if (activeF > 0) {
      if (s.firedCount() > fired0) { if (firstBurstF < 0) firstBurstF = f; burstSizes.push(s.firedCount() - fired0); }
      if (s.enemies.hp < hp0) hpDrops.push(f - activeF);
    }
    if (activeF > 0 && s.enemies.over) break;
  }
  assert.equal(firstBurstF - activeF, 343);
  assert.equal(burstSizes[0], 3);
  assert.deepEqual(hpDrops.slice(0, 3), [404, 749, 1092]);
  assert.ok(s.enemies.over);
});

test("I17-5 weak cycle: tele 241 / open 301 / reClose 482; x2 open, x1 closed", () => {
  const s = setup();
  let activeF = -1, teleF = -1, openF = -1, reCloseF = -1;
  for (let f = 1; f <= 7500; f++) {
    s.frame();
    const b = s.warden.warden;
    if (!b || b.state !== "active") continue;
    if (activeF < 0) activeF = f;
    const rel = f - activeF;
    if (teleF < 0 && b.weakState === "tele") teleF = rel;
    if (openF < 0 && b.weakState === "open") openF = rel;
    if (reCloseF < 0 && openF > 0 && b.weakState === "closed" && rel > openF + 100) reCloseF = rel;
    if (reCloseF > 0) break;
  }
  assert.equal(teleF, 241);
  assert.equal(openF, 301);
  assert.equal(reCloseF, 482);
  const s2 = setup();
  let did = false;
  for (let f = 1; f <= 7500 && !did; f++) {
    s2.frame();
    const b = s2.warden.warden;
    if (b && b.state === "active" && b.weakState === "open") {
      s2.field.damage(b, 2, { destroyed: [] });
      assert.equal(b.hp, 56);
      did = true;
    }
  }
  assert.ok(did);
  const s3 = setup();
  let did3 = false;
  for (let f = 1; f <= 7500 && !did3; f++) {
    s3.frame();
    const b = s3.warden.warden;
    if (b && b.state === "active" && b.weakState === "closed") {
      s3.field.damage(b, 2, { destroyed: [] });
      assert.equal(b.hp, 58);
      did3 = true;
    }
  }
  assert.ok(did3);
});

test("I17-6 phase 3: forced at the active frame (60->39->19); pattern interleave [[342,5],[360,8],[595,5],[721,8],[848,5]]", () => {
  const s = setup();
  runToActive(s);
  const b = s.warden.warden;
  const ev = { destroyed: [] };
  s.field.damage(b, 21, ev);
  s.field.damage(b, 20, ev);
  assert.equal(b.hp, 19);
  s.frame();
  assert.equal(b.phase, 3);
  const sizes = [];
  for (let f = 1; f <= 900; f++) {
    const f0 = s.firedCount();
    s.frame();
    const d = s.firedCount() - f0;
    if (d > 0) sizes.push([f, d]);
  }
  assert.deepEqual(sizes, [[342, 5], [360, 8], [595, 5], [721, 8], [848, 5]]);
});

test("I17-7 phase 2 only: frac 0.65, first burst at loop-f 342 size 4", () => {
  const s = setup();
  runToActive(s);
  const b = s.warden.warden;
  s.field.damage(b, 21, { destroyed: [] });
  s.frame();
  assert.equal(b.phase, 2);
  assert.ok(Math.abs(b.hp / b.maxHp - 0.65) < 1e-9);
  let burstF = -1, burstSize = 0;
  for (let f = 1; f <= 400; f++) {
    const f0 = s.firedCount();
    s.frame();
    if (s.firedCount() > f0) { burstF = f; burstSize = s.firedCount() - f0; break; }
  }
  assert.equal(burstF, 342);
  assert.equal(burstSize, 4);
});

test("I17-8 sweep: exact land +11 at rel 661, -11 at rel 1323", () => {
  const s = setup();
  let activeF = -1, land1F = -1, land1X = 0, land2F = -1, land2X = 0;
  for (let f = 1; f <= 8000; f++) {
    s.frame();
    const b = s.warden.warden;
    if (!b) continue;
    if (b.state === "active" && activeF < 0) activeF = f;
    if (activeF < 0) continue;
    const rel = f - activeF;
    if (land1F < 0 && Math.abs(b.x - 11) < 1e-9) { land1F = rel; land1X = b.x; }
    else if (land1F > 0 && land2F < 0 && rel > land1F + 60 && Math.abs(b.x + 11) < 1e-9) { land2F = rel; land2X = b.x; }
    if (land2F > 0) break;
  }
  assert.equal(land1F, 661);
  assert.ok(Math.abs(land1X - 11) < 1e-9); // probe-tolerance: exact-land assignment is the next frame
  assert.equal(land2F, 1323);
  assert.ok(Math.abs(land2X + 11) < 1e-9);
});

test("I17-9 standoff control: pull -5 / push +5 / caps +-12 / deadband 0 (direct gap injection)", () => {
  const s = setup();
  runToActive(s);
  const b = s.warden.warden;
  for (const [gap, dvz] of [[60, -5], [40, 5], [100, -12], [10, 12], [50, 0]]) {
    b.z = s.ship.z + gap;
    s.warden.step(DT, s.ship, s.field, () => {});
    assert.ok(Math.abs((b.vz - s.ship.vz) - dvz) < 1e-9);
  }
});

test("I17-10 death: score 1000 kind boss, status clear, filtered from the field", () => {
  const s = setup();
  const ev = { destroyed: [] };
  let before = -1;
  for (let f = 1; f <= 7500; f++) {
    s.frame();
    const b = s.warden.warden;
    if (b && b.state === "active" && b.weakState === "open") {
      before = s.field.items.length;
      s.field.damage(b, 100, ev);
      break;
    }
  }
  const b = s.warden.warden;
  assert.ok(b.dead);
  assert.equal(ev.destroyed.length, 1);
  assert.equal(ev.destroyed[0].score, 1000);
  assert.equal(ev.destroyed[0].kind, "boss");
  s.warden.step(DT, s.ship, s.field, () => {});
  assert.equal(s.warden.status, "clear");
  s.field.step(DT, s.ship);
  assert.equal(s.field.items.length, before - 1);
  assert.ok(!s.field.items.includes(b));
});

test("I17-11 targeting: the Warden is the best candidate at the standoff (id 10000000)", () => {
  const s = setup();
  runToActive(s);
  const tg = new Targeting();
  const out = tg.step(DT, s.ship, s.field, { lock: false });
  assert.ok(out.best);
  assert.equal(out.best.id, 10000000);
  assert.equal(out.best.kind, "boss");
  assert.equal(out.lockedId, null);
});

test("I17-12 twin run: 3000 frames from z=1200 (wobble + boost 22.4) frame-identical, 2228 boss frames", () => {
  function twinRun() {
    const t = fresh();
    const ship = { x: 0, y: 0, z: 1200, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    let fired = 0;
    const rec = [];
    for (let f = 1; f <= 3000; f++) {
      ship.x = 3 * Math.sin(f * 0.01);
      if (f >= 1000 && f < 1200) ship.vz = 22.4; else ship.vz = 14;
      ship.vx = 3 * 0.01 * Math.cos(f * 0.01);
      t.field.step(DT, ship);
      t.enemies.step(DT, ship, t.field);
      t.warden.step(DT, ship, t.field, (x, y, z, vx, vy, vz) => { fired++; return t.enemies.spawnBossBolt(x, y, z, vx, vy, vz); });
      ship.z += ship.vz * DT;
      const b = t.warden.warden;
      rec.push(b ? [b.x.toFixed(12), b.z.toFixed(12), b.hp, b.weakState, b.phase, b.state, b.sweepT.toFixed(9), fired, t.enemies.bullets.length].join("|") : "none|" + fired);
    }
    return rec;
  }
  const a = twinRun(), b = twinRun();
  assert.equal(a.length, 3000);
  for (let i = 0; i < a.length; i++) assert.equal(a[i], b[i]);
  let bossFrames = 0;
  for (const row of a) if (!row.startsWith("none")) bossFrames++;
  assert.equal(bossFrames, 2228);
});

// ---------- I57: per-level Warden variants + boss queue ----------

test("I57-5 variantCfg identity: null/undefined -> the base object itself", () => {
  assert.equal(variantCfg(CONFIG.boss, null), CONFIG.boss);
  assert.equal(variantCfg(CONFIG.boss, undefined), CONFIG.boss);
});

test("I57-6 variantCfg merge: copy, overrides applied, base untouched", () => {
  const base = { atZ: 100, hp: 10, radius: 1, aheadZ: 160 };
  const c = variantCfg(base, { name: "X", hp: 20, radius: 2 });
  assert.notEqual(c, base);
  assert.equal(c.name, "X");
  assert.equal(c.hp, 20);
  assert.equal(c.radius, 2);
  assert.equal(c.atZ, 100);
  assert.equal(c.aheadZ, 160);
  assert.equal(base.hp, 10);
  assert.equal(base.radius, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(base, "name"), false);
});

test("I57-3 1-entry twin: explicit [{atZ:1500,variant:0}] == default (600 frames from z 0)", () => {
  function run(queue) {
    const warden = new WardenRun(SEED, CONFIG.boss, queue);
    const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    const rec = [];
    for (let f = 0; f < 600; f++) {
      warden.step(DT, ship, { items: [] }, () => {});
      const b = warden.warden;
      rec.push(warden.status + (b ? "|" + b.x.toFixed(9) + "|" + b.z.toFixed(9) + "|" + b.hp : ""));
      ship.z += 14 * DT;
    }
    return rec;
  }
  assert.deepEqual(run(null), run([{ atZ: 1500, variant: 0 }]));
});

test("I57-1 5-entry queue: each variant spawns at atZ+20 with ladder stats, clear advances", () => {
  const Q = bossQueue();
  const warden = new WardenRun(SEED, CONFIG.boss, Q);
  const field = { items: [] };
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
  const names = ["SENTINEL WARDEN", "GRAVEMINDER", "DUSTWRIGHT", "DOMINION WARDEN", "MOTHERSHIP WARDEN"];
  const hps = [60, 72, 85, 100, 120];
  const radii = [3.0, 3.2, 3.4, 3.6, 3.8];
  for (let k = 0; k < 5; k++) {
    ship.z = Q[k].atZ - 155;
    let f = 0;
    while (!warden.warden) { warden.step(DT, ship, field, () => {}); ship.z += 14 * DT; if (++f > 500) throw new Error("no spawn at boss " + k); }
    const b = warden.warden;
    assert.equal(b.z, Q[k].atZ + 20);
    assert.equal(b.hp, hps[k]);
    assert.equal(b.maxHp, hps[k]);
    assert.equal(b.radius, radii[k]);
    assert.equal(b.name, names[k]);
    assert.equal(warden.lastName, names[k]);
    assert.equal(warden.status, "active");
    b.hp = 0; b.dead = true;
    warden.step(DT, ship, field, () => {});
    assert.equal(warden.status, k < 4 ? "none" : "clear");
    assert.equal(warden.killed, k + 1);
    assert.equal(warden.warden, null);
  }
  for (let f = 0; f < 30; f++) { warden.step(DT, ship, field, () => {}); ship.z += 14 * DT; }
  assert.equal(warden.status, "clear");
  assert.equal(warden.warden, null);
});

test("I57-2 default 1-entry: stays clear, no respawn (60 frames)", () => {
  const warden = new WardenRun(SEED);
  const ship = { x: 0, y: 0, z: 1500 - 155, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
  let f = 0;
  while (!warden.warden) { warden.step(DT, ship, { items: [] }, () => {}); ship.z += 14 * DT; if (++f > 500) throw new Error("no spawn"); }
  const b = warden.warden;
  b.hp = 0; b.dead = true;
  warden.step(DT, ship, { items: [] }, () => {});
  assert.equal(warden.status, "clear");
  assert.equal(warden.killed, 1);
  for (let g = 0; g < 60; g++) { warden.step(DT, ship, { items: [] }, () => {}); ship.z += 14 * DT; }
  assert.equal(warden.status, "clear");
  assert.equal(warden.warden, null);
});

test("I57-4 Warden name: base 'WARDEN', variant name merged through variantCfg", () => {
  const b1 = new Warden(0, 0, 100, CONFIG.boss);
  assert.equal(b1.name, "WARDEN");
  const v = CONFIG.boss.variants[1];
  const b2 = new Warden(0, 0, 100, variantCfg(CONFIG.boss, v));
  assert.equal(b2.name, v.name);
  assert.equal(b2.hp, v.hp);
  assert.equal(b2.maxHp, v.hp);
  assert.equal(b2.radius, v.radius);
});

test("I57-7 5-boss kill sequence is deterministic (twin runs identical)", () => {
  function run() {
    const Q = bossQueue();
    const warden = new WardenRun(SEED, CONFIG.boss, Q);
    const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    const rec = [];
    for (let k = 0; k < 5; k++) {
      ship.z = Q[k].atZ - 155;
      let f = 0;
      while (!warden.warden) { warden.step(DT, ship, { items: [] }, () => {}); ship.z += 14 * DT; if (++f > 500) throw new Error("no spawn"); }
      const b = warden.warden;
      rec.push("spawn " + b.z + " " + b.hp + " " + b.name);
      b.hp = 0; b.dead = true;
      warden.step(DT, ship, { items: [] }, () => {});
      rec.push("clear " + warden.status + " killed " + warden.killed);
    }
    return rec;
  }
  assert.deepEqual(run(), run());
});
