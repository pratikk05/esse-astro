import {defineArrayMember, defineField, defineType} from 'sanity'
import {orderRankField, orderRankOrdering} from '@sanity/orderable-document-list'
import {CaseIcon} from '@sanity/icons/Case'

// One project card in "Selected Works" on the home page (src/components/sections/Works.astro).
// Card = cover image + name strip; hovering shows the details panel (Industry / Platform / Website)
// and a Mac-window preview that cycles through the hover images.
export const projectType = defineType({
  name: 'project',
  title: 'Work',
  type: 'document',
  icon: CaseIcon,
  orderings: [orderRankOrdering],
  fields: [
    defineField({
      name: 'name',
      title: 'Project name',
      type: 'string',
      description: 'Shown in capitals on the card strip, e.g. “YS Homes”.',
      validation: (rule) => rule.required().max(40),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      description: 'Click “Generate”. Used to identify the project (and for a project page later).',
      options: {source: 'name', maxLength: 64},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'cover',
      title: 'Card image',
      type: 'image',
      description: 'The project mockup on the card. Nearly square, at least 1220 × 1228 px. Drag the focus circle to keep the important part in frame.',
      options: {hotspot: true},
      fields: [
        defineField({
          name: 'alt',
          title: 'Alternative text',
          type: 'string',
          description: 'Describe the image for screen readers, e.g. “YS Homes website on a MacBook and an iPhone”.',
          validation: (rule) => rule.required().warning('Alt text helps accessibility and SEO'),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'industry',
      type: 'string',
      description: 'Details panel row, e.g. “Construction”.',
      validation: (rule) => rule.max(30),
    }),
    defineField({
      name: 'platform',
      type: 'string',
      description: 'Details panel row: what the site is built with.',
      initialValue: 'Webflow',
      options: {
        list: ['Webflow', 'Framer', 'Astro', 'Shopify', 'Next.js', 'WordPress', 'Custom'],
        layout: 'radio',
        direction: 'horizontal',
      },
    }),
    defineField({
      name: 'website',
      title: 'Website',
      type: 'url',
      description: 'Live site address. Shown without “https://” in the details panel.',
      validation: (rule) => rule.uri({scheme: ['http', 'https']}),
    }),
    defineField({
      name: 'gallery',
      title: 'Hover images',
      type: 'array',
      description: 'Website screenshots shown one after another in the hover preview (a laptop-shaped window). Use 1440 × 900 px (16:10) screenshots; 3–5 works best. Drag to reorder.',
      of: [
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [defineField({name: 'alt', title: 'Alternative text', type: 'string'})],
        }),
      ],
      options: {layout: 'grid'},
      validation: (rule) => rule.max(8),
    }),
    orderRankField({type: 'project'}),
  ],
  preview: {
    select: {title: 'name', subtitle: 'industry', platform: 'platform', media: 'cover'},
    prepare: ({title, subtitle, platform, media}) => ({
      title,
      subtitle: [subtitle, platform].filter(Boolean).join(' · '),
      media,
    }),
  },
})
