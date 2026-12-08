// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

/**
 * FlowScale style guide: available at /style-guide during `astro dev` only.
 * Set STYLE_GUIDE=true to include it in a production build on purpose.
 */
const flowscaleStyleGuide = () => ({
  name: 'flowscale-style-guide',
  hooks: {
    /** @param {{ command: string, injectRoute: (route: { pattern: string, entrypoint: string }) => void }} options */
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command !== 'dev' && process.env.STYLE_GUIDE !== 'true') return;
      injectRoute({ pattern: '/style-guide', entrypoint: './src/style-guide/StyleGuide.astro' });
      injectRoute({ pattern: '/style-guide/preview', entrypoint: './src/style-guide/Preview.astro' });
    },
  },
});

/**
 * `import src from "./x.frag"` (also .vert / .glsl) → the shader as a string, with comments and
 * extra whitespace stripped so the bundle doesn't ship formatting. `#` directives keep their own line.
 */
const glslMinify = () => ({
  name: 'glsl-minify',
  enforce: /** @type {const} */ ('pre'),
  /** @param {string} code @param {string} id */
  transform(code, id) {
    if (!/\.(frag|vert|glsl)$/.test(id)) return;
    const out = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .reduce((acc, l) => acc + (l.startsWith('#') ? `\n${l}\n` : `${l} `), '')
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?([{}()\[\];,=*/<>!&|?:]) ?/g, '$1')
      .replace(/\n+/g, '\n')
      .trim();
    return { code: `export default ${JSON.stringify(out)};`, map: null };
  },
});

/**
 * Large-screen scaling: every `px` length in a CSS declaration becomes `rem` (16px = 1rem), so it is
 * identical up to 1440px and, above it, grows with the root font size (see html in base.css) —
 * the whole layout scales in proportion on big screens. Media/container queries stay in px (they
 * only live in at-rule params, which this never touches); 0/1px hairlines stay crisp.
 * The Team section is skipped: its 1440px canvas already scales itself (--team-scale).
 */
const pxToRem = () => ({
  postcssPlugin: 'px-to-rem',
  /** @param {import('postcss').Declaration} decl */
  Declaration(decl) {
    if (!decl.value.includes('px')) return;
    const rule = /** @type {any} */ (decl.parent);
    if (rule?.selector && /\.team-section|\.tm-/.test(rule.selector)) return;
    decl.value = decl.value.replace(/(?<![\w.#-])(-?\d*\.?\d+)px\b/g, (m, n) => {
      const v = Math.abs(parseFloat(n));
      return v <= 1 ? m : `${+(parseFloat(n) / 16).toFixed(4)}rem`;
    });
  },
});

// https://astro.build/config
export default defineConfig({
  integrations: [flowscaleStyleGuide()],
  vite: {
    plugins: [glslMinify(), tailwindcss()],
    css: { postcss: { plugins: [pxToRem()] } },
    // The Sanity Studio in /studio is a separate app (own deps, ~500MB node_modules): never watch it
    server: { watch: { ignored: ['**/studio/**'] } },
  },
});
