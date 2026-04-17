/**
 * Topic detail — history, actions, notes.
 *
 * Three primary actions (each with its own haptic vocabulary):
 *   Study (timer) → starts a foreground stopwatch
 *   Quiz         → flashcard deck, correct answers advance freshness
 *   Reference    → open PDF, do NOT count toward freshness
 */
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { AIBadge } from '@/components/AIBadge';

import { colors, radius, space } from '@/theme';
import { useApp } from '@/lib/store';
import { topicById, categories } from '@/lib/topics';
import { bucketFor } from '@/lib/freshness';
import { formatDuration, formatRelativeDay } from '@/lib/format';
import { recentSessionsForTopic } from '@/lib/db';
import { usePersonalization } from '@/hooks/usePersonalization';

const BUCKET_LABEL: Record<string, string> = {
  unreviewed: 'Never studied',
  fresh: 'Fresh',
  fading: 'Fading',
  stale: 'Stale — review soon',
  crown: 'Mastered',
};

const BUCKET_COLOR: Record<string, string> = {
  unreviewed: colors.textTertiary,
  fresh: colors.fresh,
  fading: colors.fading,
  stale: colors.stale,
  crown: colors.crown,
};

export default function TopicDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const topic = topicById(id);
  const stats = useApp((s) => s.stats);
  const version = useApp((s) => s.version); // triggers re-render when sessions change
  const personalization = usePersonalization();

  const s = stats[id!];
  const bucket = bucketFor({
    lastStudiedAt: s?.lastStudiedAt ?? null,
    totalMinutes: s?.totalMinutes ?? 0,
    lastQuizScore: s?.lastQuizScore ?? undefined,
  });

  const recent = useMemo(
    () => (topic ? recentSessionsForTopic(topic.id, 8) : []),
    [topic, version],
  );

  if (!topic) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 80 }]}>
        <Text>Topic not found.</Text>
      </View>
    );
  }

  const category = categories[topic.category];

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xxl },
      ]}
    >
      <Stack.Screen options={{ title: '' }} />

      <Animated.View entering={FadeIn.duration(320)} style={{ gap: space.xs }}>
        <Text variant="label" color="textTertiary">{category.title}</Text>
        <Text variant="hero">{topic.title}</Text>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(320).delay(80)} style={styles.freshPill}>
        <View style={[styles.dot, { backgroundColor: BUCKET_COLOR[bucket] }]} />
        <Text variant="bodyMedium" color={BUCKET_COLOR[bucket]}>
          {BUCKET_LABEL[bucket]}
        </Text>
        {s?.lastStudiedAt ? (
          <Text variant="bodySm" color="textTertiary">
            · last {formatRelativeDay(s.lastStudiedAt)}
          </Text>
        ) : null}
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(320).delay(160)} style={styles.numberRow}>
        <Stat label="Total" value={formatDuration(s?.totalMinutes ?? 0)} />
        <Stat label="Sessions" value={String(s?.sessionCount ?? 0)} />
        <Stat
          label="Last quiz"
          value={s?.lastQuizScore != null ? `${Math.round(s.lastQuizScore * 100)}%` : '—'}
        />
      </Animated.View>

      <View style={styles.actionCol}>
        <Button
          label="Start study timer"
          icon="timer"
          variant="primary"
          haptic="start"
          block
          onPress={() => router.push(`/timer/${topic.id}`)}
        />
        <Button
          label="Flashcard drill"
          icon="square.stack.3d.up"
          variant="secondary"
          haptic="select"
          block
          onPress={() => router.push(`/quiz/${topic.id}`)}
        />
        <Button
          label="Open reference"
          icon="doc.text"
          variant="ghost"
          haptic="tap"
          block
          onPress={() => router.push(`/pdf/${topic.id}?mode=reference`)}
        />
        {personalization.capabilities.canGenerateScenarios && (
          <Animated.View entering={FadeInDown.duration(320).delay(200)} style={styles.aiRow}>
            <Button
              label="Scenario drill"
              icon="sparkles"
              variant="secondary"
              haptic="select"
              block
              onPress={() => router.push(`/scenario/${topic.id}`)}
            />
            <AIBadge compact />
          </Animated.View>
        )}
      </View>

      <View style={styles.section}>
        <Text variant="heading">Recent</Text>
        {recent.length === 0 ? (
          <View style={styles.empty}>
            <SymbolView name="clock.arrow.circlepath" size={22} tintColor={colors.textTertiary} />
            <Text variant="body" color="textSecondary">
              No sessions yet. Start the timer above.
            </Text>
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            {recent.map((r, i) => (
              <Animated.View
                key={r.id}
                entering={FadeInDown.duration(260).delay(i * 40)}
                style={styles.sessionRow}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium">
                    {r.mode === 'quiz' ? 'Quiz' : r.mode === 'reference' ? 'Reference' : 'Study'} · {formatDuration(r.minutes)}
                  </Text>
                  {r.note ? (
                    <Text variant="bodySm" color="textSecondary" style={{ marginTop: 2 }}>
                      {r.note}
                    </Text>
                  ) : null}
                </View>
                <Text variant="caption" color="textTertiary">
                  {formatRelativeDay(r.ended_at)}
                </Text>
              </Animated.View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="stat">{value}</Text>
      <Text variant="label" color="textTertiary">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    gap: space.lg,
  },
  freshPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderCurve: 'continuous' as any,
  },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  numberRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  stat: {
    flex: 1,
    paddingVertical: space.md,
    paddingHorizontal: space.base,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: 2,
  },
  actionCol: { gap: space.sm },
  aiRow: { gap: space.xs, alignItems: 'flex-start' },
  section: { gap: space.md, marginTop: space.sm },
  empty: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderCurve: 'continuous' as any,
    borderStyle: 'dashed',
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: space.base,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    gap: space.base,
  },
});
