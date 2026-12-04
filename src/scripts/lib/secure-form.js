// Browser side of the secure forms (contact + footer newsletter). The server side is
// src/server/forms.js (Cloudflare Worker route /api/submit).
//  • Cloudflare Turnstile loads only once someone starts using a form (no cost on page load) and stays
//    invisible for real visitors; it only shows a checkbox if Cloudflare is unsure.
//  • Each form carries a hidden honeypot field and the time since it was first touched.
// Public site key (safe in the browser). Dev uses Cloudflare's always-pass test key; the matching secret is
// TURNSTILE_SECRET_KEY on the Worker.
const SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? "1x00000000000000000000AA" : "0x4AAAAAAGf-DPPfJ7WEFEFb");
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loader = null;
const loadTurnstile = () =>
  (loader ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => { loader = null; reject(new Error("turnstile")); };
    document.head.append(s);
  }));

/**
 * Arms a form: Turnstile renders into `slot` on first interaction.
 * Returns { send(fields) } → { ok, status, fields? } from /api/submit.
 */
export function secureForm(form, { action, slot, theme = "dark" }) {
  let startedAt = 0;
  let widget = null;
  let token = "";
  let waiters = [];
  const settle = (t) => { token = t; waiters.splice(0).forEach((w) => w(t)); };

  const arm = async () => {
    if (startedAt) return;
    startedAt = performance.now();
    if (!SITE_KEY) return;
    try {
      const ts = await loadTurnstile();
      widget = ts.render(slot, {
        sitekey: SITE_KEY,
        action,
        theme,
        size: "flexible",
        appearance: "interaction-only",
        callback: settle,
        "expired-callback": () => { token = ""; ts.reset(widget); },
        "error-callback": () => { token = ""; },
      });
    } catch {
      /* script blocked: the server will refuse, and the form shows the error */
    }
  };
  ["focusin", "pointerdown", "keydown"].forEach((t) => form.addEventListener(t, arm, { once: true, passive: true }));

  const waitForToken = () =>
    token ? Promise.resolve(token) : new Promise((resolve) => {
      waiters.push(resolve);
      setTimeout(() => resolve(token), 10000);
    });

  return {
    async send(fields) {
      await arm();
      const t = await waitForToken();
      let res;
      try {
        res = await fetch("/api/submit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            form: action,
            fields,
            token: t,
            hp: form.querySelector("[data-hp]")?.value || "",
            elapsed: Math.round(performance.now() - startedAt),
            page: location.href,
          }),
        });
      } catch {
        return { ok: false, status: 0 };
      }
      // tokens are single-use: get a fresh one for the next submit
      token = "";
      if (widget !== null) window.turnstile?.reset(widget);
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok && data.ok === true, status: res.status, fields: data.fields || [] };
    },
  };
}

/** Short, human message for a failed submit. */
export function failureMessage(status) {
  if (status === 429) return "Too many attempts. Please try again in a few minutes.";
  if (status === 403) return "We couldn't verify the request. Please refresh the page and try again.";
  if (status === 400) return "Please check the highlighted fields.";
  return "Something went wrong sending this. Please try again.";
}
