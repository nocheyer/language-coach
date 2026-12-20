"""Review a voice memo of the learner speaking: what they said, how a native speaker would say it, the fixes,
pronunciation. Runs on your computer; the app has its own memo review built in (the Record tab), this is the same idea
for audio files you already have.

Usage: python3 tools/memo_review.py <audio file> [--learner <id>] [--prompt "the question they were answering"]

Gemini listens to the audio itself (a speech-to-text model would quietly fix the mistakes, which hides exactly what we
need to see). Writes learners/<id>/memos/<name>/feedback.json + feedback.md, adds the phrases the learner reached for
to the deck, logs errors in learners/<id>/errors.md and the session in learners/<id>/progress.md. Needs ffmpeg.
Only review recordings of the learner's own voice.
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import srs  # noqa: E402

PROMPT = """You are an expert {language} teacher ({dialect}) coaching an adult learner named {name}, whose own language
is {native}. Their profile:
---
{profile}
---
Below is a voice memo of them speaking {language}.{context}

Listen carefully to the AUDIO (not just the words). Be encouraging but honest and specific. Write every explanation in
{native}. Return ONLY JSON:
{{
 "verbatim": "exactly what they said, keeping mistakes, words from their own language, false starts and hesitations; mark unclear bits [?]",
 "gist": "what they were trying to say, in {native}, 1-2 sentences",
 "natural_version": "how a relaxed native speaker their age would say the same things out loud: same ideas, spoken style, only one notch above their level",
 "corrections": [{{"said": "...", "better": "...", "why": "short plain reason in {native}", "type": "grammar|gender|tense|vocab|borrowed-word|word-order|register|missing-word"}}],
 "pronunciation": [{{"word": "...", "issue": "what you heard vs what it should sound like", "tip": "a concrete mouth/ear tip", "sound": "short label for the sound"}}],
 "fluency": {{"est_words_per_min": 0, "hesitations": 0, "native_fillers": ["fillers from {native}"], "longest_pause_s": 0, "comment": "..."}},
 "did_well": ["2-3 specific things they did well, quote them"],
 "level_estimate": {{"cefr_speaking": "A1|A2|A2+|B1|B1+|B2|C1", "why": "..."}},
 "new_cards": [{{"target": "a useful {language} chunk they reached for or should have had", "native": "the meaning in {native}", "register": "neutral|familiar|slang|vulgar"}}],
 "one_focus": "the single most valuable thing to fix next, with a 1-line drill",
 "error_tags": ["short recurring-pattern labels, e.g. 'past tense', 'noun gender', 'borrowed word', a specific sound"]
}}
At most 8 corrections (the ones that matter most for being understood and sounding natural), 4 pronunciation notes,
4 new_cards. Ignore tiny slips that don't affect understanding unless they repeat."""


def to_mp3(src, dst):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vn", "-ac", "1", "-ar", "24000",
                    "-c:a", "libmp3lame", "-b:a", "64k", str(dst)], check=True)
    return dst


def latest_prompt(home):
    eps = sorted((home / "episodes").glob("*/script.json"))
    if not eps:
        return None
    sp = json.loads(eps[-1].read_text()).get("speaking_prompt") or {}
    return sp.get("target")


def feedback_md(name, fb, dur):
    lv = fb.get("level_estimate", {})
    out = [f"# Feedback: {name}", "",
           f"Length {int(dur // 60)}:{int(dur % 60):02d}. Level today: {lv.get('cefr_speaking', '?')} ({lv.get('why', '')})", "",
           "## The one thing", "", fb.get("one_focus", ""), "",
           "## What you did well", ""] + [f"- {x}" for x in fb.get("did_well", [])] + [
           "", "## What you said", "", fb.get("verbatim", ""), "",
           "## How a native speaker would say it", "", f"**{fb.get('natural_version', '')}**", "",
           "Read this out loud twice. Then record the memo again without looking.", ""]
    if fb.get("corrections"):
        out += ["## Fixes", ""] + [f"- ~~{c['said']}~~ -> **{c['better']}** ({c['why']})" for c in fb["corrections"]] + [""]
    if fb.get("pronunciation"):
        out += ["## Pronunciation", ""] + [f"- **{p['word']}**: {p['issue']}. Tip: {p['tip']}" for p in fb["pronunciation"]] + [""]
    f = fb.get("fluency", {})
    out += ["## Fluency", "", f"About {f.get('est_words_per_min', '?')} words a minute, {f.get('hesitations', '?')} hesitations. "
            + (f"Fillers from your language: {', '.join(f['native_fillers'])}. " if f.get("native_fillers") else "")
            + f.get("comment", ""), ""]
    if fb.get("new_cards"):
        out += ["## Added to your phrase deck", ""] + [f"- **{c['target']}** = {c['native']}" for c in fb["new_cards"]] + [""]
    return "\n".join(out)


def review(path, learner, prompt=None):
    path = Path(path).expanduser()
    home = common.learner_home(learner)
    cfg = common.learner_conf(learner)
    srs.use(learner)
    stem = re.sub(r"[^\w-]+", "-", path.stem).strip("-").lower()[:50] or "memo"
    name = stem if re.match(r"\d{4}-\d{2}-\d{2}", stem) else f"{common.today()}-{stem}"
    out = home / "memos" / name
    out.mkdir(parents=True, exist_ok=True)
    mp3 = to_mp3(path, out / "memo.mp3")
    dur = common.ffprobe_dur(mp3)
    prompt = prompt or latest_prompt(home)
    ctx = f'\n\nThey were answering this prompt: "{prompt}"' if prompt else ""
    prof = home / "profile.md"
    profile = prof.read_text()[:4000] if prof.exists() else f"Level {cfg.get('level', 'unknown')}."
    f = common.gemini_upload(mp3, "audio/mpeg")
    fb, model = common.gemini_json(PROMPT.format(language=cfg["language_name"], dialect=cfg.get("dialect", "standard"),
                                                 name=cfg.get("name", "the learner"), native=cfg["native_language"],
                                                 profile=profile, context=ctx), f)
    fb["_model"], fb["_duration_s"], fb["_prompt"] = model, round(dur), prompt
    (out / "feedback.json").write_text(json.dumps(fb, indent=1, ensure_ascii=False) + "\n")
    (out / "feedback.md").write_text(feedback_md(name, fb, dur))

    cards = srs.load()
    for c in fb.get("new_cards", []):
        if c.get("target") and c.get("native"):
            srs.add(cards, c["target"], c["native"], "from your voice memo", c.get("register", "neutral"), ["memo"],
                    f"memo {name}")
    srs.save(cards)

    errs = home / "errors.md"
    if not errs.exists():
        errs.write_text("# Error log\n\nEvery fix from voice memos and sessions. The weekly review reads this to find the patterns.\n\n")
    with errs.open("a") as fh:
        fh.write(f"\n## {name}\n")
        for c in fb.get("corrections", []):
            fh.write(f"- [{c.get('type', '')}] {c['said']} -> **{c['better']}** ({c['why']})\n")
        for p in fb.get("pronunciation", []):
            fh.write(f"- [pron:{p.get('sound', '')}] {p['word']}: {p['issue']}\n")
        if fb.get("error_tags"):
            fh.write(f"- tags: {', '.join(fb['error_tags'])}\n")
    prog = home / "progress.md"
    if not prog.exists():
        prog.write_text("# Progress\n\n| Date | Kind | What | Length | Level | Fluency | Focus |\n|---|---|---|---|---|---|---|\n")
    with prog.open("a") as fh:
        fl = fb.get("fluency", {})
        lv = fb.get("level_estimate", {}).get("cefr_speaking", "")
        fh.write(f"| {dt.date.today().isoformat()} | memo | {name} | {int(dur)}s | {lv} "
                 f"| {fl.get('est_words_per_min', '')} wpm, {fl.get('hesitations', '')} hes. | {fb.get('one_focus', '')[:90]} |\n")
    return name, fb, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--learner", help="learner id (folder name in learners/); optional when there is only one")
    ap.add_argument("--prompt")
    a = ap.parse_args()
    name, fb, out = review(a.audio, a.learner or common.default_learner(), a.prompt)
    print(json.dumps({"name": name, "level": fb.get("level_estimate"), "one_focus": fb.get("one_focus"),
                      "feedback": str(out / "feedback.md")}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
