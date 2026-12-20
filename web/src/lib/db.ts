import { neon } from "@neondatabase/serverless";

let _sql: ReturnType<typeof neon> | null = null;

/** Tagged-template SQL against the app's Postgres database (Neon). Schema: db/schema.sql. */
export function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL not set");
    _sql = neon(url);
  }
  return _sql(strings, ...values) as Promise<Record<string, unknown>[]>;
}

// Field names used everywhere (database, episode scripts, AI answers):
//   target = text in the language being learned; native = the same thing in the learner's own language.
//   register = neutral | familiar | slang | vulgar.

export type Card = {
  id: string;
  target: string;
  native: string;
  note: string;
  register: string;
  tags: string[];
  source: string;
  added: string;
  step: number;
  due: string;
  reviews: number;
  misses: number;
  last: string | null;
  audio_url: string | null;
};

export type Episode = {
  date: string;
  title: string;
  level: string | null;
  scene: string | null;
  module: string | null;
  script: EpisodeScript;
  audio_url: string | null;
  duration_s: number | null;
  drilled: string[];
};

export type EpisodeScript = {
  date: string;
  title: string;
  level?: string;
  scene?: string;
  names?: Record<string, string>;
  dialogue: { speaker: string; target: string; native?: string }[];
  notes?: { target: string; native: string; register?: string; why?: string }[];
  new_cards?: { target: string; native: string; register?: string }[];
  speaking_prompt?: { target: string; native?: string; useful?: string[] };
  chapters?: { dialogue?: number; shadow?: number; drill?: number };
  drilled?: string[];
};

export type Session = {
  id: string;
  created_at: string;
  kind: "memo" | "talk" | "drill" | "listen" | "ask";
  title: string | null;
  prompt: string | null;
  audio_url: string | null;
  conversation_id: string | null;
  duration_s: number | null;
  status: string;
  transcript: unknown;
  feedback: Feedback | null;
  error: string | null;
};

export type Feedback = {
  verbatim?: string;
  gist?: string;
  summary?: string;
  natural_version?: string;
  corrections?: { said: string; better: string; why: string; type?: string }[];
  pronunciation?: { word: string; issue: string; tip: string; sound?: string }[];
  fluency?: { est_words_per_min?: number; hesitations?: number; native_fillers?: string[]; comment?: string };
  did_well?: string[];
  level_estimate?: { cefr_speaking: string; why: string };
  new_cards?: { target: string; native: string; register?: string }[];
  one_focus?: string;
  error_tags?: string[];
  talk_share_pct?: number;
  drill?: { right: number; wrong: number };
  _model?: string;
};

export async function getKv<T>(learner: string, k: string, fallback: T): Promise<T> {
  const rows = await sql`select v from kv where learner = ${learner} and k = ${k}`;
  return rows.length ? (rows[0].v as T) : fallback;
}

export async function setKv(learner: string, k: string, v: unknown) {
  await sql`insert into kv (learner, k, v, updated_at) values (${learner}, ${k}, ${JSON.stringify(v)}::jsonb, now())
            on conflict (learner, k) do update set v = excluded.v, updated_at = now()`;
}
