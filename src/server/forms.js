// Secure form handling for the contact form and the footer newsletter (runs on Cloudflare). Nothing secret ever reaches the browser: the HubSpot private-app token and
// the Turnstile secret are server-side environment variables.
// Entry: src/server/worker.js (Cloudflare Worker, see wrangler.jsonc).
//
// Every submission must pass, in order:
//   1. POST + JSON only, from an allowed origin (your own domains), body ≤ 8 KB
//   2. rate limit: ≤ 5 submissions per visitor per 10 minutes (per edge instance; add a Cloudflare
//      WAF rate-limiting rule on /api/submit for a hard global limit)
//   3. honeypot field empty + a human-plausible fill time
//   4. Cloudflare Turnstile token verified with Cloudflare (single-use, right action, right hostname)
//   5. strict validation: known fields only, types, lengths, real e-mail, budget/services from the lists
// …and only then is it sent to HubSpot's *secure* form-submission endpoint.
//
// Environment (Cloudflare → Workers & Pages → esse-astro → Settings → Variables and Secrets):
//   HUBSPOT_PORTAL_ID, HUBSPOT_REGION (e.g. "na2"), HUBSPOT_CONTACT_FORM_ID, HUBSPOT_PRIVATE_APP_TOKEN (optional),
//   HUBSPOT_NEWSLETTER_FORM_ID, TURNSTILE_SECRET_KEY (secret), ALLOWED_ORIGINS (comma list, optional)
import { budgets, slug } from "../data/contact-options.js";
import { services } from "../scripts/modules/uniflow-services/data.js";

const BUDGETS = new Map(budgets.map((b) => [b.value, b.label]));
const SERVICES = new Map(services.map((s) => [slug(s.title), s.title]));
const CONTACT_METHODS = new Set(["email", "phone", "whatsapp"]);
const MAX_BODY = 8 * 1024;
const RATE = { limit: 5, windowMs: 10 * 60 * 1000 };
const MIN_FILL_MS = { contact: 3000, newsletter: 1200 };
const DEFAULT_ORIGINS = ["http://localhost:4321", "http://127.0.0.1:4321"];
// Cloudflare's documented always-pass test secret: only ever used for local development
const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";

// ---- helpers -----------------------------------------------------------------------------------
const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

/** Trim, collapse whitespace (keep newlines in long text), strip control characters. */
const clean = (v, { multiline = false } = {}) => {
  if (typeof v !== "string") return "";
  let s = v.normalize("NFKC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\uFEFF]/g, "");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  return s.trim();
};
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const isEmail = (s) => s.length <= 254 && EMAIL.test(s) && !s.includes("..");
const PHONE = /^[+()\d\s.-]{6,24}$/;

// best-effort per-instance limiter (Cloudflare reuses isolates, so this catches bursts)
const hits = new Map();
function rateLimited(key, now) {
  const recent = (hits.get(key) || []).filter((t) => now - t < RATE.windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > RATE.windowMs) hits.delete(k);
  return recent.length > RATE.limit;
}

function allowedOrigins(env, request) {
  const list = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  // same-origin deploys (production, *.pages.dev previews) are always allowed
  const self = new URL(request.url).origin;
  return new Set([...list, ...DEFAULT_ORIGINS, self]);
}

async function verifyTurnstile(env, token, ip, action, hostnames) {
  const secret = env.TURNSTILE_SECRET_KEY || (env.DEV === "1" ? TURNSTILE_TEST_SECRET : "");
  if (!secret || typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const out = await r.json();
    if (!out.success) return false;
    if (secret === TURNSTILE_TEST_SECRET) return true; // test keys don't report action/hostname
    return out.action === action && hostnames.has(out.hostname);
  } catch {
    return false;
  }
}

// ---- validation --------------------------------------------------------------------------------
function validate(form, f) {
  const errors = [];
  const email = clean(f.email).toLowerCase();
  if (!isEmail(email)) errors.push("email");
  if (form === "newsletter") return { errors, data: { email } };

  const name = clean(f.name);
  if (name.length < 2 || name.length > 100) errors.push("name");
  const company = clean(f.contact);
  if (company.length < 2 || company.length > 150) errors.push("contact");
  const phone = clean(f.phone);
  if (phone && !PHONE.test(phone)) errors.push("phone");
  const method = clean(f.method).toLowerCase();
  if (method && !CONTACT_METHODS.has(method)) errors.push("method");
  const budget = clean(f.budget);
  if (!BUDGETS.has(budget)) errors.push("budget");
  const picked = Array.isArray(f.services) ? f.services : [];
  if (picked.length > SERVICES.size || picked.some((s) => !SERVICES.has(s))) errors.push("services");
  const message = clean(f.message, { multiline: true });
  if (message.length > 5000) errors.push("message");

  return { errors, data: { name, email, company, phone, method, budget, services: picked, message } };
}

// ---- HubSpot -----------------------------------------------------------------------------------
function hubspotFields(form, d) {
  const field = (name, value) => ({ objectTypeId: "0-1", name, value });
  if (form === "newsletter") return [field("email", d.email)];
  const [firstname, ...rest] = d.name.split(" ");
  const isUrl = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(d.company);
  const details = [
    `Budget: ${BUDGETS.get(d.budget)}`,
    d.services.length ? `Services: ${d.services.map((s) => SERVICES.get(s)).join(", ")}` : "",
    d.method ? `Preferred contact: ${d.method}` : "",
    d.message ? `\n${d.message}` : "",
  ].filter(Boolean).join("\n");
  return [
    field("email", d.email),
    field("firstname", firstname),
    ...(rest.length ? [field("lastname", rest.join(" "))] : []),
    ...(d.phone ? [field("phone", d.phone)] : []),
    field(isUrl ? "website" : "company", d.company),
    field("message", details),
  ];
}

// With a private-app token: HubSpot's authenticated "secure" endpoint. Without one: the standard endpoint
// (portal + form IDs only, which never leave the server, so the browser can't reach HubSpot directly).
async function sendToHubSpot(env, form, data, context) {
  const formId = form === "newsletter" ? env.HUBSPOT_NEWSLETTER_FORM_ID : env.HUBSPOT_CONTACT_FORM_ID;
  if (!env.HUBSPOT_PORTAL_ID || !formId) return { ok: false, status: 503 };
  const token = env.HUBSPOT_PRIVATE_APP_TOKEN;
  const ids = `${encodeURIComponent(env.HUBSPOT_PORTAL_ID)}/${encodeURIComponent(formId)}`;
  // HubSpot data-hosting region ("na2", "eu1", …; empty = na1) picks the API host
  const region = String(env.HUBSPOT_REGION || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const host = region && region !== "na1" ? `api-${region}.hsforms.com` : "api.hsforms.com";
  const url = `https://${host}/submissions/v3/integration/${token ? "secure/submit" : "submit"}/${ids}`;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ submittedAt: Date.now(), fields: hubspotFields(form, data), context }),
    });
    if (!r.ok) console.error("[forms] HubSpot rejected the submission", r.status, (await r.text()).slice(0, 300));
    return { ok: r.ok, status: r.status };
  } catch (e) {
    console.error("[forms] HubSpot unreachable", e?.message);
    return { ok: false, status: 502 };
  }
}

// ---- entry -------------------------------------------------------------------------------------
export async function handleSubmit(request, env, now = Date.now()) {
  if (request.method !== "POST") return json(405, { error: "method" });

  const origins = allowedOrigins(env, request);
  const origin = request.headers.get("origin");
  if (!origin || !origins.has(origin)) return json(403, { error: "origin" });
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return json(415, { error: "type" });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, { error: "size" });
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: "json" }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "json" });

  const form = body.form;
  if (form !== "contact" && form !== "newsletter") return json(400, { error: "form" });

  const ip = request.headers.get("cf-connecting-ip") || "";
  if (rateLimited(`${ip}|${form}`, now)) return json(429, { error: "rate" });

  // Bots: a filled honeypot or an instant submit gets a fake "ok" so they learn nothing.
  const elapsed = Number(body.elapsed);
  if (body.hp || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS[form] || elapsed > 86_400_000) return json(200, { ok: true });

  const hostnames = new Set([...origins].map((o) => { try { return new URL(o).hostname; } catch { return ""; } }));
  if (!(await verifyTurnstile(env, body.token, ip, form, hostnames))) return json(403, { error: "verify" });

  const { errors, data } = validate(form, body.fields && typeof body.fields === "object" ? body.fields : {});
  if (errors.length) return json(400, { error: "invalid", fields: errors });

  const page = clean(body.page).slice(0, 500);
  const context = {
    pageUri: page.startsWith("http") ? page : new URL(request.url).origin,
    pageName: form === "newsletter" ? "Newsletter (footer)" : "Contact",
    ...(ip ? { ipAddress: ip } : {}),
  };
  // HubSpot visitor cookie (set by the HubSpot tracking code): ties the submission to a real browsing session
  const hutk = /(?:^|;\s*)hubspotutk=([a-f0-9]{32})/i.exec(request.headers.get("cookie") || "")?.[1];
  if (hutk) context.hutk = hutk;
  const sent = await sendToHubSpot(env, form, data, context);
  if (!sent.ok) return json(sent.status === 503 ? 503 : 502, { error: "upstream" });
  return json(200, { ok: true });
}
