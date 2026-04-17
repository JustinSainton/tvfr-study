/**
 * Flashcard drill — two modes:
 *
 *   Open-answer (default):  Q → tap-to-flip or "Check my answer" → A → self-grade.
 *   Multiple-choice (opt-in, requires Apple Intelligence):
 *                           Q + 4 options → tap → immediate correct/wrong → next.
 *
 * The flip is a real 3D rotateY with backface-visibility: you should feel like
 * you turned a paper index card over, not watched one dissolve into another.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withRepeat,
  withSequence,
  withSpring,
  interpolate,
} from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { AIBadge } from '@/components/AIBadge';

import { colors, radius, space, easing, spring } from '@/theme';
import { useApp } from '@/lib/store';
import { topicById, categories } from '@/lib/topics';
import { getBaselineDeck, type Flashcard } from '@/lib/flashcards';
import { usePersonalization } from '@/hooks/usePersonalization';
import { getSetting } from '@/lib/db';
import { haptic } from '@/lib/haptics';

const PASS_THRESHOLD = 0.7;
const MC_LOCK_MS = 850;

type Phase =
  | 'question'         // open: Q visible, waiting on user
  | 'answer'           // open: A visible, waiting on grade
  | 'choice-loading'   // MC: distractors in flight
  | 'choice'           // MC: 4 options live
  | 'choice-locked'    // MC: selection locked, showing correctness
  | 'choice-fallback'; // MC: AI failed → act like open-mode

type QuizMode = 'open' | 'multiple_choice';

export default function Quiz() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const topic = topicById(id!);
  const logSession = useApp((s) => s.logSession);
  const logQuizResult = useApp((s) => s.logQuiz);
  const personalization = usePersonalization();

  // Mode resolved at entry — settings change doesn't flip mid-quiz
  const mode: QuizMode = useMemo(() => {
    const pref = getSetting('quiz_mode') === 'multiple_choice' ? 'multiple_choice' : 'open';
    if (pref === 'multiple_choice' && !personalization.capabilities.canGenerateDistractors) return 'open';
    return pref as QuizMode;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [customDeck, setCustomDeck] = useState<Flashcard[] | null>(null);
  const deck = useMemo(() => customDeck ?? (id ? getBaselineDeck(id) : []), [id, customDeck]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>(mode === 'multiple_choice' ? 'choice-loading' : 'question');
  const [correct, setCorrect] = useState(0);
  const [graded, setGraded] = useState(0);
  const [started, setStarted] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [generating, setGenerating] = useState(false);

  // MC state
  const [options, setOptions] = useState<Array<{ text: string; correct: boolean }>>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const abortRef = useRef(0);

  // Flip driver — 0 = front (Q), 1 = back (A)
  const flip = useSharedValue(0);

  // Animate flip on phase change
  useEffect(() => {
    const showAnswer = phase === 'answer' || phase === 'choice-fallback';
    flip.value = withTiming(showAnswer ? 1 : 0, { duration: 450, easing: easing.out });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Reset flip immediately when moving to the next card (no awkward half-flip)
  useEffect(() => {
    flip.value = mode === 'multiple_choice' ? 0 : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Fetch distractors for MC mode. Four-level cascade:
  //   1. Apple Intelligence (on-device, 3 retries)
  //   2. Per-card baseline distractors shipped in seed-cards.json
  //   3. Sibling sampling — other answers in this topic's deck
  //   4. Open-mode fallback (choice-fallback phase)
  useEffect(() => {
    if (mode !== 'multiple_choice' || done) return;
    const card = deck[index];
    if (!card || !topic) return;

    const attempt = ++abortRef.current;
    setPhase('choice-loading');
    setOptions([]);
    setSelected(null);

    (async () => {
      const distractors = await resolveDistractors({
        card,
        deck,
        topicTitle: topic.title,
        generate: personalization.generateDistractors,
      });

      if (attempt !== abortRef.current) return;
      if (distractors && distractors.length > 0) {
        const opts = [
          { text: card.a, correct: true },
          ...distractors.map((d) => ({ text: d, correct: false })),
        ];
        shuffle(opts);
        setOptions(opts);
        setPhase('choice');
      } else {
        setPhase('choice-fallback');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, mode, done, deck]);

  // ─── open-mode actions ───
  const revealAnswer = () => {
    if (phase !== 'question') return;
    haptic('select');
    setPhase('answer');
  };

  const gradeOpen = (right: boolean | null) => {
    if (right === true) {
      setCorrect((c) => c + 1);
      setGraded((g) => g + 1);
      haptic('select');
    } else if (right === false) {
      setGraded((g) => g + 1);
      haptic('warning');
    } else {
      haptic('tap');
    }
    advance(correct + (right === true ? 1 : 0), graded + (right === null ? 0 : 1));
  };

  // ─── MC actions ───
  const selectOption = (i: number) => {
    if (phase !== 'choice') return;
    setSelected(i);
    setPhase('choice-locked');
    const right = options[i].correct;
    setCorrect((c) => c + (right ? 1 : 0));
    setGraded((g) => g + 1);
    haptic(right ? 'select' : 'warning');
    setTimeout(() => {
      advance(correct + (right ? 1 : 0), graded + 1);
    }, MC_LOCK_MS);
  };

  const advance = (finalCorrect: number, finalGraded: number) => {
    const nextIdx = index + 1;
    if (nextIdx >= deck.length) {
      finish(finalCorrect, finalGraded);
    } else {
      setIndex(nextIdx);
      setPhase(mode === 'multiple_choice' ? 'choice-loading' : 'question');
    }
  };

  const finish = (finalCorrect: number, finalGraded: number) => {
    const total = deck.length;
    const denom = Math.max(1, finalGraded);
    const ratio = finalCorrect / denom;
    logQuizResult(id!, finalCorrect, denom);
    logSession({
      topicId: id!,
      startedAt: started,
      endedAt: Date.now(),
      mode: 'quiz',
      note: `${mode === 'multiple_choice' ? 'MC ' : ''}Quiz ${finalCorrect}/${denom}${total - finalGraded > 0 ? `, ${total - finalGraded} shown` : ''}`,
      correct: finalCorrect,
      total: denom,
    });
    if (ratio >= PASS_THRESHOLD) haptic('success');
    else haptic('error');
    setDone(true);
  };

  const generateFresh = async () => {
    if (!topic || !personalization.generateCards) return;
    setGenerating(true);
    haptic('start');
    try {
      const fresh = await personalization.generateCards({
        topicId: topic.id,
        topicTitle: topic.title,
        count: 8,
      });
      if (fresh.length === 0) throw new Error('No cards returned');
      setCustomDeck(fresh);
      setIndex(0);
      setPhase(mode === 'multiple_choice' ? 'choice-loading' : 'question');
      setCorrect(0);
      setGraded(0);
      setStarted(Date.now());
      setDone(false);
      haptic('success');
    } catch {
      haptic('error');
    } finally {
      setGenerating(false);
    }
  };

  // ─── Flip styles ───
  const frontStyle = useAnimatedStyle(() => {
    const rot = interpolate(flip.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rot}deg` }],
      backfaceVisibility: 'hidden',
    };
  });

  const backStyle = useAnimatedStyle(() => {
    const rot = interpolate(flip.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rot}deg` }],
      backfaceVisibility: 'hidden',
    };
  });

  if (!topic) return null;
  const card = deck[index];
  const cat = categories[topic.category];
  const progress = index / Math.max(1, deck.length);
  const cardIsTappable = phase === 'question';

  return (
    <View style={[styles.container, { paddingTop: insets.top + space.base, paddingBottom: insets.bottom + space.lg }]}>
      <Stack.Screen options={{ presentation: 'modal', headerShown: false }} />

      {/* ─── Top bar ─── */}
      <View style={styles.topBar}>
        <Pressable hitSlop={12} onPress={() => router.back()} style={styles.closeBtn}>
          <SymbolView name="xmark" size={16} tintColor={colors.textSecondary} />
        </Pressable>
        <View style={styles.topBarCenter}>
          <SymbolView name={cat.symbol as any} size={11} tintColor={cat.accent} />
          <Text variant="label" color="textTertiary" numberOfLines={1}>{topic.title}</Text>
        </View>
        <Text variant="caption" color="textTertiary" style={styles.counter}>
          {Math.min(index + (done ? 0 : 1), deck.length)} / {deck.length}
        </Text>
      </View>

      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: cat.accent }]} />
      </View>

      {!done && card ? (
        <>
          <Animated.View entering={FadeIn.duration(220)} style={styles.cardWrap}>
            <Pressable
              onPress={cardIsTappable ? revealAnswer : undefined}
              style={styles.card}
            >
              {/* Front face — Question */}
              <Animated.View style={[styles.cardFace, frontStyle]} pointerEvents="none">
                <View style={styles.cardInner}>
                  <View style={styles.cardHead}>
                    <Text variant="label" color="textTertiary">Question</Text>
                    <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
                      card {index + 1} / {deck.length}
                    </Text>
                  </View>
                  <Text variant="title" style={styles.cardBody}>{card.q}</Text>
                  {cardIsTappable ? (
                    <Text variant="caption" color="textTertiary" style={styles.cardFoot}>
                      tap to flip
                    </Text>
                  ) : null}
                </View>
              </Animated.View>

              {/* Back face — Answer */}
              <Animated.View style={[styles.cardFace, backStyle]} pointerEvents="none">
                <View style={styles.cardInner}>
                  <View style={styles.cardHead}>
                    <Text variant="label" color={cat.accent}>Answer</Text>
                    <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
                      card {index + 1} / {deck.length}
                    </Text>
                  </View>
                  <Text variant="bodyLg" style={styles.cardBody}>{card.a}</Text>
                  {phase === 'choice-fallback' ? (
                    <View style={styles.fallbackNote}>
                      <SymbolView name="wifi.exclamationmark" size={11} tintColor={colors.textTertiary} />
                      <Text variant="caption" color="textTertiary">
                        Couldn't prepare choices for this one — grade yourself.
                      </Text>
                    </View>
                  ) : null}
                </View>
              </Animated.View>
            </Pressable>
          </Animated.View>

          <View style={styles.controls}>
            {phase === 'question' ? (
              <>
                <Button
                  label="Check my answer"
                  icon="arrow.triangle.2.circlepath"
                  variant="primary"
                  block
                  haptic="select"
                  onPress={revealAnswer}
                />
                <Button
                  label="Show me — didn't know this"
                  variant="ghost"
                  block
                  haptic="tap"
                  onPress={revealAnswer}
                />
              </>
            ) : phase === 'answer' || phase === 'choice-fallback' ? (
              <View style={styles.gradeRow}>
                <HapticPressable
                  haptic="warning"
                  onPress={() => gradeOpen(false)}
                  style={[styles.gradeBtn, styles.gradeBtnSecondary]}
                >
                  <SymbolView name="xmark" size={16} tintColor={colors.textPrimary} weight="semibold" />
                  <Text variant="button">Not quite</Text>
                </HapticPressable>
                <HapticPressable
                  haptic="select"
                  onPress={() => gradeOpen(true)}
                  style={[styles.gradeBtn, styles.gradeBtnPrimary]}
                >
                  <SymbolView name="checkmark" size={16} tintColor="#1b1a12" weight="semibold" />
                  <Text variant="button" color="#1b1a12">Got it</Text>
                </HapticPressable>
              </View>
            ) : phase === 'choice-loading' ? (
              <ChoiceSkeleton />
            ) : (phase === 'choice' || phase === 'choice-locked') ? (
              <View style={styles.choicesCol}>
                {options.map((o, i) => (
                  <ChoiceRow
                    key={i}
                    index={i}
                    option={o}
                    locked={phase === 'choice-locked'}
                    picked={selected === i}
                    accent={cat.accent}
                    onPress={() => selectOption(i)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        </>
      ) : null}

      {done ? (
        <ResultReport
          deckSize={deck.length}
          correct={correct}
          graded={graded}
          generating={generating}
          canGenerate={personalization.capabilities.canGenerateCards}
          onGenerateFresh={generateFresh}
          onClose={() => router.back()}
        />
      ) : null}
    </View>
  );
}

// ─────────────── Choice row (MC option) ───────────────

function ChoiceRow({
  index,
  option,
  locked,
  picked,
  accent,
  onPress,
}: {
  index: number;
  option: { text: string; correct: boolean };
  locked: boolean;
  picked: boolean;
  accent: string;
  onPress: () => void;
}) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (locked && option.correct) {
      // A subtle "right answer" pulse — 1.0 → 1.025 → 1.0 — suggests ink filling in.
      pulse.value = withSequence(
        withTiming(1.025, { duration: 180, easing: easing.outExpo }),
        withTiming(1, { duration: 260, easing: easing.out }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const revealCorrect = locked && option.correct;
  const revealWrong = locked && picked && !option.correct;
  const revealMutedWrong = locked && !picked && !option.correct;

  const bg = revealCorrect
    ? colors.freshDim
    : revealWrong
      ? colors.staleDim
      : colors.bgElevated;
  const border = revealCorrect
    ? colors.fresh
    : revealWrong
      ? colors.stale
      : picked
        ? accent
        : colors.hairline;
  const opacity = revealMutedWrong ? 0.35 : 1;

  return (
    <Animated.View style={animStyle}>
      <Pressable
        onPress={onPress}
        disabled={locked}
        style={[styles.choice, { backgroundColor: bg, borderColor: border, opacity }]}
      >
        <View style={[styles.choiceBullet, { borderColor: border }]}>
          {revealCorrect ? (
            <SymbolView name="checkmark" size={12} tintColor={colors.fresh} />
          ) : revealWrong ? (
            <SymbolView name="xmark" size={12} tintColor={colors.stale} />
          ) : (
            <Text variant="caption" color="textSecondary">
              {String.fromCharCode(65 + index)}
            </Text>
          )}
        </View>
        <Text variant="body" color="textPrimary" style={{ flex: 1, lineHeight: 22 }}>
          {option.text}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ─────────────── Choice skeleton (MC loading) ───────────────

function ChoiceSkeleton() {
  return (
    <View>
      <View style={styles.choicesCol}>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonRow key={i} delay={i * 90} />
        ))}
      </View>
      <View style={styles.skeletonCaption}>
        <Text variant="caption" color="textTertiary">Preparing choices on-device</Text>
        <AIBadge compact />
      </View>
    </View>
  );
}

function SkeletonRow({ delay }: { delay: number }) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    const t = setTimeout(() => {
      opacity.value = withRepeat(
        withSequence(
          withTiming(0.75, { duration: 720, easing: easing.inOut }),
          withTiming(0.35, { duration: 720, easing: easing.inOut }),
        ),
        -1,
        false,
      );
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[styles.choice, styles.skeletonRow, animStyle]}>
      <View style={[styles.choiceBullet, { borderColor: colors.hairline }]} />
      <View style={styles.skeletonBar} />
    </Animated.View>
  );
}

// ─────────────── Result report ───────────────

function ResultReport({
  deckSize,
  correct,
  graded,
  generating,
  canGenerate,
  onGenerateFresh,
  onClose,
}: {
  deckSize: number;
  correct: number;
  graded: number;
  generating: boolean;
  canGenerate: boolean;
  onGenerateFresh: () => void;
  onClose: () => void;
}) {
  const denom = Math.max(1, graded);
  const ratio = graded === 0 ? 0 : correct / denom;
  const pct = Math.round(ratio * 100);
  const reviewOnly = graded === 0;
  const passed = !reviewOnly && ratio >= PASS_THRESHOLD;

  const verdictTitle = reviewOnly
    ? 'Review round.'
    : passed
      ? 'Solid pass.'
      : 'Come back to this.';

  const verdictBody = reviewOnly
    ? 'No answers graded — run it again and commit to an answer to score.'
    : passed
      ? 'This session counts toward freshness.'
      : 'Pull up the reference, then run this topic again.';

  const scoreColor = reviewOnly ? colors.textSecondary : passed ? colors.fresh : colors.fading;

  const scale = useSharedValue(0.96);
  useEffect(() => {
    scale.value = withSpring(1, spring.earned);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View entering={FadeIn.duration(320)} style={styles.result}>
      <Text variant="label" color="textTertiary">Session complete</Text>

      <Animated.View style={[styles.scoreRow, animStyle]}>
        {reviewOnly ? (
          <Text style={styles.scoreBig} color={scoreColor}>
            {deckSize}
            <Text style={styles.scoreSuffix} color="textTertiary"> shown</Text>
          </Text>
        ) : (
          <>
            <Text style={styles.scoreBig} color={scoreColor}>
              {correct}
              <Text style={styles.scoreSlash} color="textTertiary"> / </Text>
              <Text style={styles.scoreDenom} color="textSecondary">{denom}</Text>
            </Text>
            <Text style={styles.scorePct} color={scoreColor}>{pct}%</Text>
          </>
        )}
      </Animated.View>

      <View style={styles.resultRule} />

      <Text variant="heading" style={{ marginTop: space.sm }}>{verdictTitle}</Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs, maxWidth: 420 }}>
        {verdictBody}
      </Text>

      <View style={styles.resultActions}>
        {canGenerate ? (
          <>
            <Button
              label={generating ? 'Generating…' : 'Fresh questions'}
              icon="sparkles"
              variant="secondary"
              block
              haptic="start"
              disabled={generating}
              onPress={onGenerateFresh}
            />
            <View style={{ alignItems: 'flex-start', marginTop: space.xs }}>
              <AIBadge compact />
            </View>
          </>
        ) : null}
        <Button
          label="Done"
          variant="primary"
          block
          haptic="confirm"
          onPress={onClose}
          style={{ marginTop: canGenerate ? space.sm : 0 }}
        />
      </View>
    </Animated.View>
  );
}

// ─────────────── Utilities ───────────────

function shuffle<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function sampleK<T>(arr: readonly T[], k: number): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, k);
}

/**
 * Resolve 3 distractors for a card using a graceful cascade:
 *   1. Apple Intelligence (3 retries, 400ms apart)
 *   2. card.distractors (baseline bundled in seed-cards.json)
 *   3. Sibling answers from the same topic deck
 *   4. null → caller falls back to open-mode grading
 *
 * The baseline and sibling pools are filtered against the correct answer to
 * prevent duplicates. Returns null only when none of the three pools can
 * produce ≥2 distractors — rare, since every shipped topic has ≥4 cards.
 */
async function resolveDistractors({
  card,
  deck,
  topicTitle,
  generate,
}: {
  card: Flashcard;
  deck: readonly Flashcard[];
  topicTitle: string;
  generate?: (args: {
    topicTitle: string;
    question: string;
    correctAnswer: string;
    count: number;
  }) => Promise<string[]>;
}): Promise<string[] | null> {
  const TARGET = 3;

  // 1. On-device AI
  if (generate) {
    for (let i = 0; i < 3; i++) {
      try {
        const out = await generate({
          topicTitle,
          question: card.q,
          correctAnswer: card.a,
          count: TARGET,
        });
        if (out && out.length >= 2) {
          return out.slice(0, TARGET);
        }
      } catch {
        // fall through to retry
      }
      if (i < 2) await new Promise((r) => setTimeout(r, 400));
    }
  }

  // 2. Per-card baseline — shipped distractors authored at build time
  if (card.distractors && card.distractors.length > 0) {
    const pool = card.distractors.filter((d) => d !== card.a);
    if (pool.length >= 2) {
      return sampleK(pool, Math.min(TARGET, pool.length));
    }
  }

  // 3. Sibling sampling — use other cards' answers from the same deck
  const siblings = deck
    .filter((c) => c.a !== card.a && c.q !== card.q)
    .map((c) => c.a);
  if (siblings.length >= 2) {
    return sampleK(siblings, Math.min(TARGET, siblings.length));
  }

  // 4. Give up — caller shows open-mode fallback
  return null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    gap: space.base,
  },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.base },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
  },
  topBarCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  counter: {
    minWidth: 56,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },

  // Progress
  progressBar: {
    height: 3,
    backgroundColor: colors.hairline,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: radius.pill },

  // Card wrapper — fills remaining vertical space between progress bar and controls
  cardWrap: { flex: 1, paddingTop: space.md },

  // The flashcard — flip container. minHeight, not fixed, so MC mode sizes to Q.
  card: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
    minHeight: 260,
    overflow: 'hidden',
  },
  cardFace: {
    ...StyleSheet.absoluteFillObject,
  },
  cardInner: {
    flex: 1,
    padding: space.xl,
    justifyContent: 'space-between',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  cardBody: {
    marginTop: space.lg,
    lineHeight: 30,
  },
  cardFoot: {
    marginTop: space.md,
    alignSelf: 'flex-end',
  },

  fallbackNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },

  // Controls — sibling of cardWrap inside container; sits at the bottom
  controls: { gap: space.sm, paddingTop: space.md },
  gradeRow: { flexDirection: 'row', gap: space.sm },

  // Inline grade buttons (bypass Button to avoid flex/height conflict on Animated.View)
  gradeBtn: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
  },
  gradeBtnSecondary: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
  },
  gradeBtnPrimary: {
    backgroundColor: colors.accent,
  },

  // MC choices
  choicesCol: { gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.base,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
  },
  choiceBullet: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },

  // MC skeleton
  skeletonRow: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.hairline,
  },
  skeletonBar: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surface,
  },
  skeletonCaption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.md,
    paddingHorizontal: space.xs,
  },

  // Result
  result: {
    flex: 1,
    paddingTop: space.xl,
    paddingHorizontal: space.xs,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.sm,
  },
  scoreBig: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  scoreSlash: {
    fontFamily: 'GeistMono_400Regular',
    fontSize: 36,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
  },
  scoreDenom: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 36,
    lineHeight: 60,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  scorePct: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  scoreSuffix: {
    fontFamily: 'Geist_400Regular',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: 0,
  },
  resultRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
    marginTop: space.md,
  },
  resultActions: {
    marginTop: 'auto',
    paddingTop: space.xl,
  },
});
