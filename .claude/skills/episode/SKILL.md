---
name: episode
description: Write today's listening episode script for a learner (learners/<id>/episodes/<date>/script.json) from the brief that tools/daily.py prepares. Use when the daily job asks for an episode, or when the user says "make today's episode", "write an episode about ...", or "redo today's episode".
---

# Writing a daily episode

`tools/daily.py` runs this every morning through headless Claude Code. You only read and write files here. The
renderer (`tools/episode.py`) turns your script into audio afterwards.

## Read first

1. `learners/<id>/episodes/<date>/brief.json`: who the learner is (`name`, `language_name`, `native_language`), their
   `level`, `program_week`, `week_focus`, `dialect`, `trip`, `learner_voice`, the `voices` you may use, phrases due for
   review, recent feedback and errors, and recent episodes.
2. `learners/<id>/profile.md`: their background, work, interests and goals, so the scene fits their life.
3. `languages/<language>/curriculum/00-index.md` (what this program week focuses on) and the module it points to.
4. `languages/<language>/episode-notes.md`: the rules for this language (spoken style, register, good scenes, size
   changes for beginners). When it disagrees with this file, the language notes win.

## What makes a good episode

- **One real scene** the learner could actually be in, drawn from their profile: a café, a dinner with friends, a
  taxi, a phone call to book a table, a voice note from a friend, a market, a work event, a trip from `brief.trip`.
  Never a classroom dialogue, never "Hello, my name is Peter, I am 25 years old".
- **The language as people speak it**, with the fillers, contractions and slang a native speaker of that age uses in
  that scene. Register stays believable: a waiter is polite, friends are casual.
- **Level: a notch above.** Mostly things they can follow, plus 5 to 8 new expressions. Use `brief.level` and the
  latest `level_estimate` in `recent_feedback`. Early on: short lines, clear turns. As the level rises: longer turns,
  faster exchanges, interruptions, more slang, freer translations.
- **Recycle.** Weave in 3 to 6 of `brief.due_reviews_to_reuse` naturally (not word for word). When feedback or
  `recent_errors` flag a pattern, have a native speaker model the right form in the scene.
- **The learner is often a character**, voiced by `brief.learner_voice` and named with their name in `names`, so the
  lines they hear are lines they can steal. Their own lines stay a little simpler than everyone else's. Sometimes leave
  them out and let them overhear two people, for pure listening.
- **Don't repeat** a scene from `brief.recent_episodes`.

## Size

- 14 to 26 lines, 1,200 to 2,600 characters of the target language in total (about 2 to 3.5 minutes at natural
  speed). From program week 13 it can go to 3,500. Follow the language notes when they set a smaller size for
  beginners. The renderer refuses fewer than 8 lines, more than 40, or more than 5,000 characters.
- Audio tags like `[laughs]` or `[sighs]` are allowed in `target` (the voice model reads them) but use at most one per
  episode: they sound a little artificial. They are stripped from the transcript.

## Voices

`speaker` must be one of the keys in `brief.voices` (each has a short description). Use 2 or 3 voices and map each to
a character name in `names`.

## The JSON

`target` is always the language being learned. `native` is always the learner's own language (`brief.native_language`).

```json
{
 "date": "YYYY-MM-DD",
 "title": "short title in the target language",
 "level": "A2 | A2+ | B1 | B1+ | B2",
 "scene": "one or two sentences in the learner's own language: where, who, what's going on",
 "module": "which curriculum module(s) this practices",
 "names": {"voice_key": "Character name"},
 "dialogue": [{"speaker": "voice_key", "target": "the line", "native": "a natural translation, not word for word"}],
 "notes": [{"target": "expression as used", "native": "meaning", "register": "neutral|familiar|slang|vulgar", "why": "one line: when and how it's used"}],
 "new_cards": [{"target": "a whole reusable chunk", "native": "...", "register": "...", "tags": ["..."]}],
 "speaking_prompt": {"target": "a prompt continuing the scene, answered in a 60 to 90 second voice memo", "native": "...", "useful": ["4 to 6 chunks to try"]}
}
```

- `notes`: 6 to 10 items. Every slang word or squeezed form in the dialogue gets one.
- `new_cards`: 3 to 5 chunks worth drilling (whole phrases the learner would say, not single words). They go into the
  deck and into today's audio drill. Don't duplicate cards already in `learners/<id>/deck/cards.json`.
- `speaking_prompt`: personal and open, so they talk for a minute about their own life (work, travel, opinions) using
  the scene's language. One question at the end to answer.

## Checks before you save

- Every line is something a native speaker would actually say in that situation. Grammar, gender, agreement and
  accents are correct.
- Nothing vulgar in the learner's own lines. Vulgar words only from other characters, only once the curriculum has
  reached its swearing module, and always flagged `vulgar` in notes.
- Every `native` field reads naturally in the learner's language.
- Valid JSON with every key above (the renderer refuses anything else).
