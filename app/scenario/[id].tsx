/**
 * Scenario Drill — on-device LLM generates a realistic prehospital scenario,
 * user reads, thinks, then taps "Complete drill" to self-mark and log.
 *
 * Only reachable when the personalization provider supports canGenerateScenarios.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { AIBadge } from '@/components/AIBadge';

import { colors, radius, space } from '@/theme';
import { useApp } from '@/lib/store';
import { topicById } from '@/lib/topics';
import { usePersonalization } from '@/hooks/usePersonalization';
import { haptic } from '@/lib/haptics';

type Difficulty = 'easy' | 'medium' | 'hard';

export default function Scenario() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const topic = topicById(id!);
  const provider = usePersonalization();
  const logSession = useApp((s) => s.logSession);

  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef<number>(Date.now());

  const generate = async (d: Difficulty) => {
    if (!topic || !provider.generateScenario) return;
    setLoading(true);
    setError(null);
    setText(null);
    haptic('start');
    startedAt.current = Date.now();
    try {
      const out = await provider.generateScenario({
        topicId: topic.id,
        topicTitle: topic.title,
        difficulty: d,
      });
      setText(out);
      haptic('success');
    } catch (err: any) {
      setError(err?.message ?? 'Generation failed');
      haptic('error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generate(difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const complete = () => {
    if (!topic) return;
    logSession({
      topicId: topic.id,
      startedAt: startedAt.current,
      endedAt: Date.now(),
      mode: 'study',
      note: `Scenario drill (${difficulty})`,
    });
    router.back();
  };

  const retry = (d: Difficulty) => {
    haptic('select');
    setDifficulty(d);
    void generate(d);
  };

  if (!topic) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top + space.base, paddingBottom: insets.bottom + space.lg }]}>
      <Stack.Screen options={{ presentation: 'modal', headerShown: false }} />

      <View style={styles.topBar}>
        <Pressable hitSlop={12} onPress={() => router.back()}>
          <SymbolView name="xmark" size={18} tintColor={colors.textSecondary} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text variant="label" color="textTertiary">{topic.title}</Text>
          <Text variant="bodyMedium">Scenario drill</Text>
        </View>
        <AIBadge compact />
      </View>

      <View style={styles.difficultyRow}>
        {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
          const active = d === difficulty;
          return (
            <Pressable
              key={d}
              onPress={() => retry(d)}
              style={[styles.diffPill, active && styles.diffPillActive]}
            >
              <Text
                variant="caption"
                color={active ? 'bg' : 'textSecondary'}
                style={{ textTransform: 'capitalize' }}
              >
                {d}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="automatic"
      >
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <Text color="textSecondary">Generating on-device…</Text>
          </View>
        ) : error ? (
          <Animated.View entering={FadeIn.duration(280)} style={styles.errorBox}>
            <SymbolView name="exclamationmark.triangle" size={22} tintColor={colors.fading} />
            <Text color="textSecondary">{error}</Text>
            <Button label="Try again" variant="secondary" haptic="tap" onPress={() => generate(difficulty)} />
          </Animated.View>
        ) : text ? (
          <Animated.View entering={FadeInDown.duration(380)} style={styles.textBox}>
            <Text variant="bodyLg" style={{ lineHeight: 28 }}>{text}</Text>
          </Animated.View>
        ) : null}
      </ScrollView>

      {text && !loading && (
        <View style={styles.controls}>
          <Button label="Complete drill" icon="checkmark" variant="primary" block haptic="confirm" onPress={complete} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    gap: space.base,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: space.xs,
    justifyContent: 'center',
  },
  diffPill: {
    paddingHorizontal: space.base,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.bgElevated,
  },
  diffPillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  scrollContent: {
    flexGrow: 1,
    paddingVertical: space.md,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  errorBox: {
    padding: space.lg,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: space.sm,
    alignItems: 'center',
  },
  textBox: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    padding: space.xl,
  },
  controls: { gap: space.sm },
});
