// Checks a deployed app: logins, privacy between learners, private storage, the tools' key, the partner agent.
// Prints PASS / FAIL lines only, never a secret. Usage, from web/:
//   npm run check -- <learner-id>                      (public checks + database + ElevenLabs)
//   LEARNER_PASSWORD=... npm run check -- <learner-id>  (also logs in as that learner)
// Needs APP_URL, DATABASE_URL, COACH_API_KEY and ELEVENLABS_API_KEY in web/.env.local.
import { neon } from "@neondatabase/serverless";
import { die, ID_RE } from "./lib.mjs";

const id = process.argv[2];
if (!id || !ID_RE.test(id)) die("Usage: npm run check -- <learner-id>");
const BASE = (process.env.APP_URL || "").replace(/\/$/, "");
if (!BASE.startsWith("http")) die("Set APP_URL in web/.env.local to the deployed site, e.g. https://your-app.vercel.app");
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
const results = [];
function check(name, ok) {
  results.push(!!ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}
const get = (path, opts = {}) => fetch(BASE + path, { redirect: "manual", ...opts });
const post = (path, body, opts = {}) =>
  fetch(BASE + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", ...(opts.headers ?? {}) }, body: JSON.stringify(body) });

check("login page loads", (await get("/login")).status === 200);
const home = await get("/");
check("pages need a login (redirect to /login)", [302, 307, 308].includes(home.status) && (home.headers.get("location") ?? "").includes("/login"));
// A wrong password counts toward the learner's lockout (5 in a row locks the login), so the real learner is only used
// here when LEARNER_PASSWORD is set: the successful login further down resets the count.
const probe = process.env.LEARNER_PASSWORD ? id : "nobody-here";
let t0 = Date.now();
const wrong = await post("/api/auth/login", { name: probe, password: "wrong-password-123" });
check("wrong password refused, with a delay", wrong.status === 401 && Date.now() - t0 > 900);
const wrongBody = await wrong.text();
t0 = Date.now();
const unknown = await post("/api/auth/login", { name: "nobody-here-either", password: "x" });
check("unknown name refused the same way (same status, text and delay)", unknown.status === 401 && (await unknown.text()) === wrongBody && Date.now() - t0 > 900);
const forged = await get("/", { headers: { cookie: `coach_session=${id}.1.${Date.now() + 86400000}.${"0".repeat(64)}` } });
check("forged session cookie sent to login", [302, 307, 308].includes(forged.status));
check("no login, no audio (401)", (await get(`/api/media?p=${encodeURIComponent(id + "/episodes/x.mp3")}`)).status === 401);
check("wrong tools key refused (401)", (await get(`/api/sync/cards?learner=${id}`, { headers: { authorization: "Bearer nope" } })).status === 401);
if (process.env.COACH_API_KEY) {
  const auth = { authorization: `Bearer ${process.env.COACH_API_KEY}` };
  check("tools key works for this learner", (await get(`/api/sync/cards?learner=${id}`, { headers: auth })).status === 200);
  check("tools key needs a learner (401)", (await get(`/api/sync/cards`, { headers: auth })).status === 401);
}

if (process.env.LEARNER_PASSWORD) {
  const r = await post("/api/auth/login", { name: id, password: process.env.LEARNER_PASSWORD });
  check("learner logs in", r.status === 200);
  const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
  const page = await get("/", { headers: { cookie } });
  check("home page loads for the learner", page.status === 200);
  check("a browser login can't use the tools API (401)", (await get(`/api/sync/cards?learner=${id}`, { headers: { cookie } })).status === 401);
  check("path tricks refused (404)", (await get(`/api/media?p=${encodeURIComponent(id + "/../other/x.mp3")}`, { headers: { cookie } })).status === 404);
  check("someone else's audio refused (404)", (await get(`/api/media?p=${encodeURIComponent("zz-other/episodes/x.mp3")}`, { headers: { cookie } })).status === 404);
  const talk = await post("/api/talk/start", { scenario: "free" }, { headers: { cookie } });
  const tj = await talk.json().catch(() => ({}));
  check("a call can start (ElevenLabs token for the partner)", talk.status === 200 && !!tj.token);
}

if (sql) {
  const [l] = await sql`select agent_id from learners where id = ${id}`;
  check("learner exists in the database", !!l);
  const bad = await sql`select count(*)::int as n from learners where password_hash not like 'pbkdf2$%'`;
  check("passwords stored as PBKDF2 hashes only", bad[0].n === 0);
  const cols = await sql`select count(*)::int as n from information_schema.columns
    where table_name = 'learners' and column_name in ('failed_logins', 'locked_until', 'session_version')`;
  check("login lockout and session version columns exist (npm run db:setup)", cols[0].n === 3);
  if (l?.agent_id && process.env.ELEVENLABS_API_KEY) {
    const a = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(l.agent_id)}`, { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } });
    const aj = await a.json().catch(() => ({}));
    check("partner agent found at ElevenLabs", a.status === 200);
    check("partner agent keeps no voice recordings", aj?.platform_settings?.privacy?.record_voice === false);
    check("partner agent is private (needs the app's token)", aj?.platform_settings?.auth?.enable_auth === true);
  } else {
    check("learner has a partner agent (npm run agent -- " + id + ")", false);
  }
}
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
