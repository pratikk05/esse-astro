// CRT TV + pixel-dissolve pass for the "Let's talk" scene (About.astro). Loaded on demand by
// about-scene.js, so Three.js is only downloaded when the visitor scrolls near the section.
//
// A realistic, aged set after the reference poster: worn dark-grey cabinet (procedural texture), thick rounded
// bezel, slightly domed glowing screen, FUSE knob and a slim control strip, deep tube housing.
// Everything is built from primitives — no model download, nothing to license.
// The old set's screen is a canvas texture that "changes channel" with the scroll story (setChannel):
//   0 — opening: the Uniflow logo bouncing around like an old DVD-player screensaver
//   1 — the problem: a 1996 homepage loading over dial-up (rainbow title, marquee, under construction, counter)
//   2 — the answer: the set spins into a modern laptop (MacBook model, see LAPTOP_MODEL) whose lid opens on a
//       modern 3D site that follows the visitor's pointer (createModernScreen). Without the morph, the CRT shows a
//       website building itself block by block instead.
// Rendering (three r173): anti-aliased, ACES filmic, lit by a baked reflection room (one-time cost). It redraws
// on scroll / mouse tilt, and ~30fps for the live screen only while the scene is on screen. During the About → Stats dissolve the frame goes
// through a multisampled target and the box-filling mask (about-dissolve.frag).
import {
  ACESFilmicToneMapping, BackSide, Box3, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, BoxGeometry, CanvasTexture, Color, CubeCamera, CylinderGeometry, DoubleSide,
  ExtrudeGeometry, GLSL3, Group, HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, RGBAFormat, RingGeometry,
  Scene, ShaderMaterial, Shape, SpotLight, Vector2, WebGLCubeRenderTarget, WebGLRenderTarget,
  WebGLRenderer, SRGBColorSpace, LinearSRGBColorSpace, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import dissolveFragment from "./about-dissolve.frag";
import { cappedDpr, coarsePointer, lowEnd } from "../lib/particles.js";

// Which object sits on the stage: "mac" (beige compact computer, 1980s) or "tv" (the dark CRT set).
// To go back to the TV, set this to "tv". To compare without editing, add ?model=tv or ?model=mac to the URL.
const MODEL = "mac";
// On the second beat ("how we help") the old set spins and turns into a modern laptop, lid opening.
// Set to false to keep the old set on screen the whole time (or add ?morph=0 to the URL to compare).
const MORPH = true;
const MORPH_S = 1.25; // seconds for the turn → lid → screen-on sequence (twice as fast when the visitor scrolls on quickly)
const MAX_PIXELS = 3.2e6; // drawing-buffer budget (≈ 2560×1250): 4K / 5K screens render at a lower ratio instead of 4× the work
// The modern laptop: "MacBook Pro M3 16 inch 2024" by jackbaeten (sketchfab.com/jackbaeten), CC BY 4.0 —
// repacked to /models/macbook.glb (quantized, 4 MB). Until it has loaded (or if it
// fails) a simple built-in laptop stands in.
const LAPTOP_MODEL = "/models/macbook.glb";
const PIXEL_SIZE = 12; // dissolve box size (CSS px) — one box of the stage line grid
const ENV = { intensity: 1.1, highlight: "#d9d4cc" }; // neutral warm ring light, so the grey stays grey
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------------------------
// Screen: a 768×576 canvas texture that animates (~30fps) while the scene is on screen.
//   0 — no signal: moving grain, rolling vertical-hold band, jittering / flickering label
//   1 — build: on a brand-blue grid, website pieces drop in like falling blocks (stepping down cell by
//       cell, sliding into their column) and lock into a page — footer, cards, hero, nav. A BUILD %
//       counter climbs; when the page is whole a SITE LIVE banner shows, the blocks blink out, repeat.
// Expensive layers are pre-rendered once (grain frames, build backdrop, tube overlay); a frame is just
// a few drawImage / fillRect calls.
const SW = 768, SH = 576;
const BRAND = "#2929fd";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// The Uniflow wordmark (the footer SVG), loaded once and shared by both screens
let wordmark = null;
const wordmarkWaiters = [];
function loadWordmark(fn) {
  if (wordmark?.complete && wordmark.naturalWidth) return fn(wordmark);
  wordmarkWaiters.push(fn);
  if (wordmark) return;
  wordmark = new Image();
  wordmark.onload = () => wordmarkWaiters.splice(0).forEach((f) => f(wordmark));
  wordmark.src = "/images/footer-wordmark.svg";
}
function tintImage(img, col, w, h) {
  const c = makeCanvas(w, h);
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0, w, h);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = col;
  g.fillRect(0, 0, w, h);
  return c;
}

function createScreen(reduced) {
  const canvas = makeCanvas(SW, SH);
  const ctx = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  // Grain frames (quarter res, scaled up with nearest-neighbour for chunky TV snow)
  const grain = Array.from({ length: 6 }, () => {
    const c = makeCanvas(SW / 3, SH / 3);
    const g = c.getContext("2d");
    const img = g.createImageData(c.width, c.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = 30 + Math.random() * 190;
      img.data[i] = n * 0.93;
      img.data[i + 1] = n * 0.96;
      img.data[i + 2] = n;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  });

  const glowText = (g, text, x, y, size) => {
    g.save();
    g.font = `800 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.fillStyle = "rgba(255,255,255,0.96)";
    g.shadowColor = "rgba(255,255,255,0.85)";
    g.shadowBlur = size * 0.45;
    g.fillText(text, x, y);
    g.shadowBlur = size * 0.12;
    g.fillText(text, x, y);
    g.restore();
  };
  const osd = (g, text, alpha = 1) => {
    g.save();
    g.globalAlpha = alpha;
    g.font = `500 30px "JetBrains Mono", ui-monospace, monospace`;
    g.fillStyle = "#7df9ff";
    g.shadowColor = "rgba(125,249,255,0.9)";
    g.shadowBlur = 10;
    g.fillText(text, 52, 78);
    g.restore();
  };

  // Build backdrop (static): brand-blue field with a faint cell grid where the page assembles
  const CELL = 24, COLS = 22, ROWS = 16;
  const GX = (SW - COLS * CELL) / 2, GY = 118; // grid origin (528 × 384 px)
  const card = makeCanvas(SW, SH);
  {
    const g = card.getContext("2d");
    const bg = g.createRadialGradient(SW * 0.45, SH * 0.45, 30, SW / 2, SH / 2, SW * 0.7);
    bg.addColorStop(0, "#3a3aff");
    bg.addColorStop(1, BRAND);
    g.fillStyle = bg;
    g.fillRect(0, 0, SW, SH);
    g.fillStyle = "rgba(255,255,255,0.07)";
    for (let c = 0; c <= COLS; c++) g.fillRect(GX + c * CELL, GY, 1, ROWS * CELL);
    for (let r = 0; r <= ROWS; r++) g.fillRect(GX, GY + r * CELL, COLS * CELL, 1);
  }
  // The page, as pieces in cells: [col, row, w, h, colour]. Listed in drop order (bottom-up, so each
  // piece lands on something). from = the column it spawns in before sliding over.
  const INK = { white: "#ffffff", soft: "#bcc9ff", teal: "#1bdbce", dark: "#0a0a3c", sky: "#7f9bff" };
  const PIECES = [
    { c: 0, r: 14, w: 22, h: 2, col: INK.dark, from: 0 },   // footer
    { c: 0, r: 10, w: 8, h: 4, col: INK.teal, from: 6 },    // card 1
    { c: 8, r: 10, w: 7, h: 4, col: INK.white, from: 2 },   // card 2
    { c: 15, r: 10, w: 7, h: 4, col: INK.dark, from: 9 },   // card 3
    { c: 12, r: 3, w: 10, h: 7, col: INK.sky, from: 4, img: true }, // hero image
    { c: 0, r: 8, w: 5, h: 2, col: INK.teal, from: 8 },     // button
    { c: 0, r: 6, w: 8, h: 2, col: INK.soft, from: 5 },     // subline
    { c: 0, r: 3, w: 12, h: 3, col: INK.white, from: 3 },   // headline
    { c: 0, r: 0, w: 5, h: 2, col: INK.white, from: 7 },    // logo
    { c: 12, r: 0, w: 7, h: 2, col: INK.soft, from: 6 },    // nav links
    { c: 19, r: 0, w: 3, h: 2, col: INK.teal, from: 12 },   // nav CTA
  ];
  const DROP = 0.72, LIVE = 1.9, CLEAR = 0.75; // seconds per piece / banner hold / blink-out
  const BUILD = PIECES.length * DROP, CYCLE = BUILD + LIVE + CLEAR;
  const pieceRect = (g, x, y, p, flash) => {
    const w = p.w * CELL - 3, h = p.h * CELL - 3;
    g.fillStyle = p.col;
    g.fillRect(x + 1.5, y + 1.5, w, h);
    if (p.img) { // a little picture inside the hero image block
      g.fillStyle = "rgba(10,10,60,0.35)";
      g.beginPath();
      g.moveTo(x + 10, y + h - 6);
      g.lineTo(x + w * 0.42, y + h * 0.42);
      g.lineTo(x + w * 0.62, y + h * 0.66);
      g.lineTo(x + w * 0.76, y + h * 0.52);
      g.lineTo(x + w - 6, y + h - 6);
      g.fill();
      g.fillStyle = INK.white;
      g.fillRect(x + w * 0.74, y + 14, 14, 14);
    }
    // bevel: light top-left, dark bottom-right — reads as a chunky block on the CRT
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.fillRect(x + 1.5, y + 1.5, w, 3);
    g.fillRect(x + 1.5, y + 1.5, 3, h);
    g.fillStyle = "rgba(0,0,30,0.28)";
    g.fillRect(x + 1.5, y + h - 1.5, w, 3);
    g.fillRect(x + w - 1.5, y + 1.5, 3, h);
    if (flash > 0) {
      g.fillStyle = `rgba(255,255,255,${flash * 0.85})`;
      g.fillRect(x + 1.5, y + 1.5, w, h);
    }
  };
  // One frame of the build at time `bt` (seconds since the channel came on)
  const drawBuild = (g, bt) => {
    const lt = bt % CYCLE;
    const clearing = lt > BUILD + LIVE;
    const blinkOff = clearing && Math.floor((lt - BUILD - LIVE) / 0.12) % 2 === 1;
    const gone = clearing && lt - BUILD - LIVE > CLEAR * 0.8;
    let placed = 0;
    if (!gone) {
      PIECES.forEach((p, i) => {
        const start = i * DROP;
        if (lt < start) return;
        const f = Math.min(1, (lt - start) / (DROP * 0.8)); // land at 80% of the slot, rest after
        if (f >= 1) placed++;
        if (blinkOff) return;
        const row = f >= 1 ? p.r : Math.floor(lerp(-p.h - 1, p.r, f * f)); // steps down cell by cell, accelerating
        const col = f >= 1 ? p.c : Math.round(lerp(p.from, p.c, smooth(0, 0.65, f)));
        const landedFor = lt - start - DROP * 0.8;
        const flash = clearing ? 0.5 : landedFor >= 0 && landedFor < 0.18 ? 1 - landedFor / 0.18 : 0;
        g.save();
        g.beginPath();
        g.rect(GX, GY, COLS * CELL, ROWS * CELL); // pieces enter from above the grid
        g.clip();
        pieceRect(g, GX + col * CELL, GY + row * CELL, p, flash);
        g.restore();
      });
    }
    // HUD: build progress (top right)
    const pct = Math.round((placed / PIECES.length) * 100);
    g.save();
    g.font = `500 26px "JetBrains Mono", ui-monospace, monospace`;
    g.fillStyle = "#7df9ff";
    g.shadowColor = "rgba(125,249,255,0.9)";
    g.shadowBlur = 10;
    g.textAlign = "right";
    g.fillText(`BUILD ${String(pct).padStart(3, " ")}%`, SW - 52, 78);
    g.restore();
    // Complete: SITE LIVE banner
    if (lt > BUILD && !clearing) {
      const k = Math.min(1, (lt - BUILD) / 0.25);
      g.save();
      g.globalAlpha = k;
      g.fillStyle = "rgba(6,6,40,0.86)";
      g.fillRect(SW / 2 - 190, SH / 2 - 44, 380, 92);
      g.strokeStyle = INK.teal;
      g.lineWidth = 3;
      g.strokeRect(SW / 2 - 190, SH / 2 - 44, 380, 92);
      glowText(g, "SITE LIVE", SW / 2 - 150, SH / 2 + 22, 54);
      g.fillStyle = INK.teal;
      g.fillRect(SW / 2 + 128, SH / 2 - 14, 30, 30);
      g.fillStyle = "#06062a";
      g.font = `800 26px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      g.fillText("✓", SW / 2 + 134, SH / 2 + 10);
      g.restore();
    }
  };
  // Tube overlay: scanlines, glare spot, curved-edge vignette
  const tube = makeCanvas(SW, SH);
  {
    const g = tube.getContext("2d");
    g.fillStyle = "rgba(0,0,0,0.14)";
    for (let y = 0; y < SH; y += 3) g.fillRect(0, y, SW, 1.2);
    const glare = g.createRadialGradient(SW * 0.2, SH * 0.2, 0, SW * 0.2, SH * 0.2, SW * 0.16);
    glare.addColorStop(0, "rgba(255,255,255,0.28)");
    glare.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glare;
    g.fillRect(0, 0, SW, SH);
    const v = g.createRadialGradient(SW / 2, SH / 2, SH * 0.42, SW / 2, SH / 2, SW * 0.66);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,8,0.62)");
    g.fillStyle = v;
    g.fillRect(0, 0, SW, SH);
  }
  // Rolling band (a soft horizontal light bar)
  const band = makeCanvas(4, 160);
  {
    const g = band.getContext("2d");
    const lg = g.createLinearGradient(0, 0, 0, 160);
    lg.addColorStop(0, "rgba(255,255,255,0)");
    lg.addColorStop(0.5, "rgba(255,255,255,0.16)");
    lg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, 4, 160);
  }

  // ---- Channel 0: screensaver — the wordmark drifts and bounces off the edges, changing colour on each hit
  const DVD_COLORS = ["#5a66ff", "#1bdbce", "#ffffff", "#ff6a3d", "#f5d90a", "#b47bff"];
  const LW = 250, LH = Math.round((250 * 313.8) / 1384);
  let logoTints = null;
  loadWordmark((img) => {
    logoTints = DVD_COLORS.map((col) => tintImage(img, col, LW, LH));
    if (channel === 0) onChange();
  });
  const bounce = (v, range) => { const m = v % (2 * range); return m < range ? m : 2 * range - m; };
  function drawDvd(g, t) {
    g.fillStyle = "#04050a";
    g.fillRect(0, 0, SW, SH);
    const M = 50; // clear of the tube's dark corners
    const rx = SW - 2 * M - LW, ry = SH - 2 * M - LH;
    const ux = t * 150 + 40, uy = t * 112 + 90;
    const x = M + bounce(ux, rx), y = M + bounce(uy, ry);
    const col = (Math.floor(ux / rx) + Math.floor(uy / ry)) % DVD_COLORS.length;
    g.save();
    g.shadowColor = DVD_COLORS[col];
    g.shadowBlur = 22;
    if (logoTints) g.drawImage(logoTints[col], x, y);
    else {
      g.font = `800 ${LH}px "42 Dotsans", Helvetica, Arial, sans-serif`;
      g.fillStyle = DVD_COLORS[col];
      g.fillText("uniflow", x, y + LH * 0.85);
    }
    g.restore();
  }

  // ---- Channel 1: a 1996 homepage, loading progressively over dial-up, then alive with blink / marquee
  const SUNSET = makeCanvas(64, 36); // the "photo", drawn at GIF resolution and shown with chunky pixels
  {
    const g = SUNSET.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 36);
    sky.addColorStop(0, "#1a1a8c"); sky.addColorStop(0.55, "#ff5a9a"); sky.addColorStop(0.8, "#ffb347");
    g.fillStyle = sky; g.fillRect(0, 0, 64, 36);
    g.fillStyle = "#ffe66b"; g.beginPath(); g.arc(40, 24, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2b1650"; g.beginPath(); g.moveTo(0, 36); g.lineTo(0, 24); g.lineTo(12, 16); g.lineTo(22, 25); g.lineTo(34, 18); g.lineTo(50, 28); g.lineTo(64, 21); g.lineTo(64, 36); g.fill();
    g.fillStyle = "#13092b"; g.fillRect(0, 31, 64, 5);
  }
  const bevel = (g, x, y, w, h, inset = false) => {
    g.fillStyle = "#c0c0c0"; g.fillRect(x, y, w, h);
    g.fillStyle = inset ? "#808080" : "#ffffff"; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, h);
    g.fillStyle = inset ? "#ffffff" : "#404040"; g.fillRect(x, y + h - 2, w, 2); g.fillRect(x + w - 2, y, 2, h);
  };
  const TIMES = '"Times New Roman", Times, serif';
  const MARQUEE = "*** Welcome to our Home Page *** Best viewed in 800x600 *** Sign our Guestbook! *** You are cool ***";
  const LOAD = 4.6; // seconds until "Document: Done"
  function drawRetro(g, lt, t) {
    lt %= 16; // reloads now and then
    const on = (s) => lt >= s;
    const ease = (s, d = 0.25) => Math.min(1, Math.max(0, (lt - s) / d));
    g.fillStyle = "#c0c0c0";
    g.fillRect(0, 0, SW, SH);
    // window title bar
    const tb = g.createLinearGradient(40, 0, SW - 40, 0);
    tb.addColorStop(0, "#000080"); tb.addColorStop(1, "#1084d0");
    g.fillStyle = tb; g.fillRect(40, 40, SW - 80, 34);
    g.font = "bold 19px Arial, sans-serif"; g.fillStyle = "#fff";
    g.fillText("Welcome!!! - Web Browser", 52, 64);
    for (let i = 0; i < 3; i++) bevel(g, SW - 140 + i * 32, 45, 28, 24);
    // toolbar + throbber
    ["Back", "Forward", "Reload", "Home"].forEach((label, i) => {
      bevel(g, 44 + i * 92, 80, 86, 34);
      g.fillStyle = i < 2 ? "#808080" : "#000"; g.font = "16px Arial, sans-serif";
      g.fillText(label, 54 + i * 92, 103);
    });
    bevel(g, SW - 100, 80, 56, 34, true);
    g.fillStyle = "#000080";
    for (let i = 0; i < 3; i++) {
      const a = (lt < LOAD ? t * 6 : 0) + i * 2.1;
      g.fillRect(SW - 74 + Math.cos(a) * 12 - 3, 97 + Math.sin(a) * 9 - 3, 6, 6);
    }
    // location bar
    g.fillStyle = "#000"; g.font = "15px Arial, sans-serif"; g.fillText("Location:", 44, 140);
    bevel(g, 118, 122, SW - 162, 26, true);
    g.fillStyle = "#fff"; g.fillRect(120, 124, SW - 166, 22);
    g.fillStyle = "#000"; g.font = '15px "Courier New", monospace';
    g.fillText("http://www.uniflow.com/~studio/index.htm", 126, 140);

    // page
    const PX = 44, PY = 156, PW = SW - 88, PH = SH - 156 - 72;
    g.save();
    g.beginPath(); g.rect(PX, PY, PW, PH); g.clip();
    g.fillStyle = "#fffdf0"; g.fillRect(PX, PY, PW, PH);
    g.fillStyle = "rgba(0,0,128,0.05)";
    for (let y = PY; y < PY + PH; y += 16) for (let x = PX + ((y / 16) % 2) * 8; x < PX + PW; x += 16) g.fillRect(x, y, 3, 3);
    if (on(0.4)) { // rainbow title
      const title = "Welcome to UNIFLOW!!!";
      g.font = `bold 38px ${TIMES}`;
      let x = PX + (PW - g.measureText(title).width) / 2;
      [...title].forEach((ch, i) => {
        g.fillStyle = `hsl(${(i * 24 + t * 160) % 360} 90% 42%)`;
        g.fillText(ch, x, PY + 44);
        x += g.measureText(ch).width;
      });
    }
    if (on(0.8)) { // marquee
      g.fillStyle = "#000080"; g.fillRect(PX, PY + 58, PW, 30);
      g.font = `bold 18px "Courier New", monospace`; g.fillStyle = "#ffff00";
      const w = g.measureText(MARQUEE).width;
      g.fillText(MARQUEE, PX + PW - ((t * 110) % (w + PW)), PY + 79);
    }
    if (on(1.1)) { // links
      ["Home", "About Us", "Our Work", "Cool Links", "Guestbook"].forEach((label, i) => {
        if (!on(1.1 + i * 0.12)) return;
        const y = PY + 128 + i * 34;
        g.font = `22px ${TIMES}`;
        g.fillStyle = i === 3 ? "#551a8b" : "#0000ee";
        g.fillText("» " + label, PX + 16, y);
        const w = g.measureText("» " + label).width;
        g.fillRect(PX + 34, y + 3, w - 18, 2);
        if (i === 2 && Math.floor(t * 2.5) % 2 === 0) {
          g.fillStyle = "#ff0000"; g.font = `bold 16px Arial, sans-serif`;
          g.fillText("NEW!", PX + 22 + w, y - 6);
        }
      });
    }
    if (on(1.3)) { // photo, arriving line by line
      const x = PX + 236, y = PY + 102, w = 290, h = 163;
      g.fillStyle = "#808080"; g.fillRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle = "#d8d8d8"; g.fillRect(x, y, w, h);
      const rows = Math.floor(ease(1.3, 3.2) * 36);
      g.imageSmoothingEnabled = false;
      if (rows > 0) g.drawImage(SUNSET, 0, 0, 64, rows, x, y, w, (h * rows) / 36);
      g.fillStyle = "#000"; g.font = `italic 15px ${TIMES}`;
      g.fillText(rows < 36 ? `sunset.gif (${Math.round((rows / 36) * 34)} of 34 KB)` : "sunset.gif - our office view!", x, y + h + 20);
      // "mail me" envelope, bobbing
      const ex = x + w + 22, ey = y + 34 + Math.sin(t * 4) * 6;
      g.fillStyle = "#ffffff"; g.fillRect(ex, ey, 64, 42);
      g.strokeStyle = "#000"; g.lineWidth = 2; g.strokeRect(ex, ey, 64, 42);
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + 32, ey + 24); g.lineTo(ex + 64, ey); g.stroke();
      g.fillStyle = "#0000ee"; g.font = `17px ${TIMES}`; g.fillText("Mail us!", ex, ey + 66);
    }
    if (on(1.6)) { // under construction stripe
      const y = PY + 292, h = 30;
      g.save(); g.beginPath(); g.rect(PX, y, PW, h); g.clip();
      g.fillStyle = "#ffd400"; g.fillRect(PX, y, PW, h);
      g.fillStyle = "#111";
      const off = (t * 40) % 40;
      for (let x = PX - 60 + off; x < PX + PW + 40; x += 40) {
        g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + 20, y + h); g.lineTo(x + 40, y); g.lineTo(x + 20, y); g.fill();
      }
      g.restore();
      g.fillStyle = "#ffd400"; g.fillRect(PX + PW / 2 - 150, y + 2, 300, h - 4);
      g.fillStyle = "#000"; g.font = "bold 19px Arial, sans-serif";
      g.fillText("UNDER CONSTRUCTION", PX + PW / 2 - 118, y + 22);
    }
    if (on(2.0)) { // hit counter
      const y = PY + 330;
      g.fillStyle = "#000"; g.font = `18px ${TIMES}`;
      g.fillText("You are visitor #", PX + 150, y + 4);
      const n = String(1997 + Math.floor(Math.max(0, lt - 2) * 1.5)).padStart(6, "0");
      [...n].forEach((d, i) => {
        g.fillStyle = "#000"; g.fillRect(PX + 290 + i * 22, y - 16, 20, 26);
        g.fillStyle = "#39ff14"; g.font = 'bold 20px "Courier New", monospace';
        g.fillText(d, PX + 294 + i * 22, y + 3);
      });
    }
    g.restore();
    // status bar
    bevel(g, 44, SH - 70, SW - 88, 28, true);
    g.fillStyle = "#000"; g.font = "15px Arial, sans-serif";
    g.fillText(lt < LOAD ? `Connecting... ${Math.round(Math.min(1, lt / LOAD) * 48)} KB of 48 KB (28.8 Kbps)` : "Document: Done", 52, SH - 50);
  }

  let channel = 0;
  let channelAt = 0; // when the current channel came on — the build restarts from an empty grid
  let onChange = () => {};
  let lastFrame = -1;
  // Power: 0 = off (black glass). Switching on plays the classic CRT turn-on over ~0.9s:
  // a dot of light → a bright horizontal line → the line opens vertically with a flash → picture.
  let powerOn = false, powerAt = -1e9;
  const POWER_MS = 900;
  const frame = makeCanvas(SW, SH);
  const fctx = frame.getContext("2d");

  function draw(now) {
    const pt = powerOn ? Math.min(1, (now - powerAt) / POWER_MS) : 0;
    if (!powerOn || pt < 1) {
      // draw the picture into the offscreen frame, then composite it through the power-on mask
      drawPicture(now, fctx);
      ctx.fillStyle = "#050607";
      ctx.fillRect(0, 0, SW, SH);
      if (powerOn) {
        const e = (x) => 1 - Math.pow(1 - x, 3);
        const cx = SW / 2, cy = SH / 2;
        if (pt < 0.22) {
          // dot → line
          const k = e(pt / 0.22);
          const w = 6 + (SW - 6) * k;
          ctx.fillStyle = "#fff";
          ctx.shadowColor = "rgba(255,255,255,0.9)";
          ctx.shadowBlur = 24;
          ctx.fillRect(cx - w / 2, cy - 2, w, 4);
          ctx.shadowBlur = 0;
        } else {
          // line opens vertically, the picture squashed inside it, with a fading white flash
          const k = e((pt - 0.22) / 0.78);
          const h = Math.max(4, SH * k);
          ctx.drawImage(frame, 0, 0, SW, SH, 0, cy - h / 2, SW, h);
          ctx.fillStyle = `rgba(255,255,255,${(1 - k) * 0.85})`;
          ctx.fillRect(0, cy - h / 2, SW, h);
        }
      }
      ctx.drawImage(tube, 0, 0);
      texture.needsUpdate = true;
      return;
    }
    drawPicture(now, ctx);
    ctx.drawImage(tube, 0, 0);
    texture.needsUpdate = true;
  }

  function drawPicture(now, ctx) {
    const t = now / 1000;
    ctx.imageSmoothingEnabled = false;
    if (channel === 0) {
      drawDvd(ctx, t);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(band, 0, ((t * 50) % (SH + 160)) - 160, SW, 160);
    } else if (channel === 1) {
      drawRetro(ctx, reduced ? 6 : (now - channelAt) / 1000, t);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(band, 0, ((t * 50) % (SH + 160)) - 160, SW, 160);
    } else {
      ctx.imageSmoothingEnabled = true;
      const jy = Math.sin(t * 2.1) * 1.2 + (Math.random() < 0.03 ? 3 : 0);
      ctx.save();
      ctx.translate(0, jy);
      ctx.drawImage(card, 0, 0);
      // reduced motion: a still of the finished page
      drawBuild(ctx, reduced ? BUILD + 0.5 : (now - channelAt) / 1000);
      ctx.restore();
      ctx.drawImage(band, 0, ((t * 60) % (SH + 160)) - 160, SW, 160);
      ctx.globalAlpha = 0.07;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(grain[Math.floor(t * 24) % grain.length], 0, 0, SW, SH);
      ctx.globalAlpha = 0.03 + Math.random() * 0.04; // flicker
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, SW, SH);
      ctx.globalAlpha = 1;
      osd(ctx, "CH 003");
    }
    ctx.imageSmoothingEnabled = true;
  }

  return {
    texture,
    set onChange(fn) { onChange = fn; },
    paint(ch) {
      if (ch === channel && lastFrame >= 0) return;
      channel = ch;
      channelAt = performance.now();
      draw(performance.now());
      lastFrame = performance.now();
      onChange();
    },
    /** Switch the set on (plays the turn-on) or off (black glass). */
    power(on) {
      if (on === powerOn) return;
      powerOn = on;
      powerAt = reduced ? -1e9 : performance.now();
      draw(performance.now());
      onChange();
    },
    /** Advance the animation; true when a new frame was drawn (~30fps; every frame while powering on). */
    tick(now) {
      const poweringUp = powerOn && now - powerAt < POWER_MS + 50;
      if (!powerOn && !poweringUp) return false; // off: nothing moves
      if (reduced && !poweringUp) return false;
      if (!poweringUp && now - lastFrame < 33) return false;
      lastFrame = now;
      draw(now);
      return true;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The modern site on the laptop: a 1240×800 canvas (the MacBook panel's proportions) drawing the Figma frame
// "About us laptop screen" (1440×941, scaled to fit): dark radial page, header with nav + CTA, "Give Them a Reason
// to Look Twice" hero, the interactive dot globe on the right and the performance metrics. It stays interactive: the headline
// reveals line by line as the panel lights up, the globe turns toward the pointer and its dots scatter around it, the CTAs flip on hover and
// the visitor's own pointer is mirrored onto the screen (on touch devices the cursor drifts on its own).
// Assets (from Figma): public/images/laptop-screen/{logo,arrow}.svg
const MW = 1240, MH = 800;
const FW = 1440, FH = 940.86; // the Figma frame
const SANS = '"42 Dotsans", "Helvetica Neue", Helvetica, Arial, sans-serif';
const MONO = 'Jetbrainsmono, "JetBrains Mono", ui-monospace, monospace';
const PIXEL = '"Geist Pixel", "42 Dotsans", Helvetica, Arial, sans-serif';
function loadImg(src) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return img;
}
function createModernScreen(reduced) {
  // Drawn at Q× the panel size so the small type and dots stay sharp on the laptop (lighter on phones).
  const Q = coarsePointer.matches ? 1.5 : 2;
  const canvas = makeCanvas(MW * Q, MH * Q);
  const g = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const logo = loadImg("/images/laptop-screen/logo.svg");
  const arrow = loadImg("/images/laptop-screen/arrow.svg");
  const ready = (img) => img.complete && img.naturalWidth > 0;
  let arrowBlue = null; // the hero CTA arrow on hover (blue on white)
  arrow.onload = () => { arrowBlue = tintImage(arrow, "#2929fd", 46, 46); last = -1; };
  logo.onload = () => (last = -1); // reduced motion draws once: redraw when the art arrives

  // Fibonacci sphere (the interactive globe)
  const N = 520, pts = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, rr = Math.sqrt(1 - y * y), a = i * 2.399963;
    pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
  }
  const blue = [41, 41, 253], teal = [27, 219, 206];

  const S = MW / FW, OY = (MH - FH * S) / 2; // uniform fit, centred vertically
  const auto = coarsePointer.matches;
  let startAt = -1e9, last = -1, revealDelay = 0.7;
  let mx = 0, my = 0, cx = MW / 2, cy = MH / 2, hover = 0, rot = 0;
  const hov = { nav: 0, hero: 0, call: 0 };
  const e3 = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const track = (v) => { if ("letterSpacing" in g) g.letterSpacing = v; };

  function draw(now) {
    const t = now / 1000;
    const r = reduced ? 10 : (now - startAt) / 1000 - revealDelay; // reveal starts as the panel lights up
    if (auto) { mx = Math.sin(t * 0.7) * 0.28; my = Math.sin(t * 1.1) * 0.2; }
    cx += ((mx + 0.5) * MW - cx) * 0.22;
    cy += ((my + 0.5) * MH - cy) * 0.22;
    const fx = cx / S, fy = (cy - OY) / S; // cursor in Figma px

    g.setTransform(Q, 0, 0, Q, 0, 0);
    g.fillStyle = "#080e16";
    g.fillRect(0, 0, MW, MH);
    g.setTransform(S * Q, 0, 0, S * Q, 0, OY * Q);
    g.textBaseline = "middle";

    // background: elliptical radial glow (Figma: centre 608,418 · radii 800 × 348)
    g.save();
    g.translate(608, 418.16);
    g.scale(1, 348.47 / 800);
    const bg = g.createRadialGradient(0, 0, 0, 0, 0, 800);
    bg.addColorStop(0, "#122752"); bg.addColorStop(0.33, "#0e1e39"); bg.addColorStop(0.66, "#091520"); bg.addColorStop(1, "#080e16");
    g.fillStyle = bg;
    g.fillRect(-1400, -2600, 2800, 5200);
    g.restore();

    // the interactive dot globe (as before): turns toward the pointer, dots scatter around the cursor.
    // Drawn in canvas px so the dots stay crisp; sits where the Figma orbit artwork is.
    const k = e3(r / 1.1);
    g.setTransform(Q, 0, 0, Q, 0, 0);
    const R = 250 * (0.6 + 0.4 * k), gx = 1024.5 * S, gy = 506 * S + OY;
    rot += 0.006;
    const ry = rot + (cx / MW - 0.5) * 1.6, rx = 0.3 + (cy / MH - 0.5) * 1.1;
    const cyr = Math.cos(ry), syr = Math.sin(ry), cxr = Math.cos(rx), sxr = Math.sin(rx);
    for (const [x0, y0, z0] of pts) {
      const x1 = x0 * cyr + z0 * syr, z1 = -x0 * syr + z0 * cyr;
      const y2 = y0 * cxr - z1 * sxr, z2 = y0 * sxr + z1 * cxr;
      const f = 900 / (900 - z2 * R);
      let sx = gx + x1 * R * f, sy = gy + y2 * R * f;
      const dx = sx - cx, dy = sy - cy, d = Math.hypot(dx, dy);
      if (d < 120 && d > 0.01) { const push = (120 - d) * 0.55; sx += (dx / d) * push; sy += (dy / d) * push; }
      const depth = (z2 + 1) / 2, mix = (y0 + 1) / 2;
      const c = blue.map((b, i) => Math.round(b + (teal[i] - b) * mix));
      g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${(0.25 + 0.75 * depth) * k})`;
      const sz = 2 + 3.2 * depth;
      g.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
    }
    g.save();
    g.globalAlpha = 0.35 * k;
    g.strokeStyle = "#9fd8d6"; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(gx, gy, R * 1.32, R * 0.36, -0.28 + (cy / MH - 0.5) * 0.3, 0, Math.PI * 2); g.stroke();
    g.restore();
    g.setTransform(S * Q, 0, 0, S * Q, 0, OY * Q);

    // header
    g.globalAlpha = e3(r / 0.5);
    if (ready(logo)) g.drawImage(logo, 40, 24, 131.942, 29.916);
    const hy = 24 + 14.958; // header centre line
    g.font = `500 11px ${MONO}`; track("-0.11px");
    const ctaW = 40 + g.measureText("START A PROJECT").width, ctaX = FW - 40 - ctaW;
    const overNav = fx > ctaX && fx < ctaX + ctaW && fy > 24 && fy < 24 + 29.15;
    hov.nav += ((overNav ? 1 : 0) - hov.nav) * 0.25;
    g.fillStyle = hov.nav > 0.5 ? "#ffffff" : "#2929fd";
    g.beginPath(); g.roundRect(ctaX, 24 + 0.38, ctaW, 29.15, 2); g.fill();
    g.fillStyle = hov.nav > 0.5 ? "#2929fd" : "#ffffff";
    g.fillText("START A PROJECT", ctaX + 20, hy);
    g.font = `400 14px ${MONO}`; track("0px"); g.fillStyle = "#eef9f7";
    let nx = ctaX - 30.92;
    for (const l of ["Journal", "Studio", "Services", "Work"]) {
      const w = g.measureText(l).width;
      nx -= w;
      g.fillText(l, nx, hy);
      nx -= 30.92;
    }

    // headline, line by line out of a mask (Geist Pixel 58 / 1.1)
    g.globalAlpha = 1;
    const LH = 63.8;
    const line = (text, i, delay) => {
      const p = e3((r - delay) / 0.7);
      if (p <= 0) return;
      const top = 133 + i * LH;
      g.save();
      g.beginPath(); g.rect(30, top - 6, 760, LH + 8); g.clip();
      g.font = `400 58px ${PIXEL}`; track("-2.32px"); g.fillStyle = "#efefef";
      g.fillText(text, 40, top + LH / 2 + (1 - p) * LH);
      g.restore();
    };
    line("Give Them a Reason", 0, 0.15);
    line("to Look Twice", 1, 0.27);

    const sub = e3((r - 0.5) / 0.6), dy = (1 - sub) * 16;
    g.globalAlpha = sub;
    g.font = `500 18px ${SANS}`; track("-0.36px"); g.fillStyle = "#d8e7ed";
    const subTop = 133 + 2 * LH + 12;
    g.fillText("We design and build fast websites with 3D that", 40, subTop + 12.6 + dy);
    g.fillText("brings your brand to life.", 40, subTop + 12.6 + 25.2 + dy);

    // actions
    const ay = subTop + 50.4 + 35.337 + dy, ah = 36;
    g.font = `500 11px ${MONO}`; track("-0.11px");
    const heroW = 20 + g.measureText("START A PROJECT").width + 12 + 11.289 + 20;
    const overHero = fx > 40 && fx < 40 + heroW && fy > ay && fy < ay + ah;
    hov.hero += ((overHero ? 1 : 0) - hov.hero) * 0.25;
    g.fillStyle = hov.hero > 0.5 ? "#ffffff" : "#2929fd";
    g.beginPath(); g.roundRect(40, ay, heroW, ah, 2); g.fill();
    g.fillStyle = hov.hero > 0.5 ? "#2929fd" : "#ffffff";
    g.fillText("START A PROJECT", 60, ay + ah / 2);
    if (ready(arrow)) {
      const ax = 40 + heroW - 20 - 11.289, nudge = hov.hero * 3;
      g.save();
      g.translate(ax + 11.289 + nudge, ay + ah / 2 - 5.645);
      g.scale(-1, 1); // Figma: rotate 180° + flip Y = mirrored, pointing right
      g.drawImage(hov.hero > 0.5 && arrowBlue ? arrowBlue : arrow, 0, 0, 11.289, 11.2895);
      g.restore();
    }
    g.font = `700 11px ${MONO}`;
    const callX = 40 + heroW + 12, callW = 16 + g.measureText("BOOK A CALL").width + 14;
    const overCall = fx > callX && fx < callX + callW && fy > ay && fy < ay + ah;
    hov.call += ((overCall ? 1 : 0) - hov.call) * 0.25;
    if (hov.call > 0.5) { g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(callX, ay, callW, ah, 2); g.fill(); }
    g.strokeStyle = "#929c9c"; g.lineWidth = 0.5;
    g.beginPath(); g.roundRect(callX + 0.25, ay + 0.25, callW - 0.5, ah - 0.5, 2); g.stroke();
    g.fillStyle = hov.call > 0.5 ? "#080e16" : "#ffffff";
    g.fillText("BOOK A CALL", callX + 16, ay + ah / 2);
    hover = Math.max(hov.nav, hov.hero, hov.call);

    // performance metrics
    g.globalAlpha = e3((r - 0.8) / 0.6);
    g.font = `400 16px ${MONO}`; track("0px");
    let mxp = 45;
    const my0 = 856 + 26.503 / 2;
    for (const m of ["96 PERFORMANCE", "0.8s LCP", "60fps SCROLL"]) {
      g.fillStyle = "#69d3c8"; g.fillRect(mxp, my0 - 3, 6, 6);
      g.fillStyle = "#c5dddd"; g.fillText(m, mxp + 6 + 11.043, my0);
      mxp += 6 + 11.043 + g.measureText(m).width + 44.172;
    }
    g.globalAlpha = 1;
    track("0px");

    // cursor (canvas px)
    g.setTransform(Q, 0, 0, Q, 0, 0);
    const ring = 18 + hover * 12;
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, ring, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.arc((mx + 0.5) * MW, (my + 0.5) * MH, 4, 0, Math.PI * 2); g.fill();
    texture.needsUpdate = true;
  }

  return {
    texture,
    start(now, delay = 0.7) { startAt = now; revealDelay = delay; draw(now); },
    pointer(x, y) { if (!auto) { mx = x; my = y; } },
    /** Redraw (~60fps desktop, ~30fps touch); true when a frame was drawn. */
    tick(now) {
      if (reduced && last >= 0) return false;
      if (now - last < (auto ? 33 : 16)) return false;
      last = now;
      draw(now);
      return true;
    },
  };
}

// Aged plastic: procedural colour / roughness / bump maps (grain, smudges, scratches, dust, worn edges).
// The default palette is the TV's dark grey; AGED_BEIGE is the yellowed platinum of an old computer.
const DARK_GREY = {
  base: "#3b3c3e", grain: 14,
  smudgeDark: "rgba(10,10,10,0.18)", smudgeLight: "rgba(120,118,112,0.12)",
  scratch: (a) => `rgba(160,160,155,${a})`, dust: (a) => `rgba(200,198,190,${a})`,
  edge: "rgba(150,148,142,0.14)",
};
const AGED_BEIGE = {
  base: "#c2b393", grain: 10,
  smudgeDark: "rgba(120,96,52,0.16)", smudgeLight: "rgba(236,230,212,0.18)", // tobacco yellowing / sun-faded
  scratch: (a) => `rgba(110,100,80,${a * 0.8})`, dust: (a) => `rgba(90,80,62,${a * 0.7})`,
  edge: "rgba(176,146,88,0.2)", // edges yellow most
};
function makeWornMaps(pal = DARK_GREY) {
  const N = 512;
  const color = makeCanvas(N, N), rough = makeCanvas(N, N);
  const c = color.getContext("2d"), r = rough.getContext("2d");
  c.fillStyle = pal.base;
  c.fillRect(0, 0, N, N);
  r.fillStyle = "#a8a8a8";
  r.fillRect(0, 0, N, N);
  // fine grain
  const img = c.getImageData(0, 0, N, N), rimg = r.getImageData(0, 0, N, N);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * pal.grain;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    const m = (Math.random() - 0.5) * 40;
    rimg.data[i] += m; rimg.data[i + 1] += m; rimg.data[i + 2] += m;
  }
  c.putImageData(img, 0, 0);
  r.putImageData(rimg, 0, 0);
  // smudges and discolouration
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * N, y = Math.random() * N, rad = 20 + Math.random() * 90;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const dark = Math.random() < 0.6;
    g.addColorStop(0, dark ? pal.smudgeDark : pal.smudgeLight);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gr = r.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.2)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    r.fillStyle = gr;
    r.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // scratches (on colour, glossier on roughness)
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * N, y = Math.random() * N, len = 8 + Math.random() * 60, a = Math.random() * Math.PI;
    c.strokeStyle = pal.scratch(0.08 + Math.random() * 0.18);
    c.lineWidth = Math.random() < 0.8 ? 0.6 : 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    r.strokeStyle = "rgba(40,40,40,0.5)";
    r.lineWidth = c.lineWidth;
    r.beginPath(); r.moveTo(x, y); r.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); r.stroke();
  }
  // dust specks
  for (let i = 0; i < 500; i++) {
    c.fillStyle = pal.dust(Math.random() * 0.25);
    c.fillRect(Math.random() * N, Math.random() * N, Math.random() < 0.9 ? 1 : 2, 1);
  }
  // worn border (UV edges ≈ cabinet edges): rubbed / discoloured
  const edge = c.createLinearGradient(0, 0, N, 0);
  edge.addColorStop(0, pal.edge);
  edge.addColorStop(0.06, "rgba(0,0,0,0)");
  edge.addColorStop(0.94, "rgba(0,0,0,0)");
  edge.addColorStop(1, pal.edge);
  c.fillStyle = edge;
  c.fillRect(0, 0, N, N);

  const map = new CanvasTexture(color);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const roughnessMap = new CanvasTexture(rough);
  return { map, roughnessMap, bumpMap: roughnessMap };
}

// Rounded rectangle (centred) into a Shape / hole path
function roundedRect(shape, w, h, r) {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

// The TV (after the reference poster). ~3.6 wide × 2.9 tall front, front face at z = +D/2.
function buildTV(screenTexture) {
  const tv = new Group();
  const W = 3.6, H = 2.9, D = 2.4, front = D / 2;
  // Aged dark-grey plastic (procedural wear maps); darker trim for the bezel, strip and buttons
  const lin = (hex) => new Color(hex); // sRGB hex → linear (three's colour management does the conversion)
  const worn = makeWornMaps();
  const plastic = new MeshStandardMaterial({ map: worn.map, roughnessMap: worn.roughnessMap, bumpMap: worn.bumpMap, bumpScale: 0.004, metalness: 0.04, roughness: 0.78, envMapIntensity: 0.7 });
  const plasticDark = new MeshStandardMaterial({ color: lin("#1d1e20"), roughnessMap: worn.roughnessMap, bumpMap: worn.bumpMap, bumpScale: 0.003, metalness: 0.06, roughness: 0.7, envMapIntensity: 0.7 });
  const button = new MeshStandardMaterial({ color: lin("#111214"), metalness: 0.1, roughness: 0.45, envMapIntensity: 0.7 });
  // Cabinet
  tv.add(new Mesh(new RoundedBoxGeometry(W, H, D, 8, 0.16), plastic));

  // Thick bezel: an extruded rounded frame with a bevel, standing proud of the cabinet
  const sw = 2.98, sh = 2.12, sy = 0.2;
  const frame = roundedRect(new Shape(), sw + 0.36, sh + 0.34, 0.2);
  frame.holes.push(roundedRect(new Shape(), sw, sh, 0.24));
  const bezelGeo = new ExtrudeGeometry(frame, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 4, curveSegments: 12 });
  const bezel = new Mesh(bezelGeo, plasticDark);
  bezel.position.set(0, sy, front - 0.02);
  tv.add(bezel);

  // Domed glass, recessed into the bezel
  const glassGeo = new PlaneGeometry(sw + 0.06, sh + 0.06, 40, 30);
  const gp = glassGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const u = gp.getX(i) / (sw / 2), v = gp.getY(i) / (sh / 2);
    gp.setZ(i, 0.1 * (1 - u * u * 0.85) * (1 - v * v * 0.85));
  }
  glassGeo.computeVertexNormals();
  const glass = new Mesh(glassGeo, new MeshBasicMaterial({ map: screenTexture, toneMapped: false }));
  glass.position.set(0, sy, front - 0.01);
  tv.add(glass);
  // a faint glossy layer over the glass for real reflections
  const gloss = new Mesh(glassGeo, new MeshStandardMaterial({ color: 0x000000, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.22, envMapIntensity: 1.6 }));
  gloss.position.copy(glass.position);
  gloss.position.z += 0.004;
  tv.add(gloss);

  // Bottom: FUSE knob on the left, slim control strip with tiny buttons, LED, POWER
  const yb = -1.18;
  const knobGeo = new CylinderGeometry(0.17, 0.18, 0.12, 40);
  knobGeo.rotateX(Math.PI / 2);
  const knob = new Mesh(knobGeo, button);
  knob.position.set(-1.38, yb, front + 0.05);
  tv.add(knob);
  const strip = new Mesh(new RoundedBoxGeometry(2.45, 0.3, 0.06, 3, 0.025), plasticDark);
  strip.position.set(0.32, yb, front + 0.02);
  tv.add(strip);
  const btn = (w, x) => {
    const m = new Mesh(new RoundedBoxGeometry(w, 0.1, 0.05, 2, 0.015), button);
    m.position.set(x, yb, front + 0.055);
    tv.add(m);
  };
  [[-0.38, 0.1], [-0.24, 0.1], [-0.04, 0.17], [0.15, 0.17], [0.4, 0.17], [0.59, 0.17], [1.12, 0.26]].forEach(([x, w]) => btn(w, x + 0.32 - 0.32));
  const led = new Mesh(new CylinderGeometry(0.03, 0.03, 0.04, 16).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: lin("#ff6a3d"), toneMapped: false }));
  led.position.set(0.86, yb, front + 0.05);
  tv.add(led);

  // Deep tube housing at the back (four-sided frustum) and a low plinth
  const backGeo = new CylinderGeometry(0.9, 1.7, 1.5, 4, 1);
  backGeo.rotateY(Math.PI / 4);
  backGeo.rotateX(-Math.PI / 2);
  const back = new Mesh(backGeo, plastic);
  back.position.set(0, 0.12, -D / 2 - 0.7);
  tv.add(back);
  const plinth = new Mesh(new RoundedBoxGeometry(W - 0.3, 0.08, D - 0.4, 2, 0.03), plasticDark);
  plinth.position.set(0, -H / 2 - 0.035, 0);
  tv.add(plinth);
  return tv;
}

// The old computer: a compact beige all-in-one (mid-80s style, no logos). ~2.5 wide × 3.0 tall, deep
// tapered back, small 4:3 tube high in the face, floppy slot and a chin groove below. Front face at z = +D/2.
function buildMac(screenTexture) {
  const mac = new Group();
  const W = 2.5, H = 2.9, D = 2.0, front = D / 2;
  const lin = (hex) => new Color(hex);
  const worn = makeWornMaps(AGED_BEIGE);
  const plastic = new MeshStandardMaterial({ map: worn.map, roughnessMap: worn.roughnessMap, bumpMap: worn.bumpMap, bumpScale: 0.004, metalness: 0, roughness: 0.72, envMapIntensity: 0.45 });
  const plasticShade = new MeshStandardMaterial({ map: worn.map, color: lin("#e4dac6"), roughnessMap: worn.roughnessMap, bumpMap: worn.bumpMap, bumpScale: 0.003, metalness: 0, roughness: 0.7, envMapIntensity: 0.45 });
  const black = new MeshStandardMaterial({ color: lin("#121212"), metalness: 0.05, roughness: 0.5, envMapIntensity: 0.6 });

  // Case
  mac.add(new Mesh(new RoundedBoxGeometry(W, H, D, 8, 0.1), plastic));
  // Tapered rear housing (slightly smaller, so the face reads as a lip)
  const backGeo = new CylinderGeometry(0.95, 1.55, 1.1, 4, 1);
  backGeo.rotateY(Math.PI / 4);
  backGeo.rotateX(-Math.PI / 2);
  const back = new Mesh(backGeo, plastic);
  back.scale.set(1.05, 1.25, 1);
  back.position.set(0, 0.05, -front - 0.5);
  mac.add(back);

  // Screen surround: a sunken, bevelled frame in a slightly darker beige, then a thin black tube ring
  const sw = 1.72, sh = 1.29, sy = 0.42;
  const frame = roundedRect(new Shape(), sw + 0.42, sh + 0.4, 0.12);
  frame.holes.push(roundedRect(new Shape(), sw + 0.1, sh + 0.1, 0.14));
  const surround = new Mesh(new ExtrudeGeometry(frame, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 4, curveSegments: 12 }), plasticShade);
  surround.position.set(0, sy, front - 0.03);
  mac.add(surround);
  const ringShape = roundedRect(new Shape(), sw + 0.12, sh + 0.12, 0.14);
  ringShape.holes.push(roundedRect(new Shape(), sw, sh, 0.16));
  const ring = new Mesh(new ExtrudeGeometry(ringShape, { depth: 0.02, bevelEnabled: false, curveSegments: 12 }), black);
  ring.position.set(0, sy, front - 0.005);
  mac.add(ring);

  // Domed glass + glossy layer (same screen texture as the TV)
  const glassGeo = new PlaneGeometry(sw + 0.04, sh + 0.04, 40, 30);
  const gp = glassGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const u = gp.getX(i) / (sw / 2), v = gp.getY(i) / (sh / 2);
    gp.setZ(i, 0.06 * (1 - u * u * 0.85) * (1 - v * v * 0.85));
  }
  glassGeo.computeVertexNormals();
  const glass = new Mesh(glassGeo, new MeshBasicMaterial({ map: screenTexture, toneMapped: false }));
  glass.position.set(0, sy, front - 0.01);
  mac.add(glass);
  const gloss = new Mesh(glassGeo, new MeshStandardMaterial({ color: 0x000000, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.22, envMapIntensity: 1.6 }));
  gloss.position.copy(glass.position);
  gloss.position.z += 0.004;
  mac.add(gloss);

  // Floppy drive: a recessed beige lip with a black slot and a tiny eject notch
  const fy = -0.78;
  const lip = new Mesh(new RoundedBoxGeometry(0.82, 0.16, 0.03, 2, 0.012), plasticShade);
  lip.position.set(0.42, fy, front + 0.005);
  mac.add(lip);
  const slot = new Mesh(new RoundedBoxGeometry(0.68, 0.045, 0.03, 2, 0.01), black);
  slot.position.set(0.42, fy, front + 0.015);
  mac.add(slot);
  const notch = new Mesh(new RoundedBoxGeometry(0.06, 0.03, 0.02, 1, 0.006), black);
  notch.position.set(0.68, fy - 0.05, front + 0.02);
  mac.add(notch);
  // Blank badge plate (bottom left) and a small amber power LED
  const badge = new Mesh(new RoundedBoxGeometry(0.16, 0.16, 0.015, 2, 0.02), plasticShade);
  badge.position.set(-0.86, fy, front + 0.008);
  mac.add(badge);
  const led = new Mesh(new CylinderGeometry(0.022, 0.022, 0.03, 16).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: lin("#ffb347"), toneMapped: false }));
  led.position.set(-0.6, fy, front + 0.01);
  mac.add(led);
  // Chin groove across the face, and ventilation slots high on both sides
  const groove = new Mesh(new BoxGeometry(W - 0.24, 0.016, 0.012), black);
  groove.position.set(0, -1.08, front + 0.002);
  mac.add(groove);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const vent = new Mesh(new BoxGeometry(0.012, 0.03, 1.0), black);
      vent.position.set(side * (W / 2 + 0.002), 1.05 - i * 0.09, -0.15);
      mac.add(vent);
    }
  }
  // Low foot
  const foot = new Mesh(new RoundedBoxGeometry(W - 0.16, 0.08, D - 0.2, 2, 0.03), plasticShade);
  foot.position.set(0, -H / 2 - 0.035, 0);
  mac.add(foot);
  return mac;
}

// Modern laptop: silver aluminium unibody, thin black-bezel 16:10 display (the 4:3 screen texture,
// cropped top and bottom), keyboard + trackpad drawn on the deck. The lid hinges at the back of the
// base; returns { group, lid, screenMat } so the morph can open the lid and light the display.
function makeDeckTexture() {
  const w = 1024, h = 708; // deck is 3.9 × 2.7 units
  const c = makeCanvas(w, h);
  const g = c.getContext("2d");
  g.fillStyle = "#c9ccd1";
  g.fillRect(0, 0, w, h);
  const rr = (x, y, rw, rh, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, rw, rh, r);
    g.fill();
  };
  // keyboard well
  rr(92, 40, w - 184, 330, 14, "#b4b7bd");
  const rows = [14, 14, 13, 12, 11];
  const kw = (w - 220) / 14;
  rows.forEach((n, r) => {
    const y = 58 + r * 52, extra = (14 - n) * kw;
    let x = 110;
    for (let i = 0; i < n; i++) {
      const wide = i === n - 1 ? extra + kw : kw;
      rr(x + 3, y, wide - 6, 44, 7, "#141518");
      x += wide;
    }
  });
  // space bar row
  rr(110 + 3, 58 + 5 * 52 - 2, kw * 3.6, 40, 7, "#1c1d21");
  rr(110 + kw * 3.6 + 6, 58 + 5 * 52 - 2, kw * 6, 40, 7, "#1c1d21");
  rr(110 + kw * 9.8, 58 + 5 * 52 - 2, kw * 4, 40, 7, "#1c1d21");
  // trackpad
  rr(w / 2 - 210, 400, 420, 260, 18, "#bfc2c8");
  g.strokeStyle = "rgba(0,0,0,0.12)";
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(w / 2 - 210, 400, 420, 260, 18);
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function buildLaptop(screenTexture) {
  const laptop = new Group();
  const W = 3.9, D = 2.7, T = 0.1, LH = 2.55, LT = 0.06;
  const lin = (hex) => new Color(hex);
  const alu = new MeshStandardMaterial({ color: lin("#9fa3aa"), metalness: 0.8, roughness: 0.34, envMapIntensity: 0.85 });
  const black = new MeshStandardMaterial({ color: lin("#0b0b0d"), metalness: 0.2, roughness: 0.35, envMapIntensity: 0.9 });

  // Base + deck
  const base = new Mesh(new RoundedBoxGeometry(W, T, D, 4, 0.04), alu);
  laptop.add(base);
  const deck = new Mesh(new PlaneGeometry(W - 0.1, D - 0.1), new MeshStandardMaterial({ map: makeDeckTexture(), metalness: 0.35, roughness: 0.42, envMapIntensity: 0.6 }));
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = T / 2 + 0.002;
  laptop.add(deck);

  // Lid: pivot at the back edge of the deck
  const lid = new Group();
  lid.position.set(0, T / 2, -D / 2 + 0.03);
  laptop.add(lid);
  const shell = new Mesh(new RoundedBoxGeometry(W, LH, LT, 4, 0.03), alu);
  shell.position.set(0, LH / 2, -LT / 2);
  lid.add(shell);
  const bezel = new Mesh(new PlaneGeometry(W - 0.06, LH - 0.06), black);
  bezel.position.set(0, LH / 2, 0.002);
  lid.add(bezel);
  const sw = W - 0.24, sh = sw / 1.6;
  const screenGeo = new PlaneGeometry(sw, sh);
  const screenMat = new MeshBasicMaterial({ map: screenTexture, color: 0x000000, toneMapped: false });
  const screen = new Mesh(screenGeo, screenMat);
  screen.position.set(0, LH / 2 + 0.04, 0.004);
  lid.add(screen);
  const glossL = new Mesh(screenGeo, new MeshStandardMaterial({ color: 0x000000, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.18, envMapIntensity: 1.8 }));
  glossL.position.copy(screen.position);
  glossL.position.z += 0.003;
  lid.add(glossL);

  // Pose: centred on its own height, tipped toward the camera so the keyboard reads
  laptop.position.y = -0.75;
  laptop.rotation.x = 0.26;
  const group = new Group();
  group.add(laptop);
  return { group, lid, screenMat, lidClosed: Math.PI / 2 - 0.02, lidOpen: -0.22 };
}

// Transparent layers (speaker-grill texture, glass gloss) must not lower the alpha of the opaque surface
// under them: the About → Stats dissolve reads alpha as "model vs. background" and would paint the stage
// through them. Colour blends as usual; alpha composites "over" (a = aSrc + aDst·(1 − aSrc)).
function keepAlphaOver(obj) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      if (!m.transparent) return;
      m.blending = CustomBlending;
      m.blendSrc = SrcAlphaFactor;
      m.blendDst = OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = OneFactor;
      m.blendDstAlpha = OneMinusSrcAlphaFactor;
    });
  });
}

// The MacBook model: centred, scaled to the stand-in's width, its lid re-parented onto a hinge pivot so it
// can close / open, and its panel replaced by the modern-site canvas. Same shape of result as buildLaptop.
function fitMacbook(model, texture) {
  const holder = new Group();
  holder.add(model);
  model.updateMatrixWorld(true);
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  model.scale.multiplyScalar(3.9 / Math.max(size.x, 1e-6));
  model.updateMatrixWorld(true);
  model.position.sub(new Box3().setFromObject(model).getCenter(new Vector3()));
  model.updateMatrixWorld(true);

  let screenMesh = null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material?.name === "screen") screenMesh = o;
    // fully transparent helper layers in the source model: skip them instead of drawing them every frame
    if (o.material?.transparent && o.material.opacity === 0) o.visible = false;
    // parts never move relative to their parent (the lid turns via the hinge above them)
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  if (!screenMesh) throw new Error("macbook: no screen mesh");
  const lidNode = model.getObjectByName("VCQqxpxkUlzqcJI_62") || screenMesh.parent.parent;
  const lidBox = new Box3().setFromObject(lidNode);
  const scr = new Box3().setFromObject(screenMesh).getSize(new Vector3());
  const lean = Math.atan2(scr.z, scr.y); // how far the open lid leans back from vertical

  const hinge = new Group();
  hinge.position.set(0, lidBox.min.y + 0.03, lidBox.max.z - 0.04);
  holder.add(hinge);
  holder.updateMatrixWorld(true);
  hinge.attach(lidNode); // keeps its world placement, now turning about the hinge

  const screenMat = new MeshBasicMaterial({ map: texture, color: 0x000000, toneMapped: false, side: DoubleSide });
  screenMesh.material = screenMat;
  holder.position.y = -0.1;
  holder.rotation.x = 0.26; // tipped toward the camera so the keyboard reads
  const group = new Group();
  group.add(holder);
  return { group, lid: hinge, screenMat, lidClosed: Math.PI / 2 + lean - 0.015, lidOpen: 0 };
}

// Reflection room (after niccolofanton/dithering-shader's environment.tsx, MIT, light-formers after
// @0xca0a): grey room, soft box lights and a neutral ring, rendered ONCE into a cube map → PMREM.
// A colour taken as linear values, exactly as given (the room was tuned with raw linear colours).
const raw = (c) => (typeof c === "number" ? new Color().setHex(c, LinearSRGBColorSpace) : new Color().setStyle(c, LinearSRGBColorSpace));

function bakeEnvironment(renderer) {
  const room = new Scene();
  const g = new Group();
  g.position.y = -0.5;
  room.add(g);
  const box = new BoxGeometry();
  const white = new MeshStandardMaterial({ color: 0xffffff });

  for (const [x, z] of [[-15, 15], [15, 15], [15, -15], [-15, -15]]) {
    const s = new SpotLight(0xffffff, 2, 0, 0.2, 1, 0);
    s.position.set(x, 20, z);
    g.add(s, s.target);
  }
  const p = new PointLight(0xffffff, 100, 28, 2);
  p.position.set(0.5, 14, 0.5);
  g.add(p);

  const shell = new Mesh(box, new MeshStandardMaterial({ color: raw(0x808080), side: BackSide }));
  shell.position.set(0, 13.2, 0);
  shell.scale.set(31.5, 28.5, 31.5);
  g.add(shell);
  for (const [px, py, pz, ry, sx, sy, sz] of [
    [-10.906, -1.0, 1.846, -0.195, 2.328, 7.905, 4.651],
    [-5.607, -0.754, -0.758, 0.994, 1.97, 1.534, 3.955],
    [6.167, -0.16, 7.803, 0.561, 3.927, 6.285, 3.687],
    [-2.017, 0.018, 6.124, 0.333, 2.002, 4.566, 2.064],
    [2.291, -0.756, -2.621, -0.286, 1.546, 1.552, 1.496],
    [-2.193, -0.369, -5.547, 0.516, 3.875, 3.487, 2.986],
  ]) {
    const m = new Mesh(box, white);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    m.scale.set(sx, sy, sz);
    g.add(m);
  }

  // drei <Lightformer>: an unlit emitter with colour × intensity (HDR, not tone-mapped)
  const former = (geo, color, intensity, pos, scale, lookAtOrigin) => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color: raw(color).multiplyScalar(intensity), side: DoubleSide, toneMapped: false }));
    m.position.set(...pos);
    m.scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
    if (lookAtOrigin) m.lookAt(0, 0, 0);
    g.add(m);
  };
  former(new RingGeometry(0.5, 1, 64), ENV.highlight, 15, [2, 3, -2], 10, true);
  for (const [i, pos, sc] of [
    [80, [-14, 10, 8], [0.1, 2.5, 2.5]],
    [80, [-14, 14, -4], [0.1, 2.5, 2.5]],
    [23, [14, 12, 0], [0.1, 5, 5]],
    [16, [0, 9, 14], [5, 5, 0.1]],
    [80, [7, 8, -14], [2.5, 2.5, 0.1]],
    [80, [-7, 16, -14], [2.5, 2.5, 0.1]],
    [1, [0, 20, 0], [0.1, 0.1, 0.1]],
    [20, [0, 15, 0], [10, 1, 10]],
  ]) former(box, 0xffffff, i, pos, sc, false);

  const cubeTarget = new WebGLCubeRenderTarget(256, { type: HalfFloatType, format: RGBAFormat, generateMipmaps: false });
  const cubeCam = new CubeCamera(0.1, 100, cubeTarget);
  cubeCam.update(renderer, room); // physically-correct light units (three's default)
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(cubeTarget.texture).texture;
  pmrem.dispose();
  cubeTarget.dispose();
  room.traverse((o) => {
    if (o.isMesh) o.material.dispose();
  });
  box.dispose();
  return env;
}

const quadVertex = "out vec2 v_uv; void main() { v_uv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export function createSculpture(canvas, token) {
  const white = new Color(token("--color-background"));
  const blue = new Color(token("--color-secondary"));

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  let quality = 1; // drops (0.85, 0.7 …) when frames run slow on this machine (degrade())
  const pixelRatio = (w, h) => Math.max(0.75, Math.min(cappedDpr(), Math.sqrt(MAX_PIXELS / Math.max(1, w * h))) * quality);
  renderer.setPixelRatio(cappedDpr()); // ≤ 2 on desktop, ≤ 1.5 on phones / low-end machines; see resize()
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.environment = bakeEnvironment(renderer);
  const camera = new PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.z = 9.5;

  const group = new Group();
  const pose = new Group();
  group.add(pose);
  scene.add(group);
  let needsDraw = true; // the scene only redraws on change, so flag load/resize/channel changes
  const screen = createScreen(matchMedia("(prefers-reduced-motion: reduce)").matches);
  screen.onChange = () => (needsDraw = true);
  screen.paint(0);
  const params = new URLSearchParams(location.search);
  const model = params.get("model") || MODEL;
  const tv = model === "tv" ? buildTV(screen.texture) : buildMac(screen.texture);
  tv.scale.setScalar(0.62);
  keepAlphaOver(tv);
  pose.add(tv);


  // Morph: old set → modern laptop, as one continuous half-turn. k runs 0 → 1 over MORPH_S (back when
  // scrolling up):
  //   0.00–0.12  wind-up: leans back a few degrees
  //   0.12–0.32  whip: accelerates to edge-on; the swap happens there, at full speed, so it reads as motion
  //   0.32–0.64  the laptop (lid already part-open, so it reads as a laptop mid-turn) carries on round to
  //              face you, overshoots a touch and settles
  //   0.40–0.86  lid springs fully open        0.56–0.86  panel lights up, then the site reveals
  const morphOn = MORPH && params.get("morph") !== "0";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const modern = morphOn ? createModernScreen(reducedMotion) : null;
  let laptop = null;
  const disposeTree = (obj) => obj.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      for (const key of ["map", "roughnessMap", "bumpMap", "normalMap", "metalnessMap", "emissiveMap"]) if (m[key] && m[key] !== modern?.texture) m[key].dispose();
      m.dispose();
    });
  });
  const useLaptop = (next) => {
    next.group.scale.setScalar(0.62);
    keepAlphaOver(next.group);
    const wasVisible = laptop ? laptop.group.visible : false;
    if (laptop) {
      pose.remove(laptop.group);
      disposeTree(laptop.group); // the stand-in's geometry and textures are freed once the real model is in
    }
    laptop = next;
    pose.add(laptop.group);
    // Compile its shaders now (in parallel where supported), not on the frame the turn starts — that
    // first-use compile is what makes transitions stutter. compileAsync collects materials synchronously,
    // so the group only needs to be visible for the call itself.
    laptop.group.visible = true;
    renderer.compileAsync(laptop.group, camera, scene).catch(() => {});
    laptop.group.visible = wasVisible;
    laptop.group.rotation.y = -Math.PI; // faces you once the pose has turned half-way round
    applyMorph();
    needsDraw = true;
  };
  let morphK = 0, morphTarget = 0, morphLast = 0, boost = 1;
  let calm = 1; // 1 = full mouse tilt; eased off during the turn so it reads cleanly
  const backOut = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
  const seg = (k, a, b) => Math.min(1, Math.max(0, (k - a) / (b - a)));
  const easeIn = (x) => x * x * x;
  const TURN_FROM = -0.22; // wind-up angle
  function applyMorph() {
    if (!laptop) return;
    const k = morphK;
    // Yaw: wind-up, accelerate into edge-on (π/2), swap, decelerate round to π with a small overshoot.
    // The two halves meet at matching speed, so the turn is one continuous motion.
    let a;
    if (k < 0.12) a = TURN_FROM * Math.sin(seg(k, 0, 0.12) * Math.PI * 0.5);
    else if (k < 0.32) a = lerp(TURN_FROM, Math.PI / 2, easeIn(seg(k, 0.12, 0.32)));
    else a = lerp(Math.PI / 2, Math.PI, backOut(seg(k, 0.32, 0.64)));
    const whip = Math.exp(-(((k - 0.32) / 0.11) ** 2)); // peaks at the swap
    pose.rotation.set(whip * 0.1, a, whip * 0.05);
    pose.position.y = whip * 0.16;
    pose.scale.setScalar(1 - whip * 0.05);
    const swapped = a >= Math.PI / 2;
    tv.visible = !swapped;
    laptop.group.visible = swapped;
    calm = 1 - Math.sin(seg(k, 0.04, 0.7) * Math.PI); // no mouse tilt fighting the turn
    const partOpen = lerp(laptop.lidOpen, laptop.lidClosed, 0.45);
    laptop.lid.rotation.x = lerp(partOpen, laptop.lidOpen, backOut(seg(k, 0.4, 0.86)));
    laptop.screenMat.color.setScalar(smooth(0.56, 0.86, k));
  }
  /** Advance the morph toward its target; true while moving. Frame-time based (a stall can't freeze it),
   *  and `boost` doubles the speed when the visitor has already scrolled well past the switch point. */
  function stepMorph(now) {
    const dt = Math.min(0.1, (now - (morphLast || now)) / 1000);
    morphLast = now;
    if (morphK === morphTarget) return false;
    const d = (dt / MORPH_S) * boost;
    morphK = morphTarget > morphK ? Math.min(morphTarget, morphK + d) : Math.max(morphTarget, morphK - d);
    applyMorph();
    return true;
  }
  if (morphOn) {
    useLaptop(buildLaptop(modern.texture));
    import("three/examples/jsm/loaders/GLTFLoader.js")
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(LAPTOP_MODEL))
      .then((gltf) => useLaptop(fitMacbook(gltf.scene, modern.texture)))
      .catch((error) => console.warn("MacBook model unavailable, using the built-in laptop", error));
  }

  // Dissolve (About → Stats): the frame goes to a multisampled, linear half-float target (three skips
  // tone mapping off-screen), then through the mask, which applies the same ACES tone mapping + sRGB
  // output as the on-screen render (about-dissolve.frag) — so the TV looks identical while dissolving.
  // Created on the first dissolve frame and freed again when the scene leaves the screen (release()),
  // so this large buffer only exists while it is actually in use.
  let target = null;
  const ensureTarget = () => {
    if (target) return target;
    target = new WebGLRenderTarget(bufferSize.x || 1, bufferSize.y || 1, { samples: coarsePointer.matches ? 2 : 4, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
    // Make three treat this target like the screen: tone-map + sRGB-encode in each material, so
    // transparent layers (speaker grills, key legends) blend over the bright aluminium exactly as they do
    // on the canvas. Blended in linear HDR instead, they washed out to white during the dissolve.
    target.isXRRenderTarget = true;
    target.texture.colorSpace = SRGBColorSpace;
    maskMaterial.uniforms.u_input.value = target.texture;
    return target;
  };
  const maskMaterial = new ShaderMaterial({
    glslVersion: GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      u_input: { value: null },
      u_bottomProgress: { value: 0 },
      u_resolution: { value: new Vector2(1, 1) },
      u_pixel_size: { value: PIXEL_SIZE },
    },
    vertexShader: quadVertex,
    fragmentShader: dissolveFragment,
  });
  const maskScene = new Scene();
  maskScene.add(new Mesh(new PlaneGeometry(2, 2), maskMaterial));
  const maskCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bufferSize = new Vector2();

  let width = 1;
  let height = 1;
  let cardBottom = 0.45; // fraction of the stage height where the statement card ends
  let openBottom = 0.4; // opening frame: where the title card ends …
  let cueTop = 0.9; // … and where the scroll cue starts
  const HALF_H = Math.tan((34 / 2) * (Math.PI / 180)) * 9.5; // half the visible height at z = 0 (world units)
  const TV_H = 3.0 * 0.62; // TV height × its build scale, world units
  return {
    /** Story step → what's on screen: 0 screensaver, 1 the 1996 homepage, 2 the modern laptop (or, without the
     *  morph, the CRT's block-by-block build). */
    setChannel(ch) {
      screen.paint(ch === 2 && morphOn ? 1 : ch); // the old set keeps its homepage while it spins away
      const target = ch === 2 && morphOn ? 1 : 0;
      if (target === 1 && morphTarget !== 1 && morphK < 0.5) modern.start(performance.now(), MORPH_S * 0.8);
      if (target !== morphTarget) {
        morphTarget = target; // reversing mid-way continues from where it is
        morphLast = performance.now();
      }
      if (reducedMotion && laptop) { morphK = morphTarget; applyMorph(); needsDraw = true; }
    },
    /** True while the old set is turning into the laptop (render every frame, not at 30fps). */
    morphing() {
      return morphK !== morphTarget;
    },
    /** CRT power (true plays the turn-on animation). */
    power(on) {
      screen.power(on);
    },
    /** Advance the live screen; true when the canvas needs a redraw. */
    tick(now) {
      const moving = stepMorph(now);
      const crt = tv.visible ? screen.tick(now) : false;
      const lcd = laptop?.group.visible ? modern.tick(now) : false;
      return crt || lcd || moving;
    },
    dirty() {
      const d = needsDraw;
      needsDraw = false;
      return d;
    },
    setLayout(bottom, open = openBottom, cue = cueTop) {
      cardBottom = Math.min(0.75, Math.max(0.2, bottom));
      openBottom = Math.min(0.7, Math.max(0.15, open));
      cueTop = Math.min(0.98, Math.max(openBottom + 0.15, cue));
      needsDraw = true;
    },
    /** Frames are running slow on this machine: render at a lower resolution (up to two steps). */
    degrade() {
      if (quality <= 0.7) return false;
      quality = Math.round((quality - 0.15) * 100) / 100;
      const w = width, h = height;
      width = height = 0; // force the resize through
      this.resize(w, h);
      return true;
    },
    /** Free the dissolve buffer (the scene is off screen). */
    release() {
      target?.dispose();
      target = null;
    },
    resize(w, h) {
      if (w === width && h === height) return; // nothing changed (resize events repeat a lot on phones)
      needsDraw = true;
      width = w;
      height = h;
      renderer.setPixelRatio(pixelRatio(w, h));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(bufferSize);
      target?.setSize(bufferSize.x, bufferSize.y);
      maskMaterial.uniforms.u_resolution.value.set(w, h);
    },
    render({ p, t, enter, px = 0, py = 0, mx = 0, my = 0 }) {
      modern?.pointer(mx, my);
      // scrolled well past the switch point (either way)? hurry the morph so the right device is there
      boost = p > 0.5 || p < 0.34 ? 2 : 1;
      // mouse tilt, eased off during the turn
      px *= calm;
      py *= calm;
      // Scroll: turns from a three-quarter view to face you as "how we help" arrives, with a slow
      // sway; + mouse tilt toward the cursor. Settles in the free band below the statement card.
      const face = smooth(0.12, 0.48, p);
      group.rotation.set(
        0.06 + Math.sin(p * Math.PI) * 0.08 + py * 0.36,
        lerp(-0.62, -0.04, face) + Math.sin(p * Math.PI * 3) * 0.04 + px * 0.7,
        Math.sin(p * Math.PI * 2) * 0.02 - px * 0.05,
      );
      // Fit the TV into a vertical band of the stage (fractions from the top), centred horizontally
      const band = (top, bottom, fill) => [
        (0.5 - (top + bottom) / 2) * 2 * HALF_H,
        (((bottom - top) * 2 * HALF_H) * fill) / TV_H,
      ];
      const widthCap = width < 768 ? 0.72 : width < 992 ? 0.85 : 1;
      // Opening: between the title card and the scroll cue. Story: below the statement card.
      const [startY, startFit] = band(openBottom + 0.03, cueTop - 0.03, 0.86);
      const [centreY, fit] = band(cardBottom + 0.04, 0.93, 0.8);
      group.scale.setScalar(lerp(Math.min(startFit, widthCap * 1.1), Math.min(fit, widthCap), enter));
      group.position.x = 0;
      group.position.y = lerp(startY, centreY, enter);

      if (t > 0) {
        maskMaterial.uniforms.u_bottomProgress.value = t;
        renderer.setRenderTarget(ensureTarget());
        // Transparent BLACK (not white): see-through parts (speaker grills, key legends) blend into the
        // clear colour, and the dissolve shader un-premultiplies — white would wash them out to nothing.
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.setClearColor(blue, 0);
        renderer.clear();
        renderer.render(maskScene, maskCamera);
      } else {
        renderer.setRenderTarget(null);
        renderer.setClearColor(white, 0); // transparent: the stage's line grid shows around the TV
        renderer.clear();
        renderer.render(scene, camera);
      }
    },
  };
}
