/**
 * One-off import of the three original Journal posts (scripts/local-posts.json, from src/data/journal.ts)
 * into Sanity as `post` documents, with their cover art. Safe to re-run: existing slugs are skipped.
 *   pnpm import-posts
 */
import {createReadStream, readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'

type Section = {heading: string; paragraphs: string[]; quote?: string; list?: string[]}
type LocalPost = {slug: string; category: string; title: string; excerpt: string; read: string; iso: string; image: string; alt: string; theme: string; sections: Section[]}

const client = getCliClient({apiVersion: '2026-11-23'})
const posts: LocalPost[] = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/local-posts.json'), 'utf8'))
const key = () => randomUUID().slice(0, 12)
const block = (text: string, style = 'normal', listItem?: string) => ({
  _type: 'block',
  _key: key(),
  style,
  ...(listItem ? {listItem, level: 1} : {}),
  markDefs: [],
  children: [{_type: 'span', _key: key(), text, marks: []}],
})

for (const p of posts) {
  if (await client.fetch('count(*[_type == "post" && slug.current == $slug])', {slug: p.slug})) {
    console.log(`skip  ${p.title}`)
    continue
  }
  const file = resolve(process.cwd(), '../public', p.image.replace(/^\//, ''))
  const asset = await client.assets.upload('image', createReadStream(file), {filename: p.image.split('/').pop()})
  const doc = await client.create({
    _type: 'post',
    title: p.title,
    slug: {_type: 'slug', current: p.slug},
    category: p.category,
    excerpt: p.excerpt,
    coverImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt: p.alt},
    theme: p.theme,
    publishedAt: `${p.iso}T09:00:00.000Z`,
    readTime: parseInt(p.read, 10) || 5,
    body: p.sections.flatMap((s) => [
      block(s.heading, 'h2'),
      ...s.paragraphs.map((t) => block(t)),
      ...(s.quote ? [block(s.quote, 'blockquote')] : []),
      ...(s.list ?? []).map((t) => block(t, 'normal', 'bullet')),
    ]),
  })
  console.log(`added ${p.title} → ${doc._id}`)
}
