// Logs a learner out on every device: bumps learners.session_version, so every existing session cookie stops working
// (the app checks the version on every page and API call). The password stays the same; to change it as well, use
// `npm run learner -- <id> --reset-password`. Usage, from web/:  npm run logout-everywhere -- <learner-id>
// Needs DATABASE_URL in web/.env.local.
import { neon } from "@neondatabase/serverless";
import { die, ID_RE } from "./lib.mjs";

const id = process.argv[2];
if (!id || !ID_RE.test(id)) die("Usage: npm run logout-everywhere -- <learner-id>");
if (!process.env.DATABASE_URL) die("DATABASE_URL is missing from web/.env.local.");
const sql = neon(process.env.DATABASE_URL);
const rows = await sql`update learners set session_version = session_version + 1 where id = ${id} returning session_version`;
if (!rows.length) die(`No learner "${id}" in the database.`);
console.log(`Logged "${id}" out everywhere (session version is now ${rows[0].session_version}). They log in again with the same password.`);
