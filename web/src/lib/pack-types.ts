// The shape of a language pack (../languages/<code>/language.json, bundled into src/content/packs.ts).
// Strings with {name} or {partner} get the learner's or the partner's name at runtime.

export type Scenario = { id: string; label: string; brief: string; opening: string };
export type Week = { focus: string; scenes: string[] };
export type Voice = { voice_id: string; name: string; about: string };
export type Module = { slug: string; num: string; title: string; md: string };

export type PackUi = {
  appLabel: string;
  chapters: [string, string, string];
  hello: string;
  week: string;
  tabs: { today: string; talk: string; drill: string; feedback: string; learn: string };
  blocks: { listen: string; talk: string; drill: string; memo: string };
  call: string;
  talkTitle: string;
  partnerSpeaking: string;
  yourTurn: string;
  connecting: string;
  preparing: string;
  stuckHint: string;
  record: string;
  redo: string;
  send: string;
  partnerListening: string;
  retry: string;
  drillNew: string;
  drillReview: string;
  sayIt: string;
  listen: string;
  missed: string;
  knewIt: string;
  wellDone: string;
  nothingDue: string;
  practiceWith: string;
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
};

export type LanguagePack = {
  code: string;
  name: string;
  locale: string;
  native_speaker: string;
  memo_length: string;
  ui: PackUi;
  registers: Record<string, string>;
  episode_scene_line: string;
  no_errors_yet: string;
  scenarios: Scenario[];
  week_plan: Week[];
  after_plan_focus: string;
  voices: Record<string, Voice>;
  drill_voices: string[];
  partner: { name: string; persona: string; voice_id: string };
};
