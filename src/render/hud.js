// I148-D2: HUD display layer - DOM display-element creation extracted verbatim from src/main.js.
// Pure code move: every widget is created here and exported by reference; ALL per-frame write
// logic (frame() readouts, updateAimReticle, updateHazardPips, updateRadar, menu show/hide)
// stays in main.js and writes through these refs. Render-only; no three.js, no sim.
// Boundary (recorded in production/iterations.md): the reticle-update function and the
// menu/overlay stacks (pause / game-over / clear / victory / title / settings, touch UI) stay
// in main.js - they are coupled to menuGo/restart/quality/sfx/camera, not display creation.
import { CONFIG } from "../core/config.js";

// Generic display-element helper (was main.js): a styled div appended to <body>.
export function el(style) {
  const d = document.createElement("div");
  d.style.cssText = style;
  document.body.appendChild(d);
  return d;
}

// ---------- top-left score block (I10; chips I92 / I118 / I125) ----------
export const hudTL = el("position:fixed;top:12px;left:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#cfe0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);");
export const hudTL1 = document.createElement("div");
hudTL.appendChild(hudTL1);
export const hudTL2 = document.createElement("div");
hudTL2.style.cssText = "font-size:12px;line-height:1.3;letter-spacing:.06em;color:rgba(170,205,255,.8);margin-top:2px;";
hudTL2.id = "vr-hud-tl2"; // I112: boss-fade target
hudTL.appendChild(hudTL2);
export const puChips = document.createElement("div"); // I92: active power-up chips (string write on change only)
puChips.style.cssText = "font-size:11px;line-height:1.3;letter-spacing:.08em;margin-top:2px;white-space:nowrap;color:rgba(255,215,106,.9);";
puChips.id = "vr-pu-chips";
hudTL.appendChild(puChips);
export const grazeChip = document.createElement("div"); // I118: graze counter chip (pale cyan; hidden at 0)
grazeChip.style.cssText = "font-size:11px;letter-spacing:.08em;white-space:nowrap;color:rgba(159,232,255,.85);display:none;margin-top:2px;";
grazeChip.id = "vr-graze-chip";
hudTL.appendChild(grazeChip);
export const ofChip = document.createElement("div"); // I125: overflight bonus chip (pale gold; 1 s flash)
ofChip.style.cssText = "font-size:11px;letter-spacing:.08em;white-space:nowrap;color:rgba(255,224,138,.9);display:none;margin-top:2px;"
ofChip.id = "vr-overflight-chip";
hudTL.appendChild(ofChip);

// ---------- top-right readout (I10) ----------
export const hudTR = el("position:fixed;top:12px;right:14px;z-index:10;pointer-events:none;font:600 15px/1.4 Consolas,monospace;color:#8fd0ff;text-shadow:0 1px 3px rgba(0,0,0,.8);text-align:right;");
hudTR.id = "vr-hud-tr"; // I112: boss-fade target

// ---------- altitude gauge (I76 P3 / I78 P3; I129-retired - the track stays display:none) ----------
export const altTrack = el("position:fixed;left:14px;top:50%;transform:translateY(-50%);width:5px;height:170px;z-index:10;pointer-events:none;display:none;background:rgba(143,208,255,.12);border:1px solid rgba(143,208,255,.35);");
const altTick = el("position:absolute;left:-3px;top:50%;width:11px;height:1px;background:rgba(207,224,255,.55);"); // internal: no external refs
export const altNeedle = el("position:absolute;left:-2px;top:50%;width:9px;height:3px;margin-top:-1.5px;background:#8fd0ff;box-shadow:0 0 6px rgba(143,208,255,.8);");
altTrack.appendChild(altTick); altTrack.appendChild(altNeedle);
export const altText = document.createElement("span"); altText.style.cssText = "position:absolute;left:10px;top:50%;transform:translateY(-50%);font:700 12px Consolas,monospace;color:#8fd0ff;letter-spacing:.1em;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;"; altText.id = "vr-alt-text"; // I78 P3: ALT numeric readout
altTrack.appendChild(altText);
document.body.appendChild(altTrack);

// ---------- boss banner (I17) ----------
export const bossBanner = el("position:fixed;top:44px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;text-align:center;"); // I17
export const bossLabel = document.createElement("div");
bossLabel.style.cssText = "font:700 16px Consolas,monospace;color:#ffcf8f;letter-spacing:.25em;text-shadow:0 1px 3px rgba(0,0,0,.8);";
bossBanner.appendChild(bossLabel);
export const bossHpBar = document.createElement("div");
bossHpBar.style.cssText = "width:220px;height:5px;margin:4px auto 0;background:rgba(255,255,255,.15);";
export const bossHpFill = document.createElement("div");
bossHpFill.style.cssText = "height:100%;width:100%;background:#ff8c3a;";
bossHpBar.appendChild(bossHpFill);
bossBanner.appendChild(bossHpBar);

// I39: cockpit crosshair (visible only in cockpit view - the FPV aiming reference)
export const crosshair = el("position:fixed;left:0;top:0;z-index:10;pointer-events:none;display:none;color:#8fd0ff;"); crosshair.id = "vr-crosshair"; // I66 P5: positioned by updateAimReticle (was fixed-center); I147 P3: root color so the ticks inherit via currentColor
crosshair.innerHTML =
  '<div style="position:absolute;left:-15px;top:-1px;width:10px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:5px;top:-1px;width:10px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;top:-15px;left:-1px;width:2px;height:10px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;top:5px;left:-1px;width:2px;height:10px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-2px;top:-2px;width:4px;height:4px;border-radius:50%;background:#dff4ff;box-shadow:0 0 6px #35c8ff;"></div>' +
  '<div id="vr-gunsight" style="position:absolute;left:-18px;top:-18px;width:36px;height:36px;border:1.5px solid rgba(143,208,255,.5);border-radius:50%;"></div>' + // I74 P4: gun-sight ring (DOM only, 0 draw calls)
  '<div style="position:absolute;left:-1px;top:-27px;width:2px;height:9px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-1px;top:18px;width:2px;height:9px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:-27px;top:-1px;width:9px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>' +
  '<div style="position:absolute;left:18px;top:-1px;width:9px;height:2px;background:currentColor;box-shadow:0 0 5px currentColor;"></div>'; // I74 P4: long N/S/W/E ticks

// I52: chase-view aim reticle - projects the ACTUAL cannon aim line (DOM, render-only).
// Bullet velocity direction (combat.js): ship.v + cannon.speed*aim (locked) or +Z (free).
export const reticleEl = el("position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;z-index:10;pointer-events:none;display:none;color:#8fd0ff;");
reticleEl.id = "aimreticle";
{
  const AR_T = "position:absolute;background:currentColor;box-shadow:0 0 6px currentColor;";
  reticleEl.innerHTML =
    '<div style="' + AR_T + 'left:13px;top:0;width:2px;height:8px;"></div>' +
    '<div style="' + AR_T + 'left:13px;top:20px;width:2px;height:8px;"></div>' +
    '<div style="' + AR_T + 'left:0;top:13px;width:8px;height:2px;"></div>' +
    '<div style="' + AR_T + 'left:20px;top:13px;width:8px;height:2px;"></div>' +
    '<div style="' + AR_T + 'left:12px;top:12px;width:4px;height:4px;border-radius:50%;"></div>';
}

// I55: off-screen hazard pips - screen-edge arrows for threats outside the frustum
// (render-only DOM + pure core hazardPips.js; zero draw calls, zero assets).
export const PIP_MAX = CONFIG.pips.maxCount;
export const pipEls = [];
for (let i = 0; i < PIP_MAX; i++) {
  const p = el("position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:10;pointer-events:none;display:none;font-size:13px;line-height:22px;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.8);");
  p.textContent = "\u25B6";
  pipEls.push(p);
}

// I132: 360-degree threat radar dial (canvas + 2d ctx; the write logic is updateRadar in main.js).
const RADAR = CONFIG.radar;
export const radarCanvas = document.createElement("canvas");
radarCanvas.id = "vr-radar";
radarCanvas.style.cssText = "position:fixed;top:60px;right:14px;z-index:10;pointer-events:none;display:none;";
document.body.appendChild(radarCanvas);
radarCanvas.width = RADAR.size * 2; // 2x for crispness
radarCanvas.height = RADAR.size * 2;
radarCanvas.style.width = RADAR.size + "px";
radarCanvas.style.height = RADAR.size + "px";
export const radarCtx = radarCanvas.getContext("2d");

// I114: time-attack timer (top center, TA runs only)
export const taTimerEl = document.createElement("div"); // I114: time-attack timer (top center, TA runs only)
taTimerEl.id = "vr-ta-timer";
taTimerEl.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10;display:none;pointer-events:none;font:700 26px Consolas,monospace;color:#8fd0ff;letter-spacing:.2em;text-shadow:0 1px 4px rgba(0,0,0,.9);";
taTimerEl.textContent = "60.0";
document.body.appendChild(taTimerEl); // I114: mount timer (fixed overlay, hidden until a TA run)

export const toastEl = document.createElement("div");
toastEl.style.cssText = "position:fixed;top:18%;left:0;right:0;z-index:10;display:none;pointer-events:none;text-align:center;font:700 22px Consolas,monospace;color:#cfe0ff;letter-spacing:.3em;text-shadow:0 1px 4px rgba(0,0,0,.9);";
document.body.appendChild(toastEl); // I138: mount (I57 created it unmounted - the level toast was never visible)

// I138: zone first-entry card (below the level toast; campaign only, render-only)
export const zoneBanner = el("position:fixed;top:30%;left:50%;transform:translate(-50%,-50%);z-index:10;display:none;pointer-events:none;text-align:center;");
export const zoneName = document.createElement("div");
zoneName.style.cssText = "font:700 30px Consolas,monospace;color:#dce8ff;letter-spacing:.35em;text-shadow:0 0 18px rgba(120,170,255,.55),0 1px 4px rgba(0,0,0,.9);";
export const zoneSub = document.createElement("div");
zoneSub.style.cssText = "margin-top:8px;font:400 12px Consolas,monospace;color:rgba(180,200,230,.75);letter-spacing:.3em;",
zoneBanner.appendChild(zoneName);
zoneBanner.appendChild(zoneSub);
