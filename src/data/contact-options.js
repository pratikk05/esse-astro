// Contact form choices, shared by the page (src/pages/contact.astro) and the server check
// (api/submit.js), so the server only accepts values the form actually offers.
// Placeholder ranges — replace with the real budget bands.
export const budgets = [
  { value: "under-5k", label: "Under $5,000" },
  { value: "5k-10k", label: "$5,000 – $10,000" },
  { value: "10k-25k", label: "$10,000 – $25,000" },
  { value: "25k-plus", label: "$25,000+" },
  { value: "unsure", label: "Not sure yet" },
];

/** "Branding & Website Design" → "branding-website-design" (the checkbox values). */
export const slug = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
