// Local test of the Worker against `npm run dev` (local D1, Turnstile's always-pass test secret, Kit dry run).
const API = process.env.API || "http://127.0.0.1:8787";
const H = { "Content-Type": "application/json", Origin: "http://localhost:8080" };
const rnd = () => "t" + Math.random().toString(36).slice(2).padEnd(20, "x");
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${extra}`); if (!ok) fails++; };
const post = (b) => fetch(API + "/rate", { method: "POST", headers: H, body: JSON.stringify({ token: "XXXX.DUMMY.TOKEN", ...b }) });
const dir = "test-" + Date.now();

let r = await post({ director: dir, film: "film-a", a: 4, e: 5, r: 3, voter: rnd(), comment: "loved it" });
check("a rating is stored", r.status === 200, r.status);
r = await fetch(`${API}/scores?director=${dir}`, { headers: H });
let s = await r.json();
check("score hidden under 3 ratings", s.films.length === 0, JSON.stringify(s.films));
const v = rnd();
await post({ director: dir, film: "film-a", a: 2, e: 2, r: 2, voter: v });
await post({ director: dir, film: "film-a", a: 3, e: 3, r: 3, voter: v });            // same browser: replaces
await post({ director: dir, film: "film-a", a: 5, e: 4, r: 5, voter: rnd(), email: "Tester@Example.com", dispatch: true });
s = await (await fetch(`${API}/scores?director=${dir}`, { headers: H })).json();
const f = s.films[0] || {};
check("score shows at 3 ratings", s.films.length === 1 && f.count === 3, JSON.stringify(f));
check("same browser replaces its rating", f.a === 4 && f.e === 4, `a=${f.a} e=${f.e} (want 4, 4)`);
check("no emails or comments in scores", !JSON.stringify(s).match(/example|loved/i));
r = await post({ director: dir, film: "film-a", a: 1, e: 1, r: 1, voter: rnd(), email: "tester@example.com" });
check("one rating per email per film", r.status === 409, r.status);
r = await post({ director: dir, film: "film-a", a: 9, e: 1, r: 1, voter: rnd() });
check("rejects scores outside 1-5", r.status === 400, r.status);
r = await post({ director: "Bad Slug!", film: "x", a: 1, e: 1, r: 1, voter: rnd() });
check("rejects odd film ids", r.status === 400, r.status);
r = await post({ director: dir, film: "film-b", a: 3, e: 3, r: 3, voter: rnd(), email: "not-an-email" });
check("rejects a bad email", r.status === 400, r.status);
r = await fetch(`${API}/rate`, { method: "OPTIONS", headers: { Origin: "http://localhost:8080" } });
check("CORS for the site", r.headers.get("access-control-allow-origin") === "http://localhost:8080");
r = await fetch(`${API}/scores?director=${dir}`, { headers: { Origin: "https://evil.example" } });
check("CORS refuses other sites", r.headers.get("access-control-allow-origin") !== "https://evil.example");
process.exit(fails ? 1 : 0);
