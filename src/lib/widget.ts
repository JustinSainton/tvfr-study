/**
 * Widget data bridge — pushes a compact snapshot into the App Group shared
 * UserDefaults whenever the app's stats change. The widget extension reads
 * the same key on its next timeline refresh.
 *
 * No-op on Android and on any platform where the native bridge is absent.
 */
import { topics } from './topics';
import type { AppState } from './store';
import { urgency } from './freshness';

type WidgetPayload = {
  streak: number;
  staleCount: number;
  crownCount: number;
  totalMinutes: number;
  upNextTitle: string;
};

let AppleIntelligence: typeof import('../../modules/apple-intelligence/src').default | null = null;

async function loadModule() {
  if (AppleIntelligence) return AppleIntelligence;
  if (process.env.EXPO_OS !== 'ios') return null;
  try {
    const mod = await import('../../modules/apple-intelligence/src');
    AppleIntelligence = mod.default;
    return AppleIntelligence;
  } catch {
    return null;
  }
}

function snapshot(state: AppState): WidgetPayload {
  const staleCount = topics.filter((t) => state.bucketOf(t.id) === 'stale').length;
  const crownCount = topics.filter((t) => state.bucketOf(t.id) === 'crown').length;
  const ranked = [...topics]
    .map((t) => ({
      t,
      u: urgency({
        lastStudiedAt: state.stats[t.id]?.lastStudiedAt ?? null,
        totalMinutes: state.stats[t.id]?.totalMinutes ?? 0,
      }),
    }))
    .sort((a, b) => b.u - a.u);
  const upNext = ranked[0]?.t;
  return {
    streak: state.streak,
    staleCount,
    crownCount,
    totalMinutes: Math.round(state.totalMinutes),
    upNextTitle: upNext?.title ?? '',
  };
}

export async function pushWidget(state: AppState): Promise<void> {
  const mod = await loadModule();
  if (!mod) return;
  try {
    const payload = snapshot(state);
    mod.updateWidgetData(JSON.stringify(payload));
  } catch {
    // silent — widget updates are best-effort
  }
}
