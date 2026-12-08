// Pixel-mask dissolve (About → Stats), "box filling" — the same move as the CTA reveal
// (cta-dissolve.js): the About stage is cut into the 12px boxes of its line grid; as u_bottomProgress
// goes 0 → 1 the boxes are taken over by Stats blue from the bottom along an organic noise front:
// in each box, at its own random moment, a blue pixel appears and grows to fill it. cta-dissolve.js
// runs the same model on a 2D canvas — keep the two in step.
// Alpha 1 = the About stage (TV + grid), alpha 0 = see-through to <Stats /> underneath.
precision highp float;

in vec2 v_uv;
uniform sampler2D u_input;
uniform float u_bottomProgress;
uniform vec2 u_resolution; // CSS px
uniform float u_pixel_size; // grid box size, CSS px (12 — matches the stage grid)
out vec4 FragColor;
// toneMapping() + linearToOutputTexel() come from three's shader prefix (renderer: ACES filmic, sRGB output).

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// Smooth 2D value noise + a few octaves of it: an organic, uneven field instead of a regular pattern
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  return vnoise(p) * 0.55 + vnoise(p * 2.03 + 17.0) * 0.3 + vnoise(p * 4.11 + 41.0) * 0.15;
}

void main() {
  vec2 css = vec2(v_uv.x, 1.0 - v_uv.y) * u_resolution; // top-left origin, like the CSS grid
  vec2 cell = floor(css / u_pixel_size);
  float rows = u_resolution.y / u_pixel_size;
  float t = u_bottomProgress;

  // The pixels take over from the bottom like something alive: the front is a drifting noise field,
  // so it advances in uneven tongues and islands rather than a smooth line.
  float fromBottom = 1.0 - (cell.y + 0.5) / rows;
  float field = fromBottom
    + fbm(cell * 0.055 + vec2(0.0, t * 1.6)) * 0.45  // big, slowly shifting lobes
    + fbm(cell * 0.19 - vec2(t * 0.9, 0.0)) * 0.12;  // ragged detail along the edge
  float front = mix(-0.25, 1.75, t);
  float d = front - field; // > 0: taken over
  float density = smoothstep(-0.16, 0.1, d); // narrow, scattered edge band

  // Each box is taken at its own random moment (no Bayer lattice): a small blue pixel appears in it
  // and grows until it fills the box and merges with its neighbours. The thresholds are scaled so every
  // box is full by the end — none can stall half-grown and leave an outline.
  float g = clamp((density - hash(cell + 3.7) * 0.85) / 0.15, 0.0, 1.0);
  // A few stray pixels jump ahead of the front, like it is reaching for the next row
  if (g <= 0.0 && d > -0.3 && hash(cell + 91.3) < 0.025 * smoothstep(-0.3, -0.05, d)) g = 0.35;
  // Out in the white, a taken box shows a blue pixel growing 3 → 5 → 7px, then filling the box.
  // Deep in the blue (past the middle of the edge band) the last white boxes do the opposite: they
  // shrink away as white specks 7 → 5 → 3px. Either way the pixel always sits on its own colour's
  // side, so nothing reads as a hollow outline.
  vec2 q = abs(fract(css / u_pixel_size) - 0.5) * u_pixel_size;
  float m = max(q.x, q.y);
  float k = floor(g / 0.8 * 3.0); // 0, 1, 2 (3+ = full)
  bool blue;
  if (g >= 0.8) blue = true;
  else if (density < 0.5) blue = g > 0.0 && m <= (3.0 + 2.0 * k) * 0.5;
  else blue = g > 0.0 && m > (7.0 - 2.0 * k) * 0.5;

  // The TV arrives linear and un-tone-mapped (half-float target): finish it exactly like the on-screen
  // render (ACES + sRGB). Transparent texels are the stage, so paint its 12px line grid there (same as
  // .about-grid / .section-pixel) to keep the surface seamless.
  vec4 src = texture(u_input, v_uv);
  vec3 tv = linearToOutputTexel(vec4(toneMapping(src.rgb), 1.0)).rgb;
  float line = step(mod(css.x, 12.0), 1.0) + step(mod(css.y, 12.0), 1.0);
  vec3 stage = mix(vec3(1.0), vec3(0.959, 0.964, 0.972), min(line, 1.0)); // ripple-grid.js line (#8494aa22, 0.64px)
  FragColor = vec4(mix(stage, tv, src.a), blue ? 0.0 : 1.0);
}
