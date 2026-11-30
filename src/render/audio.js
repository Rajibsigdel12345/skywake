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
// Per-bus volume: one SFX bus (off/half/full -> gain 0/0.5/1 via sfxGainFor).

import { sfxGainFor } from "../core/menuState.js";

export const SFX_CUES = Object.freeze(["pickup", "slowmo", "shieldPop", "overdrive", "bomb"]);

export function createSfx() {
  let ctx = null;
  let master = null;
  let level = "full";
  let last = null; // { name, at } of the last cue attempted (probe for smoke)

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

  return {
    play(name) {
      if (SFX_CUES.indexOf(name) === -1) return null;
      const c = ensure();
      if (!c) return null; // no AudioContext (headless): silent no-op
      try { if (c.state === "suspended" && c.resume) c.resume().catch(() => {}); } catch (e) {}
      switch (name) {
        case "pickup": tone("sine", 660, 990, 0.12, 0.22); break;
        case "slowmo": tone("sine", 880, 1320, 0.22, 0.22); break;
        case "shieldPop": tone("sine", 1320, 1320, 0.14, 0.28); break;
        case "overdrive": tone("triangle", 280, 920, 0.3, 0.26); break;
        case "bomb": tone("sine", 150, 38, 0.45, 0.5); noiseBurst(0.18, 0.3, 500); break;
      }
      last = { name: name, at: Date.now() };
      return last;
    },
    setLevel(v) {
      level = (["off", "half", "full"].indexOf(v) !== -1) ? v : "full";
      if (master) { try { master.gain.value = sfxGainFor(level); } catch (e) {} }
      return level;
    },
    suspend() { const c = ensure(); if (!c) return; try { if (c.state === "running") c.suspend().catch(() => {}); } catch (e) {} },
    resume() { const c = ensure(); if (!c) return; try { if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) {} },
    state() { return { ctx: !!ctx, running: ctx ? ctx.state : null, level: level, last: last ? { name: last.name } : null }; },
  };
}
