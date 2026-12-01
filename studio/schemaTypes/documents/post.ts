import {defineArrayMember, defineField, defineType} from 'sanity'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'

// One Journal post: the home "Journal" section, the /blog listing and its own page /blog/<slug>
// (src/data/journal.ts). Each "Heading 2" in the body becomes a chapter in the post's contents rail.
export const postType = defineType({
  name: 'post',
  title: 'Blog post',
  type: 'document',
  icon: DocumentTextIcon,
  fields: [
    defineField({
      name: 'title',
      type: 'string',
      validation: (rule) => rule.required().max(90),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      description: 'Click “Generate”. The post’s address: /blog/<slug>.',
      options: {source: 'title', maxLength: 80},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'category',
      type: 'string',
      description: 'The topic cluster this post belongs to (small label above the title). Keep each post in ONE category so every cluster builds authority on its own search topic. To add one, edit the list in studio/schemaTypes/documents/post.ts.',
      options: {
        list: [
          {title: 'Web Development — build breakdowns, Webflow / Framer / Astro, CMS, code', value: 'Web Development'},
          {title: 'Web Design — UI/UX, layouts, design systems, Figma', value: 'Web Design'},
          {title: 'Branding — identity, logos, brand guidelines', value: 'Branding'},
          {title: 'Ecommerce — Shopify, product pages, checkout, conversion', value: 'Ecommerce'},
          {title: 'SEO & Performance — rankings, Core Web Vitals, speed', value: 'SEO & Performance'},
          {title: 'Website Migration — moving platforms without losing traffic', value: 'Website Migration'},
          {title: 'Web Apps — dashboards, portals, product UX', value: 'Web Apps'},
          {title: '3D & Motion — WebGL, animation, interaction', value: '3D & Motion'},
          {title: 'AI & Workflow — AI in design and development, tools, process', value: 'AI & Workflow'},
          {title: 'Case Studies — project stories and results', value: 'Case Studies'},
          {title: 'Studio Notes — news, culture, how we work', value: 'Studio Notes'},
        ],
        layout: 'dropdown',
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'excerpt',
      type: 'text',
      rows: 3,
      description: 'One or two sentences shown on the cards.',
      validation: (rule) => rule.required().max(200),
    }),
    defineField({
      name: 'coverImage',
      title: 'Cover image',
      type: 'image',
      description: 'Card and header art, 16:10 (at least 1200 × 750 px). Keep text out of the image — the label is drawn on top.',
      options: {hotspot: true},
      fields: [
        defineField({
          name: 'alt',
          title: 'Alternative text',
          type: 'string',
          validation: (rule) => rule.required().warning('Alt text helps accessibility and SEO'),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'theme',
      title: 'Card colour',
      type: 'string',
      description: 'Colour of the label on the cover — pick what reads best on your image.',
      initialValue: 'blue',
      options: {
        list: [
          {title: 'Blue', value: 'blue'},
          {title: 'Dark', value: 'dark'},
          {title: 'Light', value: 'light'},
        ],
        layout: 'radio',
        direction: 'horizontal',
      },
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published date',
      type: 'datetime',
      description: 'Posts are listed newest first.',
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'readTime',
      title: 'Read time (minutes)',
      type: 'number',
      initialValue: 5,
      validation: (rule) => rule.required().integer().min(1).max(60),
    }),
    defineField({
      name: 'body',
      type: 'array',
      description: 'Use “Heading 2” for each chapter — they become the contents list beside the post.',
      of: [
        defineArrayMember({
          type: 'block',
          styles: [
            {title: 'Paragraph', value: 'normal'},
            {title: 'Heading 2', value: 'h2'},
            {title: 'Heading 3', value: 'h3'},
            {title: 'Quote', value: 'blockquote'},
          ],
          lists: [
            {title: 'Bullets', value: 'bullet'},
            {title: 'Numbered', value: 'number'},
          ],
        }),
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [
            defineField({name: 'alt', title: 'Alternative text', type: 'string'}),
            defineField({name: 'caption', type: 'string'}),
          ],
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    // ---- SEO (search results, social shares, rich results) ----
    defineField({
      name: 'seoTitle',
      title: 'SEO title',
      type: 'string',
      description: 'The title shown in Google. Up to 60 characters, with the focus keyword near the start. Leave empty to use the post title.',
      validation: (rule) => rule.max(60).warning('Google cuts titles longer than about 60 characters'),
    }),
    defineField({
      name: 'metaDescription',
      title: 'Meta description',
      type: 'text',
      rows: 3,
      description: 'The snippet under the title in Google and on social shares. 120–160 characters; include the focus keyword once. Leave empty to use the excerpt.',
      validation: (rule) => rule.max(160).warning('Google cuts descriptions longer than about 160 characters'),
    }),
    defineField({
      name: 'focusKeyword',
      title: 'Focus keyword',
      type: 'string',
      description: 'The main search phrase this post should rank for, e.g. “AI website builder”. Use it in the SEO title, the first paragraph and one heading.',
    }),
    defineField({
      name: 'tags',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
      description: '3–8 short topics, e.g. Webflow, CMS, Core Web Vitals. Used for search engines and related posts.',
      options: {layout: 'tags'},
      validation: (rule) => rule.max(8),
    }),
    defineField({
      name: 'faqs',
      title: 'FAQs',
      type: 'array',
      description: '3–5 questions phrased the way people search them, with 2–4 sentence answers. Shown at the end of the post and sent to Google as FAQ rich results.',
      of: [
        defineArrayMember({
          type: 'object',
          name: 'faq',
          fields: [
            defineField({name: 'question', type: 'string', validation: (rule) => rule.required()}),
            defineField({name: 'answer', type: 'text', rows: 3, validation: (rule) => rule.required()}),
          ],
          preview: {select: {title: 'question', subtitle: 'answer'}},
        }),
      ],
      validation: (rule) => rule.max(5),
    }),
  ],
  orderings: [
    {title: 'Newest first', name: 'publishedDesc', by: [{field: 'publishedAt', direction: 'desc'}]},
  ],
  preview: {
    select: {title: 'title', category: 'category', date: 'publishedAt', media: 'coverImage'},
    prepare: ({title, category, date, media}) => ({
      title,
      subtitle: [category, date ? new Date(date).toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'}) : 'Not dated'].filter(Boolean).join(' · '),
      media,
    }),
  },
})
