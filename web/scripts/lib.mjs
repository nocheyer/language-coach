// Shared helpers for the setup scripts: find a learner's files and the language packs.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ID_RE = /^[a-z][a-z0-9_-]{1,30}$/;

export function die(msg) {
  console.error(msg);
  process.exit(1);
}

export function learnerDir(id) {
  if (!id || !ID_RE.test(id)) die(`Give a learner id (lowercase letters, numbers, - or _), e.g. npm run learner -- sam`);
  const dir = join(REPO, "learners", id);
  if (!existsSync(join(dir, "learner.json"))) die(`No learners/${id}/learner.json yet. Copy one from examples/ and fill it in.`);
  return dir;
}

export function readLearner(id) {
  const dir = learnerDir(id);
  const cfg = JSON.parse(readFileSync(join(dir, "learner.json"), "utf8"));
  if (cfg.id !== id) die(`learners/${id}/learner.json has "id": "${cfg.id}". It must match the folder name.`);
  return { dir, cfg };
}

export function writeLearner(dir, cfg) {
  writeFileSync(join(dir, "learner.json"), JSON.stringify(cfg, null, 2) + "\n");
}

export function readPack(code) {
  const f = join(REPO, "languages", code, "language.json");
  if (!existsSync(f)) die(`No language pack at languages/${code}/language.json. Make one from languages/_template.`);
  return JSON.parse(readFileSync(f, "utf8"));
}

/** Markdown without HTML comments (the guidance blocks at the top of templates). */
export function stripComments(md) {
  return md.replace(/<!--[\s\S]*?-->/g, "").trim();
}
