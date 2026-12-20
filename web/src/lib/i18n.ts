// UI words in the language being learned (labels), with English for anything instructional. The words come from the
// learner's language pack (../languages/<code>/language.json); add a language by adding a pack.
import { PACKS } from "@/content/packs";
import type { LanguagePack } from "@/lib/pack-types";

/** A language code with a pack in ../languages, e.g. "fr". */
export type Lang = string;

/** Fills {name}, {partner}, {scene}... in a pack string. Unknown placeholders stay as they are. */
export function fill(s: string, vars: Record<string, string | undefined>) {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

export function pack(lang: Lang): LanguagePack {
  return PACKS[lang] ?? Object.values(PACKS)[0];
}

export type Strings = {
  appName: string;
  chapters: [string, string, string];
  memoLength: string;
  langName: string;
  native: string; // "a Parisian" / "an Italian"
  locale: string;
  hello: (name: string) => string;
  week: string;
  tabs: { today: string; talk: string; drill: string; feedback: string; learn: string };
  blocks: { listen: string; talk: string; drill: string; memo: string };
  call: (partner: string) => string;
  talkTitle: (partner: string) => string;
  partnerSpeaking: (partner: string) => string;
  yourTurn: string;
  connecting: string;
  preparing: (partner: string) => string;
  stuckHint: string;
  record: string;
  redo: string;
  send: string;
  partnerListening: (partner: string) => string;
  retry: string;
  drillNew: string;
  drillReview: string;
  sayIt: string;
  listen: string;
  missed: string;
  knewIt: string;
  wellDone: string;
  nothingDue: string;
  practiceWith: (partner: string) => string;
  feedbackTitle: string;
  didWell: string;
  corrections: string;
  pronunciation: string;
  fluency: string;
  you: string;
  learnTitle: string;
  level: string;
  previousEpisodes: string;
  steal: string;
  yourTurnPrompt: string;
  logout: string;
  askPlaceholder: string;
  /** Short labels for card registers (familiar, slang, vulgar). Neutral has none. */
  register: Record<string, string>;
};

export function strings(lang: Lang): Strings {
  const p = pack(lang);
  const u = p.ui;
  const withName = (s: string) => (name: string) => fill(s, { name });
  const withPartner = (s: string) => (partner: string) => fill(s, { partner });
  return {
    ...u,
    appName: u.appLabel,
    memoLength: p.memo_length,
    langName: p.name,
    native: p.native_speaker,
    locale: p.locale,
    hello: withName(u.hello),
    call: withPartner(u.call),
    talkTitle: withPartner(u.talkTitle),
    partnerSpeaking: withPartner(u.partnerSpeaking),
    preparing: withPartner(u.preparing),
    partnerListening: withPartner(u.partnerListening),
    practiceWith: withPartner(u.practiceWith),
    register: p.registers,
  };
}
