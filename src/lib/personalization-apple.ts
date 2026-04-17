/**
 * Apple Foundation Models (iOS 26+) implementation of PersonalizationProvider.
 *
 * Loaded dynamically by `bootPersonalization()` in flashcards.ts so the bundle
 * can still compile / run on devices without Apple Intelligence. The native
 * module itself returns `available: false` on those devices, and this factory
 * returns `null` — which leaves the app on the NULL_PROVIDER (baseline-only).
 */
import type { PersonalizationProvider, Flashcard } from './flashcards';

export async function createAppleIntelligenceProvider(): Promise<PersonalizationProvider | null> {
  if (process.env.EXPO_OS !== 'ios') return null;

  // Dynamic import so Metro doesn't require the native module at bundle-level
  // on platforms that don't have it. If the local module isn't built into the
  // current binary (e.g., running in Expo Go), this throws and we return null.
  let AppleIntelligence: typeof import('../../modules/apple-intelligence/src').default;
  try {
    const mod = await import('../../modules/apple-intelligence/src');
    AppleIntelligence = mod.default;
  } catch {
    return null;
  }

  try {
    const info = await AppleIntelligence.availability();
    if (!info.available) {
      if (__DEV__) console.log('[personalization-apple] unavailable:', info.reason);
      return null;
    }
  } catch (err) {
    if (__DEV__) console.log('[personalization-apple] availability check failed:', err);
    return null;
  }

  const provider: PersonalizationProvider = {
    id: 'apple-intelligence',
    capabilities: {
      canGenerateCards: true,
      canGenerateScenarios: true,
      canSummarizeSession: true,
      canGenerateDistractors: true,
    },
    generateCards: async ({ topicTitle, count }): Promise<Flashcard[]> => {
      return AppleIntelligence.generateCards(topicTitle, '', count);
    },
    generateScenario: async ({ topicTitle, difficulty }) => {
      return AppleIntelligence.generateScenario(topicTitle, difficulty);
    },
    summarizeSession: async ({ topicTitle, note, minutes }) => {
      return AppleIntelligence.summarizeSession(topicTitle, note, minutes);
    },
    generateDistractors: async ({ topicTitle, question, correctAnswer, count }) => {
      return AppleIntelligence.generateDistractors(topicTitle, question, correctAnswer, count);
    },
  };

  return provider;
}
