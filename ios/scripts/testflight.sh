#!/bin/bash
# Archive Coach (the language coach app), sign it for App Store distribution with the App Store Connect API key, upload to TestFlight
# (internal testing only: no Beta App Review), and wait for processing.
#
#   ./scripts/testflight.sh            (or: make testflight)
#   NO_WAIT=1 make testflight          skip waiting for App Store Connect processing
#   BUILD_NUMBER=123 make testflight   force a build number
set -euo pipefail
# Xcode export breaks on Homebrew rsync; keep system tools first.
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

# 1. Xcode + API key
xcodebuild -version >/dev/null 2>&1 || die "Full Xcode isn't active. Install Xcode from the App Store, open it once, then:
  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
say "Using $(xcodebuild -version | head -1)"
ENVOUT=$(./scripts/asc.py env) || exit $?
eval "$ENVOUT"
[ -n "${TEAM_ID:-}" ] || die "Set TEAM_ID in $ROOT/asc.env (developer.apple.com > Account > Membership details)."
[ -n "${COACH_HOST:-}" ] && [ "$COACH_HOST" != "your-app.vercel.app" ] || die "Set COACH_HOST in $ROOT/asc.env to your deployed site (no https://)."
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

# 2. App record must exist (Apple's API can't create it); also registers the bundle id and the internal group.
./scripts/asc.py setup || die "Fix the App Store Connect step above, then re-run make testflight."

# 3. Build number: above anything already uploaded, and time-based so it always increases.
LATEST=$(./scripts/asc.py latest-build 2>/dev/null || echo 0)
NUM="${BUILD_NUMBER:-$(date +%y%m%d%H%M)}"
[ "$NUM" -gt "$LATEST" ] 2>/dev/null || NUM=$((LATEST + 1))
VERSION=$(sed -n 's/.*MARKETING_VERSION = \(.*\);/\1/p' Coach.xcodeproj/project.pbxproj | head -1)
say "Coach $VERSION ($NUM), team $TEAM_ID, bundle id $BUNDLE_ID"

# 4. Config + archive
COACH_HOST="$COACH_HOST" APP_DISPLAY_NAME="${APP_DISPLAY_NAME:-Coach}" ./scripts/write-config.sh "$TEAM_ID" "$BUNDLE_ID"
OUT="build/testflight/$NUM"
mkdir -p "$OUT"
xcodebuild -project Coach.xcodeproj -scheme Coach -configuration Release \
  -destination "generic/platform=iOS" -archivePath "$OUT/Coach.xcarchive" -derivedDataPath build/dd \
  CURRENT_PROJECT_VERSION="$NUM" CODE_SIGNING_ALLOWED=NO "${AUTH[@]}" archive 2>&1 | tee "$OUT/archive.log" \
  | grep -E "error:|ARCHIVE (SUCCEEDED|FAILED)" || true
grep -q "ARCHIVE SUCCEEDED" "$OUT/archive.log" || die "Archive failed; see ios/$OUT/archive.log"
# 5. Export an App Store Connect .ipa (automatic signing; internal TestFlight only)
cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>teamID</key><string>$TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>testFlightInternalTestingOnly</key><true/>
</dict>
</plist>
PLIST
xcodebuild -exportArchive -archivePath "$OUT/Coach.xcarchive" -exportPath "$OUT" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  "${AUTH[@]}" 2>&1 | tee "$OUT/export.log" | grep -E "error:|EXPORT (SUCCEEDED|FAILED)" || true
IPA=$(ls "$OUT"/*.ipa 2>/dev/null | head -1)
[ -n "$IPA" ] || die "Export failed; see ios/$OUT/export.log"
rm -rf "$OUT/check" && mkdir -p "$OUT/check" && unzip -q "$IPA" -d "$OUT/check"
/usr/libexec/PlistBuddy -c "Print :NSMicrophoneUsageDescription" "$OUT"/check/Payload/*.app/Info.plist >/dev/null \
  || die "The exported app has no microphone usage text; the voice partner would crash. Not uploading."
say "Microphone permission text present."

# 6. Upload with the API key (altool finds AuthKey_<id>.p8 via API_PRIVATE_KEYS_DIR).
say "Uploading $(basename "$IPA")"
API_PRIVATE_KEYS_DIR="$ROOT/.keys" xcrun altool --upload-app --type ios --file "$IPA" \
  --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" 2>&1 | tee "$OUT/upload.log" | grep -vE "^\s*$" | tail -5
if ! grep -qiE "No errors uploading|UPLOAD SUCCEEDED|successfully uploaded" "$OUT/upload.log"; then
  # Fallback: let xcodebuild upload directly (ExportOptions destination=upload), same API key.
  say "altool upload didn't confirm; uploading through xcodebuild instead"
  sed 's|<string>export</string>|<string>upload</string>|' "$OUT/ExportOptions.plist" > "$OUT/ExportOptions-upload.plist"
  xcodebuild -exportArchive -archivePath "$OUT/Coach.xcarchive" -exportPath "$OUT/upload" -exportOptionsPlist "$OUT/ExportOptions-upload.plist" \
    "${AUTH[@]}" 2>&1 | tee "$OUT/upload2.log" | grep -E "error:|EXPORT (SUCCEEDED|FAILED)|Upload succeeded" || true
  grep -qE "EXPORT SUCCEEDED|Upload succeeded" "$OUT/upload2.log" || die "Upload failed; see ios/$OUT/upload.log and upload2.log"
fi

say "Uploaded Coach $VERSION build $NUM."
if [ -z "${NO_WAIT:-}" ]; then
  say "Waiting for App Store Connect to process it (usually 5-15 min; Ctrl-C is safe, the upload is done)"
  ./scripts/asc.py wait "$NUM"
else
  echo "Processing takes 5-15 min. Check with: ./scripts/asc.py status"
fi
echo "
Next: on the iPhone open TestFlight > Coach > Install (or Update). Builds last 90 days; run 'make testflight' for each new version."
