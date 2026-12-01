// Studio-lit 3D models, one per service (data.js picks which, and in what order), each rendered live into its own render target.
// The services shader wipes between those targets tile by tile as the list scrolls.
// Design language: glossy black glass with glowing blue accents, gloss white, translucent blue glass and
// polished chrome under high-contrast studio light (+ a touch of brand teal), with the site's pixel motifs.
// Every model tells what the service actually does, on a loop:
//   website   — a browser window that builds itself block by block; a pixel cursor clicks its CTA
//   design    — (Web Development) one responsive site building on a browser and a phone at once, HTML / CSS / JS logos floating
//   immersive — a voxel planet with ripples running over it and an orbiting blue moon
//   search    — a search bar typing a query while your result climbs from #3 to #1 (AI sparkle)
//   support   — a performance dial whose ticks fill to 96 around a pixel lightning bolt (retainers)
//   migration — content blocks hop from an old grey window into a new one; the ranking arrow stays up
//   ecommerce — a frosted-glass cart: products drop in and show through the glass (ecommerce-cart.js)
//   webapp    — a dashboard: sidebar selection moves, stat tiles tick, a bar chart keeps re-sorting live

import { buildCart } from "./ecommerce-cart.js";

const BLUE = 0x2929fd;
const TEAL = 0x1bdbce;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const window01 = (p, a, b) => clamp01((p - a) / (b - a)); // 0 → 1 across [a, b]

// options.lite: touch devices — see-through glass instead of refraction, lighter multisampling.
export function createServiceModels(THREE, renderer, order, { lite = false } = {}) {

  // ---- high-contrast studio: a darker room with bright softboxes and strips, so chrome and black glass
  // get crisp highlights instead of reflecting flat grey ----
  const envMap = (() => {
    const pmrem = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.21, 0.24), side: THREE.BackSide })));
    const box = (w, h, pos, rot, k, tint = [1, 1, 1]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k * tint[0], k * tint[1], k * tint[2]), side: THREE.DoubleSide }));
      m.position.set(...pos); m.rotation.set(...rot); sc.add(m);
    };
    box(5, 3, [0, 2.9, 0.5], [Math.PI / 2, 0, 0], 7);                          // overhead softbox
    box(0.7, 4.5, [-4.9, 0.8, 1.2], [0, Math.PI / 2, 0], 9);                   // key strip, left
    box(0.5, 4.5, [4.9, 0.8, -0.6], [0, -Math.PI / 2, 0], 6);                  // rim strip, right
    box(6, 3.2, [0.8, 0.6, 4.9], [0, Math.PI, 0], 2.4);                         // front fill
    box(10, 2.5, [0, -2.9, 0], [-Math.PI / 2, 0, 0], 1.6, [0.85, 0.9, 1.15]);  // cool floor bounce
    box(2.2, 0.35, [-1.5, 1.6, -4.9], [0, 0, 0], 5);                            // back accent
    const tex = pmrem.fromScene(sc, 0.02).texture; pmrem.dispose();
    sc.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    return tex;
  })();

  const mat = {
    ceramic: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xf5f7fb, roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.1, ...o }),
    paper: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xdcdfe0, roughness: 0.45, clearcoat: 0.3, ...o }),
    satin: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0x0d0e12, roughness: 0.16, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, ...o }), // glossy black glass
    graphite: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0x23252c, roughness: 0.3, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.12, ...o }),
    blue: (o = {}) => new THREE.MeshPhysicalMaterial({ color: BLUE, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, ...o }),
    teal: (o = {}) => new THREE.MeshPhysicalMaterial({ color: TEAL, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, ...o }),
    // translucent blue glass, polished chrome, and self-lit "glow" for screens, LEDs and highlights
    blueGlass: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0x4a6bff, transmission: 0.78, roughness: 0.1, thickness: 0.6, ior: 1.45, attenuationColor: new THREE.Color(0x1f3bff), attenuationDistance: 0.8, clearcoat: 1, clearcoatRoughness: 0.05, ...o }),
    chrome: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xf0f3f7, metalness: 0.9, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, ...o }),
    glow: (color = 0x5f7cff) => new THREE.MeshBasicMaterial({ color, toneMapped: false }),
  };
  // Rounded-rectangle slab (UI block). `anchorLeft` puts the origin on its left edge (for "typing" growth).
  const roundedSlab = (w, h, d, r, anchorLeft = false) => {
    r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const bevel = Math.min(r, d) * 0.5;
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.35, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 });
    g.translate(anchorLeft ? w / 2 : 0, 0, -d / 2);
    return g;
  };
  // Pixel figure from a string pattern ("#" = cube), centred, cube size `s`
  const pixels = (rows, s, material, depth = s) => {
    const g = new THREE.Group(), box = new THREE.BoxGeometry(s * 0.92, s * 0.92, depth);
    const h = rows.length, w = Math.max(...rows.map((r) => r.length));
    rows.forEach((row, j) => [...row].forEach((c, i) => {
      if (c !== "#") return;
      const m = new THREE.Mesh(box, material);
      m.position.set((i - (w - 1) / 2) * s, ((h - 1) / 2 - j) * s, 0);
      g.add(m);
    }));
    return g;
  };
  // 4-point "AI" sparkle
  const sparkleGeometry = (r, depth) => {
    const s = new THREE.Shape(), inner = r * 0.28;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 2, rad = i % 2 ? inner : r;
      (i ? s.lineTo : s.moveTo).call(s, Math.cos(a) * rad, Math.sin(a) * rad);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.3, bevelSegments: 3 });
    g.translate(0, 0, -depth / 2);
    return g;
  };

  // ---- one scene per service; `tick(t)` animates it ----
  const builders = {
    // A browser window that builds itself: chrome first, then nav, hero, copy, CTA and cards drop in;
    // a pixel cursor glides over and clicks the CTA; the page lifts away and rebuilds.
    website() {
      const g = new THREE.Group();
      const win = new THREE.Mesh(roundedSlab(2.4, 1.72, 0.08, 0.12), mat.satin());
      g.add(win);
      const Z = 0.075; // front face of the window
      const put = (geo, m, x, y, z = Z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
      // window chrome (always there)
      const bar = put(roundedSlab(2.4, 0.2, 0.02, 0.1), mat.graphite(), 0, 0.76, Z - 0.02);
      bar.scale.y = 1;
      [-1.04, -0.93, -0.82].forEach((x, i) => { const d = put(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 24), mat.glow(i === 2 ? 0x45f3e2 : 0x5f7cff), x, 0.76, Z + 0.01); d.rotation.x = Math.PI / 2; });
      put(roundedSlab(1.1, 0.09, 0.02, 0.045), mat.satin(), 0.15, 0.76, Z + 0.005);
      // page blocks, in build order: [geometry, material, x, y]
      const spec = [
        [roundedSlab(0.14, 0.14, 0.04, 0.03), mat.glow(), -0.98, 0.5],                 // logo
        [roundedSlab(0.2, 0.06, 0.03, 0.03), mat.ceramic(), 0.42, 0.5],                   // nav
        [roundedSlab(0.2, 0.06, 0.03, 0.03), mat.ceramic(), 0.68, 0.5],
        [roundedSlab(0.2, 0.06, 0.03, 0.03), mat.ceramic(), 0.94, 0.5],
        [roundedSlab(2.14, 0.66, 0.05, 0.07), mat.blueGlass(), 0, 0.03],                // hero
        [roundedSlab(0.92, 0.08, 0.03, 0.04), mat.ceramic(), -0.5, 0.2, Z + 0.06],       // headline
        [roundedSlab(0.62, 0.08, 0.03, 0.04), mat.ceramic(), -0.65, 0.06, Z + 0.06],
        [roundedSlab(0.38, 0.13, 0.04, 0.065), mat.glow(0x45f3e2), -0.77, -0.15, Z + 0.07], // CTA
        [roundedSlab(0.66, 0.38, 0.05, 0.06), mat.ceramic(), -0.73, -0.57],             // cards
        [roundedSlab(0.66, 0.38, 0.05, 0.06), mat.ceramic(), 0, -0.57],
        [roundedSlab(0.66, 0.38, 0.05, 0.06), mat.ceramic(), 0.73, -0.57],
      ];
      const blocks = spec.map(([geo, m, x, y, z = Z + 0.02]) => ({ mesh: put(geo, m, x, y, z), z }));
      const cta = blocks[7].mesh;
      // pixel cursor
      const cursor = pixels(["#....", "##...", "###..", "####.", "#####", "###..", "#.##.", "...##"], 0.045, mat.ceramic(), 0.04);
      cursor.children.forEach((c) => (c.position.x += 0.09, c.position.y -= 0.16)); // tip at origin
      g.add(cursor);
      g.rotation.set(-0.36, 0.5, 0.06);
      const PERIOD = 7;
      return {
        object: g,
        tick: (t) => {
          const p = (t % PERIOD) / PERIOD;
          const out = easeInOut(window01(p, 0.88, 0.98)); // the page lifts away at the end
          blocks.forEach((b, i) => {
            const k = easeOut(window01(p, 0.04 + i * 0.035, 0.16 + i * 0.035)) * (1 - out);
            b.mesh.position.z = b.z + (1 - k) * 0.9;
            b.mesh.scale.setScalar(Math.max(1e-3, k));
          });
          // cursor glides in, clicks the CTA, leaves
          const go = easeInOut(window01(p, 0.5, 0.64)), leave = easeInOut(window01(p, 0.8, 0.9));
          cursor.position.set(1.35 + (-0.66 - 1.35) * go + leave * 1.6, -0.75 + (-0.2 + 0.75) * go - leave * 0.4, 0.42);
          cursor.visible = p > 0.48 && p < 0.92;
          const click = Math.sin(clamp01(window01(p, 0.66, 0.72)) * Math.PI);
          cursor.scale.setScalar(1 - click * 0.18);
          cta.scale.setScalar(Math.max(1e-3, cta.scale.x * (1 - click * 0.12)));
          cta.material.color.setHex(click > 0.05 ? 0x5f7cff : 0x45f3e2); // glows teal, flashes blue on click
          g.rotation.y = 0.5 + Math.sin(t * 0.45) * 0.16;
          g.position.y = Math.sin(t * 0.9) * 0.03;
        },
      };
    },

    // Web development: ONE responsive site built on two screens — the browser shows its desktop layout,
    // the phone in front its mobile layout, and every element lands on both at the same moment. HTML, CSS
    // and JS logos float around the build. Then it clears and rebuilds.
    design() {
      const g = new THREE.Group();
      const put = (parent, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
      // browser window (same family as the website / web app windows)
      put(g, roundedSlab(2.4, 1.72, 0.08, 0.12), mat.satin(), 0, 0, 0);
      put(g, roundedSlab(2.4, 0.2, 0.02, 0.1), mat.graphite(), 0, 0.76, 0.055);
      [-1.04, -0.93, -0.82].forEach((x, i) => { put(g, new THREE.CylinderGeometry(0.032, 0.032, 0.03, 24), mat.glow(i === 2 ? 0x45f3e2 : 0x5f7cff), x, 0.76, 0.085).rotation.x = Math.PI / 2; });
      put(g, roundedSlab(1.1, 0.09, 0.02, 0.045), mat.graphite({ color: 0x353845 }), 0.15, 0.76, 0.075); // address bar
      // phone in front of the browser's right side
      const phone = new THREE.Group();
      put(phone, roundedSlab(0.66, 1.3, 0.07, 0.1), mat.ceramic(), 0, 0, 0);
      put(phone, roundedSlab(0.58, 1.2, 0.02, 0.07), mat.satin(), 0, 0, 0.045);
      put(phone, roundedSlab(0.14, 0.03, 0.01, 0.015), mat.graphite(), 0, 0.55, 0.06); // speaker slot
      phone.position.set(0.98, -0.16, 0.42);
      phone.rotation.y = -0.18;
      g.add(phone);
      // The page: each element in its desktop and mobile layout (same material = same element), in build order.
      const glowBlue = mat.glow(), glowTeal = mat.glow(0x45f3e2), text = mat.ceramic(), dim = mat.paper({ color: 0x5b606c, clearcoat: 0 }), hero = mat.blueGlass();
      const Z = 0.075, PZ = 0.075;
      const PAGE = [
        // [desktop geo, x, y]                              [mobile geo, x, y]                         material
        [[roundedSlab(0.14, 0.14, 0.03, 0.035), -0.98, 0.5], [roundedSlab(0.1, 0.1, 0.02, 0.025), -0.17, 0.44], glowBlue],   // logo
        [[roundedSlab(0.62, 0.06, 0.02, 0.03), 0.72, 0.5], [roundedSlab(0.08, 0.03, 0.01, 0.015), 0.19, 0.44], dim],          // nav → menu
        [[roundedSlab(0.92, 0.6, 0.05, 0.07), 0.52, 0.06], [roundedSlab(0.48, 0.34, 0.03, 0.05), 0, 0.17], hero],             // hero image
        [[roundedSlab(0.82, 0.1, 0.03, 0.05), -0.55, 0.26], [roundedSlab(0.36, 0.05, 0.02, 0.025), -0.06, -0.06], text],      // headline
        [[roundedSlab(0.6, 0.06, 0.02, 0.03), -0.66, 0.1], [roundedSlab(0.26, 0.035, 0.015, 0.017), -0.11, -0.14], dim],      // copy
        [[roundedSlab(0.34, 0.13, 0.04, 0.065), -0.79, -0.1], [roundedSlab(0.2, 0.08, 0.025, 0.04), -0.14, -0.25], glowTeal], // CTA
        [[roundedSlab(1.06, 0.36, 0.05, 0.06), -0.55, -0.55], [roundedSlab(0.22, 0.2, 0.025, 0.035), -0.13, -0.44], text],   // card 1
        [[roundedSlab(1.06, 0.36, 0.05, 0.06), 0.55, -0.55], [roundedSlab(0.22, 0.2, 0.025, 0.035), 0.13, -0.44], text],     // card 2
      ];
      const pieces = PAGE.map(([[dg, dx, dy], [mg, mx, my], m]) => [put(g, dg, m, dx, dy, Z), put(phone, mg, m, mx, my, PZ)]);
      // ---- floating HTML / CSS / JS logos ----
      const label = (txt, color, w, h, font, align = "center", pad = 0) => {
        const c = document.createElement("canvas"); c.width = 256; c.height = Math.round((256 * h) / w);
        const x = c.getContext("2d");
        x.fillStyle = color; x.font = font; x.textAlign = align; x.textBaseline = "middle";
        x.fillText(txt, align === "right" ? c.width - pad : c.width / 2, c.height / 2 + (align === "right" ? c.height * 0.22 : c.height * 0.04));
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      };
      // Shield face: the word small on top, the version number big below (like the real HTML5 / CSS3 marks)
      const shieldFace = (word, glyph) => {
        const c = document.createElement("canvas"); c.width = 256; c.height = 300;
        const x = c.getContext("2d");
        x.fillStyle = "#ffffff"; x.textAlign = "center"; x.textBaseline = "middle";
        x.font = "800 56px Arial, Helvetica, sans-serif"; x.fillText(word, 128, 52);
        x.font = "900 170px Arial, Helvetica, sans-serif"; x.fillText(glyph, 128, 182);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.92), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      };
      const shield = (color, word, glyph) => {
        const s = new THREE.Shape();
        s.moveTo(-0.5, 0.6); s.lineTo(0.5, 0.6); s.lineTo(0.42, -0.4); s.lineTo(0, -0.6); s.lineTo(-0.42, -0.4); s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4 });
        geo.translate(0, 0, -0.06);
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.35 })));
        const face = shieldFace(word, glyph); face.position.set(0, 0.02, 0.11); grp.add(face);
        return grp;
      };
      const jsTile = () => {
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(roundedSlab(1, 1, 0.14, 0.12), new THREE.MeshPhysicalMaterial({ color: 0xf0d31a, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.6 })));
        const t = label("JS", "#1a1a1a", 0.9, 0.9, "900 120px Arial, Helvetica, sans-serif", "right", 18); t.position.z = 0.14; grp.add(t);
        return grp;
      };
      const logos = [
        { o: shield(0xc4340e, "HTML", "5"), at: [-1.2, 1.02, 0.45], s: 0.38, ph: 0 },  // HTML
        { o: shield(0x0f55a8, "CSS", "3"), at: [0.42, 1.12, 0.5], s: 0.34, ph: 2.1 },   // CSS
        { o: jsTile(), at: [-1.58, -0.3, 0.55], s: 0.34, ph: 4.2 },                     // JS
      ];
      logos.forEach((l) => { l.o.scale.setScalar(l.s); l.o.position.set(...l.at); g.add(l.o); });
      g.rotation.set(-0.34, 0.5, 0.05); g.position.x = -0.08;
      const PERIOD = 7, BUILD_END = 0.66;
      return {
        object: g,
        tick: (t) => {
          const p = (t % PERIOD) / PERIOD;
          const clear = easeInOut(window01(p, 0.9, 0.98)); // everything clears together, then rebuilds
          const per = BUILD_END / PAGE.length;
          pieces.forEach(([desk, mob], i) => {
            const k = easeOut(window01(p, 0.05 + i * per, 0.05 + (i + 0.9) * per)) * (1 - clear);
            for (const [o, z] of [[desk, Z], [mob, PZ]]) {
              o.scale.setScalar(Math.max(1e-3, k));
              o.position.z = z + (1 - k) * 0.4; // drops in from in front
            }
          });
          logos.forEach((l, i) => {
            l.o.position.y = l.at[1] + Math.sin(t * 1.1 + l.ph) * 0.05;
            l.o.rotation.set(Math.sin(t * 0.7 + l.ph) * 0.12, -0.35 + Math.sin(t * 0.8 + l.ph) * 0.35, Math.sin(t * 0.5 + i) * 0.06);
          });
          phone.rotation.y = -0.18 + Math.sin(t * 0.6) * 0.08;
          phone.position.y = -0.16 + Math.sin(t * 1.1 + 1) * 0.025;
          g.rotation.y = 0.5 + Math.sin(t * 0.4) * 0.14;
          g.position.y = Math.sin(t * 0.9) * 0.03;
        },
      };
    },

    // A voxel planet (the site's pixels, in 3D) with ripples running over its surface and a moon.
    immersive() {
      const g = new THREE.Group();
      const R = 8, S = 0.124, dirs = [], cols = [];
      const white = new THREE.Color(0xf2f2f0), ink = new THREE.Color(0x232428), blue = new THREE.Color(BLUE), teal = new THREE.Color(TEAL);
      for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, y, z);
        if (Math.abs(d - R) > 0.5) continue;
        dirs.push(new THREE.Vector3(x, y, z));
        // "continents": a smooth pattern over the sphere
        const n = Math.sin(x * 0.7 + 1.3) * Math.cos(y * 0.6) + Math.sin(z * 0.8 - y * 0.3);
        cols.push(n > 1.15 ? blue : n > 0.7 ? ink : ((x * 7 + y * 13 + z * 5) % 41 + 41) % 41 === 0 ? teal : white);
      }
      const voxels = new THREE.InstancedMesh(new THREE.BoxGeometry(S * 0.9, S * 0.9, S * 0.9), new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 }), dirs.length);
      cols.forEach((c, i) => voxels.setColorAt(i, c));
      g.add(voxels);
      const orbit = new THREE.Group();
      orbit.add(new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.012, 10, 200), mat.chrome()));
      const moon = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat.blueGlass());
      const trail = [0, 1, 2].map((i) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.07 - i * 0.015, 0.07 - i * 0.015, 0.07 - i * 0.015), mat.glow(0x45f3e2)); orbit.add(c); return c; });
      orbit.add(moon);
      orbit.rotation.set(1.2, 0.3, -0.35);
      g.add(orbit);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), wave = new THREE.Vector3();
      return {
        object: g,
        tick: (t) => {
          // a ripple front travelling over the surface (like the grid ripple on the page)
          wave.set(Math.cos(t * 0.5), Math.sin(t * 0.7) * 0.6, Math.sin(t * 0.5)).normalize();
          for (let i = 0; i < dirs.length; i++) {
            const d = dirs[i], len = d.length();
            const along = (d.x * wave.x + d.y * wave.y + d.z * wave.z) / len; // -1..1
            const ph = along * 7 - t * 3.2;
            const lift = Math.max(0, Math.sin(ph)) * Math.max(0, along) * 0.11;
            pos.copy(d).multiplyScalar(S + (lift * S * 6) / len);
            m.compose(pos, q, one);
            voxels.setMatrixAt(i, m);
          }
          voxels.instanceMatrix.needsUpdate = true;
          voxels.rotation.set(0.35, t * 0.22, 0);
          const a = t * 0.9;
          moon.position.set(Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0); moon.rotation.set(t, t * 1.2, 0);
          trail.forEach((c, i) => { const b = a - 0.16 * (i + 1); c.position.set(Math.cos(b) * 1.55, Math.sin(b) * 1.55, 0); });
          g.position.y = Math.sin(t * 0.8) * 0.04;
        },
      };
    },

    // Search: a query types into the bar; your result (blue) climbs #3 → #2 → #1, an AI sparkle pops.
    search() {
      const g = new THREE.Group();
      const barBody = new THREE.Mesh(roundedSlab(2.3, 0.38, 0.08, 0.19), mat.ceramic()); barBody.position.y = 0.74; g.add(barBody);
      const lens = new THREE.Group();
      lens.add(new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.017, 12, 32), mat.satin()));
      const h = new THREE.Mesh(roundedSlab(0.03, 0.08, 0.03, 0.014), mat.satin()); h.position.set(0.07, -0.07, 0); h.rotation.z = Math.PI / 4; lens.add(h);
      lens.position.set(-0.94, 0.75, 0.07); g.add(lens);
      const query = new THREE.Mesh(roundedSlab(0.9, 0.07, 0.03, 0.035, true), mat.satin()); query.position.set(-0.78, 0.74, 0.07); g.add(query);
      const caret = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.02), mat.blue()); caret.position.set(-0.75, 0.74, 0.08); g.add(caret);
      const sparkle = new THREE.Mesh(sparkleGeometry(0.13, 0.04), mat.teal()); sparkle.position.set(0.95, 0.74, 0.1); g.add(sparkle);
      // results: [ours?]
      const card = (ours) => {
        const c = new THREE.Group();
        c.add(new THREE.Mesh(roundedSlab(2.1, 0.4, 0.06, 0.08), mat.ceramic()));
        const add = (geo, m, x, y) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0.05); c.add(o); };
        add(roundedSlab(0.14, 0.14, 0.03, 0.035), ours ? mat.blue() : mat.paper(), -0.86, 0.02);
        add(roundedSlab(ours ? 0.9 : 0.76, 0.07, 0.025, 0.035), ours ? mat.blue() : mat.satin(), -0.69 + (ours ? 0.45 : 0.38), 0.07);
        add(roundedSlab(1.2, 0.045, 0.02, 0.022), mat.paper(), -0.69 + 0.6, -0.07);
        if (ours) add(roundedSlab(0.05, 0.3, 0.03, 0.025), mat.blue(), -1.0, 0);
        g.add(c);
        return c;
      };
      const ours = card(true), others = [card(false), card(false)];
      const SLOTS = [0.18, -0.3, -0.78];
      g.rotation.set(-0.34, 0.46, 0.04);
      const PERIOD = 8;
      return {
        object: g,
        tick: (t) => {
          const p = (t % PERIOD) / PERIOD;
          const typed = easeOut(window01(p, 0.02, 0.22));
          query.scale.x = Math.max(1e-3, typed);
          caret.position.x = -0.76 + typed * 0.9;
          caret.visible = Math.floor(t * 2.4) % 2 === 0 || p < 0.24;
          // ours: slot 2 → 1 → 0, others shuffle down; reset quietly at the very end
          const up1 = easeInOut(window01(p, 0.3, 0.42)), up2 = easeInOut(window01(p, 0.5, 0.62));
          const reset = easeInOut(window01(p, 0.93, 1));
          // slots: 0 = #1 … 2 = #3. Ours climbs over the others (lifted in z while it moves).
          const lerpSlot = (s) => { s = Math.min(2, Math.max(0, s)); const i = Math.min(1, Math.floor(s)), f = s - i; return SLOTS[i] + (SLOTS[i + 1] - SLOTS[i]) * f; };
          const hop = (k) => Math.sin(Math.PI * k);
          ours.position.set(0, lerpSlot(2 - up1 - up2 + reset * 2), 0.06 + (hop(up1) + hop(up2) + hop(reset)) * 0.28);
          others[0].position.y = lerpSlot(up2 - reset);     // #1 → #2 → back
          others[1].position.y = lerpSlot(1 + up1 - reset); // #2 → #3 → back
          const top = easeOut(window01(p, 0.62, 0.7)) * (1 - reset);
          sparkle.scale.setScalar(Math.max(1e-3, 0.4 + top * 0.8));
          sparkle.position.set(1.18, SLOTS[0] + 0.24, 0.2 + top * 0.1);
          sparkle.rotation.z = t * 1.4;
          g.rotation.y = 0.46 + Math.sin(t * 0.4) * 0.12;
          g.position.y = Math.sin(t * 0.9) * 0.03;
        },
      };
    },

    // Performance: a dial of 60 ticks filling to 96 around a pixel lightning bolt, then easing back.
    support() {
      const g = new THREE.Group();
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.12, 96), mat.satin()); dial.rotation.x = Math.PI / 2; g.add(dial);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.045, 16, 120), mat.chrome()); g.add(rim);
      const N = 60;
      const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.17, 0.05), new THREE.MeshBasicMaterial({ toneMapped: false }), N); // self-lit, like a screen
      g.add(ticks);
      const off = new THREE.Color(0x2a2d36), on = new THREE.Color(0x5f7cff), m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
      const bolt = pixels(["....##", "...##.", "..##..", ".#####", "...##.", "..##..", ".##...", "##...."], 0.085, mat.glow(0x45f3e2), 0.1);
      bolt.position.z = 0.1; g.add(bolt);
      g.rotation.set(-0.32, 0.5, 0.02);
      const PERIOD = 6;
      return {
        object: g,
        tick: (t) => {
          const p = (t % PERIOD) / PERIOD;
          const fill = 0.96 * easeOut(window01(p, 0.05, 0.55)) * (1 - easeInOut(window01(p, 0.86, 0.98)));
          for (let i = 0; i < N; i++) {
            const f = i / N, lit = f < fill, a = Math.PI / 2 - f * Math.PI * 2;
            pos.set(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.09 + (lit ? 0.03 : 0));
            q.setFromAxisAngle(z, a - Math.PI / 2);
            sc.set(1, lit ? 1.15 : 0.8, 1);
            m.compose(pos, q, sc);
            ticks.setMatrixAt(i, m);
            ticks.setColorAt(i, lit ? on : off);
          }
          ticks.instanceMatrix.needsUpdate = true;
          ticks.instanceColor.needsUpdate = true;
          const full = clamp01((fill - 0.9) / 0.06);
          bolt.scale.setScalar(1 + full * 0.08 + Math.sin(t * 6) * full * 0.02);
          g.rotation.y = 0.5 + Math.sin(t * 0.4) * 0.16;
          g.position.y = Math.sin(t * 0.9) * 0.035;
        },
      };
    },

    // Migration: an old grey site hands its content, block by block, to a new one; once everything has
    // arrived the ranking arrow on the new site pops — content, rankings and momentum kept.
    migration() {
      const g = new THREE.Group();
      const W = 1.3, H = 1.0, GAP = 0.95;
      const windowAt = (x, body, bar) => {
        const w = new THREE.Group();
        w.add(new THREE.Mesh(roundedSlab(W, H, 0.06, 0.08), body));
        const b = new THREE.Mesh(roundedSlab(W, 0.14, 0.02, 0.07), bar); b.position.set(0, H / 2 - 0.07, 0.04); w.add(b);
        [-0.54, -0.46, -0.38].forEach((dx) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 20), mat.satin()); d.rotation.x = Math.PI / 2; d.position.set(dx, H / 2 - 0.07, 0.06); w.add(d); });
        w.position.x = x; g.add(w);
        return w;
      };
      const oldWin = windowAt(-GAP, mat.paper({ color: 0xc4c8ca, clearcoat: 0 }), mat.paper({ color: 0xaeb3b6, clearcoat: 0 }));
      const newWin = windowAt(GAP, mat.satin(), mat.blue());
      oldWin.rotation.y = 0.12; newWin.rotation.y = -0.12;
      // content blocks: [w, h, x, y, material] relative to a window's centre
      const spec = [
        [1.06, 0.26, 0, 0.18, mat.blue()],
        [0.5, 0.22, -0.28, -0.14, mat.ceramic()],
        [0.5, 0.22, 0.28, -0.14, mat.ceramic()],
        [1.06, 0.07, 0, -0.35, mat.glow(0x45f3e2)],
      ];
      const Z = 0.07, from = new THREE.Vector3(), to = new THREE.Vector3();
      const blocks = spec.map(([w, h, x, y, m]) => {
        const mesh = new THREE.Mesh(roundedSlab(w, h, 0.04, Math.min(0.05, h / 2)), m); g.add(mesh);
        return { mesh, x, y };
      });
      // a ghost outline stays behind on the old site where each block used to be
      const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a4, transparent: true, opacity: 0.5, depthWrite: false });
      spec.forEach(([w, h, x, y]) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), ghostMat); o.position.set(x, y, 0.075); oldWin.add(o); });
      // chevrons between the two sites
      const chevrons = [0, 1, 2].map((i) => { const c = pixels(["#..", ".#.", "..#", ".#.", "#.."], 0.04, mat.glow(), 0.04); c.position.set(-0.12 + i * 0.12, 0, 0.1); g.add(c); return c; });
      // ranking arrow on the new site
      const rank = pixels(["..#..", ".###.", "#####", ".###.", ".###."], 0.05, mat.glow(0x45f3e2), 0.06);
      rank.position.set(GAP + 0.52, 0.66, 0.25); g.add(rank);
      g.rotation.set(-0.32, 0.42, 0.04); g.scale.setScalar(0.92);
      const PERIOD = 7;
      return {
        object: g,
        tick: (t) => {
          const p = (t % PERIOD) / PERIOD;
          const reset = easeInOut(window01(p, 0.9, 1));
          g.updateMatrixWorld(true);
          blocks.forEach((b, i) => {
            const k = easeInOut(window01(p, 0.08 + i * 0.11, 0.3 + i * 0.11));
            from.set(b.x, b.y, Z).applyMatrix4(oldWin.matrix);
            to.set(b.x, b.y, Z).applyMatrix4(newWin.matrix);
            const back = reset > 0 ? reset : 0;
            const kk = back > 0 ? 1 - back : k;
            b.mesh.position.lerpVectors(from, to, kk);
            const hop = back > 0 ? 0 : Math.sin(Math.PI * k);
            b.mesh.position.z += hop * 0.55; b.mesh.position.y += hop * 0.3;
            b.mesh.rotation.y = (kk < 0.5 ? oldWin.rotation.y : newWin.rotation.y) + hop * 0.5;
            b.mesh.scale.setScalar(back > 0 ? Math.max(1e-3, Math.abs(1 - 2 * back)) : 1);
          });
          chevrons.forEach((c, i) => { const s = 0.75 + 0.35 * Math.max(0, Math.sin(t * 4 - i * 0.9)); c.scale.setScalar(s); });
          const up = easeOut(window01(p, 0.62, 0.72)) * (1 - reset);
          rank.scale.setScalar(Math.max(1e-3, 0.3 + up * 0.8));
          rank.position.y = 0.6 + up * 0.12 + Math.sin(t * 3) * 0.02 * up;
          g.rotation.y = 0.42 + Math.sin(t * 0.4) * 0.12;
          g.position.y = Math.sin(t * 0.9) * 0.03;
        },
      };
    },

    // Ecommerce: frosted-glass cart (ecommerce-cart.js)
    ecommerce: () => buildCart(THREE),

    // Web app: a dashboard — the sidebar selection steps down, stat tiles tick, the bar chart re-sorts live.
    webapp() {
      const g = new THREE.Group();
      const put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
      put(roundedSlab(2.4, 1.72, 0.08, 0.12), mat.satin(), 0, 0, 0);
      put(roundedSlab(0.46, 1.52, 0.04, 0.06), mat.graphite(), -0.88, 0, 0.06);
      const NAV = [0.5, 0.3, 0.1, -0.1, -0.3];
      NAV.forEach((y) => put(roundedSlab(0.28, 0.06, 0.02, 0.03), mat.paper(), -0.88, y, 0.09));
      const active = put(roundedSlab(0.38, 0.14, 0.02, 0.05), mat.glow(), -0.88, NAV[0], 0.085);
      put(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), mat.teal(), -0.88, -0.6, 0.1).rotation.x = Math.PI / 2;
      // stat tiles
      const stats = [-0.28, 0.27, 0.82].map((x, i) => {
        put(roundedSlab(0.48, 0.3, 0.04, 0.05), mat.graphite(), x, 0.56, 0.06);
        put(roundedSlab(0.2, 0.04, 0.02, 0.02), mat.paper({ color: 0x8a909a }), x - 0.1, 0.63, 0.09);
        return put(roundedSlab(0.3, 0.08, 0.03, 0.04, true), i === 1 ? mat.glow() : mat.ceramic(), x - 0.19, 0.5, 0.09);
      });
      // chart panel + bars (anchored at their base)
      put(roundedSlab(1.58, 0.96, 0.04, 0.06), mat.graphite(), 0.27, -0.25, 0.06);
      const N = 9, base = -0.66;
      const barGeo = new THREE.BoxGeometry(0.1, 1, 0.08); barGeo.translate(0, 0.5, 0);
      const bars = Array.from({ length: N }, (_, i) => {
        const m = i % 3 === 1 ? mat.glow() : i % 3 === 2 ? mat.glow(0x45f3e2) : mat.ceramic();
        return put(barGeo, m, 0.27 - 0.64 + i * 0.16, base, 0.12);
      });
      // a toggle in the window chrome
      put(roundedSlab(0.26, 0.13, 0.03, 0.065), mat.paper(), 0.86, 0.78 - 0.04, 0.06);
      const knob = put(new THREE.SphereGeometry(0.05, 24, 16), mat.blue(), 0.8, 0.74, 0.1);
      g.rotation.set(-0.34, 0.5, 0.05);
      return {
        object: g,
        tick: (t) => {
          // sidebar selection steps through the nav every 1.2s with an eased glide
          const step = t / 1.2, k = Math.floor(step), f = easeInOut(clamp01((step - k) * 3));
          const y0 = NAV[k % NAV.length], y1 = NAV[(k + 1) % NAV.length];
          active.position.y = y0 + (y1 - y0) * f;
          stats.forEach((s, i) => { s.scale.x = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.1)); });
          bars.forEach((b, i) => {
            const h = 0.18 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 0.75)) * (0.55 + 0.45 * Math.sin(i * 1.7 + 1));
            b.scale.y = h;
          });
          const on = 0.5 + 0.5 * Math.sin(t * 1.1);
          knob.position.x = 0.8 + easeInOut(on) * 0.12;
          g.rotation.y = 0.5 + Math.sin(t * 0.4) * 0.15;
          g.position.y = Math.sin(t * 0.9) * 0.03;
        },
      };
    },
  };

  const keys = order || Object.keys(builders);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 7.6);
  // Scenes are built the first time they are needed (not all seven up front).
  const scenes = keys.map(() => null);
  const sceneAt = (i) => {
    if (scenes[i]) return scenes[i];
    const scene = new THREE.Scene();
    scene.environment = envMap;
    const key_ = new THREE.DirectionalLight(0xffffff, 2.2); key_.position.set(-2, 3, 4);
    scene.add(key_, new THREE.HemisphereLight(0xffffff, 0x8a8c90, 0.6));
    const model = builders[keys[i]]();
    scene.add(model.object);
    // Lite (touch devices): real glass refraction needs an extra full render pass per frame;
    // plain see-through glass looks nearly the same and costs nothing.
    if (lite) scene.traverse((o) => [].concat(o.material || []).forEach((m) => {
      if (!m.transmission) return;
      m.opacity = Math.min(m.opacity, 0.55 + 0.25 * (1 - m.transmission)); m.transmission = 0;
      m.transparent = true; m.depthWrite = false; m.needsUpdate = true;
    }));
    return (scenes[i] = { key: keys[i], scene, tick: model.tick });
  };
  // Only two render targets (the wipe never shows more than two services at once), reused for
  // whichever services are on screen — instead of one multisampled target per service.
  const pool = [], textureOf = new Map();
  let size = [2, 2];
  const targetAt = (k) => {
    if (pool[k]) return pool[k];
    const rt = new THREE.WebGLRenderTarget(size[0], size[1], { samples: lite ? 2 : 4, type: THREE.UnsignedByteType });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    return (pool[k] = rt);
  };
  const aim = (w, h) => {
    camera.aspect = w / h;
    // keep the model's on-screen size steady on tall/wide frames
    camera.position.z = 7.6 * Math.max(1, 1 / camera.aspect);
    camera.updateProjectionMatrix();
  };

  return {
    keys,
    /** The texture holding service i's latest render (after render([.., i, ..])). */
    textureOf: (i) => textureOf.get(i),
    setSize(w, h) {
      size = [w, h];
      pool.forEach((rt) => rt.setSize(w, h));
      aim(w, h);
    },
    /** Render the listed services (indices, at most two) at time t (seconds) into the target pool. */
    render(indices, t) {
      const prev = renderer.getRenderTarget();
      const prevClear = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      textureOf.clear();
      [...new Set(indices)].slice(0, 2).forEach((i, k) => {
        const { scene, tick } = sceneAt(i), rt = targetAt(k);
        tick(t);
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, camera);
        textureOf.set(i, rt.texture);
      });
      renderer.setRenderTarget(prev);
      renderer.setClearAlpha(prevClear);
    },
    /** Render service i straight to the renderer's canvas (no render target) — used on mobile. */
    draw(i, t) {
      const { scene, tick } = sceneAt(i);
      tick(t);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
    },
    dispose() {
      pool.forEach((rt) => rt.dispose());
      envMap.dispose();
      scenes.forEach((s) => s?.scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); }));
    },
  };
}
