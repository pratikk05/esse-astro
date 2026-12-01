// Shared helpers for every dot / pixel particle effect:
//   pixel-background.js (Process, Stats, CTA), faq-accordion.js (+/− icon), testimonial.js (logo dots).
// Colour comes from the nearest `data-ink` attribute, so markup decides the colour, not the JS.

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/** Colour for a particle effect: closest [data-ink] on the element or its ancestors, else `fallback`. */
export const inkOf = (el, fallback = "#000") => el.closest("[data-ink]")?.dataset.ink || fallback;

/** 4×4 ordered-dither (Bayer) matrix, values 0–15. */
export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Calls `onChange(isVisible)` as `el` enters/leaves the viewport (with a small pre-load margin). */
export function watchVisibility(el, onChange, rootMargin = "100px") {
  new IntersectionObserver(([entry]) => onChange(entry.isIntersecting), { rootMargin }).observe(el);
}

/** Run `fn` once the preloader / page-open reveal is over (immediately if there is none), so heavy work
 *  such as importing Three.js or compiling shaders never lands on a frame of the intro animation. */
export function afterIntro(fn) {
  const html = document.documentElement;
  const busy = () => html.classList.contains("is-loading") || html.classList.contains("is-revealing");
  if (!busy()) return void fn();
  const mo = new MutationObserver(() => { if (!busy()) { mo.disconnect(); fn(); } });
  mo.observe(html, { attributes: true, attributeFilter: ["class"] });
}

/** Touch devices (phones, tablets): heavy WebGL runs leaner there (lower resolution, 30 fps). */
export const coarsePointer = matchMedia("(pointer: coarse)");

/**
 * Frame limiter for rAF loops: `const due = frameGate(30); … if (!due(now)) return;`.
 * On touch devices it lets through ~`fps` frames a second (a 120 Hz phone would otherwise draw 4×
 * as often — that is what heats it up); elsewhere every frame passes.
 */
export function frameGate(fps = 30) {
  const step = 1000 / fps - 2; // tolerance so a 60 Hz display reliably draws every other frame
  let last = -Infinity;
  return (now) => {
    if (!coarsePointer.matches) return true;
    if (now - last < step) return false;
    last = now;
    return true;
  };
}

/** Low-end machine (≤ 4 CPU threads or ≤ 4 GB memory, where the browser reports it): canvases run leaner. */
export const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;

/** Device pixel ratio capped for canvases: full (≤ 2) on desktop, ≤ 1.5 on touch devices and low-end machines. */
export const cappedDpr = (max = 2) => Math.min(devicePixelRatio || 1, coarsePointer.matches || lowEnd ? Math.min(max, 1.5) : max);
