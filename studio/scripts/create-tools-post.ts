// One-off: publish the Journal post "50 web design and development tools worth bookmarking in 2026".
// Run from studio/:  COVER=/path/to/cover.jpg sanity exec scripts/create-tools-post.ts --with-user-token
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2024-01-01'})
const cover = process.env.COVER
if (!cover) throw new Error('Set COVER')

const key = () => randomUUID().slice(0, 12)
type Span = {_type: 'span'; _key: string; text: string; marks: string[]}
type Def = {_key: string; _type: 'link'; href: string}
// paragraphs support [link text](https://…)
function block(text: string, style = 'normal') {
  const markDefs: Def[] = []
  const children: Span[] = []
  let last = 0
  for (const m of text.matchAll(/\[([^\]]+)\]\((https?:[^)]+)\)/g)) {
    if (m.index! > last) children.push({_type: 'span', _key: key(), text: text.slice(last, m.index), marks: []})
    const k = key()
    markDefs.push({_key: k, _type: 'link', href: m[2]})
    children.push({_type: 'span', _key: key(), text: m[1], marks: [k]})
    last = m.index! + m[0].length
  }
  if (last < text.length) children.push({_type: 'span', _key: key(), text: text.slice(last), marks: []})
  return {_type: 'block', _key: key(), style, markDefs, children}
}
const p = (t: string) => block(t)
const h2 = (t: string) => block(t, 'h2')
let n = 0
// one numbered tool as a bullet: "07  Name — what it's good for" (name bold + linked)
function tool(name: string, href: string, desc: string) {
  n++
  const k = key()
  return {
    _type: 'block', _key: key(), style: 'normal', listItem: 'bullet', level: 1,
    markDefs: [{_key: k, _type: 'link', href}],
    children: [
      {_type: 'span', _key: key(), text: `${String(n).padStart(2, '0')}  `, marks: []},
      {_type: 'span', _key: key(), text: name, marks: ['strong', k]},
      {_type: 'span', _key: key(), text: ` — ${desc}`, marks: []},
    ],
  }
}

const body = [
  p('Most “best tools” lists are the same twenty apps in a different order. This one is built from the tools that actually save time on real web projects: picking colours, finding icons, adding motion, shipping lighter images and checking how other sites are built.'),
  p('A lot of them first turned up in [Awwwards’ “Handy Tools and Apps for Designers” collection](https://www.awwwards.com/awwwards/collections/tools-apps-platforms-worth-trying/), a great list that has grown over many years. We went through it, dropped the tools that have shut down or gone stale, added a few modern replacements, and grouped the rest by job. Every tool below is still worth a bookmark in 2026.'),

  h2('Colour palette and gradient tools'),
  p('Colour is usually the fastest way to make a site feel like a brand. These help you find a palette, test it in context and check it is readable.'),
  tool('Coolors', 'https://coolors.co', 'generate palettes with the spacebar, lock the colours you like and export straight to CSS or Figma.'),
  tool('Adobe Color', 'https://color.adobe.com/create/color-wheel', 'a colour wheel with harmony rules, palette extraction from images and built-in contrast and colour-blindness checks.'),
  tool('Khroma', 'http://khroma.co', 'learns which colours you like, then generates combinations tuned to your taste.'),
  tool('Huemint', 'https://huemint.com', 'AI palettes previewed on real layouts like a website or logo, so you judge colours in context instead of as swatches.'),
  tool('Happy Hues', 'https://www.happyhues.co', 'ready-made palettes shown applied to a full page, with a clear role for every colour.'),
  tool('Color Hunt', 'https://colorhunt.co', 'a community-picked collection of four-colour palettes, easy to browse by mood.'),
  tool('Colorable', 'https://colorable.jxnblk.com', 'tweak text and background colours and see the contrast ratio update live against accessibility guidelines.'),
  tool('Grainients', 'https://www.weareheroes.digital/resources/grainients', 'grainy gradient backgrounds that feel richer than flat CSS gradients and avoid visible banding.'),

  h2('Icon and illustration libraries'),
  p('Consistent icons and illustrations make a site look considered. These libraries keep one style across hundreds of assets.'),
  tool('Streamline', 'https://www.streamlinehq.com', 'a huge library of icons and illustrations in many matching styles, with a Figma plugin.'),
  tool('Iconoir', 'https://iconoir.com', 'a free, open-source icon set with clean line icons and packages for popular frameworks.'),
  tool('Phosphor Icons', 'https://phosphoricons.com', 'a flexible open-source family with six weights per icon, from thin to fill.'),
  tool('Blush', 'https://blush.design', 'mix-and-match illustration collections where you customise characters, poses and colours.'),
  tool('DrawKit', 'https://www.drawkit.com', 'illustration and icon packs in editable SVG for landing pages and product UI.'),
  tool('illlustrations', 'https://illlustrations.co', 'an open-source illustration kit you can use in personal and commercial projects.'),
  tool('useAnimations', 'https://useanimations.com', 'small animated icons, like menus and toggles, ready as Lottie files or React components.'),

  h2('3D, motion and animation tools'),
  p('Motion and 3D are where sites stand out, and where they get slow if you are careless. These tools make both easier to do well.'),
  tool('Spline', 'https://spline.design', 'design interactive 3D scenes in the browser and embed or export them for the web.'),
  tool('Rive', 'https://rive.app', 'interactive animations with state machines, shipped as tiny files with a lightweight runtime.'),
  tool('Motion', 'https://motion.dev', 'a fast JavaScript and React animation library for everything from hover states to scroll-linked effects.'),
  tool('LottieFiles', 'https://lottiefiles.com', 'a library and toolset for Lottie animations, which you can export from After Effects with the Bodymovin plugin.'),
  tool('SVGator', 'https://www.svgator.com', 'animate SVGs on a timeline without code and export lightweight animated SVG.'),
  tool('Womp', 'https://www.womp.com', 'beginner-friendly 3D modelling in the browser with soft, sculpted shapes.'),
  tool('Poly Haven', 'https://polyhaven.com', 'free, public-domain HDRIs, textures and 3D models that work well with three.js and other web 3D tools.'),
  tool('Physically Based', 'https://physicallybased.info', 'a reference of real-world material values, so your 3D metals, glass and plastics look believable.'),

  h2('Figma plugins and design-to-build workflow'),
  p('The handoff from design to a live site is where time disappears. These keep files tidy and get designs into production faster.'),
  tool('Unsplash for Figma', 'https://www.figma.com/community/plugin/738454987945972471/Unsplash', 'drop free, high-quality photos straight into frames while you design.'),
  tool('Autoflow', 'https://www.figma.com/community/plugin/733902567457592893/Autoflow', 'draws flow arrows between frames, which makes user flows quick to map out.'),
  tool('Breakpoints', 'https://www.figma.com/community/plugin/824289601590456356/Breakpoints', 'preview how a layout behaves across screen sizes without duplicating frames.'),
  tool('Figmotion', 'https://www.figma.com/community/plugin/733025261168520714/Figmotion', 'a timeline inside Figma for prototyping animations before they are built.'),
  tool('AEUX', 'https://aeux.io', 'moves Figma or Sketch layers into After Effects as editable shapes, ready to animate.'),
  tool('Anima', 'https://www.animaapp.com', 'turns Figma designs into HTML or React code as a starting point for developers.'),
  tool('Framer', 'https://www.framer.com', 'design and publish responsive websites visually, with animation built in.'),
  tool('Webflow', 'https://webflow.com', 'a visual website builder with a real CMS and clean code, and the platform we build most marketing sites on.'),

  h2('Image optimisation, backgrounds and patterns'),
  p('Images are usually the heaviest thing on a page. These make them lighter, cleaner or easier to create.'),
  tool('Squoosh', 'https://squoosh.app', 'compress images in the browser and compare formats like WebP and AVIF side by side before you export.'),
  tool('Clipdrop', 'https://clipdrop.co', 'AI image tools for removing backgrounds, relighting photos and upscaling.'),
  tool('Magnific', 'https://magnific.ai', 'an AI upscaler that adds believable detail when you enlarge an image.'),
  tool('fffuel', 'https://fffuel.co', 'a collection of free SVG generators for blobs, noise, gradients, patterns and more.'),
  tool('Haikei', 'https://haikei.app', 'generate SVG waves, blobs and layered shapes for section backgrounds.'),
  tool('SVG Backgrounds', 'https://www.svgbackgrounds.com', 'customisable SVG patterns and backgrounds that stay sharp and light at any size.'),

  h2('Browser extensions for inspecting websites'),
  p('The quickest way to learn is to look at how good sites are built. These extensions show you the details in seconds.'),
  tool('CSS Scan', 'https://getcssscan.com', 'hover any element to see its CSS and copy it in one click.'),
  tool('CSS Peeper', 'https://chrome.google.com/webstore/detail/css-peeper/mbnbehikldjhnfehhnaidhjhoofhpehk', 'shows a page’s colours, fonts, styles and assets in a clean visual panel.'),
  tool('WhatFont', 'https://chrome.google.com/webstore/detail/whatfont/jabopobgcpjmedljpbcaablpmlmfcogm', 'hover any text to identify the font, size and line height.'),
  tool('Fonts Ninja', 'https://chrome.google.com/webstore/detail/fonts-ninja/eljapbgkmlngdpckoiiibecpemleclhh', 'identifies the fonts on a page and lets you save them for later.'),
  tool('Hoverify', 'https://chrome.google.com/webstore/detail/hoverify/bbpokcagpggnekcmamgdieebhpkjmljm', 'an all-in-one inspector for styles, assets, responsive previews and more.'),
  tool('PerfectPixel', 'https://chrome.google.com/webstore/detail/perfectpixel-by-welldonec/dkaagdgjmgdmbnecmcefdhjekcoceebi', 'overlays your design on the live page so you can check the build matches it.'),

  h2('Typography, UX and learning references'),
  p('Tools only go so far. These references sharpen the judgement behind the work.'),
  tool('Fontjoy', 'https://fontjoy.com', 'generates font pairings and lets you lock the ones you like.'),
  tool('Font Brief', 'https://www.fontbrief.com', 'find typefaces for branding and editorial work by the feeling you are after.'),
  tool('Laws of UX', 'https://lawsofux.com', 'the key psychology principles behind good interfaces, explained clearly.'),
  tool('Mobbin', 'https://mobbin.com', 'a large library of real app and web screens and flows to study before you design.'),
  tool('Checklist Design', 'https://www.checklist.design', 'checklists for common pages and components, so nothing obvious gets missed.'),
  tool('The A11y Project', 'https://www.a11yproject.com', 'a practical accessibility checklist and resources for building inclusive sites.'),
  tool('JavaScript30', 'https://javascript30.com', 'thirty small vanilla JavaScript projects in thirty days, free and genuinely fun.'),

  h2('How to choose the right tools'),
  p('You do not need fifty tools. Pick one for each job you do every week: one palette tool, one icon set, one way to optimise images, one inspector. Learn those properly before adding more.'),
  p('The tools also matter less than the system they plug into. A clear design system and a well-structured build turn any of these into faster, more consistent work. If you want a site built that way, that is what we do at Uniflow.'),
]

const faqs = [
  {question: 'What are the best free web design tools in 2026?', answer: 'Coolors and Adobe Color for colour, Iconoir and Phosphor for icons, Squoosh for image compression and Figma’s free plugins cover most everyday web design work at no cost. Spline and Rive also have free plans for 3D and interactive animation.'},
  {question: 'Which tool is best for creating a colour palette for a website?', answer: 'Coolors is the fastest for generating and exporting palettes. Huemint and Happy Hues are better when you want to see colours applied to a real layout, and Colorable helps you check the contrast is readable.'},
  {question: 'How can I add 3D to a website without slowing it down?', answer: 'Use web-focused tools like Spline or Rive, keep models and textures small, and compress images with Squoosh. Load 3D only when it is about to appear on screen, and test the page speed on a real phone.'},
  {question: 'How do I find out which font a website uses?', answer: 'Install a browser extension such as WhatFont or Fonts Ninja, then hover over any text. They show the font family, size and line height, and Fonts Ninja also lets you bookmark fonts for later.'},
]

const asset = await client.assets.upload('image', fs.createReadStream(cover), {filename: 'web-design-tools-2026.jpg'})
const doc = {
  _id: 'post-web-design-tools-2026',
  _type: 'post',
  title: '50 Web Design and Development Tools Worth Bookmarking in 2026',
  slug: {_type: 'slug', current: 'web-design-tools'},
  category: 'Web Design',
  excerpt: 'Colour, icons, 3D, Figma plugins, image optimisation and inspection: fifty tools that still earn a bookmark in 2026, and what each is actually good for.',
  coverImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt: 'A grid of colourful 3D app-icon tiles on Uniflow blue, representing web design tools'},
  theme: 'blue',
  publishedAt: new Date().toISOString(),
  readTime: 9,
  body,
  seoTitle: '50 Best Web Design Tools Worth Bookmarking (2026)',
  metaDescription: 'Fifty web design tools we’d actually recommend in 2026: colour, icons, 3D and motion, Figma plugins, image optimisation, browser extensions and UX references.',
  focusKeyword: 'web design tools',
  tags: ['Web design tools', 'Figma plugins', 'Colour palettes', 'Icons', '3D', 'Animation', 'Image optimisation', 'Chrome extensions'],
  faqs: faqs.map((f) => ({_type: 'faq', _key: key(), ...f})),
}
await client.createOrReplace(doc)
console.log(`Published ${doc._id} with ${n} tools`)
