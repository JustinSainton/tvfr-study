/**
 * Freshness boost formula — how logged sessions translate to "effective minutes."
 *
 * Every study or quiz session produces RAW minutes (wall-clock). This module
 * converts raw → effective. Effective minutes are what the freshness model
 * reads from — they drive color buckets, crown eligibility, and "up next."
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CURRENT FORMULA (v1, intentionally conservative / timid)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   study mode:
 *       effective = raw                     (1 min = 1 min)
 *
 *   quiz mode, ratio < 0.50 (failed):
 *       effective = raw                     (time counted, no bonus)
 *
 *   quiz mode, ratio ≥ 0.50 (passed):
 *       effective = raw + (ratio × 5)       (+0 to +5 min bonus)
 *
 *   reference mode:
 *       effective = 0                        (doesn't affect freshness)
 *
 * Rationale for timid:
 *   • A passing quiz is a small nudge, not a shortcut. Crown still requires
 *     2 real hours of study time (FRESHNESS_RULES.crownMinutes).
 *   • A failing quiz still credits the time — it's attempted learning — but
 *     without a bonus so the user doesn't game the system.
 *   • Reference lookups during a shift are intentionally worth zero; we
 *     measure *prepared-ness*, not *usage*.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TUNING GUIDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * If the user says the app feels:
 *
 *   "Too slow to reward me"
 *       → Increase the quiz bonus multiplier from 5 to 10 or 15.
 *       → Or multiply study minutes by a factor (e.g., 1.25×).
 *
 *   "Too easy to earn crowns"
 *       → Keep this formula, but raise crownMinutes in freshness.ts from
 *         120 → 180.
 *       → Or reduce quiz bonus multiplier toward 2–3.
 *
 *   "Quizzes feel pointless vs reading"
 *       → Increase bonus multiplier (e.g., ratio × 10) AND add a "high-score
 *         streak" multiplier — 3 consecutive ≥80% quizzes → 2× bonus on next.
 *
 *   "I don't want reference reading to count at all"
 *       → No change needed; that's already how it works.
 *
 *   "I want a short, perfect drill to outweigh a long passive read"
 *       → Add a floor: effective = max(raw, quizRatio × 10). A 3-min quiz at
 *         100% then = 10 effective min, beating a 5-min passive skim.
 *
 * Every change is five to fifteen lines of code. Run the app and see how it
 * feels. Nothing below this line needs modification to tune the formula.
 */

export type BoostInput = {
  mode: 'study' | 'quiz';
  elapsedMinutes: number;
  quizRatio?: number;
};

const QUIZ_PASS_THRESHOLD = 0.5;
const QUIZ_BONUS_MULTIPLIER = 5;

export function effectiveMinutes(input: BoostInput): number {
  if (input.mode === 'study') {
    return input.elapsedMinutes;
  }

  // Quiz mode
  const ratio = input.quizRatio ?? 0;
  if (ratio < QUIZ_PASS_THRESHOLD) {
    return input.elapsedMinutes;
  }
  return input.elapsedMinutes + ratio * QUIZ_BONUS_MULTIPLIER;
}

// ────────────────────────────────────────────────────────────────────────
// Public entry point called by db.ts. Do not modify unless you are changing
// what inputs the formula can see.
// ────────────────────────────────────────────────────────────────────────

export function computeBoost(session: {
  mode: 'study' | 'quiz' | 'reference';
  startedAt: number;
  endedAt: number;
  correct?: number;
  total?: number;
}): number {
  if (session.mode === 'reference') return 0;

  const elapsedMinutes = Math.max(0, (session.endedAt - session.startedAt) / 60000);
  const quizRatio =
    session.mode === 'quiz' && session.total && session.total > 0
      ? (session.correct ?? 0) / session.total
      : undefined;

  return effectiveMinutes({
    mode: session.mode,
    elapsedMinutes,
    quizRatio,
  });
}
