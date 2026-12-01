// One-off: publish "Shopify vs Medusa.js vs Webflow Ecommerce" (plain-English comparison).
// Run from studio/:  COVER=/path/to/cover.jpg sanity exec scripts/create-ecommerce-post.ts --with-user-token
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2024-01-01'})
const cover = process.env.COVER
if (!cover) throw new Error('Set COVER')

const key = () => randomUUID().slice(0, 12)
type Span = {_type: 'span'; _key: string; text: string; marks: string[]}
// paragraphs support a **bold lead-in** at the start and [link text](https://… or /path)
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
const h3 = (t: string) => block(t, 'h3')
const li = (t: string) => block(t, 'normal', 'bullet')
const quote = (t: string) => block(t, 'blockquote')

const body = [
  p('Picking an ecommerce platform feels technical, but it is really a business decision: how much control you want, how much you want to spend, and who will run the store day to day. Get it right and the store grows with you. Get it wrong and you rebuild in a year.'),
  p('This guide compares three very different options, Shopify, Medusa.js and Webflow Ecommerce, in plain English. No jargon, just what each one is like to own.'),
  quote('Think of Shopify as renting a fully fitted shop in a busy mall, Medusa.js as building your own shop from the foundations, and Webflow Ecommerce as a beautifully designed boutique with a smaller back room.'),

  h2('The short answer'),
  li('**Choose Shopify** if you want to start selling quickly, sell a lot of products, or want proven tools for payments, shipping and marketing out of the box.'),
  li('**Choose Medusa.js** if your business has unusual rules (custom pricing, B2B accounts, marketplaces, complex subscriptions) and you have a development team or partner to build and look after it.'),
  li('**Choose Webflow Ecommerce** if design and brand storytelling matter most, your catalogue is small, and your website is as important as the shop itself.'),
  p('The rest of this post explains why.'),

  h2('Shopify: the all-in-one store'),
  p('Shopify is a hosted platform. You pay a monthly plan, pick a theme, add your products, and Shopify runs everything behind the scenes: hosting, security, the checkout and updates.'),
  h3('What it is great at'),
  li('**Speed to launch.** A simple store can go live in days, not months.'),
  li('**A checkout people trust.** Shopify’s checkout is fast, mobile-friendly and familiar to shoppers, which helps more people finish buying.'),
  li('**Everything has an app.** Reviews, subscriptions, loyalty, shipping labels, email marketing: there is an app for almost anything.'),
  li('**Selling everywhere.** Your online store, social media, marketplaces and even a physical shop can share one inventory.'),
  h3('What to watch out for'),
  li('**Costs add up.** The plan is only the start. Paid apps, premium themes and payment fees grow as you grow.'),
  li('**You play by Shopify’s rules.** Some things, like deep checkout changes or unusual product logic, are limited or need a higher plan.'),
  li('**Moving away is work.** Your store lives on Shopify, so leaving later means a migration project.'),
  p('In India, you connect a local payment gateway such as Razorpay or PayU, which Shopify supports.'),

  h2('Medusa.js: build your own store engine'),
  p('Medusa.js is open-source commerce software. Instead of renting a platform, you get the engine (products, carts, orders, payments, customers) as code that your developers run on your own servers, or on Medusa’s hosted cloud.'),
  p('It is “headless”, which simply means the shop’s engine and the website people see are separate. Your team designs the storefront any way they like and connects it to Medusa behind the scenes.'),
  h3('What it is great at'),
  li('**Total control.** If your business works differently, for example trade pricing, bundles, multi-vendor marketplaces or complex subscriptions, you can build exactly that.'),
  li('**No platform fees on sales.** The software is free and open source. You pay for hosting and development instead of a monthly plan and per-order platform fees.'),
  li('**You own everything.** The code, the data and the infrastructure are yours, with no lock-in to one company.'),
  li('**Built for scale and many markets.** Multiple regions, currencies and sales channels are part of its design.'),
  h3('What to watch out for'),
  li('**You need developers.** Medusa is not a drag-and-drop tool. Setup, new features, updates and security are ongoing developer work.'),
  li('**Higher upfront cost.** Building a custom store takes more time and budget than launching a Shopify theme.'),
  li('**Fewer plug-and-play extras.** Its plugin ecosystem is growing, but many integrations that are one click on Shopify are a small build on Medusa.'),

  h2('Webflow Ecommerce: the design-first store'),
  p('Webflow is a visual website builder used by design-led brands. Webflow Ecommerce adds products, a cart and checkout to a Webflow site, so your shop and your brand story live in one place that your team can edit visually.'),
  h3('What it is great at'),
  li('**Design freedom.** Every product page and collection can look exactly like your brand, with rich layouts and animation, without a theme holding you back.'),
  li('**Content and commerce together.** Blogs, lookbooks and campaign pages sit right next to your products, which is great for storytelling and SEO.'),
  li('**Easy for marketing teams.** Text, images and new pages can be changed visually, without a developer.'),
  h3('What to watch out for'),
  li('**Built for smaller catalogues.** Each Webflow plan has a cap on products, so it suits focused ranges more than thousands of items.'),
  li('**Fewer commerce features.** Things like advanced discounts, subscriptions and multi-currency are more limited than on Shopify, and the app ecosystem is much smaller.'),
  li('**Fewer payment options.** Check that the payment providers Webflow supports work in your country before you commit.'),
  p('A popular middle ground is a Webflow site for the brand experience with Shopify handling the cart and checkout, using Shopify’s Buy Button or a connector. You get Webflow’s design and Shopify’s commerce.'),

  h2('Side-by-side: how they compare'),
  li('**Ease of use:** Shopify is the easiest to run day to day. Webflow is easy for content but lighter on store tools. Medusa needs a developer for most changes.'),
  li('**Design freedom:** Webflow and Medusa give you complete freedom. Shopify is flexible through themes and custom code, within its limits.'),
  li('**Cost to launch:** Shopify and Webflow are cheapest to start. Medusa costs more upfront because it is a custom build.'),
  li('**Cost as you grow:** Shopify’s apps and fees rise with sales. Webflow plans rise with your catalogue. Medusa’s costs are mainly hosting and development, with no per-order platform fee.'),
  li('**Catalogue size:** Shopify and Medusa handle large catalogues. Webflow is best for smaller ranges.'),
  li('**Custom business logic:** Medusa is the most flexible, Shopify is good with apps, and Webflow is the most limited.'),
  li('**Ownership:** with Medusa you own the code and data. Shopify and Webflow are rented platforms.'),

  h2('Which one should you choose?'),
  p('Match the platform to where your business is today, and where it will be in two years.'),
  li('**A new brand testing products:** Shopify. Launch fast, learn what sells, and grow from there.'),
  li('**A design-led brand with a small, premium range:** Webflow Ecommerce, or Webflow with a Shopify checkout if you need stronger store features.'),
  li('**An established store with growing sales:** Shopify, possibly with a custom storefront later if you need more speed or design freedom.'),
  li('**A business with rules no platform fits:** Medusa.js, with a development partner who will build it and look after it long term.'),
  p('Still not sure? Write down the three things your store must do that most shops don’t. If an app or a theme covers them, start with Shopify or Webflow. If nothing does, that is when a custom engine like Medusa earns its cost.'),
  p('We design and build stores on all three. If you want a second opinion on yours, [start a project with us](/contact).'),
]

const faqs = [
  {question: 'Is Shopify better than Webflow for ecommerce?', answer: 'For most stores, yes. Shopify has stronger store features, a huge app ecosystem and handles large catalogues. Webflow is better when design and content matter most and your product range is small. Many brands combine them: a Webflow site with a Shopify checkout.'},
  {question: 'What is Medusa.js and who should use it?', answer: 'Medusa.js is free, open-source ecommerce software that developers run and customise. It suits businesses with custom needs, such as B2B pricing, marketplaces or complex subscriptions, that have a development team or partner to build and maintain the store.'},
  {question: 'Which ecommerce platform is cheapest to start with?', answer: 'Shopify and Webflow are the cheapest to launch because you pay a monthly plan instead of a custom build. Medusa has no licence fee, but it costs more upfront in development and needs ongoing hosting and maintenance.'},
  {question: 'Can I move my store from Shopify to Medusa.js later?', answer: 'Yes. Products, customers and orders can be exported from Shopify and imported into Medusa, but it is a real migration project. Plan redirects so your Google rankings carry over, and rebuild any apps you relied on.'},
  {question: 'Can Webflow handle a large product catalogue?', answer: 'Webflow Ecommerce works best for smaller ranges because each plan has a product limit. For thousands of products, Shopify or Medusa is a better fit, or you can pair a Webflow site with a Shopify backend.'},
]

const asset = await client.assets.upload('image', fs.createReadStream(cover), {filename: 'shopify-vs-medusa-vs-webflow.jpg'})
const doc = {
  _id: 'post-shopify-vs-medusa-vs-webflow',
  _type: 'post',
  title: 'Shopify vs Medusa.js vs Webflow Ecommerce: Which to Choose?',
  slug: {_type: 'slug', current: 'shopify-vs-medusa-vs-webflow-ecommerce'},
  category: 'Ecommerce',
  excerpt: 'Renting a ready-made shop, building your own engine, or a design-first boutique? Shopify, Medusa.js and Webflow Ecommerce compared in plain English.',
  coverImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt: 'A shopping bag, building blocks and a design frame on Uniflow blue, representing Shopify, Medusa.js and Webflow'},
  theme: 'blue',
  publishedAt: new Date().toISOString(),
  readTime: 8,
  body,
  seoTitle: 'Shopify vs Medusa vs Webflow Ecommerce: Which Is Best?',
  metaDescription: 'Shopify, Medusa.js or Webflow Ecommerce? A plain-English comparison of cost, ease of use, design freedom and scale, to help you pick the right platform.',
  focusKeyword: 'Shopify vs Webflow ecommerce',
  tags: ['Shopify', 'Medusa.js', 'Webflow Ecommerce', 'Headless commerce', 'Ecommerce platforms', 'Online store'],
  faqs: faqs.map((f) => ({_type: 'faq', _key: key(), ...f})),
}
await client.createOrReplace(doc)
console.log('Published', doc._id)
