# Examples

Two made-up learners to copy from. Sam is learning French, Alex is learning Italian.

To start your own learner, copy one into `learners/` under your own id (lowercase letters and numbers), then edit it:

```bash
mkdir -p learners/yourname
cp examples/french/learner.json examples/french/profile.md learners/yourname/
cp languages/fr/partner-prompt.md learners/yourname/
```

Then change `"id"` in `learner.json` to match the folder name, and fill in the `{placeholders}` in
`partner-prompt.md`. The setup guide in `CLAUDE.md` walks through every field, or just ask Claude Code to do it.

## learner.json fields

| Field | What it does |
|---|---|
| `id` | Your folder name in `learners/`. Also works as your login name. |
| `name` | Your first name. The partner and the episodes use it. |
| `language` | The language pack in `languages/` (for example `fr`, `it`). |
| `native_language`, `native_language_code` | Your own language, for explanations and translations (for example `English`, `en`). |
| `dialect` | Which variety to aim for, for example `france` or `quebec` for French. |
| `level` | Your starting level (A1, A2, B1, B2). The app updates it after level checks. |
| `program_start` | Day one of the 12-week plan. Left empty, it is set the day you create your login. |
| `goals` | One or two sentences. |
| `learner_voice` | Which voice from the pack plays you as a character in the episodes. |
| `native_voice` | An ElevenLabs voice in your own language, for drill cues and announcements. The example is one of ElevenLabs' default voices. |
| `partner` | Your conversation partner: `name`, `persona` (one line), optional `voice_id`. `agent_id` is filled in by `npm run agent`. |
| `trip` | `{"place": "...", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}` to aim the episodes at a trip, or `null`. |
| `daily_episode` | `false` stops the morning episode. |
| `pause_after_quiet_days` | The morning episode pauses after this many days with no activity in the app, so credits don't pile up on episodes nobody plays. |
| `drill_size`, `max_new_per_day` | How many phrases the episode drill uses, and how many of them can be new. |
| `shadow_tempo` | Speed of the repeat-after-me pass (1.0 is natural speed). |
| `system_lines` | Optional. The three short announcements in each episode, if your own language isn't English: `{"shadow": "...", "drill": "...", "outro": "..."}`. |
