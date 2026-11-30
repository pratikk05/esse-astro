// Liquid gradient background for the Hero (raw WebGL2, no Three.js; it's above the fold, so it stays light).
// Palette: optional data-colors="rgb(...), rgb(...), …" on the canvas (up to 8), otherwise the defaults below.
// Draws only while the hero is on screen; reduced motion shows a single still frame.
import fragment from "./hero-gradient.frag";
import { frameGate, reducedMotion, watchVisibility } from "../lib/particles.js";

const DEFAULT_COLORS = ["rgb(0, 0, 26)", "rgb(0, 67, 250)", "rgb(0, 221, 255)", "rgb(0, 94, 255)", "rgb(0, 255, 255)"];

const vertex = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() { v_uv = a_position * 0.5 + 0.5; gl_Position = vec4(a_position, 0.0, 1.0); }`;

// First frame drawn → the container gets .is-ready (CSS blooms it in from the centre) and the page
// hears `uniflow:gradient-ready`, which the preloader waits for before it opens.
function markReady(canvas) {
  if (canvas.dataset.ready) return;
  canvas.dataset.ready = "1";
  requestAnimationFrame(() => {
    canvas.parentElement?.classList.add("is-ready");
    // (on return visits the saved still already marked the page ready — see Hero.astro)
    if (canvas.id === "liquid-gradient-canvas" && document.documentElement.dataset.gradient !== "ready") {
      document.documentElement.dataset.gradient = "ready";
      document.documentElement.dataset.gradientAt = String(performance.now()); // when the bloom started
      document.dispatchEvent(new CustomEvent("uniflow:gradient-ready"));
    }
  });
}

function initHeroGradient(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return markReady(canvas); // no WebGL2: don't keep the preloader waiting

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return sh;
    console.error(gl.getShaderInfoLog(sh));
    return null;
  };
  const vs = compile(gl.VERTEX_SHADER, vertex);
  const fs = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return markReady(canvas);

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { markReady(canvas); return console.error(gl.getProgramInfoLog(program)); }
  gl.useProgram(program);

  // Fullscreen quad
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const loc = (n) => gl.getUniformLocation(program, n);
  const uResolution = loc("u_resolution");
  const uTime = loc("u_time");
  const uPixelRatio = loc("u_pixelRatio");

  // Palette is static: upload once.
  const colors = (canvas.dataset.colors?.match(/rgb\([^)]+\)/g) || DEFAULT_COLORS).slice(0, 8);
  gl.uniform3fv(loc("u_colors[0]"), new Float32Array(colors.flatMap((c) => c.match(/\d+/g).slice(0, 3).map((n) => n / 255))));
  gl.uniform1i(loc("u_colors_length"), colors.length);

  // Return visit: continue from the moment the saved still shows, so the hand-over is seamless.
  const box = canvas.parentElement;
  const resumeAt = Number(box?.dataset.still) || 0;
  const start = performance.now() - resumeAt * 1000;
  let still = box?.querySelector(".hg-still") || null;
  let raf = 0;
  let visible = true;
  let saveNext = false;
  const draw = (now) => {
    const t = (now - start) / 1000;
    gl.uniform1f(uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (saveNext) { saveNext = false; saveStill(canvas, t); } // must read the frame in the same task it was drawn
    markReady(canvas);
    if (still) { const s = still; still = null; requestAnimationFrame(() => s.remove()); } // live now: drop the still
  };
  // Once per visit, a few seconds in and while the browser is idle, keep a small still for next time.
  if (canvas.id === "liquid-gradient-canvas" && !reducedMotion.matches) {
    setTimeout(() => (window.requestIdleCallback || setTimeout)(() => (saveNext = true), { timeout: 3000 }), 5000);
  }

  function resize() {
    // Rendered at 1× CSS resolution: the gradient is soft and the shader's dither is sized per CSS
    // pixel (u_pixelRatio), so retina screens look the same while drawing 4× fewer pixels per frame.
    const dpr = 1;
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uResolution, w, h);
    gl.uniform1f(uPixelRatio, dpr);
    if (!raf) draw(performance.now()); // resizing clears the canvas; repaint when paused
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const due = frameGate(30); // phones: 30 fps — a slow liquid gradient doesn't need 60–120
  const loop = (now) => {
    if (due(now)) draw(now);
    raf = visible && !reducedMotion.matches ? requestAnimationFrame(loop) : 0;
  };
  const play = () => { if (!raf) raf = requestAnimationFrame(loop); };

  watchVisibility(canvas, (v) => { visible = v; if (v) play(); }, "0px");
  reducedMotion.addEventListener("change", play);
  play();
}

/** Small JPEG of the current frame + its shader time, for Hero.astro to paint on the next visit. */
function saveStill(canvas, t) {
  try {
    const w = Math.min(480, canvas.width), h = Math.max(1, Math.round((w * canvas.height) / canvas.width));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(canvas, 0, 0, w, h);
    localStorage.setItem("uniflow:hero-gradient", JSON.stringify({ v: 1, t: Math.round(t * 1000) / 1000, img: c.toDataURL("image/jpeg", 0.8) }));
  } catch {} // private mode / storage full: simply no still next time
}

document.querySelectorAll("#liquid-gradient-canvas, [data-liquid-gradient]").forEach(initHeroGradient);
