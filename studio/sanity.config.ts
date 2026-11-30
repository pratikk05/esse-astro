// Sanity Studio for the esse studios website (project "esse studios").
// Content edited here is read by the Astro site in ../src/sanity (published content only).
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {schemaTypes} from './schemaTypes'
import {structure} from './structure'

export default defineConfig({
  name: 'default',
  title: 'esse studios',
  projectId: '58ks4qdn',
  dataset: 'production',
  plugins: [structureTool({structure})],
  schema: {types: schemaTypes},
})
