// One-off: publish the build breakdown "How we built the Uniflow website".
// Run from studio/:  COVER=/path/to/cover.jpg sanity exec scripts/create-build-post.ts --with-user-token
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2024-01-01'})
const cover = process.env.COVER
if (!cover) throw new Error('Set COVER')

const key = () => randomUUID().slice(0, 12)
type Span = {_type: 'span'; _key: string; text: string; marks: string[]}
// paragraphs support [link text](https://…) and **bold lead-in:**
function block(text: string, style = 'normal', listItem?: 'bullet') {
  const markDefs: {_key: string; _type: 'link'; href: string}[] = []
  const children: Span[] = []
  const push = (t: string, marks: string[] = []) => t && children.push({_type: 'span', _key: key(), text: t, marks})
  const bold = text.match(/^\*\*(.+?)\*\*/)
  if (bold) { push(bold[1], ['strong']); text = text.slice(bold[0].length) }
  let last = 0
  for (const m of text.matchAll(/\[([^\]]+)\]\((https?:[^)]+|\/[^)]*)\)/g)) {
    push(text.slice(last, m.index))
    const k = key()
    markDefs.push({_key: k, _type: 'link', href: m[2]})
    push(m[1], [k])
    last = m.index! + m[0].length
  }
  push(text.slice(last))
  return {_type: 'block', _key: key(), style, markDefs, children, ...(listItem ? {listItem, level: 1} : {})}
}
const p = (t: string) => block(t)
const h2 = (t: string) => block(t, 'h2')
const li = (t: string) => block(t, 'normal', 'bullet')
const quote = (t: string) => block(t, 'blockquote')

const body = [
  p('A studio website has one job: prove the studio can do the work. Ours had to show motion, 3D and craft, and still load fast on a mid-range phone. Those two goals pull against each other, so most of the decisions below are about getting both.'),
  p('This is a full breakdown of how we built the Uniflow website: the stack, the design system, the WebGL scenes, the page transitions and the performance work that keeps it all smooth.'),

  h2('The tech stack'),
  p('We picked each tool for one reason: it does its job without slowing the site down.'),
  li('**Astro** — the site framework. Pages are pre-built to plain HTML, and JavaScript only loads for the parts that need it.'),
  li('**Tailwind CSS v4** — utility styling on top of our own type and spacing tokens.'),
  li('**Sanity** — the CMS for project case studies and this blog, with a custom editing studio.'),
  li('**Three.js and raw WebGL** — the 3D models, shaders and pixel effects.'),
  li('**GSAP and Lenis** — scroll-linked animation and smooth scrolling.'),
  li('**Vercel** — hosting on a global edge network, with every change deployed as a fresh build.'),
  li('**Figma** — where every page and component was designed before a line of code.'),

  h2('Design system first: type, grid and pixels'),
  p('Before building any page we defined the system. One type scale (we call it FlowScale) covers every heading, paragraph and label on the site, so nothing is styled by hand. A pixel display face for headings, a clean sans for reading and a monospace for labels give the site its voice.'),
  p('Everything sits on a 12px grid, and you can see it: the faint line grid behind most sections, the dithered dots in the backgrounds and the square “pixels” in every transition all snap to the same 12px rhythm. That shared grid is why very different effects still feel like one site.'),
  quote('A strong system is what lets a site be expressive without looking chaotic.'),

  h2('The WebGL and 3D moments'),
  p('Instead of one big 3D scene, the site has a handful of focused moments, each with its own job.'),
  li('**The hero gradient** is a custom WebGL shader: a slowly moving liquid gradient. After the first visit, a small still frame of it is saved in the browser, so returning visitors see the gradient instantly instead of a blank background.'),
  li('**The About scene** tells our story with an old beige computer. Its screen shows a bouncing logo screensaver, then a 1996-style homepage loading over dial-up, then the computer turns and becomes a modern MacBook running a live 3D site. Every screen is drawn on a canvas and mapped onto the 3D model.'),
  li('**The services models** are seven small 3D scenes, one per service. Only two are ever rendered at once, into shared buffers, and a tile-by-tile shader wipes between them as you scroll.'),
  li('**The pixel backgrounds** in the stats, call-to-action and footer are a single shader: ordered (Bayer) dithering over slow noise, with ripples wherever you click.'),
  p('The MacBook model alone was about 11MB as downloaded. We rebuilt it with compressed geometry and textures to about 4MB, and it only loads when you scroll near that section.'),

  h2('Motion, scroll and page transitions'),
  p('Smooth scrolling comes from Lenis, and GSAP’s ScrollTrigger drives everything tied to scroll position: pinned sections, the About story, the process steps and the overlapping sections that sink back as the next one slides over.'),
  p('The page transitions use the same pixel language. Leaving a page, black squares grow on the 12px grid until the screen is covered; the next page then opens from a dithered seam. For the browser’s Back and Forward buttons, which a page can’t animate itself, we use cross-document View Transitions to recreate the same closing effect on the arriving page.'),
  p('Text reveals, rolling labels and counters all respect “reduced motion” settings: people who turn animation off get the same content, instantly.'),

  h2('Performance on every device'),
  p('A site like this is only impressive if it runs well on the device in your pocket. A few of the rules we built in:'),
  li('Each section’s code loads only when you scroll near it, and Three.js isn’t downloaded at all until it’s needed.'),
  li('Nothing heavy starts while the preloader or a page transition is animating, so the intro never stutters.'),
  li('Phones redraw effects at 30fps instead of their full 90–120Hz refresh rate, which keeps them cool and saves battery.'),
  li('Rendering resolution is capped on phones, 4K screens and low-end machines, and drops automatically if frames start running slow.'),
  li('3D shaders are compiled ahead of time, so transitions don’t hitch the first time they play.'),
  li('Images are resized to the exact size each card needs by Sanity’s image CDN, so no page downloads more pixels than it shows.'),
  li('The hero headline is painted right away under the preloader, so the browser counts the page as loaded much sooner.'),

  h2('Content you can edit: Sanity CMS'),
  p('Project case studies and blog posts live in Sanity. The team reorders projects by dragging them in a list, uploads cover images with a focus point, and writes posts with built-in SEO fields: SEO title, meta description, focus keyword, tags and FAQs.'),
  p('Those FAQs become FAQ structured data, and every post gets article structured data, so search engines understand the content. Because the site is pre-built, a quick rebuild on Vercel takes new content live.'),

  h2('What we’d tell anyone building a site like this'),
  p('Start with the system, not the effects. Give every 3D or motion moment one clear job. Load things only when they’re needed, and test on a real phone, not just a fast laptop. Do that, and you can have a site that feels rich without feeling heavy.'),
  p('If you want a website built this way for your brand, [start a project with us](/contact).'),
]

const faqs = [
  {question: 'What tech stack is the Uniflow website built with?', answer: 'It is built with Astro and Tailwind CSS, uses Sanity as the CMS, Three.js and custom WebGL shaders for 3D, GSAP and Lenis for animation and smooth scrolling, and is hosted on Vercel.'},
  {question: 'Is Astro a good choice for an agency or portfolio website?', answer: 'Yes. Astro pre-builds pages to HTML and only loads JavaScript where it is needed, so you can add rich interactive sections without making the whole site heavy. It also works well with headless CMSs like Sanity.'},
  {question: 'How do you keep a 3D website fast on phones?', answer: 'Load 3D only when its section is near the screen, compress models and textures, cap the rendering resolution and frame rate on phones, and compile shaders ahead of time. Always test on a real mid-range phone.'},
  {question: 'Do you build sites in Webflow and Framer too?', answer: 'Yes. We choose the platform per project: Webflow and Framer for marketing sites a team needs to edit easily, and Astro with a headless CMS when a site needs custom 3D, motion or performance work.'},
]

const asset = await client.assets.upload('image', fs.createReadStream(cover), {filename: 'how-we-built-uniflow.jpg'})
const doc = {
  _id: 'post-how-we-built-uniflow',
  _type: 'post',
  title: 'How We Built the Uniflow Website: A Full Tech Breakdown',
  slug: {_type: 'slug', current: 'how-we-built-the-uniflow-website'},
  category: 'Web Development',
  excerpt: 'Astro, Three.js, custom WebGL shaders, Sanity and a 12px pixel grid: a full breakdown of how we built a rich, 3D studio website that still runs fast.',
  coverImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt: 'The Uniflow website homepage in a browser window, on Uniflow blue'},
  theme: 'blue',
  publishedAt: new Date().toISOString(),
  readTime: 8,
  body,
  seoTitle: 'How We Built Our Website: Astro, Three.js & Sanity',
  metaDescription: 'A full breakdown of the Uniflow website: Astro, Three.js and WebGL shaders, Sanity CMS, GSAP motion and the performance work that keeps it fast.',
  focusKeyword: 'website tech stack',
  tags: ['Astro', 'Three.js', 'WebGL', 'Sanity', 'GSAP', 'Web performance', 'Case study'],
  faqs: faqs.map((f) => ({_type: 'faq', _key: key(), ...f})),
}
await client.createOrReplace(doc)
console.log('Published', doc._id)
