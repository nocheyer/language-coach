# Language Coach

A personal language coach you run yourself, for any language. You get a phone app with a new listening episode every
morning, an AI conversation partner you can call, and a phrase drill that keeps bringing back what you miss. It is set
up for you: your level, your goals, your life.

French and Italian come ready to use as worked examples. For any other language, Claude Code builds the course for you
from a template.

Built by Noah Cheyer with Claude Code.

## What it does

- **A daily listening episode at your level.** Every morning your computer writes a short scene in the language, set
  somewhere you could actually be, and native voices act it out. Part 1 plays it at natural speed. Part 2 plays it line
  by line, a little slower, with a gap to repeat each line out loud. Part 3 drills your phrases that are due. The full
  transcript has a translation, notes on every slang word, and a speaking prompt to answer.
- **Live calls with an AI conversation partner** who knows your background, your level, this week's focus, the phrases
  you're learning and the mistakes you keep making. Pick a scene (free chat, today's episode, a café, a taxi, a hotel
  problem, a debate and more). The partner keeps turns short so you talk most, and corrects you by saying your idea back
  the right way. When you hang up you get a recap: your fixes, how a native speaker would say it, and new phrases.
- **A phrase drill that brings back what you miss.** Spaced repetition over whole phrases, with native audio. Phrases
  you miss come back the next day; phrases you know come back less and less often.
- **Voice memo reviews.** Record your answer to the day's prompt. In about 20 seconds you get what you said, how a
  native speaker would say it, the fixes that matter and pronunciation tips.
- **Lessons and an Ask box.** Short modules on the spoken language, fillers, slang, swearing (and safe swaps), texting,
  travel situations, keeping a conversation going and pronunciation, plus a 12-week plan. Ask any question about the
  language and the answer can go straight into your deck.
- **Feedback history** of every call and memo.
- **Several learners in one app,** each with their own login, language, partner and private history.
- **A coach in Claude Code** for weekly reviews, monthly level checks and trip prep.
- **Works in any phone browser.** Add it to your home screen. An optional iPhone app wrapper is in `ios/`.

The app's labels are in the language you are learning, so even the buttons are practice.

## What you need

- **Claude Code** ([claude.com/claude-code](https://claude.com/claude-code)). It sets everything up and writes your
  daily episode.
- **A computer that is on (or wakes) in the morning,** Mac or Linux, with Node.js 20.6 or newer, Python 3 and ffmpeg.
  Claude Code can install these for you.
- **Accounts with these services** (each has its own pricing page; check them before you start):
  - [Vercel](https://vercel.com): hosts the app, and stores your audio in a private Blob store.
  - [Neon](https://neon.tech): the database (your deck, episodes and history).
  - [ElevenLabs](https://elevenlabs.io): the native voices and your conversation partner.
  - [Google AI Studio](https://aistudio.google.com) for a Gemini API key: reviews your calls and memos and answers
    the Ask box.
- **Optional:** for the iPhone app through TestFlight, a paid Apple Developer Program membership.

**What it uses, measured on the original build:** one daily episode takes about 900 ElevenLabs credits, plus a little
the first time each new phrase gets its audio. Calls use ElevenLabs agent minutes. The original ran on the ElevenLabs
Creator plan. Episodes pause by themselves after a week with no activity, so credits don't pile up on episodes nobody
plays.

## Set it up

### The easy way: let Claude Code do it

1. Install Claude Code and sign in.
2. Download this repository (the green **Code** button, then **Download ZIP**, then unzip it), or `git clone` it.
3. Open a terminal in the folder and run `claude`.
4. Say: **"Set this up for me to learn Spanish"** (or any language).

Claude Code follows [`CLAUDE.md`](CLAUDE.md). It asks about you (your level, your goals, your work and interests),
builds the course for your language if it isn't here yet, walks you through each account, deploys the app and hands
you the link and your password. Plan on about an hour, most of it creating accounts.

### The manual way

Run these from the repository folder. `CLAUDE.md` has the detail behind each step.

1. **Tools:** install Node.js 20.6+, Python 3 and ffmpeg. Then:
   ```bash
   cd web && npm install && cd ..
   python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt
   ```
2. **Your language:** if `languages/<code>/` doesn't exist (for example `languages/es/`), copy `languages/_template/`
   and fill in every file. `languages/fr/` is the worked example.
3. **You:** copy an example learner into `learners/<your-id>/` (see `examples/README.md`), fill in `learner.json`
   and `profile.md`, then copy `languages/<code>/partner-prompt.md` into the same folder and fill in its
   `{placeholders}`.
4. **Keys:** copy `web/.env.example` to `web/.env.local` and fill it in:
   - `DATABASE_URL`: a new Neon project's connection string.
   - `ELEVENLABS_API_KEY` and `GEMINI_API_KEY`: from each service's settings.
   - `SESSION_SECRET` and `COACH_API_KEY`: two different random strings, `openssl rand -hex 32` each.
   - `BLOB_READ_WRITE_TOKEN`: after step 7.
   - `APP_URL`: your site's address, after step 7.
5. **Database and login:** `cd web && npm run db:setup && npm run learner -- <your-id>`. Note the password it prints.
6. **Your partner:** `npm run agent -- <your-id>` creates the conversation partner in ElevenLabs.
7. **Deploy:** `npm run content`, then create a Vercel project from the `web/` folder (`npx vercel`). In the Vercel
   dashboard, add a **private** Blob store to the project (Storage tab), and add every variable from
   `web/.env.local` to the project's Environment Variables. Deploy with `npx vercel deploy --prod`. Put the site's
   address in `APP_URL` and the Blob token in `BLOB_READ_WRITE_TOKEN` in `web/.env.local`.
8. **Check it:** `npm run check -- <your-id>` prints PASS or FAIL for each check.
9. **First episode:** from the repository folder, `.venv/bin/python tools/daily.py`. Then schedule it every morning
   with `tools/schedule/` (launchd on a Mac, cron on Linux).
10. **Your phone:** open your site, log in, and add it to your home screen.

## How it is organized

| Folder | What |
|---|---|
| `web/` | The app (Next.js on Vercel). `web/scripts/` has the setup commands; `web/db/schema.sql` is the database. |
| `languages/` | One folder per language: UI labels, call scenes, voices, the 12-week plan (`language.json`), lessons (`curriculum/`), the partner's instructions, episode rules and a listening list. `_template/` starts a new one. |
| `learners/` | One private folder per person (ignored by git). |
| `examples/` | Two made-up learners to copy from. |
| `tools/` | The daily episode (`daily.py`, `episode.py`), the phrase deck (`srs.py`), memo reviews for audio files (`memo_review.py`) and the morning schedule. |
| `.claude/skills/` | `episode`: how to write an episode. `coach`: the coach in Claude Code (sessions, weekly review, level check, trip prep). |
| `ios/` | Optional iPhone app wrapper. |
| `PROGRAM.md` | The method and the daily routine. |

## Privacy

- Passwords are stored only as salted hashes. Each learner sees only their own data; someone else's page or audio is
  a "not found".
- All audio (episodes, memos, phrase audio) lives in a private Blob store and plays only through the app, after it
  checks who is asking.
- The setup script creates your partner with voice recording off and 30-day transcript retention at ElevenLabs.
- Gemini receives your memo audio and call transcripts so it can review them.
- `npm run check` tests the logins, the privacy between learners and the private storage on your live site.

## Security

- **Lockout.** After 5 wrong passwords in a row, a login is locked for 15 minutes. Each further wrong password
  doubles the lock, up to 24 hours. A correct password resets the count. The app gives the same answer, after the same
  short wait, for an unknown name, a wrong password and a locked login, so it never reveals which names exist.
- **Locked out yourself?** Wait it out, or from `web/` run `npm run learner -- <id> --reset-password`. That sets a new
  password, unlocks the login and logs out every device.
- **Passwords** must be at least 12 characters.
- **Sessions last 30 days,** then you log in again.
- **Log a learner out everywhere** (a lost phone, a shared computer): from `web/`, `npm run logout-everywhere -- <id>`.
  Changing the password in the app (Lessons tab) also logs out every other device.
- **Log everyone out at once:** change `SESSION_SECRET` in Vercel (and in `web/.env.local`) and redeploy. Every
  existing session stops working.

## License

MIT. See [LICENSE](LICENSE).
