// Blog categories, in the order of the Category dropdown in Sanity (studio/schemaTypes/documents/post.ts).
// Keep the two lists in sync: the blog filters show these in this order (only those that have posts).
export const CATEGORIES = [
  "Web Development",
  "Web Design",
  "Branding",
  "Ecommerce",
  "SEO & Performance",
  "Website Migration",
  "Web Apps",
  "3D & Motion",
  "AI & Workflow",
  "Case Studies",
  "Studio Notes",
] as const;

/** "SEO & Performance" → "seo-performance" (used in ?topic= links) */
export const categorySlug = (c: string) => c.toLowerCase().replace(/&/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
