"""The phrase deck: spaced repetition over whole chunks ("Do you feel like...?"), not single words.

Usage (add --learner <id> before the command when there is more than one learner):
  srs.py add --target "..." --native "..." [--note "..."] [--register neutral|familiar|slang|vulgar] [--tags a,b] [--source s]
  srs.py add-json cards.json        # [{"target","native","note","register","tags","source"}], skips duplicates
  srs.py due [--n 10] [--date YYYY-MM-DD] [--json]
  srs.py pass <id> [<id> ...]       # remembered: move up a step
  srs.py miss <id> [<id> ...]       # forgot or said it wrong: back to step 1, due tomorrow
  srs.py heard <id> [<id> ...]      # drilled in the daily episode: counts as a review
  srs.py find <text>
  srs.py stats

target = the phrase in the language being learned; native = what it means in the learner's own language.
Steps (days until next review): 0, 1, 3, 7, 14, 30, 60, 120. A card at step 4+ (two-week interval or longer) counts as
"known". The deck lives in the app's database; learners/<id>/deck/cards.json is a local backup copy.
"""
import argparse
import datetime as dt
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
from common import today  # noqa: E402

LEARNER = None
DECK = None
STEPS = [0, 1, 3, 7, 14, 30, 60, 120]
REGISTERS = {"neutral", "familiar", "slang", "vulgar"}
FIELDS = ["id", "target", "native", "note", "register", "tags", "source", "added", "step", "due", "reviews", "misses", "last",
          "audio_url"]


def use(learner):
    """Point load/save at one learner's deck (the app keeps each learner's deck separate)."""
    global LEARNER, DECK
    LEARNER = learner
    DECK = common.learner_home(learner) / "deck" / "cards.json"
    DECK.parent.mkdir(parents=True, exist_ok=True)


def load():
    """The deck lives in the app's database; deck/cards.json is a local backup copy."""
    try:
        cards = common.app_api("GET", "/api/sync/cards", learner=LEARNER)["cards"]
        cards = [{k: c.get(k) for k in FIELDS} for c in cards]
        for c in cards:
            c["note"] = c["note"] or ""
            c["tags"] = c["tags"] or []
        DECK.write_text(json.dumps(cards, indent=1, ensure_ascii=False) + "\n")
        return cards
    except Exception as ex:  # offline: work from the backup, sync next time
        print(f"(app unreachable, using local deck: {ex})", file=sys.stderr)
        return json.loads(DECK.read_text()) if DECK.exists() else []


def save(cards):
    DECK.write_text(json.dumps(cards, indent=1, ensure_ascii=False) + "\n")
    common.app_api("POST", "/api/sync/cards", {"cards": [{k: c.get(k) for k in FIELDS} for c in cards]}, learner=LEARNER)


def norm(s):
    """Duplicate check key: no accents, no punctuation, any script (letters and digits in every alphabet count)."""
    s = unicodedata.normalize("NFKD", s.lower())
    s = "".join(ch for ch in s if not 0x300 <= ord(ch) <= 0x36F)
    # Keep letters, digits and marks (vowel signs in Hindi, Thai, Japanese voicing marks...); everything else splits.
    s = "".join(ch if unicodedata.category(ch)[0] in "LNM" else " " for ch in s)
    return re.sub(r"\s+", " ", s).strip()


def new_id(cards):
    n = max([int(c["id"][1:]) for c in cards if c["id"][1:].isdigit()] or [0]) + 1
    return f"c{n:04d}"


def add(cards, target, native, note="", register="neutral", tags=None, source="manual"):
    key = norm(target)
    for c in cards:
        if norm(c["target"]) == key:
            return c, False
    if register not in REGISTERS:
        register = "familiar"
    c = {"id": new_id(cards), "target": target.strip(), "native": native.strip(), "note": note.strip(), "register": register,
         "tags": tags or [], "source": source, "added": today(), "step": 0, "due": today(), "reviews": 0, "misses": 0,
         "last": None}
    cards.append(c)
    return c, True


def advance(c, on=None):
    on = dt.date.fromisoformat(on or today())
    c["step"] = min(c["step"] + 1, len(STEPS) - 1)
    c["due"] = (on + dt.timedelta(days=STEPS[c["step"]])).isoformat()
    c["reviews"] += 1
    c["last"] = on.isoformat()


def reset(c, on=None):
    on = dt.date.fromisoformat(on or today())
    c["step"] = 1
    c["due"] = (on + dt.timedelta(days=1)).isoformat()
    c["reviews"] += 1
    c["misses"] += 1
    c["last"] = on.isoformat()


def due(cards, n=10, on=None):
    on = on or today()
    d = [c for c in cards if c["due"] <= on]
    # missed cards first, then the oldest-due, new cards last
    d.sort(key=lambda c: (-c["misses"] if c["step"] <= 1 and c["reviews"] else 0, c["step"] == 0, c["due"], c["id"]))
    return d[:n]


def pick(cards, n=12, max_new=4, focus_ids=(), on=None):
    """Today's drill: the episode's own new phrases first, then due reviews, then new deck cards up to max_new."""
    byid = {c["id"]: c for c in cards}
    focus = [byid[i] for i in focus_ids if i in byid][:max_new]
    taken = {c["id"] for c in focus}
    pool = [c for c in due(cards, len(cards), on) if c["id"] not in taken]
    reviews = [c for c in pool if c["step"] > 0][: max(0, n - len(focus))]
    room_new = max(0, min(max_new - len(focus), n - len(focus) - len(reviews)))
    fresh = [c for c in pool if c["step"] == 0][:room_new]
    return focus + reviews + fresh


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--learner", help="learner id (folder name in learners/); optional when there is only one")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add")
    a.add_argument("--target", required=True, help="the phrase in the language you're learning")
    a.add_argument("--native", required=True, help="what it means in your language")
    a.add_argument("--note", default="")
    a.add_argument("--register", default="neutral")
    a.add_argument("--tags", default="")
    a.add_argument("--source", default="manual")
    aj = sub.add_parser("add-json")
    aj.add_argument("file")
    d = sub.add_parser("due")
    d.add_argument("--n", type=int, default=10)
    d.add_argument("--date")
    d.add_argument("--json", action="store_true")
    for name in ("pass", "miss", "heard"):
        p = sub.add_parser(name)
        p.add_argument("ids", nargs="+")
    f = sub.add_parser("find")
    f.add_argument("text")
    sub.add_parser("stats")
    args = ap.parse_args()
    use(args.learner or common.default_learner())

    cards = load()
    if args.cmd == "add":
        c, new = add(cards, args.target, args.native, args.note, args.register, [t for t in args.tags.split(",") if t],
                     args.source)
        save(cards)
        print(("added " if new else "already in deck ") + c["id"], c["target"])
    elif args.cmd == "add-json":
        items = json.loads(Path(args.file).read_text())
        n = 0
        for it in items:
            _, new = add(cards, it["target"], it["native"], it.get("note", ""), it.get("register", "neutral"),
                         it.get("tags", []), it.get("source", "import"))
            n += new
        save(cards)
        print(f"added {n} of {len(items)} (the rest were already in the deck)")
    elif args.cmd == "due":
        ds = due(cards, args.n, args.date)
        if args.json:
            print(json.dumps(ds, ensure_ascii=False, indent=1))
        else:
            total = len([c for c in cards if c["due"] <= (args.date or today())])
            print(f"{total} due, showing {len(ds)}")
            for c in ds:
                print(f"{c['id']}  [{c['register'][:3]}]  {c['native']}  ->  {c['target']}")
    elif args.cmd in ("pass", "miss", "heard"):
        byid = {c["id"]: c for c in cards}
        for i in args.ids:
            if i not in byid:
                print("no card", i)
                continue
            (reset if args.cmd == "miss" else advance)(byid[i])
        save(cards)
        print(f"{args.cmd}: {len(args.ids)} card(s)")
    elif args.cmd == "find":
        k = norm(args.text)
        for c in cards:
            if k in norm(c["target"]) or k in norm(c["native"]):
                print(f"{c['id']}  step {c['step']}  due {c['due']}  {c['target']}  =  {c['native']}")
    elif args.cmd == "stats":
        known = len([c for c in cards if c["step"] >= 4])
        learning = len([c for c in cards if 0 < c["step"] < 4])
        new = len([c for c in cards if c["step"] == 0])
        dtoday = len([c for c in cards if c["due"] <= today()])
        print(f"{len(cards)} cards: {known} known (step 4+), {learning} learning, {new} new. {dtoday} due today.")


if __name__ == "__main__":
    main()
