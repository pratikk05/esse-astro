import { clamp01 as clamp } from "../lib/math.js";
// CTA reveal — the same pixel takeover as About → Stats (about-dissolve.frag; keep the two in step):
// the CTA is pinned in place under a white veil (the FAQ's colour) that the blue takes over from the
// bottom up along an organic noise front — in each 12px box, at its own random moment, a blue pixel
// appears and grows until it fills the box. The scene is tucked under the FAQ's bottom half
// (Cta.astro), so the reveal starts as the FAQ passes the middle of the screen and finishes as it
// leaves. Reduced motion: no veil (CSS).
const CELL = 12;
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
};
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.03 + 17, y * 2.03 + 17) * 0.3 + vnoise(x * 4.11 + 41, y * 4.11 + 41) * 0.15;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const NOISE_MAX = 0.45 + 0.12; // most the noise can push a box back from the front

function init(scene) {
  const stage = scene.querySelector(".cta-stage");
  const canvas = scene.querySelector("[data-cta-veil]");
  if (!stage || !canvas) return;
  const ctx = canvas.getContext("2d");
  const color = getComputedStyle(document.documentElement).getPropertyValue("--color-background").trim() || "#fff";
  const action = stage.querySelector(".cta-action");
  let w = 0, h = 0, dpr = 1, top = 0, travel = 1, last = -1, active = false, actionTop = 0.4;

  const measure = () => {
    dpr = Math.min(devicePixelRatio, 2);
    w = stage.clientWidth;
    h = stage.clientHeight;
    // only re-allocate the canvas when its size really changed (resize/ResizeObserver fire often)
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
    top = scene.getBoundingClientRect().top + scrollY;
    travel = Math.max(1, scene.offsetHeight - h);
    // where the button sits in the stage (0 top → 1 bottom): it is live once the veil has cleared it
    if (action) {
      const a = action.getBoundingClientRect(), st = stage.getBoundingClientRect();
      actionTop = (a.top - st.top) / Math.max(1, st.height);
    }
    last = -1;
    draw();
  };

  function draw() {
    if (!active) return;
    const p = clamp((scrollY - top) / travel);
    if (Math.abs(p - last) < 0.002) return;
    last = p;
    canvas.style.visibility = p >= 1 ? "hidden" : "";
    const front = -0.25 + 2 * p; // same travel as the About shader (mix(-0.25, 1.75, t))
    // The button is disabled only while the solid veil still covers it; once the front is about to
    // reach it (a few loose pixels may still drift over it) hover + click work.
    stage.classList.toggle("is-veiled", p < 1 && front < 1.14 - actionTop);
    if (p >= 1) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    for (let r = rows - 1; r >= 0; r--) {
      const fromBottom = 1 - (r + 0.5) / rows;
      if (fromBottom > front + 0.3) break; // above this row nothing has been reached yet
      const solid = fromBottom + NOISE_MAX < front - 0.1; // the whole row is taken
      if (solid) { ctx.clearRect(0, r * CELL, w, CELL); continue; }
      for (let c = 0; c < cols; c++) {
        const field = fromBottom + fbm(c * 0.055, r * 0.055 + p * 1.6) * 0.45 + fbm(c * 0.19 - p * 0.9, r * 0.19) * 0.12;
        const d = front - field;
        const density = smoothstep(-0.16, 0.1, d);
        let g = clamp((density - hash(c + 3.7, r + 3.7) * 0.85) / 0.15);
        if (g <= 0 && d > -0.3 && hash(c + 91.3, r + 91.3) < 0.025 * smoothstep(-0.3, -0.05, d)) g = 0.35;
        if (g <= 0) continue;
        const x = c * CELL, y = r * CELL;
        if (g >= 0.8) { ctx.clearRect(x, y, CELL, CELL); continue; } // fully taken
        const k = Math.floor((g / 0.8) * 3); // 0, 1, 2
        if (density < 0.5) {
          // out in the white: a blue pixel grows 3 → 5 → 7px (a hole in the veil)
          const size = 3 + 2 * k, off = Math.floor((CELL - size) / 2);
          ctx.clearRect(x + off, y + off, size, size);
        } else {
          // deep in the blue: the last white boxes shrink away 7 → 5 → 3px
          const size = 7 - 2 * k, off = Math.floor((CELL - size) / 2);
          ctx.clearRect(x, y, CELL, CELL);
          ctx.fillRect(x + off, y + off, size, size);
        }
      }
    }
  }

  new IntersectionObserver(([e]) => {
    active = e.isIntersecting;
    last = -1;
    draw();
  }, { rootMargin: "100px" }).observe(scene);
  addEventListener("scroll", draw, { passive: true });
  addEventListener("resize", measure);
  new ResizeObserver(measure).observe(document.body);
  measure();
}

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll("[data-cta-scene]").forEach(init);
}
