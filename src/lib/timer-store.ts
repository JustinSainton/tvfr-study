/**
 * Timer store — a single active study timer that survives route changes.
 *
 * The timer screen at app/timer/[id].tsx acts as a *view* on this state.
 * A FloatingTimer pill mounted in app/_layout.tsx is the other view.
 * Both tick from the same source of truth.
 *
 * Workflow that motivates this design:
 *   1. User taps "Start study timer" on a topic
 *   2. Timer modal opens
 *   3. User wants to read the protocol PDF while the timer runs
 *   4. User taps "Open reference while studying" — timer minimizes to a pill
 *   5. PDF viewer opens; pill shows running time
 *   6. User taps pill → timer modal restores with same session
 *   7. Taps "Save session" → logs, pill disappears
 */
import { create } from 'zustand';
import { haptic } from './haptics';

export type ActiveTimer = {
  topicId: string;
  topicTitle: string;
  startedAt: number;        // ms epoch, when first started
  accumulatedSeconds: number; // total seconds counted so far
  lastTickAt: number | null;  // ms epoch of last tick — null when paused
  note: string;
};

type TimerState = {
  active: ActiveTimer | null;
  tickIntervalId: ReturnType<typeof setInterval> | null;
  start: (topicId: string, topicTitle: string) => void;
  pause: () => void;
  resume: () => void;
  setNote: (note: string) => void;
  elapsedSeconds: () => number;
  reset: () => void;
};

export const useTimer = create<TimerState>((set, get) => ({
  active: null,
  tickIntervalId: null,

  start: (topicId, topicTitle) => {
    // If resuming a different topic, replace. If same topic and paused, resume.
    const existing = get().active;
    if (existing && existing.topicId === topicId) {
      get().resume();
      return;
    }
    // Clear any stale ticker
    if (get().tickIntervalId) clearInterval(get().tickIntervalId!);
    const now = Date.now();
    const tickId = setInterval(() => {
      // Just trigger a re-render — elapsedSeconds is computed
      set((s) => ({ active: s.active ? { ...s.active } : s.active }));
    }, 1000);
    haptic('start');
    set({
      active: {
        topicId,
        topicTitle,
        startedAt: now,
        accumulatedSeconds: 0,
        lastTickAt: now,
        note: '',
      },
      tickIntervalId: tickId,
    });
  },

  pause: () => {
    const s = get();
    if (!s.active || s.active.lastTickAt === null) return;
    haptic('stop');
    const now = Date.now();
    const accumulated = s.active.accumulatedSeconds + Math.floor((now - s.active.lastTickAt) / 1000);
    if (s.tickIntervalId) clearInterval(s.tickIntervalId);
    set({
      active: { ...s.active, accumulatedSeconds: accumulated, lastTickAt: null },
      tickIntervalId: null,
    });
  },

  resume: () => {
    const s = get();
    if (!s.active || s.active.lastTickAt !== null) return;
    haptic('start');
    const tickId = setInterval(() => {
      set((st) => ({ active: st.active ? { ...st.active } : st.active }));
    }, 1000);
    set({
      active: { ...s.active, lastTickAt: Date.now() },
      tickIntervalId: tickId,
    });
  },

  setNote: (note) => {
    set((s) => (s.active ? { active: { ...s.active, note } } : s));
  },

  elapsedSeconds: () => {
    const a = get().active;
    if (!a) return 0;
    const live = a.lastTickAt === null ? 0 : Math.floor((Date.now() - a.lastTickAt) / 1000);
    return a.accumulatedSeconds + live;
  },

  reset: () => {
    const s = get();
    if (s.tickIntervalId) clearInterval(s.tickIntervalId);
    set({ active: null, tickIntervalId: null });
  },
}));
