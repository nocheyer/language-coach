import { sql, type Feedback } from "@/lib/db";
import { fill, pack, strings } from "@/lib/i18n";
import type { Learner } from "@/lib/learner";
import { scenariosFor } from "@/lib/scenarios";
import { addCard, dueForDrill } from "@/lib/srs";
import { programWeek } from "@/lib/time";

// The week plan lives in the language pack (`week_plan` in ../languages/<code>/language.json) and mirrors that pack's
// curriculum/00-index.md. After the plan: native speed (`after_plan_focus`).
export function weekFocus(learner: Pick<Learner, "language" | "program_start">, today: string) {
  const w = programWeek(today, learner.program_start);
  const p = pack(learner.language);
  if (w > p.week_plan.length) return { week: w, focus: p.after_plan_focus, scenes: [] as string[] };
  return { week: w, ...p.week_plan[w - 1] };
}

/** The dynamic variables the partner agent's prompt expects (the same names in every language). */
export async function talkVariables(learner: Learner, today: string, scenarioId: string, episodeScene?: string, episodePrompt?: string) {
  const p = pack(learner.language);
  const list = scenariosFor(learner.language, learner.name, learner.partner_name);
  const sc = list.find((s) => s.id === scenarioId) ?? list[0];
  const { focus } = weekFocus(learner, today);
  const due = await dueForDrill(learner.id, today, 8, 3);
  const tags = (await sql`select feedback->'error_tags' as t from sessions where learner = ${learner.id} and kind in ('memo','talk')
                          and status = 'done' order by created_at desc limit 6`) as { t: string[] | null }[];
  const errs = Array.from(new Set(tags.flatMap((r) => r.t ?? []))).slice(0, 6);
  let brief = sc.brief;
  if (sc.id === "episode" && episodeScene) brief += fill(p.episode_scene_line, { scene: episodeScene, prompt: episodePrompt ?? "" });
  return {
    level: learner.level,
    mode_instructions: brief,
    week_focus: focus,
    phrases: due.map((c) => c.target).join(" / ") || "-",
    watch_errors: errs.join(" ; ") || p.no_errors_yet,
    opening: sc.opening,
  };
}

const READING = `When a word is unclear or mangled, prefer the reading that fits their life. If you're not sure what they
meant, say so in gist or summary and give both readings instead of guessing.`;

const FIELDS = (native: string, langName: string) => `In every JSON field named "target", write ${langName}. In every field named
"native", write ${native}.`;

const LEVELS = "A1|A1+|A2-|A2|A2+|B1-|B1|B1+|B2-|B2|B2+|C1";
const REGS = "neutral|familiar|slang|vulgar";

export const MEMO_PROMPT = (l: Learner, context: string) => {
  const s = strings(l.language);
  return `You are an expert ${s.langName} teacher coaching an adult learner whose native language is ${l.native_language}.
About them: ${l.profile}
Their current speaking level is about ${l.level}. ${READING}
Below is a voice memo of them speaking ${s.langName}.${context}

Listen carefully to the AUDIO (not just the words). Be encouraging but honest and specific. Write all explanations in
plain, simple ${l.native_language}. ${FIELDS(l.native_language, s.langName)}
Return ONLY JSON:
{
 "verbatim": "exactly what they said, keeping mistakes, words from other languages, false starts and hesitations; mark unclear bits [?]",
 "gist": "what they were trying to say, in ${l.native_language}, 1-2 sentences",
 "natural_version": "how ${s.native} their age would say the same things out loud: same ideas, natural spoken style, only one notch above their level",
 "corrections": [{"said": "...", "better": "...", "why": "short plain reason", "type": "grammar|gender|tense|vocab|calque|word-order|register|missing-word"}],
 "pronunciation": [{"word": "...", "issue": "what you heard vs what it should sound like", "tip": "a concrete mouth/ear tip", "sound": "short label"}],
 "fluency": {"est_words_per_min": 0, "hesitations": 0, "native_fillers": ["filler sounds or words from their native language"], "comment": "..."},
 "did_well": ["2-3 specific things they did well, quote them"],
 "level_estimate": {"cefr_speaking": "${LEVELS}", "why": "..."},
 "new_cards": [{"target": "a useful ${s.langName} chunk they reached for or should have had", "native": "...", "register": "${REGS}"}],
 "one_focus": "the single most valuable thing to fix next, with a 1-line drill",
 "error_tags": ["short recurring-pattern labels"]
}
At most 8 corrections (the ones that matter most for being understood and sounding natural), 4 pronunciation notes,
4 new_cards. If the audio is silent or not in ${s.langName}, say so in one_focus and leave the lists empty.`;
};

export const RECAP_PROMPT = (l: Learner, transcript: string, scenario: string) => {
  const s = strings(l.language);
  return `You are an expert ${s.langName} teacher. The learner (native language: ${l.native_language}; about them: ${l.profile};
level about ${l.level}) just had a voice conversation in ${s.langName} with an AI partner (${l.partner_name}) in the scene
"${scenario}". Below is the transcript from speech recognition: "LEARNER" lines are theirs, "PARTNER" lines are
${l.partner_name}'s. Speech recognition may have smoothed or garbled some of their words, so judge what's visible and
don't invent errors. ${READING}

${transcript}

Write all explanations in plain, simple ${l.native_language}. ${FIELDS(l.native_language, s.langName)}
Return ONLY JSON:
{
 "summary": "2 sentences: what you talked about and how it went",
 "did_well": ["2-3 specific things, quote them"],
 "corrections": [{"said": "their words", "better": "what ${s.native} would say", "why": "short reason", "type": "grammar|gender|tense|vocab|calque|word-order|register|missing-word"}],
 "new_cards": [{"target": "a reusable ${s.langName} chunk: something ${l.partner_name} said that they should steal, or something they lacked", "native": "...", "register": "${REGS}"}],
 "level_estimate": {"cefr_speaking": "${LEVELS}", "why": "..."},
 "talk_share_pct": 0,
 "one_focus": "the single most valuable thing to work on next, with a 1-line drill",
 "error_tags": ["short recurring-pattern labels"]
}
At most 6 corrections and 5 new_cards. talk_share_pct = the learner's share of the words spoken (0-100).`;
};

export const ASK_PROMPT = (l: Learner, q: string) => {
  const s = strings(l.language);
  return `You are a friendly ${s.langName} tutor helping a learner whose native language is ${l.native_language} (level
${l.level}, wants conversational spoken ${s.langName} and slang). They ask: "${q}"

They may ask what a word or expression means, how to say something, the difference between two things, or a culture
question. Answer for spoken, everyday ${s.langName}. Mark register (neutral, familiar, slang, vulgar) and who uses it.
Give 1-2 short natural example sentences with a translation. Keep it short, in plain ${l.native_language}.
${FIELDS(l.native_language, s.langName)}
Return ONLY JSON:
{"answer_md": "markdown, max ~120 words", "cards": [{"target": "reusable ${s.langName} phrase worth adding to their deck", "native": "...", "register": "${REGS}"}]}
At most 3 cards.`;
};

/** Store a reviewed memo or talk and add its phrases to the learner's deck. Returns added card ids. */
export async function recordFeedback(learner: string, id: string, fb: Feedback, today: string, source: string) {
  const added: string[] = [];
  for (const c of (fb.new_cards ?? []).slice(0, 5)) {
    if (!c?.target || !c?.native) continue;
    const r = await addCard(learner, { target: c.target, native: c.native, register: c.register, tags: [source], source: `${source} ${today}`, note: `from your ${source}` }, today);
    if (r.added) added.push(r.id);
  }
  await sql`update sessions set feedback = ${JSON.stringify(fb)}::jsonb, status = 'done' where learner = ${learner} and id = ${id}`;
  return added;
}
