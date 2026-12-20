"""Render a daily episode from learners/<id>/episodes/<date>/script.json into one MP3 and post it to the app.

Usage: python3 tools/episode.py learners/<id>/episodes/<date>/script.json [--learner <id>] [--no-upload] [--no-drill]
       [--rerender]

The MP3 has three parts:
  1. the dialogue at natural speed (ElevenLabs v3 text-to-dialogue, native voices from the language pack)
  2. the same lines one by one, a little slower, each followed by a gap to repeat it out loud (shadowing)
  3. a phrase drill from the deck: a cue in the learner's language, a gap to say it, then the answer twice
New cards in the script go into the deck first; drilled cards count as reviewed. Needs ffmpeg and ffprobe.
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import srs  # noqa: E402

AUDIO = None  # learners/<id>/deck/audio, set in main()
LANG = None  # the language being learned, e.g. "fr"
SR = 44100


def strip_tags(t):
    return re.sub(r"\s*\[[^\]]+\]\s*", " ", t).strip()


def ff(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


FADE_IN, FADE_OUT = 0.010, 0.025  # seconds; every piece fades at its edges so no cut ever clicks


def to_wav(src, dst, start=None, end=None, tempo=None):
    """Decode (a slice of) src to mono 44.1k WAV with short fades at both edges. start/end are exact cut points."""
    a = []
    if start is not None:
        a += ["-ss", f"{max(0, start):.3f}"]
    if end is not None:
        a += ["-to", f"{end:.3f}"]
    a += ["-i", str(src)]
    filt = [f"aresample={SR}", "aformat=channel_layouts=mono"]
    if tempo:
        filt.append(f"atempo={tempo}")
    filt += [f"afade=t=in:d={FADE_IN}", "areverse", f"afade=t=in:d={FADE_OUT}", "areverse"]
    ff(*a, "-af", ",".join(filt), "-c:a", "pcm_s16le", str(dst))
    return dst


def aligned_spans(mp3, texts, cache_path=None):
    """True per-line (start, end) from ElevenLabs forced alignment of the rendered audio against the line texts.
    The dialogue endpoint's own voice_segments drift by seconds over an episode, which chopped lines mid-sentence."""
    if cache_path and Path(cache_path).exists():
        a = json.loads(Path(cache_path).read_text())
    else:
        joined = "\n".join(texts)
        with open(mp3, "rb") as fh:
            r = __import__("requests").post("https://api.elevenlabs.io/v1/forced-alignment",
                                            headers={"xi-api-key": common.secret("ELEVENLABS_API_KEY")},
                                            files={"file": (Path(mp3).name, fh, "audio/mpeg")}, data={"text": joined},
                                            timeout=600)
        if r.status_code != 200:
            raise RuntimeError(f"forced alignment {r.status_code}: {r.text[:200]}")
        a = r.json()
        if cache_path:
            Path(cache_path).write_text(json.dumps(a, ensure_ascii=False))
    chars = a["characters"]
    joined = "\n".join(texts)
    if len(chars) != len(joined):
        raise RuntimeError(f"alignment has {len(chars)} chars for {len(joined)} of text")
    out, off = [], 0
    for t in texts:
        idx = [k for k in range(off, off + len(t)) if not joined[k].isspace()]
        out.append((chars[idx[0]]["start"], chars[idx[-1]]["end"]) if idx else None)
        off += len(t) + 1
    return out


def refine_spans(mp3, spans, floor_db=-45.0, pre=0.08, post=0.18):
    """spans = accurate (start, end) per line. Cut between two lines at the quietest point in the gap between them,
    then keep a little air before the first word and after the last, never crossing a cut."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp3), "-f", "f32le", "-ac", "1", "-ar", "22050", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    hop = 220  # 10 ms
    n = len(x) // hop
    db = 20 * np.log10(np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1)) + 1e-9)
    total = n * 0.01
    idx = [i for i, sp in enumerate(spans) if sp]
    cuts = {}
    for a, b in zip(idx, idx[1:]):
        lo, hi = spans[a][1] - 0.04, spans[b][0] + 0.04
        if hi - lo < 0.02:
            cuts[a] = (spans[a][1] + spans[b][0]) / 2
            continue
        f0, f1 = int(lo / 0.01), max(int(lo / 0.01) + 1, int(hi / 0.01))
        cuts[a] = (f0 + int(np.argmin(db[f0:f1]))) * 0.01 + 0.005
    out = list(spans)
    prev = 0.0
    for i in idx:
        nxt = cuts.get(i, total)
        out[i] = (round(max(prev, spans[i][0] - pre), 3), round(min(nxt, spans[i][1] + post), 3))
        prev = nxt
    return out


def silence(dst, secs):
    ff("-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=mono", "-t", f"{secs:.2f}", "-c:a", "pcm_s16le", str(dst))
    return dst


def cached_tts(key, text, voice, model, language=None):
    AUDIO.mkdir(parents=True, exist_ok=True)
    p = AUDIO / f"{key}.mp3"
    if not p.exists():
        common.eleven_tts(text, voice, p, model=model, language=language)
    return p


def render_dialogue(lines, voices, tmp, cache=None):
    """Chunk to stay well under the per-request limit; returns one mp3 per chunk and per-line spans."""
    chunks, cur, size = [], [], 0
    for i, ln in enumerate(lines):
        if cur and size + len(ln["target"]) > 1800:
            chunks.append(cur)
            cur, size = [], 0
        cur.append(i)
        size += len(ln["target"])
    if cur:
        chunks.append(cur)
    out = []
    for n, idxs in enumerate(chunks):
        inputs = [{"text": lines[i]["target"], "voice_id": voices[lines[i]["speaker"]]} for i in idxs]
        # Re-renders reuse the paid dialogue audio as long as the lines haven't changed.
        if cache:
            cache.mkdir(parents=True, exist_ok=True)
            mp3, meta = cache / f"dlg{n}.mp3", cache / f"dlg{n}.json"
            if mp3.exists() and meta.exists() and json.loads(meta.read_text())["inputs"] == inputs:
                spans = [tuple(x) if x else None for x in json.loads(meta.read_text())["spans"]]
            else:
                spans = common.eleven_dialogue(inputs, mp3)
                meta.write_text(json.dumps({"inputs": inputs, "spans": spans}, ensure_ascii=False))
        else:
            mp3 = tmp / f"dlg{n}.mp3"
            spans = common.eleven_dialogue(inputs, mp3)
        out.append((mp3, list(zip(idxs, spans))))
    return out


def build_audio(script, cfg, tmp, drill_cards, cache=None):
    voices = {k: v["voice_id"] for k, v in cfg["voices"].items()}
    lines = script["dialogue"]
    for ln in lines:
        if ln["speaker"] not in voices:
            sys.exit(f"unknown speaker '{ln['speaker']}' (voices in the language pack: {', '.join(voices)})")
    segs, k, clock, chapters = [], 0, 0.0, {}

    def add(p):
        nonlocal k, clock
        segs.append(p)
        k += 1
        clock += common.ffprobe_dur(p)

    def gap(s):
        add(silence(tmp / f"sil{k}.wav", s))

    gap(0.6)
    chapters["dialogue"] = 0
    chunks = render_dialogue(lines, voices, tmp, cache)
    # part 1: natural speed, whole chunks
    for mp3, _ in chunks:
        add(to_wav(mp3, tmp / f"p1_{k}.wav"))
    gap(1.5)
    # part 2: shadowing
    cue_voice = cfg["native_voice"]  # the voice for cues and announcements, in the learner's own language
    native = cfg.get("native_language_code", "en")
    sys_lines = cfg["system_lines"]
    chapters["shadow"] = round(clock, 1)
    add(to_wav(cached_tts("_sys_shadow", sys_lines["shadow"], cue_voice, "eleven_multilingual_v2", language=native), tmp / f"s{k}.wav"))
    gap(0.8)
    tempo = cfg.get("shadow_tempo", 0.9)
    for n, (mp3, spans) in enumerate(chunks):
        texts = [strip_tags(lines[i]["target"]) for i, _ in spans]
        try:
            accurate = aligned_spans(mp3, texts, Path(mp3).with_suffix(".align.json") if cache else None)
        except Exception as ex:  # fall back to the endpoint's spans rather than fail the episode
            print("alignment failed, using voice_segments:", ex)
            accurate = [sp for _, sp in spans]
        fixed = refine_spans(mp3, accurate)
        for (i, _), span in zip(spans, fixed):
            if not span:
                continue
            w = to_wav(mp3, tmp / f"l{i}.wav", span[0], span[1], tempo)
            add(w)
            gap(min(8.0, 0.6 + 1.15 * common.ffprobe_dur(w)))
    # part 3: drill
    if drill_cards:
        gap(0.8)
        chapters["drill"] = round(clock, 1)
        add(to_wav(cached_tts("_sys_drill", sys_lines["drill"], cue_voice, "eleven_multilingual_v2", language=native), tmp / f"s{k}.wav"))
        gap(1.0)
        target_voices = cfg["drill_voices"]
        for c in drill_cards:
            num = int(c["id"][1:]) if c["id"][1:].isdigit() else 0
            v = target_voices[num % len(target_voices)]
            cue = cached_tts(f"{c['id']}.{native}", c["native"], cue_voice, "eleven_multilingual_v2", language=native)
            ans = cached_tts(f"{c['id']}.{LANG}", strip_tags(c["target"]), v, "eleven_multilingual_v2", language=LANG)
            add(to_wav(cue, tmp / f"c{k}.wav"))
            gap(4.0)
            add(to_wav(ans, tmp / f"a{k}.wav"))
            gap(1.2)
            add(to_wav(ans, tmp / f"b{k}.wav"))
            gap(2.0)
    add(to_wav(cached_tts("_sys_outro", sys_lines["outro"], cue_voice, "eleven_multilingual_v2", language=native), tmp / f"s{k}.wav"))
    gap(0.6)
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in segs))
    return lst, chapters


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--no-upload", action="store_true", help="render locally only")
    ap.add_argument("--no-drill", action="store_true")
    ap.add_argument("--rerender", action="store_true", help="re-render an existing episode: same drill cards, no deck changes")
    ap.add_argument("--learner", help="learner id (folder name in learners/); optional when there is only one")
    a = ap.parse_args()
    a.learner = a.learner or common.default_learner()
    global AUDIO
    srs.use(a.learner)
    home = common.learner_home(a.learner)
    AUDIO = home / "deck" / "audio"
    sp = Path(a.script).resolve()
    script = json.loads(sp.read_text())
    epdir = sp.parent
    cfg = common.learner_conf(a.learner)
    global LANG
    LANG = cfg["language"]

    cards = srs.load()
    byid = {c["id"]: c for c in cards}
    if a.rerender and script.get("drilled"):
        drill = [byid[i] for i in script["drilled"] if i in byid]
    else:
        focus = []
        for nc in script.get("new_cards", []):
            c, _ = srs.add(cards, nc["target"], nc["native"], nc.get("note", ""), nc.get("register", "neutral"),
                           nc.get("tags", []), f"episode {script['date']}")
            focus.append(c["id"])
        srs.save(cards)
        byid = {c["id"]: c for c in cards}
        drill = [] if a.no_drill else srs.pick(cards, cfg.get("drill_size", 12), cfg.get("max_new_per_day", 5), focus)

    slug = re.sub(r"[^\w]+", "-", script["title"].lower()).strip("-")[:40] or "episode"
    mp3 = epdir / f"{script['date']}-{slug}.mp3"
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        lst, chapters = build_audio(script, cfg, tmp, drill, cache=epdir / "dlg")
        # Two-pass loudnorm with linear=true: one fixed gain for the whole episode. Single-pass loudnorm rides the
        # gain through the long repeat gaps, so speech after a pause swells in at the wrong level.
        meas = subprocess.run(["ffmpeg", "-hide_banner", "-f", "concat", "-safe", "0", "-i", str(lst), "-af",
                               "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                              capture_output=True, text=True).stderr
        m = json.loads(meas[meas.rindex("{"):meas.rindex("}") + 1])
        ln = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
              f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
        ff("-f", "concat", "-safe", "0", "-i", str(lst), "-af", ln,
           "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", str(mp3))
    dur = common.ffprobe_dur(mp3)
    script["chapters"] = chapters
    script["drilled"] = [c["id"] for c in drill]
    script["duration_s"] = round(dur)

    if not a.no_upload:
        # The phone app is where the learner listens: MP3 to the private Blob store, the episode row to the app.
        url = common.blob_put(mp3, f"{a.learner}/episodes/{script['date']}-{slug}.mp3")
        script["audio_url"] = url
        common.app_api("POST", "/api/sync/episode", {
            "date": script["date"], "title": script["title"], "level": script.get("level"), "scene": script.get("scene"),
            "module": script.get("module"), "script": script, "audio_url": url, "duration_s": round(dur),
            "drilled": script["drilled"]}, learner=a.learner)

    if not a.rerender:
        for c in drill:
            srs.advance(byid[c["id"]])
        srs.save(cards)
    sp.write_text(json.dumps(script, indent=1, ensure_ascii=False) + "\n")

    idx = home / "episodes" / "INDEX.md"
    if not idx.exists():
        idx.write_text("# Episodes\n\n| Date | Title | Level | Length | Drilled |\n|---|---|---|---|---|\n")
    if not a.rerender:
        with idx.open("a") as fh:
            fh.write(f"| {script['date']} | {script['title']} | {script.get('level', '')} | {int(dur // 60)}:{int(dur % 60):02d} "
                     f"| {len(drill)} |\n")
    print(json.dumps({"mp3": str(mp3), "duration_s": round(dur), "drilled": len(drill), "chapters": chapters,
                      "audio_url": script.get("audio_url")}, indent=1))


if __name__ == "__main__":
    main()
