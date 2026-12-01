// One-off: publish the first Journal post ("AI can build your website…") with its cover, and delete
// every other post so it is the only one.
// Run from studio/:  COVER=/path/to/cover.jpg sanity exec scripts/create-first-post.ts --with-user-token
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2024-01-01'})
const cover = process.env.COVER
if (!cover) throw new Error('Set COVER')

// ---- tiny Portable Text builder: paragraphs support [link text](https://…) ----
const key = () => randomUUID().slice(0, 12)
function block(text: string, style = 'normal', listItem?: 'bullet' | 'number') {
  const markDefs: {_key: string; _type: 'link'; href: string}[] = []
  const children: {_type: 'span'; _key: string; text: string; marks: string[]}[] = []
  const re = /\[([^\]]+)\]\((https?:[^)]+)\)/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) children.push({_type: 'span', _key: key(), text: text.slice(last, m.index), marks: []})
    const k = key()
    markDefs.push({_key: k, _type: 'link', href: m[2]})
    children.push({_type: 'span', _key: key(), text: m[1], marks: [k]})
    last = m.index! + m[0].length
  }
  if (last < text.length) children.push({_type: 'span', _key: key(), text: text.slice(last), marks: []})
  return {_type: 'block', _key: key(), style, markDefs, children, ...(listItem ? {listItem, level: 1} : {})}
}
const p = (t: string) => block(t)
const h2 = (t: string) => block(t, 'h2')
const quote = (t: string) => block(t, 'blockquote')
const li = (t: string) => block(t, 'normal', 'bullet')

const body = [
  p('Anyone can prompt a homepage into existence now. Type a few sentences, wait a minute, and there it is: hero, cards, a button that says “Get started”. The hard part starts on day two, when someone needs to change it.'),
  p('That is where AI-built websites quietly fall apart. Not because the AI is bad, but because there is no system behind what it made. No CMS, no components, no design rules. Just a pile of output that looked right once.'),
  p('[Timothy Ricks put this well in a recent LinkedIn post](https://www.linkedin.com/feed/update/urn:li:activity:7533184757090680834/), breaking it down into three myths. We see the same three in our inbox, so here is how we think about each one at Uniflow.'),

  h2('Myth 1: “You don’t need a CMS, you can just ask AI”'),
  p('The pitch sounds efficient. Why learn a content editor when you can tell an AI “change the pricing on the services page”? Because a CMS was never just an editing screen. It is the thing that keeps content separate from design.'),
  p('With content in a CMS, your marketing team can publish a blog post while we redesign the header, and neither breaks the other. Access can be limited by area, so an intern can update team bios without touching the checkout. Changes can be drafted, reviewed and scheduled instead of going straight to production.'),
  p('An AI prompt edits code. A CMS edits content. Mixing the two means every typo fix is a code change, and every code change is a risk. Good CMS options are free or close to it now, from Webflow’s built-in CMS to Sanity, so skipping one saves almost nothing.'),

  h2('Myth 2: “If AI maintains it, how it’s built doesn’t matter”'),
  p('This one is the most expensive. The structure of a site decides how much each future change costs, whether a person or an AI makes it.'),
  p('Take images. If every image on the site is a plain img tag with a hard-coded size, then “make our images load faster” means hunting through every page. If they all go through one image component, the same request is a single edit, and every page gets responsive sizes and modern formats for free. Buttons are the same story: one button component means one place to change the style, the hover and the accessibility rules.'),
  quote('Messy structure doesn’t stay hidden. It shows up later as slower edits, bigger bills and bugs nobody can trace.'),
  p('AI tools work best on a well-organised codebase for the same reason people do: the change you ask for fits in one place. On a messy one, every request touches more files, takes longer and has more ways to go wrong.'),

  h2('Myth 3: “Any design system will do if it looks good”'),
  p('A generic design system makes a generic website. Frameworks like Tailwind are a great starting point, but they are not a brand. The spacing scale, the type sizes, the colours, the way a card behaves on hover: those decisions are what make a site feel like yours.'),
  p('On every project we define those rules first, as design tokens and reusable components, then build pages out of them. It is slower on day one and much faster every day after. New pages stay consistent, audits are simple, and when AI helps with a build it is assembling approved pieces instead of inventing new ones.'),

  h2('Where AI actually fits in a good build'),
  p('None of this means avoiding AI. It is genuinely useful for drafts, boilerplate, content migration and checking our work. The difference is what it plugs into.'),
  p('When there is a system underneath, AI speeds up the boring parts and the result still holds together. When there isn’t, it produces something that demos well and ages badly. Human judgement sets the system; AI helps fill it in.'),

  h2('A quick checklist before you launch an AI-built site'),
  p('If you are about to ship a site that AI helped make, check these first:'),
  li('Is the content in a CMS, separate from the design and code?'),
  li('Can people edit their own areas without touching the rest of the site?'),
  li('Do images, buttons and cards come from shared components, not one-off copies?'),
  li('Is there a design system with your own type, spacing and colour rules?'),
  li('Does it pass Core Web Vitals on a real phone, not just on a fast laptop?'),
  li('Could someone else take over the project next month and understand it?'),
  p('If any answer is no, the site will get harder to change with every update. The fix is cheapest now, before launch.'),

  h2('The short version'),
  p('AI can build a website. It can’t decide how that website should be organised, governed and maintained, and that is what decides whether it is still working in a year. Pair AI with people who sweat the details, and you get the speed without the mess.'),
  p('If you have an AI-built site that is getting harder to update, that is exactly the kind of rebuild we do at Uniflow.'),
]

const faqs = [
  {question: 'Can AI build a website without a developer?', answer: 'AI can generate a working first version of a simple website. Without a developer setting up a CMS, components and a design system, though, the site usually becomes hard and expensive to update as it grows.'},
  {question: 'Do I still need a CMS if I use AI to edit my website?', answer: 'Yes. A CMS keeps content separate from design and code, lets several people edit safely with the right permissions, and supports drafts and scheduling. AI edits change code, which is riskier for everyday content updates.'},
  {question: 'Why does code structure matter if AI maintains the site?', answer: 'Well-structured code with shared components means one change updates the whole site. On messy code, every AI or human edit touches more files, costs more and is more likely to introduce bugs.'},
  {question: 'Is Tailwind CSS a design system?', answer: 'Tailwind is a styling toolkit and a good starting point, not a design system for your brand. A real design system adds your own type scale, spacing, colours and reusable components on top.'},
]

const asset = await client.assets.upload('image', fs.createReadStream(cover), {filename: 'ai-website-needs-a-system.jpg'})

const doc = {
  _id: 'post-ai-website-needs-a-system',
  _type: 'post',
  title: 'AI can build your website. It can’t build the system behind it',
  slug: {_type: 'slug', current: 'ai-built-websites-need-a-system'},
  category: 'Web Development',
  excerpt: 'Anyone can prompt a homepage into existence. Here’s why a CMS, clean components and your own design system decide whether it still works in a year.',
  coverImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt: 'A 3D code editor and a phone showing a website being built, on Uniflow blue'},
  theme: 'blue',
  publishedAt: new Date().toISOString(),
  readTime: 5,
  body,
  seoTitle: 'Why AI-Built Websites Still Need a System Behind Them',
  metaDescription: 'AI can build a website in minutes. Here’s why a CMS, clean components and a real design system decide whether it still works six months later.',
  focusKeyword: 'AI-built websites',
  tags: ['AI', 'Web development', 'CMS', 'Design systems', 'Astro', 'Webflow', 'Vibe coding'],
  faqs: faqs.map((f) => ({_type: 'faq', _key: key(), ...f})),
}
await client.createOrReplace(doc)
console.log('Published', doc._id)

// Only this post stays: delete every other post (published and drafts)
const others = await client.fetch<{_id: string; title?: string}[]>(`*[_type == "post" && !(_id in [$id, "drafts." + $id])]{_id, title}`, {id: doc._id})
for (const o of others) {
  await client.delete(o._id)
  console.log(`Deleted ${o._id} (${o.title ?? 'untitled'})`)
}
