import { defineQuery } from "groq";

/** Selected Works, in the Studio's drag-and-drop order ("Selected work" list → `orderRank`). */
export const WORKS_QUERY = defineQuery(`
  *[_type == "project" && defined(slug.current)] | order(orderRank asc, _createdAt asc){
    _id,
    name,
    "slug": slug.current,
    industry,
    platform,
    website,
    cover,
    gallery
  }
`);

/** Journal posts, newest first. */
export const POSTS_QUERY = defineQuery(`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc){
    _id,
    title,
    "slug": slug.current,
    category,
    excerpt,
    publishedAt,
    readTime,
    theme,
    coverImage,
    body,
    seoTitle,
    metaDescription,
    tags,
    faqs[]{question, answer}
  }
`);
