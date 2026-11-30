// Skywake - I56 tests: title menu state machine + settings parsing. Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import {
  createMenuState,
  menuEvent,
  canContinue,
  defaultSettings,
  parseSettings,
  settingsToRaw,
  dprCapFor,
  sfxGainFor, // I93
  musicGainFor, // I95
} from "../src/core/menuState.js";

// ---------- state machine ----------

test("createMenuState: starts at title, no run, not over", () => {
  const s = createMenuState();
  assert.equal(s.screen, "title");
  assert.equal(s.runAlive, false);
  assert.equal(s.over, false);
});

test("title -> NEW GAME -> play (run alive, not over)", () => {
  const s = menuEvent(createMenuState(), "start-new");
  assert.equal(s.screen, "play");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("title CONTINUE is a no-op with no live run (same reference)", () => {
  const a = createMenuState();
  const b = menuEvent(a, "start-continue");
  assert.equal(b, a); // illegal: same object, unchanged
});

test("title CONTINUE resumes a kept run", () => {
  const a = createMenuState();
  const playing = menuEvent(a, "start-new");
  const paused = menuEvent(playing, "pause");
  const titled = menuEvent(paused, "quit-title");
  assert.equal(titled.screen, "title");
  assert.equal(titled.runAlive, true); // quit-title keeps the run
  const resumed = menuEvent(titled, "start-continue");
  assert.equal(resumed.screen, "play");
  assert.equal(resumed.runAlive, true);
});

test("play -> pause -> resume round-trips", () => {
  const playing = menuEvent(createMenuState(), "start-new");
  const paused = menuEvent(playing, "pause");
  assert.equal(paused.screen, "pause");
  assert.equal(paused.runAlive, true);
  const back = menuEvent(paused, "resume");
  assert.equal(back.screen, "play");
  assert.equal(back.runAlive, true);
});

test("play -> over clears runAlive and sets over", () => {
  const playing = menuEvent(createMenuState(), "start-new");
  const over = menuEvent(playing, "over");
  assert.equal(over.screen, "gameover");
  assert.equal(over.runAlive, false);
  assert.equal(over.over, true);
});

test("pause quit-title keeps runAlive; title CONTINUE then enabled", () => {
  const paused = menuEvent(menuEvent(createMenuState(), "start-new"), "pause");
  const titled = menuEvent(paused, "quit-title");
  assert.equal(titled.screen, "title");
  assert.equal(titled.runAlive, true);
  assert.equal(canContinue(titled), true);
});

test("gameover retry -> fresh play (run alive, not over)", () => {
  const over = menuEvent(menuEvent(createMenuState(), "start-new"), "over");
  const retried = menuEvent(over, "retry");
  assert.equal(retried.screen, "play");
  assert.equal(retried.runAlive, true);
  assert.equal(retried.over, false);
});

test("gameover to-title discards the run", () => {
  const over = menuEvent(menuEvent(createMenuState(), "start-new"), "over");
  const titled = menuEvent(over, "to-title");
  assert.equal(titled.screen, "title");
  assert.equal(titled.runAlive, false);
  assert.equal(titled.over, false);
  assert.equal(canContinue(titled), false);
});

test("title -> settings -> back round-trips, keeping runAlive", () => {
  const a = createMenuState();
  const playing = menuEvent(a, "start-new");
  const paused = menuEvent(playing, "pause");
  const titled = menuEvent(paused, "quit-title");
  const settings = menuEvent(titled, "settings");
  assert.equal(settings.screen, "settings");
  assert.equal(settings.runAlive, true);
  const back = menuEvent(settings, "back");
  assert.equal(back.screen, "title");
  assert.equal(back.runAlive, true);
});

test("restart is valid from play, pause, and gameover (fresh play each)", () => {
  const playing = menuEvent(createMenuState(), "start-new");
  assert.equal(menuEvent(playing, "restart").screen, "play");
  const paused = menuEvent(playing, "pause");
  const r1 = menuEvent(paused, "restart");
  assert.equal(r1.screen, "play");
  assert.equal(r1.runAlive, true);
  const over = menuEvent(playing, "over");
  const r2 = menuEvent(over, "restart");
  assert.equal(r2.screen, "play");
  assert.equal(r2.runAlive, true);
});

test("illegal events are no-ops returning the SAME reference", () => {
  const a = createMenuState(); // title
  assert.equal(menuEvent(a, "resume"), a);        // not paused
  assert.equal(menuEvent(a, "over"), a);          // not playing
  assert.equal(menuEvent(a, "retry"), a);         // not gameover
  assert.equal(menuEvent(a, "to-title"), a);      // not gameover
  assert.equal(menuEvent(a, "quit-title"), a);    // not paused
  assert.equal(menuEvent(a, "back"), a);          // not settings
  const playing = menuEvent(a, "start-new");
  assert.equal(menuEvent(playing, "start-new"), playing); // not title
  assert.equal(menuEvent(playing, "back"), playing);     // not settings
});

test("canContinue matrix", () => {
  const title0 = createMenuState();
  assert.equal(canContinue(title0), false); // title, no run
  const playing = menuEvent(title0, "start-new");
  assert.equal(canContinue(playing), false); // play is not a continue point
  const paused = menuEvent(playing, "pause");
  assert.equal(canContinue(paused), true); // pause keeps the run
  const titled = menuEvent(paused, "quit-title");
  assert.equal(canContinue(titled), true); // title with a live run
  const over = menuEvent(playing, "over");
  assert.equal(canContinue(over), false); // gameover discards
});

// ---------- settings ----------

test("defaultSettings: chase / high", () => {
  const d = defaultSettings();
  assert.equal(d.view, "chase");
  assert.equal(d.quality, "high");
});

test("parseSettings: valid JSON round-trips", () => {
  const s = parseSettings('{"view":"cockpit","quality":"low"}');
  assert.equal(s.view, "cockpit");
  assert.equal(s.quality, "low");
});

test("parseSettings: partial fills missing fields with defaults", () => {
  const s = parseSettings('{"view":"cockpit"}');
  assert.equal(s.view, "cockpit");
  assert.equal(s.quality, "high"); // default
});

test("parseSettings: garbage JSON -> defaults (no throw)", () => {
  const s = parseSettings("{not json");
  assert.deepEqual(s, defaultSettings());
});

test("parseSettings: non-string / null / array -> defaults", () => {
  assert.deepEqual(parseSettings(null), defaultSettings());
  assert.deepEqual(parseSettings(undefined), defaultSettings());
  assert.deepEqual(parseSettings(42), defaultSettings());
  assert.deepEqual(parseSettings("[]"), defaultSettings());
  assert.deepEqual(parseSettings('{"view":"chase","quality":"high","extra":1}'), defaultSettings()); // extra ignored, values default-equal
});

test("parseSettings: bad enums fall back to defaults per-field", () => {
  const s1 = parseSettings('{"view":"orbit","quality":"low"}');
  assert.equal(s1.view, "chase"); // bad view -> default
  assert.equal(s1.quality, "low"); // good quality kept
  const s2 = parseSettings('{"view":"cockpit","quality":"ultra"}');
  assert.equal(s2.view, "cockpit"); // good view kept
  assert.equal(s2.quality, "high"); // bad quality -> default
});

test("dprCapFor map: high 2 / med 1.5 / low 1 / unknown 2", () => {
  assert.equal(dprCapFor("high"), 2);
  assert.equal(dprCapFor("med"), 1.5);
  assert.equal(dprCapFor("low"), 1);
  assert.equal(dprCapFor("nope"), 2);
  assert.equal(dprCapFor(undefined), 2);
});

test("settingsToRaw round-trips through parseSettings", () => {
  const s = { view: "cockpit", quality: "med" };
  const raw = settingsToRaw(s);
  const back = parseSettings(raw);
  assert.equal(back.view, "cockpit");
  assert.equal(back.quality, "med");
});


// ---------- I57: campaign level-clear + victory screens ----------

test("I57 play --level-clear--> levelclear (run alive, not over)", () => {
  const s = menuEvent({ screen: "play", runAlive: true, over: false }, "level-clear");
  assert.equal(s.screen, "levelclear");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("I57 levelclear --next-level--> play (run alive)", () => {
  const s = menuEvent({ screen: "levelclear", runAlive: true, over: false }, "next-level");
  assert.equal(s.screen, "play");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("I57 play --victory--> victory (run alive, not over)", () => {
  const s = menuEvent({ screen: "play", runAlive: true, over: false }, "victory");
  assert.equal(s.screen, "victory");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("I57 victory --to-title--> title (run NOT alive)", () => {
  const s = menuEvent({ screen: "victory", runAlive: true, over: false }, "to-title");
  assert.equal(s.screen, "title");
  assert.equal(s.runAlive, false);
  assert.equal(s.over, false);
});

test("I57 victory --restart--> play (fresh run alive)", () => {
  const s = menuEvent({ screen: "victory", runAlive: true, over: false }, "restart");
  assert.equal(s.screen, "play");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("I57 illegal: title + level-clear is a no-op (same reference)", () => {
  const st = createMenuState();
  assert.equal(menuEvent(st, "level-clear"), st);
});

test("I57 illegal: play + next-level is a no-op (same reference)", () => {
  const st = { screen: "play", runAlive: true, over: false };
  assert.equal(menuEvent(st, "next-level"), st);
});

test("I57 illegal: levelclear + pause is a no-op (same reference)", () => {
  const st = { screen: "levelclear", runAlive: true, over: false };
  assert.equal(menuEvent(st, "pause"), st);
});

test("I57 illegal: levelclear + retry is a no-op (same reference)", () => {
  const st = { screen: "levelclear", runAlive: true, over: false };
  assert.equal(menuEvent(st, "retry"), st);
});

test("I57 illegal: levelclear + level-clear is a no-op (same reference)", () => {
  const st = { screen: "levelclear", runAlive: true, over: false };
  assert.equal(menuEvent(st, "level-clear"), st);
});

test("I57 illegal: victory + pause is a no-op (same reference)", () => {
  const st = { screen: "victory", runAlive: true, over: false };
  assert.equal(menuEvent(st, "pause"), st);
});

test("I57 illegal: victory + level-clear is a no-op (same reference)", () => {
  const st = { screen: "victory", runAlive: true, over: false };
  assert.equal(menuEvent(st, "level-clear"), st);
});

test("I57 illegal: victory + resume is a no-op (same reference)", () => {
  const st = { screen: "victory", runAlive: true, over: false };
  assert.equal(menuEvent(st, "resume"), st);
});

test("I57 canContinue unchanged: false on levelclear/victory", () => {
  assert.equal(canContinue({ screen: "levelclear", runAlive: true, over: false }), false);
  assert.equal(canContinue({ screen: "victory", runAlive: true, over: false }), false);
});

// ---------- I63: NG+ ----------

test("I63 victory + ng-plus -> play (run alive, not over)", () => {
  const s = menuEvent({ screen: "victory", runAlive: true, over: false }, "ng-plus");
  assert.equal(s.screen, "play");
  assert.equal(s.runAlive, true);
  assert.equal(s.over, false);
});

test("I63 play + ng-plus is a no-op (same reference)", () => {
  const a = { screen: "play", runAlive: true, over: false };
  assert.equal(menuEvent(a, "ng-plus"), a);
});

test("I63 victory + to-title / restart unchanged", () => {
  const v = { screen: "victory", runAlive: true, over: false };
  assert.equal(menuEvent(v, "to-title").screen, "title");
  assert.equal(menuEvent(v, "restart").screen, "play");
});

// ---------- I93: SFX bus volume setting ----------

test("I93 defaultSettings: sfx full", () => {
  assert.equal(defaultSettings().sfx, "full");
});

test("I93 parseSettings: sfx round-trips", () => {
  const s = parseSettings('{"view":"chase","quality":"high","sfx":"off"}');
  assert.equal(s.sfx, "off");
});

test("I93 parseSettings: bad sfx enum falls back to default", () => {
  assert.equal(parseSettings('{"sfx":"loud"}').sfx, "full");
  assert.equal(parseSettings('{"view":"cockpit"}').sfx, "full"); // partial fills default
});

test("I93 sfxGainFor: off 0 / half 0.5 / full 1 / unknown 1", () => {
  assert.equal(sfxGainFor("off"), 0);
  assert.equal(sfxGainFor("half"), 0.5);
  assert.equal(sfxGainFor("full"), 1);
  assert.equal(sfxGainFor("nope"), 1);
  assert.equal(sfxGainFor(undefined), 1);
});

test("I93 settingsToRaw includes sfx and round-trips", () => {
  const raw = settingsToRaw({ view: "cockpit", quality: "med", sfx: "half" });
  const back = parseSettings(raw);
  assert.equal(back.view, "cockpit");
  assert.equal(back.quality, "med");
  assert.equal(back.sfx, "half");
});

// ---------- I95: music bus volume setting ----------

test("I95 defaultSettings: music full", () => {
  assert.equal(defaultSettings().music, "full");
});

test("I95 parseSettings: music round-trips", () => {
  const s = parseSettings('{"view":"chase","quality":"high","music":"off"}');
  assert.equal(s.music, "off");
});

test("I95 parseSettings: bad music enum falls back to default", () => {
  assert.equal(parseSettings('{"music":"loud"}').music, "full");
  assert.equal(parseSettings('{"view":"cockpit"}').music, "full"); // partial fills default
});

test("I95 musicGainFor: off 0 / half 0.5 / full 1 / unknown 1", () => {
  assert.equal(musicGainFor("off"), 0);
  assert.equal(musicGainFor("half"), 0.5);
  assert.equal(musicGainFor("full"), 1);
  assert.equal(musicGainFor("nope"), 1);
  assert.equal(musicGainFor(undefined), 1);
});

test("I95 settingsToRaw includes music and round-trips", () => {
  const raw = settingsToRaw({ view: "cockpit", quality: "med", sfx: "half", music: "half" });
  const back = parseSettings(raw);
  assert.equal(back.view, "cockpit");
  assert.equal(back.quality, "med");
  assert.equal(back.sfx, "half");
  assert.equal(back.music, "half");
});