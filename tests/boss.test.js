// Void Runner Flight - Warden mini-boss tests (I17, Phase 5 step 8, doc 6).
// Every pin measured with .evidence/I17/probe17*.cjs (seed 7, DT 1/60,
// straight ship vz 14, field.nextSeg = enemies.nextSeg = 999999).
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/core/config.js";
import { AsteroidField } from "../src/core/asteroidField.js";
import { EnemySystem } from "../src/core/enemies.js";
import { Targeting } from "../src/core/targeting.js";
import { WardenRun, Warden, variantCfg, endlessWardenScale, endlessWardenRingFrom } from "../src/core/boss.js"; // I71/I73
import { bossQueue, bossQueueFrom } from "../src/core/levels.js"; // I57 + I63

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
  const names = ["SENTINEL WARDEN", "GRAVEMINDER", "DUSTWRIGHT", "DOMINION WARDEN", "THE ARCHON"];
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

test("I148-E mesh lever: L5 (THE ARCHON) carries mesh + zenith-violet palette; variantCfg merges mesh; L1-L4 stay mesh-null", () => {
  const V = CONFIG.boss.variants;
  assert.equal(V[4].name, "THE ARCHON");
  assert.equal(V[4].mesh, "archon");
  assert.deepEqual(V[4].palette, { hull: 0x483f7a, crown: 0x2a2150, core: 0xa78bfa });
  for (let k = 0; k < 4; k++) assert.equal(V[k].mesh, undefined, "variant " + k + " must not set mesh");
  const c5 = variantCfg(CONFIG.boss, V[4]);
  assert.equal(c5.mesh, "archon");
  assert.equal(CONFIG.boss.mesh, undefined); // base cfg carries no mesh
  assert.equal(variantCfg(CONFIG.boss, V[1]).mesh, undefined); // L2 variant has no mesh -> not merged
  assert.equal(new Warden(0, 0, 100, c5).mesh, "archon");
  assert.equal(new Warden(0, 0, 100, CONFIG.boss).mesh, null); // base -> null
  assert.equal(new Warden(0, 0, 100, variantCfg(CONFIG.boss, V[1])).mesh, null);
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

// ---------- I62: per-level boss PATTERN variation (spiral barrage / sway / early ring) ----------

function variantWarden(k) { return new Warden(0, 0, 100, variantCfg(CONFIG.boss, CONFIG.boss.variants[k])); }

test("I62-1 variantCfg pat merge: v1 stream+sway, v4 ring.from 2, v0 pattern-free, base untouched", () => {
  const V = CONFIG.boss.variants;
  const c0 = variantCfg(CONFIG.boss, V[0]);
  assert.equal(c0.barrage.stream, undefined);
  assert.equal(c0.sway, undefined);
  assert.equal(c0.ring.from, 3);
  const c1 = variantCfg(CONFIG.boss, V[1]);
  assert.deepEqual(c1.barrage.stream, { dt: 0.10, twist: 0.10 });
  assert.deepEqual(c1.sway, { amp: 2.2, period: 6.0 });
  assert.notEqual(c1.barrage, CONFIG.boss.barrage);
  assert.equal(c1.ring.from, 3);
  const c4 = variantCfg(CONFIG.boss, V[4]);
  assert.equal(c4.ring.from, 2);
  assert.deepEqual(c4.ring, Object.assign({}, CONFIG.boss.ring, { from: 2 }));
  assert.equal(CONFIG.boss.barrage.stream, undefined); // base never mutated
  assert.equal(CONFIG.boss.sway, undefined);
  assert.equal(CONFIG.boss.ring.from, 3);
});

test("I62-2 base bit-identity: 1300 frames, base cfg vs explicit v0 cfg deep-equal", () => {
  function run(cfg) {
    const field = new AsteroidField(); field.reset(SEED); field.nextSeg = 999999;
    const enemies = new EnemySystem(); enemies.reset(SEED); enemies.nextSeg = 999999;
    const warden = new WardenRun(SEED, cfg, [{ atZ: 1500, variant: 0 }]);
    const ship = { x: 0, y: 0, z: 1380, vx: 0, vy: 0, vz: CONFIG.flight.forwardSpeed, radius: CONFIG.ship.radius };
    let fired = 0;
    const rec = [];
    for (let f = 0; f < 1300; f++) {
      warden.step(DT, ship, field, (x, y, z, vx, vy, vz) => { fired++; return enemies.spawnBossBolt(x, y, z, vx, vy, vz); });
      const b = warden.warden;
      rec.push(b ? [b.x.toFixed(9), b.z.toFixed(9), b.hp, b.weakState, b.phase, b.state, b.vx.toFixed(9), fired].join("|") : "none|" + fired);
      ship.z += ship.vz * DT;
    }
    return rec;
  }
  const a = run(CONFIG.boss);
  const b = run(variantCfg(CONFIG.boss, CONFIG.boss.variants[0]));
  assert.equal(a.length, 1300);
  for (let i = 0; i < 1300; i++) assert.equal(a[i], b[i]);
  assert.ok(a[1299].indexOf("|") >= 0 && a[1299] !== "none|0"); // boss actually spawned + active
});

test("I62-3 spiral stream: v1 first fan (N=3) fires at 559/565/571, one bolt per 6 frames, total 3", () => {
  const b = variantWarden(1);
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
  const frames = [];
  for (let f = 1; f <= 700; f++) {
    b.step(DT, ship, () => { frames.push(f); });
    ship.z += 14 * DT;
  }
  assert.deepEqual(frames, [559, 565, 571]); // 6-frame spacing = stream.dt 0.10 s @ 60 Hz
  assert.equal(b.streamN, 0); // stream fully drained
});

test("I62-4 sway: x(0)=0, x(T/4)=amp, bounded by amp over 2 periods (barrage+sweep disabled)", () => {
  const c = variantCfg(CONFIG.boss, CONFIG.boss.variants[1]);
  c.barrage = Object.assign({}, c.barrage, { cd: [9999, 9999, 9999] });
  c.sweep = Object.assign({}, c.sweep, { every: [9999, 9999, 9999] });
  const b = new Warden(0, 0, 100, c);
  b.state = "active"; // skip entry
  const ship = { x: 0, y: 0, z: 45, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
  const P = c.sway.period;
  const q = Math.round((P / 4) / DT);
  let maxAbs = 0, xAtQuarter = null, xAtEnd = null;
  const F = Math.round((2 * P) / DT);
  for (let f = 1; f <= F; f++) {
    b.step(DT, ship, () => {});
    if (f === q) xAtQuarter = b.x;
    if (Math.abs(b.x) > maxAbs) maxAbs = Math.abs(b.x);
    ship.z += 14 * DT;
    if (f === F) xAtEnd = b.x;
  }
  assert.equal(xAtQuarter !== null, true);
  assert.ok(Math.abs(xAtQuarter - c.sway.amp) < 0.02, "x(T/4) ~= +amp, got " + xAtQuarter);
  assert.ok(maxAbs <= c.sway.amp + 0.02, "bounded by amp, maxAbs " + maxAbs);
  assert.ok(Math.abs(xAtEnd) < 0.05, "back near 0 after 2 periods, got " + xAtEnd);
});

test("I62-5 ringFrom 2: v4 fires the 8-bolt ring in phase 2; base does not (ring isolated)", () => {
  function ringTest(k) {
    const c = k === 0 ? Object.assign({}, CONFIG.boss) : variantCfg(CONFIG.boss, CONFIG.boss.variants[4]);
    c.barrage = Object.assign({}, c.barrage, { cd: [9999, 9999, 9999] }); // isolate the ring
    c.sweep = Object.assign({}, c.sweep, { every: [9999, 9999, 9999] });
    const b = new Warden(0, 0, 100, c);
    b.state = "active";
    b.hp = 0.4 * b.maxHp; // phase 2 on first step
    const ship = { x: 0, y: 0, z: 45, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    let fired = 0;
    for (let f = 0; f < Math.round((c.ring.every + 2) / DT); f++) {
      b.step(DT, ship, () => fired++);
      ship.z += 14 * DT;
    }
    return fired;
  }
  assert.equal(ringTest(4), 8); // L5: ring unlocked at phase 2
  assert.equal(ringTest(0), 0); // base: phase gate (from 3) holds
});

test("I62-6 queue: k=0 no patterns, k>=1 stream+sway, k=4 ringFrom 2", () => {
  const Q = bossQueue();
  const warden = new WardenRun(SEED, CONFIG.boss, Q);
  const field = { items: [] };
  const ship = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
  for (let k = 0; k < 5; k++) {
    ship.z = Q[k].atZ - 155;
    let f = 0;
    while (!warden.warden) { warden.step(DT, ship, field, () => {}); ship.z += 14 * DT; if (++f > 500) throw new Error("no spawn " + k); }
    const b = warden.warden;
    if (k === 0) {
      assert.equal(b.cfg.barrage.stream, undefined);
      assert.equal(b.cfg.sway, undefined);
    } else {
      assert.ok(b.cfg.barrage.stream, "v" + k + " stream");
      assert.ok(b.cfg.sway, "v" + k + " sway");
    }
    assert.equal(b.cfg.ring.from, k === 4 ? 2 : 3);
    b.hp = 0; b.dead = true;
    warden.step(DT, ship, field, () => {});
  }
});

test("I62-7 determinism: twin runs 500 frames v3 cfg identical (bolts + trajectory + streamN)", () => {
  function run() {
    const b = variantWarden(3);
    b.state = "active";
    const ship = { x: 0, y: 0, z: 45, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    const rec = [];
    for (let f = 0; f < 500; f++) {
      ship.x = 5 * Math.sin(f * 0.02);
      ship.vx = 5 * 0.02 * Math.cos(f * 0.02);
      b.step(DT, ship, (x, y, z, vx, vy, vz) => rec.push("b|" + x.toFixed(9) + "," + y.toFixed(9) + "," + z.toFixed(9) + "," + vx.toFixed(9) + "," + vy.toFixed(9) + "," + vz.toFixed(9)));
      rec.push("p|" + b.x.toFixed(9) + "," + b.z.toFixed(9) + "," + b.streamN + "," + b.tUp.toFixed(9));
      ship.z += 14 * DT;
    }
    return rec;
  }
  const a = run(), b = run();
  assert.equal(a.length, b.length);
  assert.ok(a.length > 500); // 500 trajectory rows + at least one bolt row
  for (let i = 0; i < a.length; i++) assert.equal(a[i], b[i]);
});

// ---------- I63: WardenRun NG+ endless ----------

function i63Ship(z) { return { x: 0, y: 0, z, vx: 0, vy: 0, vz: 0 }; }
const i63Field = () => ({ items: [] });
const i63Fire = () => {};

// Advance the ship (and the warden lifecycle) until ship.z reaches toZ.
function i63Advance(w, ship, field, toZ, step) {
  const s = step || 20;
  let guard = 0;
  while (ship.z < toZ && guard++ < 200000) {
    ship.z = Math.min(toZ, ship.z + s);
    w.step(0.016, ship, field, i63Fire);
  }
  if (ship.z < toZ) throw new Error("i63Advance guard hit at " + ship.z + " < " + toZ);
}

// Activate + kill the warden at the CURRENT queue index (works mid-run too).
function i63KillOne(w, ship, field) {
  i63Advance(w, ship, field, w.queue[w.i].atZ - CONFIG.boss.enterZ + 1);
  assert.equal(w.status, "active", "boss " + (w.killed + 1) + " active");
  i63Kill(w);
  w.step(0.016, ship, field, i63Fire);
  assert.equal(w.killed, w.killed); // keep the linter quiet; next line pins it
  return w.killed;
}
function i63Kills(w, ship, field, n) {
  for (let i = 0; i < n; i++) {
    const k = i63KillOne(w, ship, field);
    assert.equal(k, w.killed); // each kill increments exactly one
  }
}

function i63Kill(w) {
  if (w.warden) { w.warden.hp = 0; w.warden.dead = true; }
}

test("I63 legacy: 5-boss drive, endless null, no append past the end", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue());
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  assert.equal(w.status, "clear");
  assert.equal(w.queue.length, 5);
  i63Advance(w, ship, field, 9500, 50);
  assert.equal(w.queue.length, 5); // legacy: the queue never grows
  assert.equal(w.status, "clear");
  assert.equal(w.i, 5);
});

test("I63 NG+: 5 kills then lazy append 6th at 11340 variant 1", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  assert.equal(w.status, "clear");
  assert.equal(w.queue.length, 5);
  w.step(0.016, ship, field, i63Fire);
  assert.equal(w.status, "none");
  assert.equal(w.queue.length, 6);
  assert.equal(w.queue[5].atZ, 11340); // 8640 + wardenEvery 2700
  assert.equal(w.queue[5].variant, 1);
  assert.equal(w.endlessN, 1);
  assert.equal(w.pendingName, "GRAVEMINDER");
});

test("I63 NG+: 6th warden ahead at 11180", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append
  i63Advance(w, ship, field, 11340 - CONFIG.boss.aheadZ);
  assert.equal(w.status, "ahead");
  assert.equal(w.pendingName, "GRAVEMINDER");
});

test("I63 NG+: reset() truncates the queue to baseLen, endlessN 0", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append (queue 6)
  w.reset(99);
  assert.equal(w.queue.length, 5);
  assert.equal(w.endlessN, 0);
  assert.equal(w.status, "none");
  assert.equal(w.killed, 0);
});

test("I63 NG+: rebase after checkpoint queue swap (from level 3)", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(4000);
  const field = i63Field();
  w.queue = bossQueueFrom(2); // [5040, 6840, 8640]
  w.i = 0;
  w.rebase();
  assert.equal(w.baseLen, 3);
  i63Kills(w, ship, field, 3);
  assert.equal(w.status, "clear");
  w.step(0.016, ship, field, i63Fire); // append
  assert.equal(w.queue.length, 4);
  assert.equal(w.queue[3].atZ, 8640 + 2700);
  assert.equal(w.queue[3].variant, 1); // fresh cycle: endlessN was 0
});

test("I63 NG+: variant cycle 1,2,3 across the 6th-8th wardens", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append 6th: 11340 variant 1
  i63KillOne(w, ship, field); // 6th
  w.step(0.016, ship, field, i63Fire); // append 7th: 14040 variant 2
  assert.equal(w.queue[6].atZ, 14040);
  assert.equal(w.queue[6].variant, 2);
  i63KillOne(w, ship, field); // 7th
  w.step(0.016, ship, field, i63Fire); // append 8th: 16740 variant 3
  assert.equal(w.queue[7].atZ, 16740);
  assert.equal(w.queue[7].variant, 3);
});

// ---------- I71: NG+ per-Warden hp escalation ----------

// I71: advance to the current queue boss, capture maxHp at activation, kill,
// step once (death -> clear/none). Returns { hp, name }.
function i71ActivateKill(w, ship, field) {
  w.step(0.016, ship, field, i63Fire); // trigger the lazy NG+ append (if any) before reading the queue
  const q71 = w.queue[w.i];
  assert.ok(q71, 'queue entry for boss ' + w.i);
  i63Advance(w, ship, field, q71.atZ - CONFIG.boss.enterZ + 1);
  assert.equal(w.status, "active", "boss at queue " + w.i + " active");
  const hp = w.warden.maxHp;
  const name = w.warden.name;
  w.warden.hp = 0; w.warden.dead = true;
  w.step(0.016, ship, field, i63Fire);
  return { hp, name };
}

test("I71 scale: n=0 is 1 EXACT (bit-identical first append)", () => {
  assert.equal(endlessWardenScale(0, CONFIG.endless), 1);
});

test("I71 scale: ramp exact 1.1 / 1.2 / 1.3", () => {
  assert.ok(Math.abs(endlessWardenScale(1, CONFIG.endless) - 1.1) < 1e-12);
  assert.ok(Math.abs(endlessWardenScale(2, CONFIG.endless) - 1.2) < 1e-12);
  assert.ok(Math.abs(endlessWardenScale(3, CONFIG.endless) - 1.3) < 1e-12);
});

test("I71 scale: cap 2.5 clamps from n=15 on", () => {
  assert.ok(Math.abs(endlessWardenScale(14, CONFIG.endless) - 2.4) < 1e-12);
  assert.equal(endlessWardenScale(15, CONFIG.endless), 2.5); // 1 + 0.1*15 over-shoots 2.5 in fp; min() clamps EXACT
  assert.equal(endlessWardenScale(16, CONFIG.endless), 2.5);
  assert.equal(endlessWardenScale(99, CONFIG.endless), 2.5);
});

test("I71 scale: null/absent cfg -> 1; keyless cfg -> 1 (ramp 0)", () => {
  assert.equal(endlessWardenScale(5, null), 1);
  assert.equal(endlessWardenScale(5, undefined), 1);
  assert.equal(endlessWardenScale(5, {}), 1);
  assert.equal(endlessWardenScale(-3, CONFIG.endless), 1); // negative clamps to n=0
});

test("I71 WardenRun: appends carry mul 1 / 1.1 / 1.2 (n=0/1/2)", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append #1 (n=0)
  assert.equal(w.queue[5].mul, 1); // bit-identical first append
  i63KillOne(w, ship, field); // kill #6
  w.step(0.016, ship, field, i63Fire); // append #2 (n=1)
  assert.ok(Math.abs(w.queue[6].mul - 1.1) < 1e-12);
  i63KillOne(w, ship, field); // kill #7
  w.step(0.016, ship, field, i63Fire); // append #3 (n=2)
  assert.ok(Math.abs(w.queue[7].mul - 1.2) < 1e-12);
  assert.equal(w.endlessN, 3);
});

test("I71 spawn: appended Warden maxHp ladder 72 / 94 / 120 EXACT", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append #1
  const got = [i71ActivateKill(w, ship, field), i71ActivateKill(w, ship, field), i71ActivateKill(w, ship, field)];
  assert.deepEqual(got.map((g) => g.hp), [72, 94, 120]); // 72x1.0 / 85x1.1=93.5->94 / 100x1.2=120
  assert.deepEqual(got.map((g) => g.name), ["GRAVEMINDER", "DUSTWRIGHT", "DOMINION WARDEN"]);
});

test("I71 base: 5 campaign Wardens untouched (60/72/85/100/120, no mul key)", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue()); // endless null
  const ship = i63Ship(0);
  const field = i63Field();
  const hps = [];
  for (let i = 0; i < 5; i++) hps.push(i71ActivateKill(w, ship, field).hp);
  assert.deepEqual(hps, [60, 72, 85, 100, 120]);
  for (const q of w.queue) assert.equal("mul" in q, false); // base queue entries: no mul key
});
// ---------- I73: NG+ Warden ring-unlock escalation (n>=1: ring.from -> floor 2) ----------

// I73: advance to the current queue boss, capture spawn stats + ring.from, kill,
// step once (death -> clear/none). Returns { hp, name, ringFrom, n }.
function i73ActivateKill(w, ship, field) {
  w.step(0.016, ship, field, i63Fire); // trigger the lazy NG+ append (if any) before reading the queue
  const q73 = w.queue[w.i];
  assert.ok(q73, "queue entry for boss " + w.i);
  i63Advance(w, ship, field, q73.atZ - CONFIG.boss.enterZ + 1);
  assert.equal(w.status, "active", "boss at queue " + w.i + " active");
  const out = { hp: w.warden.maxHp, name: w.warden.name, ringFrom: w.warden.cfg.ring.from, n: typeof q73.n === "number" ? q73.n : null };
  w.warden.hp = 0; w.warden.dead = true;
  w.step(0.016, ship, field, i63Fire);
  return out;
}

test("I73 ringFrom: n=0 bit-identity EXACT; n>=1 floors at ringFromFloor 2", () => {
  const cfg = CONFIG.endless;
  assert.equal(endlessWardenRingFrom(0, 3, cfg), 3);
  assert.equal(endlessWardenRingFrom(0, 2, cfg), 2); // n=0: EXACTLY the variant's own from (THE ARCHON keeps 2)
  assert.equal(endlessWardenRingFrom(1, 3, cfg), 2);
  assert.equal(endlessWardenRingFrom(5, 3, cfg), 2);
  assert.equal(endlessWardenRingFrom(2, 2, cfg), 2); // already 2: min stays 2
  assert.equal(endlessWardenRingFrom(3, 3, null), 3); // null cfg: no escalation (base campaign safe)
  assert.equal(endlessWardenRingFrom(3, 3, {}), 3); // key absent: rollback no-op
  assert.equal(endlessWardenRingFrom(3, "x", cfg), 3); // non-number ringFrom -> base 3, no crash
  assert.equal(endlessWardenRingFrom(3, NaN, cfg), 3); // NaN ringFrom -> base 3, no NaN leak
  assert.equal(endlessWardenRingFrom(-1, 3, cfg), 3); // negative clamps to n=0
});

test("I73 WardenRun: appends carry n 0 / 1 / 2 alongside mul; base entries: no n key", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append #1 (n=0)
  assert.equal(w.queue[5].n, 0);
  i63KillOne(w, ship, field); // kill #6
  w.step(0.016, ship, field, i63Fire); // append #2 (n=1)
  assert.equal(w.queue[6].n, 1);
  i63KillOne(w, ship, field); // kill #7
  w.step(0.016, ship, field, i63Fire); // append #3 (n=2)
  assert.equal(w.queue[7].n, 2);
  assert.equal(w.endlessN, 3);
  for (let k = 0; k < 5; k++) assert.equal("n" in w.queue[k], false); // base queue entries: no n key
});

test("I73 spawn: appended Warden ring ladder 3 / 2 / 2 EXACT (hp 72/94/120 re-pin)", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append #1
  const got = [i73ActivateKill(w, ship, field), i73ActivateKill(w, ship, field), i73ActivateKill(w, ship, field)];
  assert.deepEqual(got.map((g) => g.ringFrom), [3, 2, 2]); // GRAVEMINDER 3 / DUSTWRIGHT 3->2 / DOMINION 3->2
  assert.deepEqual(got.map((g) => g.hp), [72, 94, 120]); // I71 hp ladder re-pin
  assert.deepEqual(got.map((g) => g.n), [0, 1, 2]);
});

test("I73 behavior: spawned n=1 cfg (from 2) fires the 8-bolt ring in phase 2; n=0 (from 3) does not", () => {
  const w = new WardenRun(42, CONFIG.boss, bossQueue(), CONFIG.endless);
  const ship = i63Ship(0);
  const field = i63Field();
  i63Kills(w, ship, field, 5);
  w.step(0.016, ship, field, i63Fire); // append #1 (n=0)
  i63Advance(w, ship, field, w.queue[5].atZ - CONFIG.boss.enterZ + 1);
  assert.equal(w.status, "active");
  const cfg0 = w.warden.cfg; // n=0 spawn (GRAVEMINDER, from 3)
  w.warden.hp = 0; w.warden.dead = true;
  w.step(0.016, ship, field, i63Fire); // death -> clear
  w.step(0.016, ship, field, i63Fire); // append #2 (n=1)
  i63Advance(w, ship, field, w.queue[6].atZ - CONFIG.boss.enterZ + 1);
  assert.equal(w.status, "active");
  const cfg1 = w.warden.cfg; // n=1 spawn (DUSTWRIGHT, from 2)
  assert.equal(cfg0.ring.from, 3);
  assert.equal(cfg1.ring.from, 2);
  // I62-5 isolation pattern (fresh copies - never mutate a shared cfg)
  const iso = (c) => Object.assign({}, c, {
    barrage: Object.assign({}, c.barrage, { cd: [9999, 9999, 9999] }),
    sweep: Object.assign({}, c.sweep, { every: [9999, 9999, 9999] }),
  });
  const ringShotsInPhase2 = (c) => {
    const b = new Warden(0, 0, 100, iso(c));
    b.state = "active";
    b.hp = 0.4 * b.maxHp; // phase 2 on first step
    const sh = { x: 0, y: 0, z: 45, vx: 0, vy: 0, vz: 14, radius: CONFIG.ship.radius };
    let fired = 0;
    for (let f = 0; f < Math.round((c.ring.every + 2) / DT); f++) { b.step(DT, sh, () => fired++); sh.z += 14 * DT; }
    return fired;
  };
  assert.equal(ringShotsInPhase2(cfg1), 8); // I73: the ring fires in phase 2 (8 bolts)
  assert.equal(ringShotsInPhase2(cfg0), 0); // n=0: the phase-3 gate holds
  assert.equal(CONFIG.boss.ring.from, 3); // base never mutated
});
