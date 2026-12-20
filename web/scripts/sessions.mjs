// Prints a learner's recent sessions (calls, memos, drills, listens) as JSON, for the weekly review in Claude Code.
// Usage, from web/:  npm run sessions -- <learner-id> [days=7]
// Needs DATABASE_URL in web/.env.local. Transcripts are left out; feedback is included.
import { neon } from "@neondatabase/serverless";
import { die, ID_RE } from "./lib.mjs";

const id = process.argv[2];
const days = Number(process.argv[3] ?? 7);
if (!id || !ID_RE.test(id)) die("Usage: npm run sessions -- <learner-id> [days]");
if (!Number.isFinite(days) || days < 1 || days > 365) die("days must be between 1 and 365");
if (!process.env.DATABASE_URL) die("Set DATABASE_URL in web/.env.local");
const sql = neon(process.env.DATABASE_URL);
const rows = await sql`select kind, title, created_at, duration_s, status, prompt, feedback
  from sessions where learner = ${id} and kind <> 'ask' and created_at > now() - make_interval(days => ${days})
  order by created_at desc`;
const summary = {};
for (const r of rows) {
  const s = (summary[r.kind] ??= { count: 0, minutes: 0 });
  s.count += 1;
  s.minutes += Math.round((r.duration_s ?? 0) / 6) / 10;
}
console.log(JSON.stringify({ learner: id, days, summary, sessions: rows }, null, 1));
