/**
 * One-off import of the five original Selected Works (public/images/works/*) into Sanity:
 * uploads each cover + hover image and creates the `project` documents in the site's order.
 * Safe to re-run: projects whose slug already exists are skipped.
 *   pnpm import-works   (runs `sanity exec … --with-user-token`, i.e. as the logged-in user)
 */
import {createReadStream} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {getCliClient} from 'sanity/cli'
import {LexoRank} from 'lexorank'

const client = getCliClient({apiVersion: '2026-11-23'})
const IMAGES = resolve(process.cwd(), '../public/images/works')

const works = [
  {key: 'ys', name: 'YS Homes', industry: 'Construction', website: 'https://ys-homes.webflow.io', alt: 'YS Homes website on a MacBook and an iPhone'},
  {key: 'pineapple', name: 'Pineapple Retreat', industry: 'Company Culture', website: 'https://pineapple-new.webflow.io', alt: 'Pineapple Retreat 2024 website on three iPhones'},
  {key: 'izart', name: 'Izart Studio', industry: 'Branding Studio', website: 'https://izart.in', alt: 'Izart Studio website on a desktop monitor and an iPhone'},
  {key: 'lumikai', name: 'Lumikai', industry: 'Venture Capital', website: 'https://lumikai.webflow.io', alt: 'Lumikai website on an iPhone'},
  {key: 'nocturn', name: 'Nocturn Studio', industry: 'Creative Studio', website: 'https://nocturn-studio.webflow.io', alt: 'Nocturn Studio full page and two iPhones'},
]

const upload = async (file: string) =>
  client.assets.upload('image', createReadStream(resolve(IMAGES, file)), {filename: file.replace('/', '-')})

const imageRef = (assetId: string, alt?: string, withKey = false) => ({
  ...(withKey ? {_key: randomUUID().slice(0, 12)} : {}),
  _type: 'image',
  asset: {_type: 'reference', _ref: assetId},
  ...(alt ? {alt} : {}),
})

let rank = LexoRank.min()
for (const w of works) {
  rank = rank.genNext().genNext()
  const slug = w.key === 'ys' ? 'ys-homes' : w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const exists = await client.fetch('count(*[_type == "project" && slug.current == $slug])', {slug})
  if (exists) {
    console.log(`skip  ${w.name} (already in Sanity)`)
    continue
  }
  const cover = await upload(`${w.key}/cover.webp`)
  const gallery = []
  for (const n of [1, 2, 3, 4]) gallery.push(await upload(`${w.key}/${n}.webp`))
  const doc = await client.create({
    _type: 'project',
    name: w.name,
    slug: {_type: 'slug', current: slug},
    industry: w.industry,
    platform: 'Webflow',
    website: w.website,
    cover: imageRef(cover._id, w.alt),
    gallery: gallery.map((a, i) => imageRef(a._id, `${w.name} screen ${i + 1}`, true)),
    orderRank: rank.toString(),
  })
  console.log(`added ${w.name} → ${doc._id}`)
}
