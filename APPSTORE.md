# App Store submission guide — Prep

Everything an Apple Developer Program member needs to get this app into
TestFlight and ultimately the App Store.

## Prerequisites

- [ ] Apple Developer Program membership ($99/yr)
- [ ] Xcode 16+ (for iOS 26 SDK)
- [ ] Bundle ID registered in Apple Developer portal:
      **`com.trent.prep`** (matches `app.json`)
- [ ] App Store Connect app record created with that bundle ID

## API key setup (one-time)

Your App Store Connect API key must have **Access to Certificates, Identifiers
& Profiles** enabled — without this, xcodebuild cannot mint a Distribution
certificate and the export step fails. This is a checkbox set at key creation
time only; an existing key without it must be regenerated.

1. Go to [App Store Connect → Users & Access → Keys](https://appstoreconnect.apple.com/access/api)
2. Click **+** to create a new key
3. **Role:** App Manager
4. **Check the "Access to Certificates, Identifiers & Profiles" box**
5. Download the `.p8`, note the Key ID and Issuer ID
6. Save the `.p8` to `~/.appstoreconnect/private_keys/AuthKey_<KeyID>.p8`

### Fallback — manual certificate creation

If you'd rather not regenerate the API key, a pre-generated CSR is ready:

```
scripts/signing/distribution.csr
```

1. Upload that CSR at [developer.apple.com → Certificates → + → Apple Distribution](https://developer.apple.com/account/resources/certificates/add)
2. Download the resulting `distribution.cer` to `~/Downloads/`
3. At [developer.apple.com → Profiles → + → App Store](https://developer.apple.com/account/resources/profiles/add), create a profile for `com.trent.prep` using the new cert. Download the `.mobileprovision`.
4. Run:

```bash
bash scripts/install-manual-cert.sh ~/Downloads/distribution.cer ~/Downloads/Prep_AppStore.mobileprovision
```

Then re-ship with `SKIP_PREBUILD=1 npm run ship:testflight`.

## Build for TestFlight — one command, fully local (no EAS)

```bash
export ASC_KEY_ID=XXXXXXXXXX
export ASC_ISSUER_ID=69a6de70-xxxx-xxxx-xxxx-xxxxxxxxxxxx
export ASC_KEY_PATH=/path/to/AuthKey_XXXXXXXXXX.p8
export APPLE_TEAM_ID=ABCDE12345

npm run ship:testflight
```

That script (`scripts/ship-testflight.sh`) runs the full pipeline on your
machine: `expo prebuild --clean → pod install → xcodebuild archive →
xcodebuild -exportArchive → xcrun altool --upload-app`. No cloud services,
no Xcode UI, no EAS. ~5 min archive + ~15 min Apple processing.

Optional env vars:

- `BUMP_BUILD=1` — auto-increment `ios.buildNumber` in `app.json` before archiving
- `SKIP_PREBUILD=1` — reuse existing `ios/` (faster re-runs while iterating)

### If you'd rather use Xcode UI

```bash
npx expo prebuild --platform ios --clean
cd ios && pod install && cd ..
open ios/Prep.xcworkspace
```

Then in Xcode: Signing & Capabilities → pick team → Product → Archive →
Organizer → Distribute App → App Store Connect → Upload.

## TestFlight distribution

Internal testers (up to 100, no review needed):
1. App Store Connect → TestFlight → **Internal Testing**
2. Add your friend's Apple ID as a tester
3. Enable the latest build for that group

External testers (up to 10,000, 24-48h review):
1. Add external group, fill in test info / feedback email / beta description
2. Submit for beta review

## App Store listing copy

Paste these into App Store Connect → App Information.

### Name

**Prep — EMS Study**

### Subtitle (30 chars)

`Protocol drill, earned crowns`

### Promotional text (170 chars)

`Never forget which protocols you've reviewed. Color-coded freshness, timed drills, on-device flashcards, and Apple Intelligence scenarios for Washington County EMS responders.`

### Description (full)

```
Prep is a private study companion for Washington County EMS responders. It turns the 2026 Patient Treatment Protocols into a visible heatmap of your readiness — so you always know what to review next, and what's fresh enough to trust.

WHAT IT DOES

— A color-coded tile per topic: green (fresh), orange (fading), red (stale), gold (mastered). Decay happens automatically as time passes.

— Three drill modes: a focused study timer, self-graded flashcard decks (550 hand-authored questions across every topic), and reference lookup that doesn't "count" toward freshness.

— Up next: the three topics decaying fastest, surfaced on your home screen.

— Streak counter for daily study habit, not daily shaming.

— The full protocol PDFs bundled for offline reading. Auto-updates when the county publishes revisions.

— Shareable progress card.

APPLE INTELLIGENCE (iOS 26+)

When available, the app uses Apple's on-device Foundation Models to generate fresh drill questions and realistic prehospital scenarios — nothing ever leaves your phone.

PRIVATE BY DEFAULT

No accounts. No cloud. No tracking. Your study log lives in a local SQLite database on your device. Uninstall the app and it's gone.

NOT MEDICAL ADVICE

This app helps you review — it does not replace the official protocols, medical direction, or your scope of practice. Always verify doses and destination criteria against the current official protocol before patient care.
```

### Keywords (100 chars, comma-separated)

`EMS,paramedic,EMT,protocols,study,flashcards,medical,emergency,Washington County,readiness`

### Support URL

A public README or issues page. Create a GitHub repo or use a personal site.

### Marketing URL

Same. Optional.

### Primary category

**Medical**

### Secondary category

**Education**

### Age rating

4+ (medical reference; no objectionable content).

## App Store assets

### App icon

`assets/icon.png` — 1024×1024 PNG. Generated by `scripts/gen-icon.py`.

### Screenshots (required)

iPhone 6.9" (iPhone 16 Pro Max) and iPhone 6.5" (iPhone 11 Pro Max) are
the two required sizes. Capture 3–5 of each:

1. **Home heatmap** — shows the color-coded tiles
2. **Topic detail** — stat cards and action buttons
3. **Timer running** — the big clock with the pulsing dot
4. **Flashcard quiz** — revealed answer
5. **Stats** — shareable progress card

Capture on simulator, save to `assets/screenshots/`. Drag into App Store
Connect under Media Manager.

### App preview (optional)

A 15-30 second screen recording showing the happy path: open → tap stale
topic → run quiz → see heatmap tile go green. Massively improves conversion.

## Data privacy disclosure

In App Store Connect → App Privacy, declare:

- **Data Collection:** None.
- **Tracking:** Not used to track the user.

This is enforced at the code level — there is no analytics SDK, no crash
reporter, no server — and backed by `ios/Prep/PrivacyInfo.xcprivacy`.

## Apple Intelligence disclosure

Apple does not require a separate entitlement to use the Foundation Models
framework. However, the App Review team may ask how you're using it. Answer:

> "The app uses FoundationModels (on-device only) to generate additional
> practice flashcards and clinical scenarios for the user's self-study.
> No user data leaves the device. Generation is optional — the app is fully
> functional without Apple Intelligence."

## Review notes

```
This app is a study tool for EMS protocols published publicly by Washington County, OR. The PDFs bundled in the app are public government documents (washingtoncountyor.gov/ems/responder-resources). The app does not claim medical authority — the in-app About text explicitly directs users to verify all doses and destinations against the current official protocol before patient care.

No test account is required. The app is fully functional with no sign-in.

Apple Intelligence integration is optional and degrades gracefully on devices without support.
```

## Post-launch update cadence

- **App code:** as needed via regular App Store updates.
- **Protocol PDFs:** auto-refresh from `washingtoncountyor.gov` via the
  in-app "Check for protocol updates" in Settings. No App Store release
  required for protocol revisions.
- **Flashcards:** bundled JSON; ship an app update when the question bank
  meaningfully changes. `npm run generate-flashcards` regenerates them.
