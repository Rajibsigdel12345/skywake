# I54 - Atmosphere & Obstacle Readability Research

> Scope: what makes a 3D forward-flight space scene feel deep, alive and sector-specific, and how to keep obstacles readable at speed. Research only - implementation design lives in .evidence/I54/README.md. Sources: YouTube MCP sweeps (2 rounds) + web search + lineage docs (design/art-bible.md, design/campaign-stages.md).

## 1. What works (extracted findings, only the useful ones)

### 1.1 Layered background = "alive" (Lovers in a Dangerous Spacetime devlog #10, asteroidbase.com/devlog/bringing-warmth-to-deep-space)
- Stack, back to front: (a) FAR BG plane with a painted nebula cloudiness texture (low detail, colorful), (b) particle stars with CLUMPS (sub-emitters, not uniform distribution) that twinkle and fade in/out, (c) mid gameplay layer, (d) super-subtle FOREGROUND "plankton" particles - "adds weird glowy nebula ambience and the sense you're MOVING THROUGH space clouds rather than in front of them", (e) a foreground glow-blob layer scrolling at a different rate than the far BG - "the colours mix and shift against each other. This just makes the environment feel deeper and more alive."
- Location-based elements per area (e.g. a green electron storm in one zone) = per-zone identity without new assets.

### 1.2 Parallax must be DRAMATIC or it is invisible (EF-Map blog, ef-map.com/blog/procedural-cosmic-backdrop-iterative-refinement)
- Conservative layer factors (0.85/0.92/0.98 of camera speed) produced "imperceptible" parallax. Spreading to 0.40 / 0.65 / 0.88 made it "noticeable but not distracting".
- Uniform procedural point clouds read as REPEATING/TILED after one look ("shattered the illusion") - organic nebula texture beats pure points for the far backdrop; we already have a real equirect skybox texture (skybox_equirect.jpg), so keep it as the far base and layer procedural depth on top.
- FILL-RATE warning: additive star-halo/streak layers overdraw badly when stars get near the camera - keep halo/glow layers off; the plain point core layer is cheap.

### 1.3 three.js specifics (Shane Brumback three.js starfield tutorial + threejs galaxy SKILL patterns)
- ONE THREE.Points = one draw call regardless of star count; per-star color via a vertex color attribute + vertexColors:true; size is per-material (use layers for size tiers).
- Soft round sprite texture + AdditiveBlending + depthWrite:false is the standard star/nebula material setup.
- Nebula = a handful of LARGE Sprites sharing one canvas radial-gradient texture, tinted per sprite, additive; overlapping clouds brighten.
- Twinkle: per-star phase * sin(time+phase) on point size - needs a shader patch (onBeforeCompile) on the vendored PointsMaterial; RISK vs payoff -> defer (global per-layer opacity breathing is a safe substitute).
- Realistic stellar hue variety (blue-white / yellow-white / orange / red dwarves) is a free realism gain over a single cool-white tint.
- Fog for depth: THREE.FogExp2 or linear THREE.Fog on the scene; the star/nebula layers opt out (fog:false) so only geometry (rocks/enemies) fades.

### 1.4 Fog is an OBSTACLE-READABILITY tool (Superverse Industries, "Atmospheric effects in games", 2014 - they built a dense asteroid-field game)
- "Without dust/fog effect, scene would look too 'flat' and it would be hard for player to differentiate between foreground (for gameplay important objects) and background scenery."
- Dust density can follow a gaussian vertical distribution (concentrated mid-plane) - we approximate with a bounded dust box around the flight volume.
- Classic fog = same perceived color for all directions - good enough for our deep-space void; per-scene fog COLOR is the mood lever (legacy campaign-stages.md used exactly this: per-stage sky/floor/accent tint, e.g. "cool shift sky toward 0x04101a, stars cool-tinted" / "warm ember shift sky toward 0x0f0705").

### 1.5 Lineage art contract (design/art-bible.md - binding)
- "neon on void": deep near-black space, silhouette first. Fog 60-240 "sells depth".
- Contrast rule: player = cool cyan, threats = violet/red, rewards = warm gold - sector palettes must NOT collide with these role hues in a way that breaks the rule (e.g. sector fog/light may shift mood but rocks keep their cool fresnel rim; enemy emissives keep their violet/red identity).
- Asset constraint: no new binary assets needed if procedural (canvas textures are in-code).

## 2. Current-state audit (src/main.js, pre-I54)
- Skybox: one equirect JPG, static for all 5 sectors.
- Stars: ONE 900-point layer, single size 0.7, single color 0xcfe0ff, uniform distribution, no parallax differentiation, no twinkle.
- No fog at all (flat space, "clinical" per EF-Map).
- No dust, no nebula layer (skybox only).
- Lights: one directional (0xbfd4ff, 1.4) + one ambient (0x223344, 1.2), static.
- 5 named sectors exist (config.encounters.sectors) with zero visual identity.

## 3. What we will NOT do (anti-overengineering, per user + doc section 13)
- No post-processing pass (bloom/tint overlay) - the legacy WebGPU arm exists in E:\Game but was deliberately NOT migrated; additive sprites + fog cover the look within budget.
- No per-star GPU twinkle shader patch on the vendored three (fragile across the vendor pin).
- No new binary assets (dist headroom is 71,929 B; a CC0/itch.io nebula texture round is deferred to a ceiling-renegotiation iteration).
- No volumetric fog / raymarched scattering (Superverse-grade is overkill for an arcade corridor).
- No gameplay logic touched - render layer + config table only; 261/261 baseline must stay.
