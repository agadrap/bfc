// Watch-along settings. The form only appears once turnstileSiteKey is set, so the site can ship before
// Cloudflare is set up. For a local test: BFC_API=http://127.0.0.1:8787 BFC_TURNSTILE=1x00000000000000000000AA npm run serve
// (1x000…AA is Cloudflare's public always-pass test key).
module.exports = {
  api: process.env.BFC_API || "https://api.bayleyfilmclub.com",
  turnstileSiteKey: process.env.BFC_TURNSTILE || "",
  minClubRatings: 3,
};
