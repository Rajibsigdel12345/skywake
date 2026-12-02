# Scope check - I135: WebGPU opt-in dual renderer arm (FROZEN)

## User direction (verbatim, this iteration's driver)
> "one more thing if you plan to build the asset yourself ... if having the
> webgpu allows for the better visuals support then please do that also ok
> there are alot of visual improvement."

The standing request: enable WebGPU if it allows better visuals. Skywake's
renderer today is a plain WebGLRenderer with NO post-FX stack, so the
blocker that forced KEEP-WebGL2 in the old project (E66, frozen
EffectComposer/UnrealBloomPass on r160) does not apply here. This iteration
lands the DUAL ARM: default stays classic WebGL (bit-identical behavior);
?fx=webgpu is an experimental opt-in that creates a WebGPURenderer with a
graceful fallback so the page can never fail to boot. Visual upgrades for
the WebGPU arm (TSL materials / tone mapping / bloom) are deferred to a
later iteration once the arm is proven on real devices.

## Recon (complete, measured this session)
- vendor/three.webgpu.js = 1,350,894 B, REVISION 187 (verified by loading
  the module in Node ESM: 637 exports, WebGPURenderer is a function, core
  classes present, no duplicate-export parse errors).
- index.html importmap ALREADY maps "three/webgpu" -> ./vendor/three.webgpu.js
  (and "three", "three/tsl", "three/addons/"). One import away.
- Every renderer usage in src/main.js is API-identical on both renderers:
  setPixelRatio (L47/L1648/L2665), setSize (L48/L2666), domElement
  (L49/L1321/L1322/L1427/L1746/L1817/L1923/L1926/L1931/L1932),
  render(scene,camera) (L2637). No EffectComposer, no renderer.info usage.
- WebGPURenderer contract: must await renderer.init() before the first
  render; render() returns a promise.

## P1 - the arm (src/main.js, renderer block L44-L49 + render call L2637)
- const FX_ARM = (new URLSearchParams(location.search).get("fx")) || "webgl";
  only "webgpu" is a recognized alternate value; anything else = default
  arm (logged once via console.warn when unrecognized).
- Default arm: EXACTLY today's code - new THREE.WebGLRenderer({ antialias:
  true }). three.webgpu.js is never fetched or parsed (static import stays
  "three" only; the webgpu module is dynamic-imported inside the webgpu
  branch) -> zero cost, zero behavior change.
- WebGPU arm: top-level await (main.js is a module; TLA is baseline in
  every target browser). Steps: const { WebGPURenderer } = await
  import("three/webgpu"); if (!navigator.gpu) throw; renderer = new
  WebGPURenderer({ antialias: true }); await renderer.init(); arm =
  "webgpu". On ANY throw (missing navigator.gpu, init failure, backend
  error): console.warn("[I135] webgpu arm unavailable, falling back to
  WebGL: <msg>"), create the standard WebGLRenderer, arm =
  "webgl-fallback". Boot MUST complete on every failure mode.
- render call site (L2637): webgpu arm -> renderer.render(scene, camera)
  .catch(e => console.warn("[I135] webgpu render: <msg>")) (fire-and-forget,
  no unhandled rejections); default arm -> the exact same direct call as
  today.
- rendererArm module const ("webgl" | "webgpu" | "webgl-fallback") set
  before first use.

## P2 - debug probe (src/main.js __vr block, DEBUG ?debug=1 only)
- get arm() { return { arm: rendererArm, fx: FX_ARM, webgpu: !!(navigator.gpu) }; }

## P3 - explicit non-goals (deferred)
- No WebGPU-side visuals this iteration (tone mapping, TSL materials,
  bloom, shadows): the headless CI browser may not expose WebGPU at all,
  so any visual delta could not be verified here; it needs the arm proven
  in the field first, then a dedicated visual iteration with reference
  images.
- No third arm (?fx=webgl): the default already IS webgl.
- No new core module: the param parse is one line of URLSearchParams - a
  dedicated tested helper would be ceremony, not coverage.

## Tests
- 0 new core tests (renderer choice is DOM-bound; nothing new is pure
  logic). npm test must stay 611/611 green.

## Acceptance bar
1. npm test: 611/611 green.
2. npm run build: succeeds; dist rebaselined WITH MEASUREMENT (expected
   small +KB code-only; the webgpu vendor file is already in dist; ceiling
   15,000,000 B unchanged).
3. SMOKE135: clone the I134 smoke pattern with fresh ports.
   (a) DEFAULT arm (no ?fx): boot VR god / ft<25 / noNaN / console 0-0 +
   I134 streak asserts still hold (the causal pin: default arm unchanged).
   (b) WEBGPU arm (?fx=webgpu, headless): the page MUST boot either way;
   __vr.arm reports {arm:"webgpu"} if the headless build exposes WebGPU or
   {arm:"webgl-fallback"} if it does not (expected). Whichever fires is
   documented WITH MEASUREMENT in the close entry.
4. Close-gate: causal495/causal483/playframe/pwa/fleet markers
   byte-identical (code-only, render-arm iteration; zero re-pins expected).
5. Deploy: main push + gh-pages worktree deploy + LIVEVERIFY135 (changed
   dist files on the live site size+sha EXACT) + iterations.md CRLF append
   + .evidence/I135/entry.md + cleanup (worktree, .tmp_*135*, no procs).
