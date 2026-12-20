"""Make today's episode for every learner: write a brief, have Claude Code write the script, render it, post it to the app.

Run it every morning with launchd (Mac) or cron (see tools/schedule/), or by hand:
    python3 tools/daily.py [--learner <id>] [--date YYYY-MM-DD] [--force]

For each learner in learners/ it skips when the episode for that date already exists, daily_episode is false in their
learner.json, or the app shows no activity (calls, memos, drills, listens) for pause_after_quiet_days days. The pause
keeps ElevenLabs credits from draining into episodes nobody plays; any activity in the app restarts it.

The script itself is written by headless Claude Code (`claude -p`) following .claude/skills/episode/SKILL.md, with
only file tools allowed. The computer has to be awake when it runs.
"""
import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import srs  # noqa: E402

ROOT = common.ROOT
PY = sys.executable


def program_week(cfg, date):
    start = dt.date.fromisoformat(cfg.get("program_start") or date)
    return max(1, (dt.date.fromisoformat(date) - start).days // 7 + 1)


def brief(date, learner, app=None):
    cfg = common.learner_conf(learner)
    home = common.learner_home(learner)
    eps = []
    for p in sorted((home / "episodes").glob("*/script.json"))[-14:]:
        s = json.loads(p.read_text())
        if s.get("date") != date:
            eps.append({"date": s["date"], "title": s["title"], "level": s.get("level"), "module": s.get("module"),
                        "scene": s.get("scene")})
    srs.use(learner)
    cards = srs.load()
    reviews = [c for c in srs.due(cards, 40, date) if c["step"] > 0][:12]
    feedback = []
    for r in (app or {}).get("recent", []):
        feedback.append({"kind": r["kind"], "when": r["created_at"], "level": r.get("level_estimate"),
                         "one_focus": r.get("one_focus"), "error_tags": r.get("error_tags"),
                         "corrections": (r.get("corrections") or [])[:4]})
    errors_md = home / "errors.md"
    return {
        "date": date,
        "learner": learner,
        "name": cfg.get("name"),
        "language": cfg["language"],
        "language_name": cfg["language_name"],
        "native_language": cfg["native_language"],
        "program_week": program_week(cfg, date),
        "level": (app or {}).get("level") or cfg.get("level"),
        "week_focus": ((app or {}).get("week") or {}).get("focus"),
        "dialect": cfg.get("dialect", "standard"),
        "trip": cfg.get("trip"),
        "learner_voice": cfg.get("learner_voice"),
        "voices": {k: v["about"] for k, v in cfg["voices"].items()},
        "recent_episodes": eps,
        "due_reviews_to_reuse": [{"id": c["id"], "target": c["target"], "native": c["native"]} for c in reviews],
        "recent_feedback": feedback,
        "recent_errors": errors_md.read_text().splitlines()[-40:] if errors_md.exists() else [],
    }


def valid(script, cfg):
    need = ["date", "title", "level", "scene", "dialogue", "notes", "new_cards", "speaking_prompt"]
    miss = [k for k in need if k not in script]
    if miss:
        return f"missing {miss}"
    bad = [ln.get("speaker") for ln in script["dialogue"] if ln.get("speaker") not in cfg["voices"]]
    if bad:
        return f"unknown speaker keys {set(bad)}"
    if any("target" not in ln for ln in script["dialogue"]):
        return "every dialogue line needs a target field"
    n, chars = len(script["dialogue"]), sum(len(ln["target"]) for ln in script["dialogue"])
    if not 8 <= n <= 40 or chars > 5000:
        return f"dialogue size off: {n} lines, {chars} chars"
    return None


def prompt_for(learner, date):
    rel = f"learners/{learner}"
    return (f"Write today's listening episode for learner '{learner}'. Follow .claude/skills/episode/SKILL.md exactly. "
            f"The brief is {rel}/episodes/{date}/brief.json. Write {rel}/episodes/{date}/script.json (valid JSON only). "
            f"Do not render audio or run any tools besides reading and writing files. Work only inside {ROOT}.")


def find_claude():
    """The claude command: on PATH, or in the places its installers use (scheduled jobs get a short PATH)."""
    found = shutil.which("claude")
    if found:
        return found
    for p in (Path.home() / ".local/bin/claude", Path.home() / ".claude/local/claude", Path("/opt/homebrew/bin/claude"),
              Path("/usr/local/bin/claude")):
        if p.exists():
            return str(p)
    return None


def quiet_days(app, today, cfg):
    """Days since the learner last did anything in the app (or since their program started, for a new learner)."""
    days = [d["d"] for d in (app or {}).get("active_days", [])]
    start = dt.date.fromisoformat(cfg.get("program_start") or today)
    last = max([dt.date.fromisoformat(x) for x in days] + [start])
    return (dt.date.fromisoformat(today) - last).days


def run(learner, date, force):
    cfg = common.learner_conf(learner)
    home = common.learner_home(learner)
    epdir = home / "episodes" / date
    sp = epdir / "script.json"
    tag = f"[{learner}]"
    if sp.exists() and json.loads(sp.read_text()).get("audio_url") and not force:
        print(tag, "already made", sp)
        return True
    try:
        app = common.app_api("GET", "/api/sync/brief", params={"date": date}, learner=learner)
    except Exception as ex:
        print(tag, "app brief unavailable:", ex)
        app = None
    if not force:
        if not cfg.get("daily_episode", True):
            print(tag, "daily_episode is off")
            return True
        q = quiet_days(app, date, cfg) if app else 0
        if q >= cfg.get("pause_after_quiet_days", 7):
            print(tag, f"paused: no activity in the app for {q} days")
            return True

    epdir.mkdir(parents=True, exist_ok=True)
    (epdir / "brief.json").write_text(json.dumps(brief(date, learner, app), indent=1, ensure_ascii=False) + "\n")
    if not sp.exists() or force:
        claude = find_claude()
        if not claude:
            common.notify("Language coach", "Claude Code (the claude command) isn't installed or isn't on PATH.")
            return False
        subprocess.run([claude, "-p", prompt_for(learner, date), "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
                        "--allowedTools", "Read,Write,Edit,Glob,Grep", "--permission-mode", "acceptEdits"],
                       cwd=ROOT, env=os.environ.copy(), check=False, timeout=1200)
    if not sp.exists():
        common.notify("Language coach", f"{learner}: today's episode script wasn't written.")
        print(tag, "no script written")
        return False
    script = json.loads(sp.read_text())
    err = valid(script, cfg)
    if err:
        common.notify("Language coach", f"{learner}: episode script invalid: {err}")
        print(tag, "invalid script:", err)
        return False
    r = subprocess.run([PY, str(ROOT / "tools" / "episode.py"), str(sp), "--learner", learner], cwd=ROOT,
                       capture_output=True, text=True)
    print(tag, r.stdout[-1500:], r.stderr[-1500:])
    if r.returncode != 0:
        common.notify("Language coach", f"{learner}: episode render failed. See the daily log.")
        return False
    print(tag, "done:", script["title"])
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=common.today())
    ap.add_argument("--learner", choices=common.learners() or None, help="default: everyone in learners/")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    who = [a.learner] if a.learner else common.learners()
    if not who:
        sys.exit("No learners yet: create learners/<id>/learner.json (see examples/).")
    ok = True
    for learner in who:
        try:
            ok = run(learner, a.date, a.force) and ok
        except Exception as ex:  # one learner failing must not stop the others' episodes
            print(f"[{learner}] failed: {ex}")
            ok = False
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
