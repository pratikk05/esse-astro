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
      description: 'Small label above the title. To add a category, add it to this list in studio/schemaTypes/documents/post.ts.',
      options: {
        list: [
          'Design systems',
          'Performance',
          '3D & Motion',
          'Branding',
          'Web development',
          'Ecommerce',
          'Web apps',
          'Studio notes',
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
