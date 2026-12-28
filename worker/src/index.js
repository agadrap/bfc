// Bayley Film Club watch-along: members rate the films (A/E/R, 1-5 each) and the site shows the club's score.
//   POST /rate     a rating from the form (Turnstile-checked), optional email + Dispatch opt-in
//   GET  /scores   ?director=<slug>: per-film count and averages, only films with MIN_CLUB_RATINGS or more
// Emails and comments are never returned by any endpoint.

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

async function turnstileOk(token, ip, env) {
  if (!env.TURNSTILE_SECRET) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token || "");
  if (ip) form.append("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const out = await r.json().catch(() => ({}));
  return out.success === true;
}

async function joinDispatch(email, env) {
  // Kit's public form endpoint, the same one the site's newsletter form uses: Kit sends its own confirmation email.
  if (env.KIT_DRY_RUN === "1") { console.log("KIT_DRY_RUN: would subscribe", email.replace(/^(.).*@/, "$1***@")); return; }
  const body = new URLSearchParams({ email_address: email });
  const r = await fetch(`https://app.kit.com/forms/${env.KIT_FORM_ID}/subscriptions`, {
    method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
  });
  if (!r.ok) console.log("Kit subscription failed", r.status);
}

async function rate(req, env, ctx, h) {
  let d;
  try { d = await req.json(); } catch { return json({ error: "Send the form as JSON." }, 400, h); }
  const director = String(d.director || ""), film = String(d.film || ""), voter = String(d.voter || "");
  const [a, e, r] = [d.a, d.e, d.r].map((v) => Number(v));
  if (!SLUG.test(director) || !SLUG.test(film)) return json({ error: "Unknown film." }, 400, h);
  if (![a, e, r].every((v) => Number.isInteger(v) && v >= 1 && v <= 5)) return json({ error: "Pick 1 to 5 for each of A, E and R." }, 400, h);
  if (!/^[a-zA-Z0-9-]{16,64}$/.test(voter)) return json({ error: "Please reload the page and try again." }, 400, h);
  const comment = String(d.comment || "").trim().slice(0, 280) || null;
  const email = String(d.email || "").trim().toLowerCase() || null;
  if (email && !EMAIL.test(email)) return json({ error: "That email doesn't look right." }, 400, h);
  const optin = email && d.dispatch ? 1 : 0;

  if (!(await turnstileOk(d.token, req.headers.get("CF-Connecting-IP"), env)))
    return json({ error: "The bot check didn't go through. Please try again." }, 403, h);

  try {
    await env.DB.prepare(
      `INSERT INTO ratings (director_slug, film_slug, a, e, r, comment, email, dispatch_optin, voter)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (director_slug, film_slug, voter) DO UPDATE SET
         a = excluded.a, e = excluded.e, r = excluded.r, comment = excluded.comment,
         email = excluded.email, dispatch_optin = excluded.dispatch_optin,
         updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')`
    ).bind(director, film, a, e, r, comment, email, optin, voter).run();
  } catch (err) {
    if (String(err).includes("UNIQUE")) return json({ error: "That email has already rated this film." }, 409, h);
    throw err;
  }
  if (optin) ctx.waitUntil(joinDispatch(email, env));
  return json({ ok: true, dispatch: !!optin }, 200, h);
}

async function scores(req, env, h) {
  const director = new URL(req.url).searchParams.get("director") || "";
  if (!SLUG.test(director)) return json({ error: "Unknown director." }, 400, h);
  const min = Number(env.MIN_CLUB_RATINGS || 3);
  const { results } = await env.DB.prepare(
    `SELECT film_slug AS film, COUNT(*) AS count,
            ROUND(AVG(a), 1) AS a, ROUND(AVG(e), 1) AS e, ROUND(AVG(r), 1) AS r
       FROM ratings WHERE director_slug = ?1 GROUP BY film_slug HAVING COUNT(*) >= ?2`
  ).bind(director, min).all();
  return json({ director, min, films: results }, 200, { ...h, "Cache-Control": "public, max-age=60" });
}

export default {
  async fetch(req, env, ctx) {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const path = new URL(req.url).pathname;
    try {
      if (path === "/rate" && req.method === "POST") return await rate(req, env, ctx, h);
      if (path === "/scores" && req.method === "GET") return await scores(req, env, h);
      return json({ error: "Not found." }, 404, h);
    } catch (err) {
      console.log("error", String(err));
      return json({ error: "Something went wrong on our side. Please try again later." }, 500, h);
    }
  },
};
