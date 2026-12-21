# Language Coach: notes for Claude Code

This repository is a personal language coach: a Next.js app on Vercel (`web/`), language packs (`languages/`),
per-person files (`learners/`), Python tools that make a daily listening episode (`tools/`), and two skills
(`.claude/skills/episode`, `.claude/skills/coach`). `README.md` explains it for the user; `PROGRAM.md` is the method.

The person you're helping may not be a programmer. Use plain words, one step at a time, and say what each account is
for before you ask them to create it.

## Rules

- **Never print, echo, log or paste a secret value** (API keys, tokens, connection strings, passwords other than the
  one-time learner password the setup script shows). Check that a variable is set by name only, for example
  `grep -c '^ELEVENLABS_API_KEY=.' web/.env.local`.
- **Never commit** `web/.env.local`, anything in `learners/` except `learners/README.md`, `ios/asc.env`,
  `ios/Config.xcconfig` or `ios/.keys/`. They are in `.gitignore`; keep it that way.
- **Ask before anything that costs money:** rendering an episode (about 900 ElevenLabs credits), creating paid
  resources, or upgrading a plan.
- Keep the user's personal details in `learners/<id>/` only. Never put them in `languages/`, the app code or the docs.

## Setting up a new person

When someone says "set this up for me" (or "for my partner", "add a learner", "I want to learn <language>"), go
through these steps in order. Keep a short task list so they can see where you are. Skip what is already done:
check `learners/`, `web/.env.local` and `languages/` first.

### 1. Get to know them (5 minutes)

Ask in one or two short messages, not a long form:

- Their first name, and an id for the login (lowercase, like `maria`).
- The language, and which variety if it matters (Spain or Mexico Spanish, Brazil or Portugal Portuguese, France or
  Quebec French).
- Their own language (explanations and translations come in it).
- Their level today, in their own words. Offer a 2-minute check if they aren't sure: a few questions in the language,
  then map it to A1, A2, B1 or B2.
- Why they're learning and by when: a trip, family, work, a move.
- Their life, so the scenes fit it: where they live, what they do for work, hobbies, people they talk about, places
  they go.
- How much time a day they have.
- What their conversation partner should be like: a name, an age, a city. Suggest a default from the language pack.

### 2. The language pack

If `languages/<code>/` exists (`fr`, `it`), use it. Otherwise make one from `languages/_template/`, using `fr/` as the
model for depth and tone:

- `language.json`: `code` (ISO 639-1, the folder name), `name` in English, `locale`, `native_speaker` (fills
  "how ___ would say it" in reviews, e.g. "a Parisian" or "a Mexican"), `memo_length`, every `ui` string **in the
  target language** (keep the `{name}`, `{partner}`, `{scene}` and `{prompt}` placeholders), `registers`, the 10 `scenarios`
  (each with an opening line the partner says), the 12-week `week_plan`, `after_plan_focus`, and voices.
- **Voices:** in the ElevenLabs website, Voices > Voice Library, filter by the language and accent, and pick 5 or 6
  native voices with different ages and genders (casual young voices, one older voice for waiters and shopkeepers).
  Have the user add each one to **My Voices** and send you its voice id (or read ids from the ElevenLabs API with
  their key). Give each a short key, a `name`, and an `about` line the episode writer reads. `drill_voices` is 2 of
  them. `partner.voice_id` is the partner's voice.
- `curriculum/`: `00-index.md` plus about 10 modules modeled on `languages/fr/curriculum/` (spoken grammar,
  fillers and reactions, everyday slang, youth slang, swearing and safe swaps, texting, travel situations, keeping a
  conversation going, regional varieties, pronunciation). Real, current, native usage only. Mark register on every
  slang item. When unsure whether something is natural, leave it out.
- `partner-prompt.md`: the partner's instructions **written in the target language**, following
  `languages/fr/partner-prompt.md` section by section. Keep every `{{double-brace}}` placeholder and the rules: short
  turns, recasts, the learner talks most, stop words end the call, a recap comes after.
- `episode-notes.md`: language-specific rules for the episode writer (spoken style, register, good scenes, sizes for
  beginners).
- `listening.md`: real podcasts, YouTube channels and shows by phase. Only list things you are confident exist.

Then run `cd web && npm run content` so the app bundles the new pack.

### 3. The learner's files

```bash
mkdir -p learners/<id>
cp examples/french/learner.json learners/<id>/   # then edit every field
cp languages/<code>/partner-prompt.md learners/<id>/
```

- `learner.json`: see the field table in `examples/README.md`. `native_voice` must be an ElevenLabs voice that speaks
  the learner's own language (the example is one of ElevenLabs' default English voices). If their own language is not
  English, also add `system_lines` (the three short announcements in each episode) translated into it.
- `profile.md`: what they told you in step 1, in the shape of `examples/french/profile.md`. Under about 400 words.
- `partner-prompt.md`: replace every `{single-brace}` placeholder: `{learner_name}`, `{partner_name}`,
  `{partner_persona}`, and `{learner_background}` (2 to 4 sentences in the target language about them). Fix gender
  agreement as you go. Leave the `{{double-brace}}` ones alone: the app fills them on every call.

### 4. Tools on the computer

Check for Node.js 20.6+ (`node -v`), Python 3 and ffmpeg (`ffmpeg -version`). On a Mac, install missing ones with
Homebrew (`brew install node python ffmpeg`). Then:

```bash
cd web && npm install && cd ..
python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt
```

### 5. Accounts and keys

Create `web/.env.local` from `web/.env.example`. Generate `SESSION_SECRET` and `COACH_API_KEY` yourself
(`openssl rand -hex 32`, a different value for each) and write them into the file without printing them. For the
rest, walk the user through each account, then have them paste the value **into the file**, not into the chat
(on a Mac, `open -e web/.env.local`). Check each by name afterwards.

| Variable | Where it comes from |
|---|---|
| `DATABASE_URL` | Neon: create a project, then copy the connection string from the dashboard (Connect). |
| `ELEVENLABS_API_KEY` | ElevenLabs: profile menu > API Keys > create. It needs access to text to speech, voices and agents. |
| `GEMINI_API_KEY` | Google AI Studio: Get API key > Create API key. |
| `BLOB_READ_WRITE_TOKEN` | Vercel, in step 7: the project's Storage tab > create a **Blob** store with **private** access, connect it to the project. The token is in the store's settings. |
| `APP_URL` | The site's address after step 7, e.g. `https://your-app.vercel.app`. The tools use it. |
| `NEXT_PUBLIC_APP_NAME` | Optional: the app's name on the login page and home screen. Default "Language Coach". |
| `DEFAULT_TZ` | Optional: their time zone, e.g. `Europe/Madrid`. Decides when "today" starts. Default UTC. |

### 6. Database, login and partner

```bash
cd web
npm run db:setup            # creates the tables (safe to run again)
npm run learner -- <id>     # creates the login; prints a password once
npm run agent -- <id>       # creates the conversation partner in ElevenLabs; saves its id
```

Give the user the password and tell them to change it in the app (Lessons tab). New passwords need 12+ characters.
Five wrong passwords in a row lock the login (15 minutes, doubling, up to 24 hours).
`npm run learner -- <id> --reset-password` unlocks it, and `npm run logout-everywhere -- <id>` ends every session.
If `npm run agent` fails on the voice, the partner's voice probably isn't in their My Voices yet.

### 7. Deploy to Vercel

```bash
cd web
npm run content             # bundle languages/ into the app (needed before every deploy from web/)
npx vercel login
npx vercel link             # create a new project; the code is in this folder
```

Then:

- Add every variable from `web/.env.local` to the project for Production, without printing values. For example, for
  each name: `grep '^NAME=' .env.local | cut -d= -f2- | tr -d '\n' | npx vercel env add NAME production`.
  `APP_URL` is only for the tools and can be skipped.
- Have the user create the private Blob store (step 5 table), then add its token to `web/.env.local` too.
- `npx vercel deploy --prod`. Put the production address in `APP_URL` in `web/.env.local`.

Gotchas:

- If the site asks for a Vercel login, turn off Deployment Protection (Project Settings > Deployment Protection) or
  use the production domain.
- If Vercel doesn't detect the framework, set Framework Preset to Next.js in Project Settings.
- Environment variable changes only apply to the next deployment.

### 8. Check it

```bash
cd web && npm run check -- <id>                                   # public checks, database, ElevenLabs
LEARNER_PASSWORD='...' npm run check -- <id>                      # also logs in (the user can run this one)
```

Every line should say PASS. Fix any FAIL before going on.

### 9. The daily episode

Ask before running it (it spends about 900 ElevenLabs credits). Then from the repository folder:

```bash
.venv/bin/python tools/daily.py --learner <id>
```

It writes a brief, runs headless Claude Code to write the script (following `.claude/skills/episode/SKILL.md`),
renders the audio and posts it to the app. Then schedule it: on a Mac, fill in the paths in
`tools/schedule/com.example.language-coach.daily.plist` (use the `.venv/bin/python` path) and load it as the file
explains; on Linux, use `tools/schedule/crontab.example`. The computer has to be awake at that time, and Claude
Code must be signed in for the same user.

### 10. On the phone

Open the site on the phone, log in, then Share > **Add to Home Screen** (iPhone Safari) or the menu > **Add to Home
screen** (Android Chrome). Allow the microphone the first time they call their partner. For a real iPhone app, see
`ios/README.md` (optional; TestFlight needs a paid Apple Developer Program membership).

Finish with a short summary: the link, their login name, what arrives tomorrow morning, and the daily routine from
`PROGRAM.md`.

## Adding another learner later

Steps 1, 2 (if it's a new language), 3, 6, then `npm run content` and `npx vercel deploy --prod` if you added a
language. The daily job makes episodes for every folder in `learners/`.

## After setup

For practice, reviews, level checks and trips, use the `coach` skill (`.claude/skills/coach/SKILL.md`). The phrase
deck lives in the app's database; change it only through `tools/srs.py`.

## Developing

- `cd web && npm run dev` runs the app locally with `web/.env.local`.
- `npm run typecheck`, `npm run lint` and `npm run build` should pass before a deploy.
- Field names: `target` is always the language being learned, `native` the learner's own language.
- `web/src/content/packs.ts` and `lessons.ts` are generated by `npm run content` from `languages/`. Don't edit them by
  hand; commit them after regenerating.
