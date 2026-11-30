// Skywake - I56: title menu state machine + settings parsing.
// Pure: no three.js, no DOM. The menu only gates the sim; once a run starts
// the gameplay code paths are bit-identical (the menu never touches the sim).
//
// screens: title | play | pause | settings | gameover | levelclear | victory  // I57: + campaign interludes
//   - title:    on boot; sim FROZEN. NEW GAME / CONTINUE (if a run is alive) /
//               SETTINGS.
//   - play:     the run is live; sim runs. pause / restart / over.
//   - pause:    sim FROZEN (run kept). resume / restart / quit-title / settings.
//   - settings: sub-screen (BACK -> title).
//   - gameover: run finished (discarded). retry / to-title.
//
// runAlive: an in-memory non-over run exists (set by a start, kept by
//   quit-title, cleared by over / to-title). There is no save system.

export function createMenuState() {
  return { screen: "title", runAlive: false, over: false };
}

// Apply one event to a menu state, returning the new state. Illegal events are
// no-ops: the SAME state object is returned unchanged (pinned in tests).
export function menuEvent(st, ev) {
  switch (st.screen) {
    case "title":
      if (ev === "start-new") return { screen: "play", runAlive: true, over: false };
      if (ev === "start-continue" && st.runAlive) return { screen: "play", runAlive: true, over: false };
      if (ev === "settings") return { screen: "settings", runAlive: st.runAlive, over: false };
      break;
    case "play":
      if (ev === "pause") return { screen: "pause", runAlive: true, over: false };
      if (ev === "restart") return { screen: "play", runAlive: true, over: false };
      if (ev === "over") return { screen: "gameover", runAlive: false, over: true };
      if (ev === "level-clear") return { screen: "levelclear", runAlive: true, over: false }; // I57
      if (ev === "victory") return { screen: "victory", runAlive: true, over: false }; // I57
      break;
    case "levelclear":
      if (ev === "next-level") return { screen: "play", runAlive: true, over: false }; // I57
      break;
    case "victory":
      if (ev === "to-title") return { screen: "title", runAlive: false, over: false }; // I57
      if (ev === "restart") return { screen: "play", runAlive: true, over: false }; // I57
      if (ev === "ng-plus") return { screen: "play", runAlive: true, over: false }; // I63: endless flight (the run continues, no reset)
      break;
    case "pause":
      if (ev === "resume") return { screen: "play", runAlive: st.runAlive, over: false };
      if (ev === "restart") return { screen: "play", runAlive: true, over: false };
      if (ev === "quit-title") return { screen: "title", runAlive: st.runAlive, over: false };
      if (ev === "settings") return { screen: "settings", runAlive: st.runAlive, over: false };
      break;
    case "gameover":
      if (ev === "retry") return { screen: "play", runAlive: true, over: false };
      if (ev === "restart") return { screen: "play", runAlive: true, over: false };
      if (ev === "to-title") return { screen: "title", runAlive: false, over: false };

      break;
    case "settings":
      if (ev === "back") return { screen: "title", runAlive: st.runAlive, over: false };
      break;
  }
  return st; // illegal event: no-op, same reference
}

// A CONTINUE is offered when an in-memory live run exists at a place the player
// can resume it from (the title after QUIT TO TITLE, or the pause screen).
export function canContinue(st) {
  return st.runAlive && (st.screen === "title" || st.screen === "pause");
}

export function defaultSettings() {
  return { view: "chase", quality: "high", sfx: "full", music: "full" }; // I95: + music bus
}

const VIEWS = ["chase", "cockpit"];
const QUALITIES = ["high", "med", "low"];
const SFX_LEVELS = ["off", "half", "full"]; // I93: SFX bus volume
const MUSIC_LEVELS = ["off", "half", "full"]; // I95: music bus volume

// Parse a raw localStorage string into a valid settings object. Any missing /
// malformed / out-of-enum field falls back to its default (never throws).
export function parseSettings(raw) {
  const d = defaultSettings();
  let o = null;
  if (typeof raw === "string") {
    try { o = JSON.parse(raw); } catch (e) { o = null; }
  }
  if (typeof o !== "object" || o === null || Array.isArray(o)) return d;
  const s = { view: d.view, quality: d.quality, sfx: d.sfx, music: d.music };
  if (VIEWS.indexOf(o.view) !== -1) s.view = o.view;
  if (QUALITIES.indexOf(o.quality) !== -1) s.quality = o.quality;
  if (SFX_LEVELS.indexOf(o.sfx) !== -1) s.sfx = o.sfx; // I93
  if (MUSIC_LEVELS.indexOf(o.music) !== -1) s.music = o.music; // I95
  return s;
}

export function settingsToRaw(s) {
  return JSON.stringify({ view: s.view, quality: s.quality, sfx: s.sfx, music: s.music }); // I93: + SFX bus, I95: + music bus
}

// Pixel-ratio cap per quality tier (the renderer does min(devicePixelRatio, cap)).
export function dprCapFor(q) {
  if (q === "med") return 1.5;
  if (q === "low") return 1;
  return 2; // high + unknown -> 2
}

// I93: SFX bus gain per level (off 0 / half 0.5 / full 1; unknown -> 1).
export function sfxGainFor(level) {
  if (level === "off") return 0;
  if (level === "half") return 0.5;
  return 1; // full + unknown -> 1
}

// I95: music bus gain per level (off 0 / half 0.5 / full 1; unknown -> 1).
export function musicGainFor(level) {
  if (level === "off") return 0;
  if (level === "half") return 0.5;
  return 1;
}