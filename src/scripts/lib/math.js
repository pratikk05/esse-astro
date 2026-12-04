// Small maths helpers shared by the animation modules (one copy instead of one per file).

/** Clamps to 0–1. */
export const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Linear interpolation from a to b. */
export const lerp = (a, b, t) => a + (b - a) * t;

/** Cubic ease-out on a clamped 0–1 progress. */
export const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);

/** Cubic ease-in-out on a clamped 0–1 progress. */
export const easeInOutCubic = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
