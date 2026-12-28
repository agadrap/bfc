# bfc-ratings: the watch-along Worker

A Cloudflare Worker and a D1 database behind the rating form on bayleyfilmclub.com.
The site itself stays on GitHub Pages; the Worker answers at `api.bayleyfilmclub.com`.

- `POST /rate`: one rating (A/E/R 1-5, optional comment, optional email, Dispatch tick box).
  Checked by Turnstile. One rating per film per browser (re-rating replaces it) and per email.
  If the box is ticked, the email goes to Kit's public form 9861481, and Kit sends its usual confirmation.
- `GET /scores?director=<slug>`: per-film count and averages, only for films with 3+ ratings.
  No endpoint ever returns emails or comments.

## One-time setup (Aga, about 15 minutes)

Run these from this `worker/` folder.

1. `npm install`, then `npx wrangler login` if wrangler isn't signed in already.
2. Create the database: `npx wrangler d1 create bfc-ratings`. Copy the `database_id` it prints into
   `wrangler.toml`. That id isn't a secret.
3. Create the table: `npx wrangler d1 execute bfc-ratings --remote --file=schema.sql`
4. Turnstile: in the Cloudflare dashboard, go to **Turnstile**, then **Add widget**. Name it "BFC ratings",
   add the hostnames `bayleyfilmclub.com` and `www.bayleyfilmclub.com`, choose **Managed**, then **Create**.
   - The **site key** is public: it goes in `src/_data/watchAlong.js` (`turnstileSiteKey`).
   - The **secret key** is not: type `npx wrangler secret put TURNSTILE_SECRET` and paste it at the prompt.
     Never put it in a file or a chat.
5. Deploy the Worker: `npx wrangler deploy`. This also creates `api.bayleyfilmclub.com`, because the
   domain's DNS is already on Cloudflare.
6. Put the site key in `src/_data/watchAlong.js` and merge. The form, the club score and the script
   only appear once that key is set, so merging before this step changes nothing visible.

## Reading the ratings (read-only, for Aga and Jarvis)

Newest 20 ratings, with comments:

    npx wrangler d1 execute bfc-ratings --remote --command "SELECT created_at, director_slug, film_slug, a, e, r, comment, dispatch_optin FROM ratings ORDER BY id DESC LIMIT 20"

The club's averages per film:

    npx wrangler d1 execute bfc-ratings --remote --command "SELECT director_slug, film_slug, COUNT(*) n, ROUND(AVG(a),1) a, ROUND(AVG(e),1) e, ROUND(AVG(r),1) r FROM ratings GROUP BY 1,2 ORDER BY 1,2"

Emails are only needed for a deletion request. Deleting a row is a write, so only Aga does it.

## Local test (no Cloudflare account needed)

    printf 'TURNSTILE_SECRET=1x0000000000000000000000000000000AA\nKIT_DRY_RUN=1\nALLOWED_ORIGINS=http://localhost:8080\n' > .dev.vars
    npm run db:local && npm run dev        # Worker on :8787, local database
    npm test                               # 11 checks against it

The site against the local Worker (run from the repo root):

    BFC_API=http://127.0.0.1:8787 BFC_TURNSTILE=1x00000000000000000000AA npx @11ty/eleventy --serve

`1x000…AA` are Cloudflare's public always-pass Turnstile test keys. `KIT_DRY_RUN=1` logs the Kit
sign-up instead of sending it.
