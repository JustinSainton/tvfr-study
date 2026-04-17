/**
 * Onboarding — first-run three-slide intro.
 * Gentle pace, haptic tap on each advance, ends with notification permission.
 */
import React, { useRef, useState } from 'react';
import { View, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { colors, radius, space, duration as dur } from '@/theme';
import { setSetting } from '@/lib/db';
import { requestPermissionsIfNeeded } from '@/lib/notifications';
import { haptic } from '@/lib/haptics';

type Slide = {
  icon: SymbolViewProps['name'];
  title: string;
  body: string;
  accent: string;
};

const SLIDES: Slide[] = [
  {
    icon: 'square.grid.3x3.fill',
    title: 'See your readiness at a glance',
    body: "Every topic you've studied is color-coded by how recently you reviewed it. Green is fresh, orange is fading, red needs your attention.",
    accent: colors.fresh,
  },
  {
    icon: 'timer',
    title: 'Three ways to drill',
    body: 'Time a focused study session, run quick flashcard drills, or pull up the protocol PDF as a reference — only timed study and quizzes count toward freshness.',
    accent: colors.accent,
  },
  {
    icon: 'lock.shield',
    title: 'Private by default',
    body: 'Your study log never leaves your phone. No accounts, no cloud, no tracking. Optional reminders when a topic goes stale.',
    accent: colors.textPrimary,
  },
];

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const progress = useSharedValue(0);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  React.useEffect(() => {
    progress.value = withTiming((index + 1) / SLIDES.length, { duration: dur.base });
  }, [index, progress]);

  const finish = async (withNotifications: boolean) => {
    setSaving(true);
    if (withNotifications) {
      try { await requestPermissionsIfNeeded(); } catch {}
    }
    setSetting('onboarding_completed', 'true');
    haptic('success');
    router.replace('/');
  };

  const next = () => {
    haptic('tap');
    if (index < SLIDES.length - 1) setIndex(index + 1);
  };

  const slide = SLIDES[index];

  return (
    <View style={[styles.container, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.topBar}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, progressStyle]} />
        </View>
        <Pressable hitSlop={14} onPress={() => finish(false)}>
          <Text variant="caption" color="textTertiary">Skip</Text>
        </Pressable>
      </View>

      <Animated.View
        key={slide.title}
        entering={FadeInDown.duration(dur.base)}
        exiting={FadeOut.duration(dur.fast)}
        style={styles.slide}
      >
        <View style={[styles.iconBubble, { borderColor: slide.accent }]}>
          <SymbolView name={slide.icon} size={44} tintColor={slide.accent} />
        </View>
        <Text variant="hero" align="center" style={{ marginTop: space.xl, paddingHorizontal: space.md }}>
          {slide.title}
        </Text>
        <Text variant="bodyLg" color="textSecondary" align="center" style={{ marginTop: space.md, paddingHorizontal: space.lg, lineHeight: 26 }}>
          {slide.body}
        </Text>
      </Animated.View>

      <Animated.View entering={FadeIn.duration(dur.base).delay(160)} style={styles.controls}>
        {index < SLIDES.length - 1 ? (
          <Button label="Continue" variant="primary" block haptic="tap" onPress={next} />
        ) : (
          <View style={{ gap: space.sm }}>
            <Button
              label={saving ? 'Setting up…' : 'Allow reminders'}
              icon="bell"
              variant="primary"
              block
              haptic="confirm"
              disabled={saving}
              onPress={() => finish(true)}
            />
            <Button
              label="Not now"
              variant="ghost"
              block
              haptic="tap"
              disabled={saving}
              onPress={() => finish(false)}
            />
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.hairline,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  iconBubble: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous' as any,
  },
  controls: {
    gap: space.sm,
  },
});
