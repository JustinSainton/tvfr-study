# Prep — Washington County EMS Study Companion

A field-manual-themed iOS app that helps an EMT track how recently they've
reviewed each of the 2026 Washington County patient treatment protocols,
using a color-decayed heatmap, timed study sessions, and flashcard drills.

## Quickstart

```bash
npm install
npx expo start
# press `i` to open in iOS simulator, or scan the QR in Expo Go
```

The app runs in **Expo Go** with no custom native code required for v1. A
custom dev client is only needed if you wire in the optional on-device
Apple Foundation Models personalization layer (iOS 26+).

## What's in the box

```
app/                       Expo Router screens
  _layout.tsx              Root stack, font loading, boot
  index.tsx                Home heatmap + up-next + streak
  topic/[id].tsx           Topic detail: history, actions, notes
  timer/[id].tsx           Study timer (modal)
  quiz/[id].tsx            Self-assessment flashcard deck (modal)
  pdf/[id].tsx             PDF viewer with Study/Reference toggle
  stats.tsx                Lifetime stats + shareable progress card

src/
  theme/                   Color, type, space, motion tokens
  components/              TopicTile, Button, Text, HapticPressable, …
  lib/
    topics.ts              ~65 curated sub-topics mapped to 9 PDFs
    freshness.ts           Decay → color bucket rules (the product's "heartbeat")
    freshness-boost.ts     🧪 YOUR TURN — how sessions translate to credit
    db.ts                  expo-sqlite: sessions, quizzes, settings
    store.ts               Zustand — boot, refresh, logSession
    flashcards.ts          Baseline deck + PersonalizationProvider hooks
    haptics.ts             Haptic vocabulary
    notifications.ts       Weekly review digest
    format.ts              Duration / relative-day helpers

assets/
  pdfs/                    The 9 bundled protocol PDFs (33 MB)
  flashcards/seed-cards.json   8 topics × 10 drill cards (expandable)

scripts/
  download-pdfs.mjs        Re-fetch protocol PDFs from Washington County
  generate-flashcards.mjs  Stub for Claude-powered deck generation
```

## Design context

See `.impeccable.md` — dark, field-manual aesthetic; warm off-white on
warm-tinted near-black; Archivo + Geist typography; earthy state colors
(pine/ember/emergency/gold); haptics and micro-animation on every tap.

## Freshness model

A topic moves through buckets based on days since last study:

| Bucket       | Condition                                                   |
| ------------ | ----------------------------------------------------------- |
| `unreviewed` | Never studied                                               |
| `fresh`      | Studied within 30 days                                      |
| `fading`     | 30–90 days                                                  |
| `stale`      | >90 days                                                    |
| `crown`      | ≥120 lifetime minutes AND studied within 60 days            |

Reference-mode reading does **not** count toward freshness — only
timed study and quiz sessions do.

## Apple Foundation Models (iOS 26+) — built in

A local native module in `modules/apple-intelligence/` bridges Apple's
on-device Foundation Models framework. When available, the app exposes:

- **"Fresh questions"** at the end of any quiz → generates 8 new drill
  cards on-device from the topic title
- **"Scenario drill"** on the topic detail screen → generates a realistic
  prehospital scenario (easy/medium/hard) that ends with a decision point
- **Graceful fallback** — on iOS <26, Android, web, simulator without AI
  assets, or Expo Go, the affordances silently hide. The app is fully
  functional without them.

An "Apple Intelligence" badge appears whenever personalization is active.

### Running with the personalization layer

Because this requires a native module, **Expo Go cannot load it**.
Use a custom dev client:

```bash
npx expo prebuild --platform ios
npx expo run:ios              # builds + launches a dev client
```

The app itself works fine in Expo Go; only the personalization features
are gated on a custom build.

### Module files

- `modules/apple-intelligence/ios/AppleIntelligenceModule.swift`
  Swift bridge using `FoundationModels.LanguageModelSession` and
  `@Generable` structured output for flashcards.
- `modules/apple-intelligence/src/index.ts` TypeScript bindings
- `src/lib/personalization-apple.ts` PersonalizationProvider impl
- `src/lib/flashcards.ts` provider abstraction + boot

## Home screen widget (iOS)

A small/medium-family widget displays streak, stale-topic count, hours, crown
count, and the "up next" topic title. Configured via
`targets/widget/` (`@bacons/apple-targets`) and data-shared with the main app
through App Group `group.com.trent.prep`.

The main app calls `pushWidget(state)` from `src/lib/store.ts` after every
refresh, which writes JSON to shared UserDefaults and triggers
`WidgetCenter.shared.reloadAllTimelines()`. The widget's timeline provider
reads the same key at render time.

To appear on the home screen, the user long-presses → Add Widget → "Prep".

## OTA protocol updates

`src/lib/protocol-updates.ts` fetches Last-Modified/ETag headers for each of
the 9 bundled PDFs from the county's site. Changed files are downloaded to
`documentDirectory/protocols/` and preferred by the PDF viewer over the
bundled copies. Runs opportunistically once per 24 hours on launch, and
on-demand via Settings.

No protocol revision requires an App Store release — updates propagate to
users the next time they open the app with connectivity.

## Regenerating flashcards

When the county updates the protocols (annually), run:

```bash
npm run download-pdfs
# Then optionally, with your own Anthropic API key:
ANTHROPIC_API_KEY=sk-ant-… npm run generate-flashcards
```

The generator is a dev tool — users never need to run it.
