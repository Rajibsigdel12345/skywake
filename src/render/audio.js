// I93: synthesized power-up SFX (WebAudio; NO audio assets).
// Render layer (browser-only: AudioContext). Every call is a safe no-op when
// the context is unavailable or suspended (headless / pre-gesture), so the
// sim never throws on the audio path.
//
// Cues (P2 polish spec):
//   pickup     sine 660 -> 990 Hz, 0.12 s     (rapid/spread/shield/magnet pickup)
//   slowmo     sine 880 -> 1320 Hz, 0.22 s    (slow-mo pickup)
//   shieldPop  sine 1320 Hz flat, 0.14 s      (shield absorbs a hit)
//   overdrive  triangle 280 -> 920 Hz, 0.30 s (overdrive pickup)
//   bomb       sine 150 -> 38 Hz, 0.45 s + low-passed noise burst
//   chime      sine 523/784 Hz, 0.7-0.9 s    (I110: landmark flyby, distant bell)
//                 (I113: transposed to the current sector's pentatonic root, C D E G A)
// Per-bus volume: one SFX bus (off/half/full -> gain 0/0.5/1 via sfxGainFor).

import { sfxGainFor, musicGainFor } from "../core/menuState.js"; // I95: + music bus
import { chimeTones } from "../core/chimeScale.js"; // I113: per-sector chime motif
import { clampIntensity } from "../core/musicStems.js"; // I116: music intensity clamp
import { CONFIG } from "../core/config.js"; // I113: chime roots

export const SFX_CUES = Object.freeze(["pickup", "slowmo", "shieldPop", "overdrive", "bomb", "shot", "hit", "boom", "hurt", "levelup", "chime", "graze", "hurtHeavy", "whoosh", "shieldDown", "aegisStun"]); // I118: + graze tick + heavy hit

// I94: per-cue minimum replay gaps (ms) for rapid-fire cues (rate limit).
const MIN_GAPS = { shot: 60, hit: 60, boom: 90, hurt: 250, levelup: 500, chime: 1500, graze: 90, hurtHeavy: 250, whoosh: 450, shieldDown: 300, aegisStun: 400 }; // I118; I137

export function createSfx() {
  let ctx = null;
  let master = null;
  let level = "full";
  let last = null; // { name, at } of the last cue attempted (probe for smoke)
  let lastAt = {}; // I94 { name: at } per-cue rate-limit timestamps
  const plays = {}; // I94 { name: count } play counter (smoke probe)

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) || null;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = sfxGainFor(level);
      master.connect(ctx.destination);
      return ctx;
    } catch (e) {
      ctx = null;
      master = null;
      return null;
    }
  }

  function tone(type, f0, f1, dur, gain, delay) {
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) { /* audio must never break the sim */ }
  }

  function noiseBurst(dur, gain, cutoff) {
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = cutoff;
      const g = c.createGain();
      g.gain.value = gain;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
    } catch (e) { /* audio must never break the sim */ }
  }

  function whooshSweep() {
    const c = ensure();
    if (!c) return;
    try {
      const dur = 0.26;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = 0.9;
      const t0 = c.currentTime;
      f.frequency.setValueAtTime(480, t0);
      f.frequency.linearRampToValueAtTime(1900, t0 + dur * 0.55);
      f.frequency.linearRampToValueAtTime(680, t0 + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) { /* audio must never break the sim */ }
  }
  return {
    play(name, sector) { // I113: sector (optional) routes the chime motif
      if (SFX_CUES.indexOf(name) === -1) return null;
      const now = Date.now();
      const gap = MIN_GAPS[name] || 0;
      if (gap && lastAt[name] && now - lastAt[name] < gap) return null; // I94 rate limit
      const c = ensure();
      if (!c) return null; // no AudioContext (headless): silent no-op
      try { if (c.state === "suspended" && c.resume) c.resume().catch(() => {}); } catch (e) {}
      switch (name) {
        case "pickup": tone("sine", 660, 990, 0.12, 0.22); break;
        case "slowmo": tone("sine", 880, 1320, 0.22, 0.22); break;
        case "shieldPop": tone("sine", 1320, 1320, 0.14, 0.28); break;
        case "overdrive": tone("triangle", 280, 920, 0.3, 0.26); break;
        case "bomb": tone("sine", 150, 38, 0.45, 0.5); noiseBurst(0.18, 0.3, 500); break;
        case "shot": tone("square", 240, 170, 0.05, 0.07); break;
        case "hit": tone("sine", 300, 150, 0.06, 0.1); break;
        case "boom": tone("sine", 200, 45, 0.35, 0.3); noiseBurst(0.2, 0.25, 600); break;
        case "hurt": tone("sawtooth", 180, 60, 0.25, 0.3); noiseBurst(0.15, 0.3, 400); break;
        case "graze": tone("sine", 1400, 900, 0.06, 0.05); break; // I118: quiet high graze tick
        case "whoosh": whooshSweep(); break; // I134: near-pass flyby (audio twin of the approach streak)
        case "shieldDown": tone("sawtooth", 700, 90, 0.35, 0.16); noiseBurst(0.2, 0.1, 900); break; // I137: carrier shield break (the convoy-exposed cue)
        case "aegisStun": tone("triangle", 520, 210, 0.3, 0.14); tone("triangle", 390, 160, 0.35, 0.1, 0.12); break; // I137: aegis powered down (two-note drop)
        case "overflight": tone("sine", 660, 1180, 0.13, 0.1); break; // I125: soft rising pass-over chirp
        case "hurtHeavy": tone("sawtooth", 120, 40, 0.3, 0.35); noiseBurst(0.2, 0.35, 250); break; // I118: deep heavy-artillery hit
        case "levelup": tone("sine", 440, 440, 0.09, 0.2, 0); tone("sine", 660, 660, 0.09, 0.2, 0.09); tone("sine", 880, 880, 0.12, 0.2, 0.18); break;
        case "chime": { const ct = chimeTones(sector, CONFIG.chime.roots); tone("sine", ct.f1, ct.f1, 0.7, 0.06, 0); tone("sine", ct.f2, ct.f2, 0.9, 0.05, 0.14); break; } // I110: landmark flyby (distant bell)
      }
      lastAt[name] = now;
      plays[name] = (plays[name] || 0) + 1;
      last = { name: name, at: now };
      return last;
    },
    setLevel(v) {
      level = (["off", "half", "full"].indexOf(v) !== -1) ? v : "full";
      if (master) { try { master.gain.value = sfxGainFor(level); } catch (e) {} }
      return level;
    },
    suspend() { const c = ensure(); if (!c) return; try { if (c.state === "running") c.suspend().catch(() => {}); } catch (e) {} },
    resume() { const c = ensure(); if (!c) return; try { if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) {} },
    state() { return { ctx: !!ctx, running: ctx ? ctx.state : null, level: level, last: last ? { name: last.name } : null, plays: Object.assign({}, plays) }; },
  };
}

// I95: light ambient music bed on a SECOND bus (WebAudio, no assets).
// A 4-chord slow pad loop (Am-F-G-E), each chord ~2.4 s of sustained sines with
// a soft attack/release, plus a sub-bass root. Owns a separate AudioContext from
// the SFX bus. Every call is a safe no-op when the context is unavailable or
// suspended (headless), so the sim never throws on the music path.
// The bar scheduler is self-correcting (each bar plays 'now'), so it never drifts.
const MUSIC_CHORDS = [
  [110.00, 164.81, 220.00], // Am
  [87.31, 130.81, 174.61],  // F
  [98.00, 146.83, 196.00],  // G
  [82.41, 123.47, 164.81]   // E
];
const MUSIC_BAR_SEC = 2.4;

export function createMusic() {
  let ctx = null;
  let master = null;
  let level = "full";
  let playing = false;
  let timer = null;
  let barIndex = 0;
  let notesScheduled = 0;
  let intensity = 0; // I116: stem tier (0 = pad-only, bit-identical)

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) || null;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = musicGainFor(level);
      master.connect(ctx.destination);
      return ctx;
    } catch (e) { ctx = null; master = null; return null; }
  }

  function pad(freq, t0, dur, g0) {
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      const a = 0.9, r = 0.8;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(g0, t0 + a);
      g.gain.setValueAtTime(g0, t0 + Math.max(a + 0.01, dur - r));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
      notesScheduled++;
    } catch (e) { /* music must never break the sim */ }
  }

  function stem(type, f0, f1, t0, dur, g0) { // I116: short decayed stem voice (tier-gated)
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      g.gain.setValueAtTime(g0, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
      notesScheduled++;
    } catch (e) { /* music must never break the sim */ }
  }

  function bar() {
    const c = ensure();
    if (!c) return false;
    try {
      const chord = MUSIC_CHORDS[barIndex % MUSIC_CHORDS.length];
      const t0 = c.currentTime + 0.02;
      pad(chord[0], t0, MUSIC_BAR_SEC, 0.05);
      pad(chord[1], t0, MUSIC_BAR_SEC, 0.04);
      pad(chord[2], t0, MUSIC_BAR_SEC, 0.035);
      pad(chord[0] / 2, t0, MUSIC_BAR_SEC, 0.06);
      const k = intensity; // I116: stem tier gate (0 = pad-only, bit-identical)
      if (k >= 1) { // pulse stem: 2 soft low thumps per bar
        stem("sine", 110, 55, t0, 0.22, 0.07);
        stem("sine", 110, 55, t0 + MUSIC_BAR_SEC / 2, 0.22, 0.07);
      }
      if (k >= 2) { // arpeggio stem: 4 plucked chord tones on the off-beats
        const off = [0.6, 1.2, 1.8, 2.1];
        const seq = [chord[2], chord[1], chord[2], chord[0] * 2];
        for (let i = 0; i < seq.length; i++) stem("sine", seq[i], seq[i], t0 + off[i], 0.3, 0.03);
      }
      if (k >= 3) { // lead stem: triangle counter-melody (root + fifth up)
        stem("triangle", chord[0] * 4, chord[0] * 4, t0 + 0.3, 1.1, 0.035);
        stem("triangle", chord[0] * 6, chord[0] * 6, t0 + 1.5, 0.8, 0.03);
      }
      barIndex++;
      return true;
    } catch (e) { return false; }
  }

  function tick() {
    if (!playing) return;
    const c = ensure();
    if (!c) { playing = false; if (timer !== null) { clearInterval(timer); timer = null; } return; }
    try { if (c.state === "suspended" && c.resume) c.resume().catch(() => {}); } catch (e) {}
    bar();
  }

  return {
    start() {
      const c = ensure();
      try { if (c && c.state === "suspended" && c.resume) c.resume().catch(() => {}); } catch (e) {}
      if (playing && c) return level; // already running (idempotent)
      playing = true;
      if (!c) return level;
      bar();
      if (timer === null) timer = setInterval(tick, MUSIC_BAR_SEC * 1000);
      return level;
    },
    stop() {
      playing = false;
      intensity = 0; // I116: bed restarts pad-only; simStep re-asserts the tier within a frame
      if (timer !== null) { clearInterval(timer); timer = null; }
      return level;
    },
    bar() { return bar(); },
    setLevel(v) {
      level = (["off", "half", "full"].indexOf(v) !== -1) ? v : "full";
      if (master) { try { master.gain.value = musicGainFor(level); } catch (e) {} }
      return level;
    },
    setIntensity(n) { intensity = clampIntensity(n); return intensity; }, // I116: stem tier (simStep-driven)
    suspend() { const c = ensure(); if (!c) return; try { if (c.state === "running") c.suspend().catch(() => {}); } catch (e) {} },
    resume() { const c = ensure(); if (!c) return; try { if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) {} },
    state() { return { ctx: !!ctx, running: ctx ? ctx.state : null, level: level, playing: playing, intensity: intensity, barIndex: barIndex, notesScheduled: notesScheduled }; },
  };
}
