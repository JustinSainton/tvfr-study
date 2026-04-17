#!/usr/bin/env bash
# Ship to TestFlight, fully local — no EAS, no Expo cloud, no Xcode UI.
#
# Required env vars:
#   ASC_KEY_ID       — App Store Connect API key ID (10 chars)
#   ASC_ISSUER_ID    — Issuer ID (UUID)
#   ASC_KEY_PATH     — Absolute path to AuthKey_XXXXXXXXXX.p8
#   APPLE_TEAM_ID    — 10-character Apple Developer Team ID
#
# Optional:
#   BUMP_BUILD=1     — auto-increment the CFBundleVersion before archiving
#   SKIP_PREBUILD=1  — reuse existing ios/ (faster when iterating)
#
# Usage:
#   ASC_KEY_ID=... ASC_ISSUER_ID=... ASC_KEY_PATH=/path/AuthKey_...p8 \
#   APPLE_TEAM_ID=XXXXXXXXXX  ./scripts/ship-testflight.sh

set -euo pipefail

cd "$(dirname "$0")/.."

# ─── Preflight ─────────────────────────────────────────────────────────

require() {
  local name="$1"
  if [[ -z "${!name:-}" ]]; then
    echo "✗ $name is not set" >&2
    exit 1
  fi
}
require ASC_KEY_ID
require ASC_ISSUER_ID
require ASC_KEY_PATH
require APPLE_TEAM_ID

if [[ ! -f "$ASC_KEY_PATH" ]]; then
  echo "✗ ASC_KEY_PATH does not exist: $ASC_KEY_PATH" >&2
  exit 1
fi

if ! command -v xcodebuild >/dev/null; then
  echo "✗ xcodebuild missing — install Xcode command line tools" >&2
  exit 1
fi

# Always keep raw xcodebuild output (xcpretty is nice but swallows real errors).
# We mirror stdout to a log file and stream a filtered live view. Log dir is
# created just-in-time per call so `prebuild --clean` doesn't wipe it.
run_xcodebuild() {
  local raw_log_dir="$PWD/ios/build/logs"
  mkdir -p "$raw_log_dir"
  local stage="${STAGE:-xcodebuild}"
  local log="$raw_log_dir/$stage-$(date +%Y%m%d-%H%M%S).log"
  echo "   raw log: $log"
  # Redirect straight to file — no pipe chain. Pipe chains were killing
  # xcodebuild via SIGPIPE on long-running archives.
  local status=0
  xcodebuild "$@" > "$log" 2>&1 || status=$?
  if (( status != 0 )); then
    echo "✗ xcodebuild failed (status $status). Last 30 lines of log:" >&2
    tail -30 "$log" >&2
    return $status
  fi
}

echo "→ Using team $APPLE_TEAM_ID, key $ASC_KEY_ID"

# Apply team ID to app.json if still placeholder
if grep -q '"appleTeamId": "TEAMID000"' app.json; then
  echo "→ Patching app.json with APPLE_TEAM_ID"
  # portable in-place sed (BSD/macOS + GNU)
  /usr/bin/sed -i.bak -E "s/\"appleTeamId\": \"TEAMID000\"/\"appleTeamId\": \"$APPLE_TEAM_ID\"/" app.json
  rm -f app.json.bak
fi

# ─── Version bump ──────────────────────────────────────────────────────

if [[ "${BUMP_BUILD:-0}" = "1" ]]; then
  echo "→ Bumping build number"
  # Bumps ios.buildNumber; expo-cli regenerates Info.plist from app.json
  node -e '
    const fs = require("fs");
    const p = "./app.json";
    const j = JSON.parse(fs.readFileSync(p));
    const cur = Number((j.expo.ios && j.expo.ios.buildNumber) || "0") || 0;
    j.expo.ios = j.expo.ios || {};
    j.expo.ios.buildNumber = String(cur + 1);
    fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
    console.log("   buildNumber =", j.expo.ios.buildNumber);
  '
fi

# ─── Prebuild + pods ───────────────────────────────────────────────────

if [[ "${SKIP_PREBUILD:-0}" != "1" ]]; then
  echo "→ Prebuild"
  npx expo prebuild --platform ios --clean --no-install
  echo "→ pod install"
  ( cd ios && pod install )
else
  if [[ ! -d ios ]]; then
    echo "✗ SKIP_PREBUILD=1 but ios/ doesn't exist. Run once without it first." >&2
    exit 1
  fi
fi

# ─── Archive ────────────────────────────────────────────────────────────

ARCHIVE_PATH="$PWD/ios/build/Prep.xcarchive"
EXPORT_PATH="$PWD/ios/build/export"
EXPORT_OPTS="$PWD/scripts/ExportOptions.plist"

rm -rf "$ARCHIVE_PATH" "$EXPORT_PATH"
mkdir -p "$PWD/ios/build"

echo "→ Archiving (this takes ~5 min)…"
STAGE=archive run_xcodebuild \
  -workspace ios/Prep.xcworkspace \
  -scheme Prep \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE_PATH" \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$ASC_KEY_PATH" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID" \
  archive

if [[ ! -d "$ARCHIVE_PATH" ]]; then
  echo "✗ Archive did not produce $ARCHIVE_PATH" >&2
  exit 1
fi

echo "→ Exporting + uploading to App Store Connect"
# ExportOptions.plist has destination=upload → xcodebuild does the upload
# atomically. No local .ipa is produced in this mode; success is signalled by
# "** EXPORT SUCCEEDED **" + "Uploaded" in the log.
STAGE=export run_xcodebuild \
  -exportArchive \
  -archivePath "$ARCHIVE_PATH" \
  -exportOptionsPlist "$EXPORT_OPTS" \
  -exportPath "$EXPORT_PATH" \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$ASC_KEY_PATH" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID" || true

# Verify success by looking in the export log
EXPORT_LOG="$(ls -t "$PWD/ios/build/logs"/export-*.log 2>/dev/null | head -1)"
if [[ -n "$EXPORT_LOG" ]] && grep -q 'Uploaded Prep' "$EXPORT_LOG" && grep -q '\*\* EXPORT SUCCEEDED \*\*' "$EXPORT_LOG"; then
  echo ""
  echo "✓ Uploaded. Apple processing takes ~15 min before the build appears in TestFlight."
  echo "   https://appstoreconnect.apple.com/apps/"
  exit 0
fi

echo "✗ Upload did not complete. Last 20 lines of export log:" >&2
[[ -n "$EXPORT_LOG" ]] && tail -20 "$EXPORT_LOG" >&2
exit 1
