/**
 * App state — Zustand store.
 *
 * Wraps the SQLite layer. Components subscribe to `stats` to render freshness,
 * and call actions to mutate. Reactive refreshes happen via bump().
 */
import { create } from 'zustand';
import { bucketFor, type FreshnessBucket } from './freshness';
import {
  initDb,
  logSession as dbLogSession,
  logQuiz as dbLogQuiz,
  statsForAllTopics,
  currentStreakDays,
  totalLifetimeMinutes,
  type TopicStats,
} from './db';
import { topics } from './topics';
import { haptic } from './haptics';
import { pushWidget } from './widget';

export type AppState = {
  ready: boolean;
  stats: Record<string, TopicStats>;
  streak: number;
  totalMinutes: number;
  version: number;

  boot: () => void;
  refresh: () => void;
  logSession: (p: {
    topicId: string;
    startedAt: number;
    endedAt: number;
    mode: 'study' | 'quiz' | 'reference';
    note?: string | null;
    correct?: number | null;
    total?: number | null;
  }) => void;
  logQuiz: (topicId: string, correct: number, total: number) => void;
  bucketOf: (topicId: string) => FreshnessBucket;
};

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  stats: {},
  streak: 0,
  totalMinutes: 0,
  version: 0,

  boot: () => {
    initDb();
    get().refresh();
    set({ ready: true });
  },

  refresh: () => {
    set({
      stats: statsForAllTopics(),
      streak: currentStreakDays(),
      totalMinutes: totalLifetimeMinutes(),
      version: get().version + 1,
    });
    void pushWidget(get());
  },

  logSession: (p) => {
    const prevBucket = get().bucketOf(p.topicId);
    dbLogSession(p);
    get().refresh();

    if (p.mode === 'reference') return; // no haptic ceremony for reference

    const newBucket = get().bucketOf(p.topicId);
    if (newBucket === 'crown' && prevBucket !== 'crown') {
      haptic('crown');
    } else if (newBucket !== prevBucket) {
      haptic('success');
    } else {
      haptic('confirm');
    }
  },

  logQuiz: (topicId, correct, total) => {
    dbLogQuiz(topicId, correct, total);
    get().refresh();
  },

  bucketOf: (topicId) => {
    const s = get().stats[topicId];
    return bucketFor({
      lastStudiedAt: s?.lastStudiedAt ?? null,
      totalMinutes: s?.totalMinutes ?? 0,
      lastQuizScore: s?.lastQuizScore ?? undefined,
    });
  },
}));

export function selectTopicsSorted(state: AppState) {
  return [...topics].sort((a, b) => {
    const sa = state.stats[a.id];
    const sb = state.stats[b.id];
    return (sa?.lastStudiedAt ?? 0) - (sb?.lastStudiedAt ?? 0);
  });
}
