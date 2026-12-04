// Cloudflare Worker entry (wrangler.jsonc). Static pages come from dist/ (the ASSETS binding);
// only /api/* runs here.
import { handleSubmit } from "./forms.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/submit") return handleSubmit(request, env);
    if (pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
