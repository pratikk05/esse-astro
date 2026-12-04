// Pixel confetti: a one-off burst of small square "pixels" in the brand colours, from a point on screen.
// One temporary full-screen canvas that removes itself (~2.5 s). Skipped for reduced motion.
import { reducedMotion } from "./particles.js";

const COLORS = ["#ffffff", "#1bdbce", "#2929fd", "#b8bdff", "#69c2c7"];

export function pixelConfetti(originX = innerWidth / 2, originY = innerHeight / 2, count = 150) {
  if (reducedMotion.matches) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "100" });
  document.body.append(canvas);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const bits = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1; // mostly upwards, fanned out
    const v = 7 + Math.random() * 9;
    return {
      x: originX, y: originY,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      s: [3, 4, 5, 6, 8][(Math.random() * 5) | 0],
      c: COLORS[(Math.random() * COLORS.length) | 0],
      spin: Math.random() * Math.PI * 2, spinV: 0.1 + Math.random() * 0.25,
      life: 1,
    };
  });

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(2, (now - last) / 16.7);
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const b of bits) {
      b.vy += 0.32 * dt; // gravity
      b.vx *= 0.985 ** dt; // air drag
      b.vy *= 0.985 ** dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.spin += b.spinV * dt;
      b.life -= 0.0075 * dt;
      if (b.life <= 0 || b.y > innerHeight + 20) continue;
      alive++;
      // a square that "flips" as it falls (width follows the spin), snapped to whole pixels
      const w = Math.max(1, Math.round(b.s * Math.abs(Math.cos(b.spin))));
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.fillStyle = b.c;
      ctx.fillRect(Math.round(b.x - w / 2), Math.round(b.y - b.s / 2), w, b.s);
    }
    if (alive) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
