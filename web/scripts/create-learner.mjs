// Creates or updates a learner's login from learners/<id>/learner.json and learners/<id>/profile.md.
//   npm run learner -- <id>                    create, or update the profile without touching the password
//   npm run learner -- <id> --reset-password   set a new password, unlock the login, log out every device
// The password comes from LEARNER_PASSWORD if set (12+ characters); otherwise a random one is made and shown once.
// Change it any time in the app (Lessons tab > Change password). Only a PBKDF2 hash is stored, the same format
// src/lib/auth.ts checks.
import { pbkdf2Sync, randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { die, readLearner, readPack, stripComments, writeLearner } from "./lib.mjs";

const id = process.argv[2];
const reset = process.argv.includes("--reset-password");
const { dir, cfg } = readLearner(id);
const pack = readPack(cfg.language);
if (!process.env.DATABASE_URL) die("DATABASE_URL is missing from web/.env.local.");

const packs = readFileSync(new URL("../src/content/packs.ts", import.meta.url), "utf8");
if (!packs.includes(`"code": "${cfg.language}"`)) {
  console.warn(`Note: languages/${cfg.language} isn't in the app bundle yet. Run \`npm run content\` and redeploy.`);
}

const profilePath = join(dir, "profile.md");
const profile = existsSync(profilePath) ? stripComments(readFileSync(profilePath, "utf8")).replace(/^#.*\n+/, "") : "";
if (!profile) console.warn("Note: learners/" + id + "/profile.md is empty. The coach works better when it knows who you are.");

function hash(pw) {
  const salt = randomBytes(16);
  const it = 210000;
  return `pbkdf2$${it}$${salt.toString("base64")}$${pbkdf2Sync(pw, salt, it, 32, "sha256").toString("base64")}`;
}

const WORDS = ("river cloud lemon piano garden window harbor maple pepper candle meadow rocket violet ocean summer " +
  "forest silver orange pebble lantern island thunder breeze cherry falcon velvet canyon").split(" ");
const generated = !process.env.LEARNER_PASSWORD;
const password = process.env.LEARNER_PASSWORD || `${[0, 1, 2].map(() => WORDS[randomInt(WORDS.length)]).join("-")}-${randomInt(100, 1000)}`;
if (password.length < 12) die("LEARNER_PASSWORD must be at least 12 characters (the same rule as src/lib/auth.ts PASSWORD_MIN).");

const sql = neon(process.env.DATABASE_URL);
// The program start date drives the week plan in the app and the episode brief. Fix it in learner.json the first time.
if (!cfg.program_start) {
  cfg.program_start = new Date().toISOString().slice(0, 10);
  writeLearner(dir, cfg);
}
const partner = cfg.partner?.name || pack.partner.name;
const existing = await sql`select id from learners where id = ${id}`;
const isNew = existing.length === 0;
const values = {
  name: cfg.name, language: cfg.language, native: cfg.native_language || "English", level: cfg.level || "A2",
  partner, agent: cfg.partner?.agent_id || null, start: cfg.program_start,
};
if (isNew) {
  await sql`insert into learners (id, name, language, native_language, level, password_hash, partner_name, agent_id, program_start, profile)
            values (${id}, ${values.name}, ${values.language}, ${values.native}, ${values.level}, ${hash(password)}, ${partner},
                    ${values.agent}, ${values.start}, ${profile})`;
} else {
  await sql`update learners set name = ${values.name}, language = ${values.language}, native_language = ${values.native},
            level = ${values.level}, partner_name = ${partner}, agent_id = coalesce(${values.agent}, agent_id),
            program_start = ${values.start}, profile = ${profile} where id = ${id}`;
  if (reset) {
    await sql`update learners set password_hash = ${hash(password)}, session_version = session_version + 1,
              failed_logins = 0, locked_until = null where id = ${id}`;
  }
}
await sql`insert into kv (learner, k, v) values (${id}, 'level', ${JSON.stringify(values.level)}::jsonb) on conflict (learner, k) do nothing`;

console.log(`${isNew ? "Created" : "Updated"} learner "${id}" (${values.name}, ${pack.name}, partner ${partner}, starts ${values.start}).`);
if (!values.agent) console.log("No partner agent yet: run `npm run agent -- " + id + "` to create it.");
if ((isNew || reset) && generated) {
  console.log(`\nLog in with name "${values.name}" and this password (shown once, change it in the app under Lessons):\n\n    ${password}\n`);
} else if (isNew || reset) {
  console.log("Password set from LEARNER_PASSWORD.");
}
