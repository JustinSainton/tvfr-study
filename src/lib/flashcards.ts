/**
 * Flashcards — baseline bundled set + personalization provider hooks.
 *
 * `getBaselineDeck(topicId)` returns pre-generated cards bundled in the app.
 * Falls back to a generic "protocol review" deck if no specific set exists.
 *
 * `PersonalizationProvider` is an optional layer (Apple Foundation Models
 * on iOS 26+). When available, it generates additional cards, scenario
 * prompts, and recap. When not, the UI quietly hides those affordances.
 */
import seed from '@assets/flashcards/seed-cards.json';
import { topicById } from './topics';

export type Flashcard = {
  q: string;
  a: string;
  /**
   * Optional baseline distractors bundled with the card. Used as a fallback
   * when on-device AI distractor generation is unavailable or fails. Ship
   * ~12 per card so each MC session samples fresh wrong answers. See
   * scripts/generate-flashcards.mjs for generation, and app/quiz/[id].tsx
   * for the cascade (AI → baseline → sibling-answers → open-mode fallback).
   */
  distractors?: string[];
};

const seedMap = seed as unknown as Record<string, Flashcard[] | undefined>;

export function getBaselineDeck(topicId: string): Flashcard[] {
  const explicit = seedMap[topicId];
  if (Array.isArray(explicit) && explicit.length > 0) return explicit;

  const topic = topicById(topicId);
  if (!topic) return [];

  return [
    {
      q: `What is the scope of "${topic.title}" in the 2026 protocols?`,
      a: 'Review the protocol document — a full flashcard set has not yet been generated for this topic. Tap "Open reference" to study the source.',
    },
    {
      q: `What are the common pitfalls when managing ${topic.title.toLowerCase()}?`,
      a: 'See protocol notes and last-session summary. Consider adding personal notes as you study.',
    },
  ];
}

// ───────────── Personalization provider ─────────────

export type PersonalizationCapabilities = {
  canGenerateCards: boolean;
  canGenerateScenarios: boolean;
  canSummarizeSession: boolean;
  canGenerateDistractors: boolean;
};

export type PersonalizationProvider = {
  id: string;
  capabilities: PersonalizationCapabilities;
  generateCards?: (args: { topicId: string; topicTitle: string; count: number }) => Promise<Flashcard[]>;
  generateScenario?: (args: { topicId: string; topicTitle: string; difficulty: 'easy' | 'medium' | 'hard' }) => Promise<string>;
  summarizeSession?: (args: { topicTitle: string; note: string; minutes: number }) => Promise<string>;
  generateDistractors?: (args: { topicTitle: string; question: string; correctAnswer: string; count: number }) => Promise<string[]>;
};

const NULL_PROVIDER: PersonalizationProvider = {
  id: 'null',
  capabilities: {
    canGenerateCards: false,
    canGenerateScenarios: false,
    canSummarizeSession: false,
    canGenerateDistractors: false,
  },
};

let active: PersonalizationProvider = NULL_PROVIDER;
const subscribers = new Set<(p: PersonalizationProvider) => void>();

export function setPersonalizationProvider(p: PersonalizationProvider) {
  active = p;
  subscribers.forEach((cb) => cb(p));
}

export function getPersonalizationProvider(): PersonalizationProvider {
  return active;
}

export function subscribePersonalization(cb: (p: PersonalizationProvider) => void): () => void {
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}

/**
 * Registered on app boot. On iOS 26+, dynamically loads the Apple Foundation
 * Models provider. If the native module isn't present (e.g. Expo Go) or the
 * device doesn't support it, we silently stay on NULL_PROVIDER.
 */
export async function bootPersonalization(): Promise<void> {
  if (process.env.EXPO_OS !== 'ios') return;
  try {
    const mod = await import('./personalization-apple');
    const provider = await mod.createAppleIntelligenceProvider();
    if (provider) setPersonalizationProvider(provider);
  } catch {
    // silent — personalization is always optional
  }
}
