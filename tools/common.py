"""Shared plumbing for the tools: keys, learners and language packs, ElevenLabs, Gemini, the app's API, private storage.

Keys come from environment variables first, then from web/.env.local (the same file the web app uses). Nothing here
prints a key.
  ELEVENLABS_API_KEY     voices for episodes and drills
  GEMINI_API_KEY         memo reviews (memo_review.py)
  COACH_API_KEY          the tools' key for the app's /api/sync routes
  BLOB_READ_WRITE_TOKEN  uploads episode audio to the app's private Blob store
  APP_URL                the deployed app, e.g. https://your-app.vercel.app

Learners live in learners/<id>/ (learner.json, profile.md, partner-prompt.md, and their episodes/ and deck/ backups).
Each learner's settings are their language pack (languages/<code>/language.json) with learner.json on top.
"""
import base64
import datetime as dt
import json
import os
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
LEARNERS_DIR = ROOT / "learners"
LANG_DIR = ROOT / "languages"
ENV_FILE = WEB / ".env.local"
EXTRA_PATH = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"]
os.environ["PATH"] = os.pathsep.join([os.environ.get("PATH", "")] + EXTRA_PATH)
GEMINI = "https://generativelanguage.googleapis.com"
GEMINI_MODELS = ["gemini-pro-latest", "gemini-flash-latest"]
ELEVEN = "https://api.elevenlabs.io"

# Spoken by native_voice in the learner's own language. If that is not English, translate these in learner.json
# under "system_lines" (same keys). {language} becomes the language being learned.
DEFAULT_SYSTEM_LINES = {
    "shadow": "Now line by line, a little slower. Repeat each line out loud in the gap.",
    "drill": "Phrase drill. Hear the cue, say it in {language}, then check yourself.",
    "outro": "That's today. Your speaking prompt is under the transcript in the app. See you tomorrow!",
}


def today():
    return dt.date.today().isoformat()


def env_file(path):
    out = {}
    p = Path(path)
    if not p.exists():
        return out
    for line in p.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def secret(name, required=True):
    v = os.environ.get(name) or env_file(ENV_FILE).get(name)
    if not v and required:
        sys.exit(f"{name} is not set (add it to web/.env.local or the environment)")
    return v


# ---------- learners and language packs ----------

def learners():
    """Learner ids: every learners/<id>/ folder with a learner.json."""
    return sorted(p.parent.name for p in LEARNERS_DIR.glob("*/learner.json"))


def default_learner():
    ids = learners()
    if len(ids) == 1:
        return ids[0]
    if not ids:
        sys.exit("No learners yet: create learners/<id>/learner.json (see examples/).")
    sys.exit(f"More than one learner ({', '.join(ids)}): pass --learner <id>.")


def learner_home(learner):
    home = LEARNERS_DIR / learner
    if not (home / "learner.json").exists():
        sys.exit(f"No learners/{learner}/learner.json")
    return home


def pack(code):
    p = LANG_DIR / code / "language.json"
    if not p.exists():
        sys.exit(f"No language pack at languages/{code}/language.json")
    return json.loads(p.read_text())


def learner_conf(learner):
    """The learner's settings: language pack defaults with learner.json on top."""
    cfg = json.loads((learner_home(learner) / "learner.json").read_text())
    pk = pack(cfg["language"])
    merged = {
        "language": pk["code"],
        "language_name": pk["name"],
        "native_language": "English",
        "native_language_code": "en",
        "dialect": "standard",
        "trip": None,
        "daily_episode": True,
        "pause_after_quiet_days": 7,
        "drill_size": 12,
        "max_new_per_day": 6,
        "shadow_tempo": 0.9,
        "voices": pk["voices"],
        "drill_voices": pk["drill_voices"],
        "partner": pk["partner"],
        **{k: v for k, v in cfg.items() if v is not None and k not in ("voices", "partner", "system_lines")},
    }
    merged["voices"] = {**pk["voices"], **(cfg.get("voices") or {})}
    merged["partner"] = {**pk["partner"], **(cfg.get("partner") or {})}
    lines = {**DEFAULT_SYSTEM_LINES, **(cfg.get("system_lines") or {})}
    merged["system_lines"] = {k: v.replace("{language}", pk["name"]) for k, v in lines.items()}
    if not merged.get("native_voice"):
        sys.exit(f"Set native_voice in learners/{learner}/learner.json (an ElevenLabs voice in {merged['native_language']})")
    return merged


# ---------- ElevenLabs ----------

def eleven_tts(text, voice, out, model="eleven_multilingual_v2", speed=None, language=None):
    body = {"text": text, "model_id": model}
    if speed:
        body["voice_settings"] = {"speed": speed}
    if language:
        body["language_code"] = language
    r = requests.post(f"{ELEVEN}/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
                      headers={"xi-api-key": secret("ELEVENLABS_API_KEY")}, json=body, timeout=180)
    if r.status_code != 200:
        raise RuntimeError(f"ElevenLabs TTS {r.status_code}: {r.text[:300]}")
    Path(out).write_bytes(r.content)
    return out


def eleven_dialogue(inputs, out):
    """inputs = [{"text": ..., "voice_id": ...}]. Returns per-input (start, end) seconds from voice_segments."""
    r = requests.post(f"{ELEVEN}/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128",
                      headers={"xi-api-key": secret("ELEVENLABS_API_KEY")},
                      json={"model_id": "eleven_v3", "inputs": inputs}, timeout=600)
    if r.status_code != 200:
        raise RuntimeError(f"ElevenLabs dialogue {r.status_code}: {r.text[:300]}")
    d = r.json()
    Path(out).write_bytes(base64.b64decode(d["audio_base64"]))
    spans = {}
    for s in d.get("voice_segments", []):
        i = s["dialogue_input_index"]
        a, b = s["start_time_seconds"], s["end_time_seconds"]
        spans[i] = (min(a, spans[i][0]), max(b, spans[i][1])) if i in spans else (a, b)
    return [spans.get(i) for i in range(len(inputs))]


def eleven_credits():
    r = requests.get(f"{ELEVEN}/v1/user/subscription", headers={"xi-api-key": secret("ELEVENLABS_API_KEY")}, timeout=30).json()
    return r.get("character_count"), r.get("character_limit")


# ---------- Gemini ----------

def gemini_upload(path, mime):
    k = secret("GEMINI_API_KEY")
    size = os.path.getsize(path)
    r = requests.post(f"{GEMINI}/upload/v1beta/files", headers={
        "x-goog-api-key": k, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": str(size), "X-Goog-Upload-Header-Content-Type": mime,
        "Content-Type": "application/json"}, json={"file": {"display_name": Path(path).name}}, timeout=60)
    r.raise_for_status()
    url = r.headers["X-Goog-Upload-URL"]
    with open(path, "rb") as fh:
        r = requests.post(url, headers={"Content-Length": str(size), "X-Goog-Upload-Offset": "0",
                                        "X-Goog-Upload-Command": "upload, finalize"}, data=fh, timeout=600)
    r.raise_for_status()
    f = r.json()["file"]
    for _ in range(60):
        if f.get("state") == "ACTIVE":
            return f
        time.sleep(2)
        f = requests.get(f"{GEMINI}/v1beta/{f['name']}", headers={"x-goog-api-key": k}, timeout=30).json()
    raise RuntimeError("Gemini file never became ACTIVE")


def gemini_json(prompt, file=None):
    k = secret("GEMINI_API_KEY")
    parts = []
    if file:
        parts.append({"file_data": {"mime_type": file["mimeType"], "file_uri": file["uri"]}})
    parts.append({"text": prompt})
    last = None
    for model in GEMINI_MODELS:
        r = requests.post(f"{GEMINI}/v1beta/models/{model}:generateContent", headers={"x-goog-api-key": k}, json={
            "contents": [{"parts": parts}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2}}, timeout=600)
        if r.status_code == 200:
            txt = r.json()["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(txt), model
        last = f"{model}: {r.status_code} {r.text[:200]}"
    raise RuntimeError("Gemini failed: " + last)


# ---------- small helpers ----------

def notify(title, msg):
    """A desktop notification on a Mac; elsewhere just a log line."""
    print(f"[{title}] {msg}")
    if platform.system() == "Darwin" and shutil.which("osascript"):
        msg = msg.replace('"', "'")
        subprocess.run(["osascript", "-e", f'display notification "{msg}" with title "{title}"'], check=False)


def ffprobe_dur(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                         capture_output=True, text=True).stdout.strip()
    return float(out or 0)


# ---------- the app (web/, deployed on Vercel) ----------

def app_url():
    url = secret("APP_URL").rstrip("/")
    if not url.startswith("http"):
        sys.exit("APP_URL in web/.env.local must be the deployed site, e.g. https://your-app.vercel.app")
    return url


def app_api(method, path, payload=None, params=None, learner=None):
    """Call the app's API with the tools' key (COACH_API_KEY), acting for one learner."""
    r = requests.request(method, app_url() + path, headers={"Authorization": f"Bearer {secret('COACH_API_KEY')}"},
                         json=payload, params={**(params or {}), "learner": learner}, timeout=120)
    if r.status_code >= 300:
        raise RuntimeError(f"app {method} {path}: {r.status_code} {r.text[:300]}")
    return r.json()


def blob_put(path, pathname, content_type="audio/mpeg"):
    """Upload a file to the app's PRIVATE Blob store. pathname must start with "<learner>/". Returns the stored pathname."""
    node = shutil.which("node")
    if not node:
        raise RuntimeError("node is not installed (needed to upload audio)")
    if not (WEB / "node_modules" / "@vercel" / "blob").exists():
        raise RuntimeError("run `npm install` in web/ first (the upload uses @vercel/blob)")
    env = {**os.environ, "BLOB_READ_WRITE_TOKEN": secret("BLOB_READ_WRITE_TOKEN")}
    out = subprocess.run([node, str(WEB / "scripts" / "blob-put.mjs"), str(Path(path).resolve()), pathname, content_type],
                         cwd=WEB, env=env, capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError("blob upload failed: " + out.stderr[-300:])
    return out.stdout.strip().splitlines()[-1]
