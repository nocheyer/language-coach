// Creates (or updates) the learner's conversation partner as an ElevenLabs conversational agent.
//   npm run agent -- <id>
// Reads learners/<id>/partner-prompt.md (made from languages/<code>/partner-prompt.md with the {single-brace}
// placeholders filled in) and learners/<id>/learner.json. Saves the new agent id into learner.json and, when the
// learner already has a login, into the database. Settings match what the app expects:
//   - the first message is the scene's opening line ({{opening}}, sent by the app at the start of each call)
//   - private agent (the app asks ElevenLabs for a one-time token per call), no voice recordings, 30-day transcripts
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { die, readLearner, readPack, stripComments, writeLearner } from "./lib.mjs";

const API = "https://api.elevenlabs.io";
const id = process.argv[2];
const { dir, cfg } = readLearner(id);
const pack = readPack(cfg.language);
const key = process.env.ELEVENLABS_API_KEY;
if (!key) die("ELEVENLABS_API_KEY is missing from web/.env.local.");

const promptPath = join(dir, "partner-prompt.md");
if (!existsSync(promptPath)) die(`No learners/${id}/partner-prompt.md yet. Copy languages/${cfg.language}/partner-prompt.md there and fill it in.`);
const prompt = stripComments(readFileSync(promptPath, "utf8"));
const left = prompt.match(/(?<!\{)\{[a-z_]+\}(?!\})/g);
if (left) die(`Fill in these placeholders in learners/${id}/partner-prompt.md first: ${[...new Set(left)].join(", ")}`);
for (const v of ["level", "mode_instructions", "week_focus", "phrases", "watch_errors"]) {
  if (!prompt.includes(`{{${v}}}`)) console.warn(`Note: the prompt doesn't use {{${v}}}; the app sends it on every call.`);
}

const partner = { ...pack.partner, ...(cfg.partner ?? {}) };
const body = {
  name: `${partner.name} (${pack.name} partner for ${cfg.name})`,
  conversation_config: {
    agent: {
      first_message: "{{opening}}",
      language: cfg.partner?.agent_language || cfg.language,
      prompt: { prompt, llm: cfg.partner?.llm || "gemini-2.5-flash", temperature: 0.7 },
      dynamic_variables: {
        dynamic_variable_placeholders: {
          level: cfg.level || "A2", mode_instructions: "-", week_focus: "-", phrases: "-", watch_errors: "-",
          opening: pack.scenarios[0]?.opening?.replace(/\{name\}/g, cfg.name).replace(/\{partner\}/g, partner.name) || "",
        },
      },
    },
    tts: { voice_id: partner.voice_id, model_id: "eleven_flash_v2_5" },
  },
  platform_settings: {
    auth: { enable_auth: true },
    privacy: { record_voice: false, retention_days: 30 },
  },
};

const agentId = cfg.partner?.agent_id;
const url = agentId ? `${API}/v1/convai/agents/${encodeURIComponent(agentId)}` : `${API}/v1/convai/agents/create`;
const r = await fetch(url, {
  method: agentId ? "PATCH" : "POST",
  headers: { "xi-api-key": key, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
if (!r.ok) die(`ElevenLabs said ${r.status}: ${(await r.text()).slice(0, 600)}`);
const out = agentId ? { agent_id: agentId } : await r.json();
if (!out.agent_id) die("ElevenLabs didn't return an agent id.");

cfg.partner = { ...(cfg.partner ?? {}), name: partner.name, voice_id: partner.voice_id, agent_id: out.agent_id };
writeLearner(dir, cfg);
console.log(`${agentId ? "Updated" : "Created"} ${partner.name}: agent ${out.agent_id} (saved in learners/${id}/learner.json).`);

if (process.env.DATABASE_URL) {
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`update learners set agent_id = ${out.agent_id}, partner_name = ${partner.name} where id = ${id} returning id`;
  console.log(rows.length ? "Saved the agent id to the learner's login." : `No login for "${id}" yet: run \`npm run learner -- ${id}\`.`);
}
