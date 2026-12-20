#!/usr/bin/env python3
"""App Store Connect API helper for the Coach iPhone app (stdlib only; signs the JWT with the openssl CLI).

Reads ios/asc.env (gitignored) and the key at ios/.keys/AuthKey_<KEY_ID>.p8 (gitignored, chmod 600).

  scripts/asc.py env            shell exports for testflight.sh (key, issuer, key path, team, bundle id, host, name)
  scripts/asc.py check          is the key there and does it authenticate
  scripts/asc.py status         bundle id, app record, latest builds, beta groups
  scripts/asc.py setup          register the bundle id, find the app record, make the internal group, add the tester
  scripts/asc.py latest-build   highest build number uploaded so far (0 if none)
  scripts/asc.py wait <build>   poll until that build finishes processing, then make sure the internal group has it
"""
import base64, glob, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.appstoreconnect.apple.com"


def die(msg, code=1):
    print(msg, file=sys.stderr)
    sys.exit(code)


def load_cfg():
    cfg = {"BUNDLE_ID": "", "APP_NAME": "Language Coach", "GROUP_NAME": "Coach", "APP_DISPLAY_NAME": "Coach"}
    path = os.path.join(ROOT, "asc.env")
    if os.path.exists(path):
        for line in open(path):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"').strip("'")
    for k in ("ASC_KEY_ID", "ASC_ISSUER_ID", "TEAM_ID", "BUNDLE_ID", "TESTER_EMAILS", "COACH_HOST", "APP_DISPLAY_NAME"):
        if os.environ.get(k):
            cfg[k] = os.environ[k]
    keys = sorted(glob.glob(os.path.join(ROOT, ".keys", "AuthKey_*.p8")))
    if not cfg.get("ASC_KEY_ID") and len(keys) == 1:
        cfg["ASC_KEY_ID"] = os.path.basename(keys[0])[len("AuthKey_"):-len(".p8")]
    if cfg.get("ASC_KEY_ID"):
        cfg["KEY_PATH"] = os.path.join(ROOT, ".keys", f"AuthKey_{cfg['ASC_KEY_ID']}.p8")
    return cfg


def require_ids(cfg):
    bid = cfg.get("BUNDLE_ID", "")
    if not bid or bid.startswith("com.example."):
        die(f"Set BUNDLE_ID in {ROOT}/asc.env to a reverse-domain id you own, e.g. com.yourname.languagecoach")


def require_key(cfg):
    missing = [k for k in ("ASC_KEY_ID", "ASC_ISSUER_ID") if not cfg.get(k)]
    if missing or not os.path.exists(cfg.get("KEY_PATH", "")):
        die(
            "App Store Connect API key not set up yet.\n"
            "  1. App Store Connect > Users and Access > Integrations > App Store Connect API > Team Keys > +\n"
            "     (name it 'App uploads', access: Admin, so Xcode can create the distribution certificate). Download the .p8 (one chance only).\n"
            f"  2. mkdir -p {ROOT}/.keys && mv ~/Downloads/AuthKey_XXXXXXXXXX.p8 {ROOT}/.keys/ && chmod 600 {ROOT}/.keys/*.p8\n"
            f"  3. Put the Issuer ID (top of that page) in {ROOT}/asc.env as ASC_ISSUER_ID=... (see asc.env.example)\n"
            f"  missing: {', '.join(missing) or 'the .p8 file at ' + cfg.get('KEY_PATH', '.keys/AuthKey_<KEYID>.p8')}",
            2,
        )
    require_ids(cfg)
    mode = os.stat(cfg["KEY_PATH"]).st_mode & 0o777
    if mode & 0o077:
        os.chmod(cfg["KEY_PATH"], 0o600)


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def der_to_raw(der):
    """ECDSA DER signature -> 64-byte r||s (JWS ES256 format)."""
    assert der[0] == 0x30
    i = 2 if der[1] < 0x80 else 2 + (der[1] & 0x7F)
    out = b""
    for _ in range(2):
        assert der[i] == 0x02
        n = der[i + 1]
        v = der[i + 2 : i + 2 + n].lstrip(b"\x00")
        out += v.rjust(32, b"\x00")
        i += 2 + n
    return out


def jwt(cfg):
    head = b64u(json.dumps({"alg": "ES256", "kid": cfg["ASC_KEY_ID"], "typ": "JWT"}).encode())
    now = int(time.time())
    body = b64u(json.dumps({"iss": cfg["ASC_ISSUER_ID"], "iat": now, "exp": now + 1140, "aud": "appstoreconnect-v1"}).encode())
    msg = f"{head}.{body}".encode()
    der = subprocess.run(["openssl", "dgst", "-sha256", "-sign", cfg["KEY_PATH"]], input=msg, capture_output=True, check=True).stdout
    return f"{head}.{body}.{b64u(der_to_raw(der))}"


def call(cfg, method, path, body=None, ok404=False):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Authorization", f"Bearer {jwt(cfg)}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        text = e.read().decode(errors="replace")
        if ok404 and e.code == 404:
            return None
        try:
            errs = json.loads(text).get("errors", [])
            text = "; ".join(f"{x.get('title')}: {x.get('detail')}" for x in errs) or text
        except Exception:
            pass
        raise RuntimeError(f"{method} {path} -> {e.code}: {text[:400]}")


def find_bundle(cfg):
    r = call(cfg, "GET", f"/v1/bundleIds?filter[identifier]={cfg['BUNDLE_ID']}&filter[platform]=IOS&limit=5")
    return next((d for d in r.get("data", []) if d["attributes"]["identifier"] == cfg["BUNDLE_ID"]), None)


def find_app(cfg):
    r = call(cfg, "GET", f"/v1/apps?filter[bundleId]={cfg['BUNDLE_ID']}&limit=5")
    return next((d for d in r.get("data", []) if d["attributes"]["bundleId"] == cfg["BUNDLE_ID"]), None)


def builds(cfg, app_id, limit=5):
    r = call(cfg, "GET", f"/v1/builds?filter[app]={app_id}&sort=-uploadedDate&limit={limit}")
    return r.get("data", [])


def internal_group(cfg, app_id, create=False):
    r = call(cfg, "GET", f"/v1/apps/{app_id}/betaGroups?limit=50")
    g = next((d for d in r.get("data", []) if d["attributes"].get("isInternalGroup")), None)
    if g or not create:
        return g
    return call(cfg, "POST", "/v1/betaGroups", {"data": {
        "type": "betaGroups",
        "attributes": {"name": cfg["GROUP_NAME"], "isInternalGroup": True, "hasAccessToAllBuilds": True},
        "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
    }})["data"]


NO_APP = """No App Store Connect app record for {bid} yet. One-time step (about a minute):
  App Store Connect > Apps > + > New App
    Platform: iOS   Name: {name} (any unused App Store name works; it never goes public)
    Primary language: English (U.S.)   Bundle ID: {bid}   SKU: languagecoach   User access: Full Access
  Then: make testflight   (Apple's API can't create app records, so this one click stays manual.)"""


def cmd_env(cfg):
    require_key(cfg)
    for k, v in (("ASC_KEY_ID", cfg["ASC_KEY_ID"]), ("ASC_ISSUER_ID", cfg["ASC_ISSUER_ID"]), ("ASC_KEY_PATH", cfg["KEY_PATH"]),
                 ("TEAM_ID", cfg.get("TEAM_ID", "")), ("BUNDLE_ID", cfg["BUNDLE_ID"]),
                 ("COACH_HOST", cfg.get("COACH_HOST", "")), ("APP_DISPLAY_NAME", cfg.get("APP_DISPLAY_NAME", "Coach"))):
        print(f"export {k}='{v}'")


def cmd_check(cfg):
    require_key(cfg)
    call(cfg, "GET", "/v1/apps?limit=1")
    print(f"API key {cfg['ASC_KEY_ID']} works.")


def cmd_status(cfg):
    require_key(cfg)
    b = find_bundle(cfg)
    print(f"Bundle id {cfg['BUNDLE_ID']}: {'registered' if b else 'not registered (automatic signing or `setup` registers it)'}")
    a = find_app(cfg)
    if not a:
        print(NO_APP.format(bid=cfg["BUNDLE_ID"], name=cfg["APP_NAME"]))
        return
    print(f"App record: {a['attributes']['name']} (id {a['id']})")
    for d in builds(cfg, a["id"]):
        at = d["attributes"]
        print(f"  build {at['version']}  {at.get('processingState')}  uploaded {at.get('uploadedDate', '')[:16]}  expired={at.get('expired')}")
    g = internal_group(cfg, a["id"])
    print(f"Internal group: {g['attributes']['name'] if g else 'none yet (setup creates one)'}")


def cmd_setup(cfg):
    require_key(cfg)
    if not find_bundle(cfg):
        call(cfg, "POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {
            "identifier": cfg["BUNDLE_ID"], "name": "Language coach", "platform": "IOS"}}})
        print(f"Registered bundle id {cfg['BUNDLE_ID']}.")
    else:
        print(f"Bundle id {cfg['BUNDLE_ID']} already registered.")
    a = find_app(cfg)
    if not a:
        print(NO_APP.format(bid=cfg["BUNDLE_ID"], name=cfg["APP_NAME"]))
        sys.exit(3)
    g = internal_group(cfg, a["id"], create=True)
    print(f"Internal TestFlight group '{g['attributes']['name']}' (all builds, no Beta App Review).")
    emails = [e.strip() for e in cfg.get("TESTER_EMAILS", "").split(",") if e.strip()]
    have = {t["attributes"].get("email", "").lower() for t in
            call(cfg, "GET", f"/v1/betaGroups/{g['id']}/betaTesters?limit=200").get("data", [])}
    for email in emails:
        if email.lower() in have:
            print(f"{email} is already in the group.")
            continue
        try:
            call(cfg, "POST", "/v1/betaTesters", {"data": {"type": "betaTesters", "attributes": {"email": email},
                "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": g["id"]}]}}}})
            print(f"Invited {email} to the internal group (TestFlight sends the email).")
        except RuntimeError as e:
            print(f"Couldn't add {email} by API ({e}).\n  Add by hand: App Store Connect > the app > TestFlight > {g['attributes']['name']} > Testers > +.")
    if not emails:
        print("No TESTER_EMAILS in asc.env: add testers in App Store Connect > TestFlight > internal group > +.")


def cmd_latest(cfg):
    require_key(cfg)
    a = find_app(cfg)
    nums = [int(d["attributes"]["version"]) for d in (builds(cfg, a["id"], 20) if a else []) if d["attributes"]["version"].isdigit()]
    print(max(nums) if nums else 0)


def cmd_wait(cfg, version):
    require_key(cfg)
    a = find_app(cfg) or die("No app record; see `scripts/asc.py status`.")
    deadline = time.time() + 40 * 60
    while time.time() < deadline:
        d = next((x for x in builds(cfg, a["id"], 20) if x["attributes"]["version"] == version), None)
        state = d["attributes"].get("processingState") if d else "NOT_SEEN_YET"
        print(f"build {version}: {state}", flush=True)
        if state == "VALID":
            g = internal_group(cfg, a["id"], create=True)
            if not g["attributes"].get("hasAccessToAllBuilds"):
                call(cfg, "POST", f"/v1/betaGroups/{g['id']}/relationships/builds", {"data": [{"type": "builds", "id": d["id"]}]})
            print(f"Build {version} is on TestFlight for '{g['attributes']['name']}'. Open TestFlight on the iPhone and tap Install/Update.")
            return
        if state in ("FAILED", "INVALID"):
            die(f"Build {version} {state}: check the email from App Store Connect.")
        time.sleep(30)
    die("Still processing after 40 minutes; check App Store Connect > TestFlight.")


if __name__ == "__main__":
    cfg = load_cfg()
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    try:
        if cmd == "env": cmd_env(cfg)
        elif cmd == "check": cmd_check(cfg)
        elif cmd == "status": cmd_status(cfg)
        elif cmd == "setup": cmd_setup(cfg)
        elif cmd == "latest-build": cmd_latest(cfg)
        elif cmd == "wait": cmd_wait(cfg, sys.argv[2])
        else: die(__doc__)
    except RuntimeError as e:
        die(str(e))
