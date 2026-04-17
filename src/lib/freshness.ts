/**
 * Freshness model — the heart of the app.
 *
 * Maps "days since last study" → a color bucket. Also controls:
 *   • minutesStudied needed to register as a full study
 *   • how accumulated study time promotes a topic toward crown
 *   • how quickly a topic decays
 *
 * NOTE TO STUDENT DEVELOPER:
 * This is the one place where the product truly "thinks." The defaults
 * here are a reasonable v1, but they are a values statement: how often
 * SHOULD an EMT review each protocol? Two opinionated tweaks worth considering:
 *
 *   1. Should the crown decay if not refreshed? (We currently make crowns
 *      permanent-until-you-miss-a-quarter — feels earned, but is it right?)
 *   2. Should quiz performance affect freshness differently than time-logged
 *      study? A passing quiz in 3 minutes may mean more than 30 minutes of
 *      passively reading. See `src/lib/freshness.decisions.ts` for the hook.
 */

export type FreshnessBucket = 'unreviewed' | 'fresh' | 'fading' | 'stale' | 'crown';

export type FreshnessInput = {
  lastStudiedAt: number | null; // ms epoch
  totalMinutes: number;          // lifetime minutes studied on this topic
  lastQuizScore?: number;        // 0..1, optional recent quiz score
};

export const FRESHNESS_RULES = {
  freshDays: 30,     // within 1 mo = fresh / green
  fadingDays: 90,    // 1–3 mo = fading / orange
  staleDays: 180,    // >3 mo = stale; >6 mo = deep stale / red
  crownMinutes: 120, // need 2h accumulated study to qualify for crown...
  crownMaxDays: 60,  // ...and you must be no staler than 2 months to wear it
} as const;

export function daysSince(ms: number | null): number | null {
  if (ms == null) return null;
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(0, (Date.now() - ms) / dayMs);
}

export function bucketFor(input: FreshnessInput): FreshnessBucket {
  const d = daysSince(input.lastStudiedAt);
  if (d === null) return 'unreviewed';

  const eligibleForCrown =
    input.totalMinutes >= FRESHNESS_RULES.crownMinutes &&
    d <= FRESHNESS_RULES.crownMaxDays;

  if (eligibleForCrown) return 'crown';
  if (d <= FRESHNESS_RULES.freshDays) return 'fresh';
  if (d <= FRESHNESS_RULES.fadingDays) return 'fading';
  return 'stale';
}

/**
 * A 0..1 "urgency" score — used to surface "what to study next".
 * Higher = needs attention more.
 */
export function urgency(input: FreshnessInput): number {
  const d = daysSince(input.lastStudiedAt);
  if (d === null) return 0.8; // unreviewed is urgent but not critical
  if (d <= FRESHNESS_RULES.freshDays) return 0.05;
  if (d <= FRESHNESS_RULES.fadingDays) {
    return 0.3 + ((d - FRESHNESS_RULES.freshDays) / (FRESHNESS_RULES.fadingDays - FRESHNESS_RULES.freshDays)) * 0.4;
  }
  // stale range saturates fast
  return Math.min(1, 0.7 + (d - FRESHNESS_RULES.fadingDays) / 180 * 0.3);
}
