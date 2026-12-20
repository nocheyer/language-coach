// Creates the tables in db/schema.sql (safe to run again). Usage, from web/: npm run db:setup
// Needs DATABASE_URL in web/.env.local (the Neon connection string).
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing from web/.env.local. Copy it from Neon (Dashboard > Connect).");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);
const text = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
const statements = text.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);
for (const s of statements) await sql.query(s);
const tables = await sql.query(
  "select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1) order by 1",
  [["cards", "episodes", "kv", "learners", "sessions"]]
);
console.log(`Database ready: ${tables.map((t) => t.table_name).join(", ")}`);
