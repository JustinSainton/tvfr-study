#!/usr/bin/env bash
# Path B helper: install a downloaded Apple Distribution cert + provisioning
# profile after creating them manually in the Apple Developer Portal.
#
# Prerequisites (done manually at developer.apple.com):
#   1. Upload scripts/signing/distribution.csr to create a Distribution cert
#      (Apple will return distribution.cer — save to ~/Downloads/)
#   2. Create/register the App ID `com.trent.prep` (if not already)
#   3. Create an App Store provisioning profile for that App ID,
#      selecting the Distribution cert you just made.
#      Download the .mobileprovision to ~/Downloads/
#
# Then run this script. It will:
#   • Import the cert + private key into your login keychain
#   • Install the provisioning profile in the expected location
#   • Print next-step instructions

set -euo pipefail

cd "$(dirname "$0")/.."

CER_PATH="${1:-$HOME/Downloads/distribution.cer}"
PROFILE_PATH="${2:-}"

if [[ ! -f "$CER_PATH" ]]; then
  echo "✗ Certificate not found at: $CER_PATH"
  echo "  Pass its path as the first argument, or drop it at ~/Downloads/distribution.cer"
  exit 1
fi

echo "→ Importing Distribution cert"
security import "$CER_PATH" -k ~/Library/Keychains/login.keychain-db -T /usr/bin/codesign 2>&1 | tail -3

echo "→ Ensuring private key is in the keychain"
if [[ -f scripts/signing/distribution.key ]]; then
  security import scripts/signing/distribution.key -k ~/Library/Keychains/login.keychain-db -t priv -f pem -T /usr/bin/codesign 2>&1 | tail -3 || true
else
  echo "  (no scripts/signing/distribution.key found — skip if cert was made via Keychain Access)"
fi

if [[ -n "$PROFILE_PATH" ]]; then
  if [[ ! -f "$PROFILE_PATH" ]]; then
    echo "✗ Provisioning profile not found: $PROFILE_PATH" >&2
    exit 1
  fi
  echo "→ Installing provisioning profile"
  mkdir -p ~/Library/Developer/Xcode/UserData/Provisioning\ Profiles/
  # Xcode 14+ uses a different directory; install into both to be safe
  mkdir -p ~/Library/MobileDevice/Provisioning\ Profiles/ 2>/dev/null || true
  cp "$PROFILE_PATH" ~/Library/Developer/Xcode/UserData/Provisioning\ Profiles/
  cp "$PROFILE_PATH" ~/Library/MobileDevice/Provisioning\ Profiles/ 2>/dev/null || true
  echo "   installed"
fi

echo ""
echo "✓ Cert installed. Verify with:"
echo "   security find-identity -v -p codesigning | grep Distribution"
echo ""
echo "Next: re-run the export step."
echo "   SKIP_PREBUILD=1 ASC_KEY_ID=... ASC_ISSUER_ID=... \\"
echo "   ASC_KEY_PATH=... APPLE_TEAM_ID=6CJ76J3665 \\"
echo "   npm run ship:testflight"
