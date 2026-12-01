// One-off: upload the 3D mockups in MOCK_DIR and make them each project's card image (cover).
// Run from studio/:  MOCK_DIR=... sanity exec scripts/set-mockup-covers.ts --with-user-token
// The previous cover references are written to scripts/previous-covers.json so they can be restored.
import fs from 'node:fs'
import path from 'node:path'
import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2024-01-01'})
const dir = process.env.MOCK_DIR
if (!dir) throw new Error('Set MOCK_DIR')

const covers: Record<string, {file: string; alt: string}> = {
  'ys-homes': {file: 'ys-homes.webp', alt: 'YS Homes website on a MacBook resting inside a black steel wireframe frame'},
  'izart-studio': {file: 'izart-studio.webp', alt: 'Izart Studio website on an iPhone standing on a brushed-steel platform'},
  lumikai: {file: 'lumikai.webp', alt: 'Lumikai website on a MacBook hanging from two ropes'},
  'nocturn-studio': {file: 'nocturn-studio.webp', alt: 'Nocturn Studio website on a MacBook held up by thin steel wires'},
  'pineapple-retreat': {file: 'pineapple-retreat.webp', alt: 'Pineapple Retreat website on a MacBook on a desk with a pencil, ruler, mug and a small pineapple'},
}

const previous: Record<string, unknown> = {}
for (const [slug, {file, alt}] of Object.entries(covers)) {
  const doc = await client.fetch(`*[_type == "project" && slug.current == $slug][0]{_id, cover}`, {slug})
  if (!doc) {
    console.warn(`No project with slug ${slug}, skipped`)
    continue
  }
  previous[slug] = doc.cover
  const asset = await client.assets.upload('image', fs.createReadStream(path.join(dir, file)), {filename: `${slug}-mockup.webp`})
  const cover = {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt}
  const ids = [doc._id.replace(/^drafts\./, ''), `drafts.${doc._id.replace(/^drafts\./, '')}`]
  for (const id of ids) {
    const exists = await client.fetch(`defined(*[_id == $id][0]._id)`, {id})
    if (exists) await client.patch(id).set({cover}).commit()
  }
  console.log(`${slug}: cover set to ${asset._id}`)
}
fs.writeFileSync(path.join(process.cwd(), 'scripts', 'previous-covers.json'), JSON.stringify(previous, null, 2))
console.log('Previous covers saved to scripts/previous-covers.json')
