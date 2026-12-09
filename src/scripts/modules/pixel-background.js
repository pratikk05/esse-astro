// Bayer-dithered fbm pixel background with click ripples (ported from Slater).
// One shader, shared by every `.bayer-dither-bg` (Process, Stats, CTA).
// Attributes: data-shape (square|circle|triangle|diamond|dot = circle-sized square), data-pixel-size, data-ripples="1",
// data-density (0 default = sparse clouds; ~0.15 spreads light dots across the gaps between them).
// Every section uses the same dot colour and strength (INK / INK_ALPHA) so the field reads as one system.
import { Clock, Color, LinearSRGBColorSpace, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector2, WebGLRenderer } from "three";
import fragmentShader from "./pixel-background.frag";
import { coarsePointer, frameGate, reducedMotion, watchVisibility } from "../lib/particles.js";

const SHAPES = { square: 0, circle: 1, triangle: 2, diamond: 3, dot: 4 }; // dot = square dot, circle-sized
const MAX_RIPPLES = 10;
const INK = "#B8BDFF"; // dot colour, the same in Stats, CTA and the footer
const INK_ALPHA = 0.78; // dot strength (1 = solid)
// One clock for every field: overlapping fields (Stats + the About layer above its top edge) draw the
// exact same dots, so where one ends and the other begins doesn't show.
const clock = new Clock();

const vertexShader = /* glsl */ `
  attribute vec3 position;
  void main() { gl_Position = vec4(position, 1.0); }
`;


function initBayer(el) {
  if (el.dataset.bayerInit) return;
  el.dataset.bayerInit = "1";

  const canvas = document.createElement("canvas");
  el.appendChild(canvas);

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" });
  } catch {
    return;
  }

  const uniforms = {
    uResolution: { value: new Vector2() },
    uTime: { value: 0 },
    uColor: { value: new Color().setStyle(INK, LinearSRGBColorSpace) }, // raw sRGB values: the raw shader writes them straight out
    uAlpha: { value: INK_ALPHA },
    uOffset: { value: 0 },
    uPixelSize: { value: parseFloat(el.dataset.pixelSize) || 4 },
    uShapeType: { value: SHAPES[el.dataset.shape] ?? 0 },
    uDensity: { value: parseFloat(el.dataset.density) || 0 },
    uClickPos: { value: Array.from({ length: MAX_RIPPLES }, () => new Vector2(-1, -1)) },
    uClickTime: { value: new Array(MAX_RIPPLES).fill(0) },
  };

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new Mesh(
    new PlaneGeometry(2, 2),
    new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true })
  ));

  let size = "";
  const resize = () => {
    const { width, height } = el.getBoundingClientRect();
    const w = Math.round(width) || 800;
    const h = Math.round(height) || 400;
    if (`${w}x${h}` === size) return; // unchanged (phones fire resize constantly while scrolling)
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    uniforms.uResolution.value.set(w, h);
    renderer.render(scene, camera); // resizing clears the canvas
  };
  new ResizeObserver(resize).observe(el);
  resize();

  if (el.dataset.ripples === "1") {
    let next = 0;
    // Listen on the whole section: its content sits above the canvas, so a listener on the canvas'
    // own wrapper never saw clicks on the copy. Coordinates are mapped into the canvas, so a click
    // anywhere in the section ripples from the right spot.
    (el.closest("section, footer, [data-cta-scene]") || el.parentNode || el).addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
      // same space as the dots: viewport px when the field is fixed (desktop), section px otherwise
      uniforms.uClickPos.value[next].set((e.clientX - rect.left) * (canvas.width / rect.width), e.clientY - rect.top + uniforms.uOffset.value);
      uniforms.uClickTime.value[next] = uniforms.uTime.value;
      next = (next + 1) % MAX_RIPPLES;
    });
  }

  // Only draw while on screen (the loop fully sleeps otherwise); reduced motion keeps the first static frame.
  const due = frameGate(30); // phones: 30 fps (the dots drift slowly; full rate only heats the phone)
  let visible = false;
  let raf = 0;
  // Fixed to the screen on desktop: follow the section's position every drawn frame (whole px, so dots
  // stay crisp). Touch devices scroll natively on the compositor, ahead of any WebGL redraw, so a
  // screen-fixed field would lag a frame and shake — there the dots are pinned to the page instead and
  // simply scroll with their section (still one continuous field across sections).
  const fixed = () => !coarsePointer.matches;
  const track = () => {
    const top = el.getBoundingClientRect().top;
    uniforms.uOffset.value = Math.round(fixed() ? top : top + scrollY);
  };
  const loop = (now) => {
    if (due(now)) {
      uniforms.uTime.value = clock.getElapsedTime();
      track();
      renderer.render(scene, camera);
    }
    raf = visible && !reducedMotion.matches ? requestAnimationFrame(loop) : 0;
  };
  watchVisibility(el, (v) => {
    visible = v;
    if (v && !raf) raf = requestAnimationFrame(loop);
  });
  // Reduced motion: no animation loop, but the field still has to stay put while the page scrolls
  if (reducedMotion.matches) addEventListener("scroll", () => { if (visible && fixed()) { track(); renderer.render(scene, camera); } }, { passive: true });
  track();
  renderer.render(scene, camera);
}

const init = () => document.querySelectorAll(".bayer-dither-bg").forEach(initBayer);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
