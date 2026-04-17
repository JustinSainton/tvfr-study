/**
 * Floating timer pill — docks at the bottom of every screen while a study
 * timer is running. Tap to expand back into the full-screen timer modal.
 */
import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { HapticPressable } from './HapticPressable';
import { Text } from './Text';
import { colors, radius, space } from '@/theme';
import { useTimer } from '@/lib/timer-store';
import { formatTimer } from '@/lib/format';

export function FloatingTimer() {
  const router = useRouter();
  const pathname = usePathname();
  const active = useTimer((s) => s.active);
  const elapsedSeconds = useTimer((s) => s.elapsedSeconds());
  const pulse = useSharedValue(0.4);

  React.useEffect(() => {
    if (active && active.lastTickAt !== null) {
      pulse.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
    } else {
      pulse.value = withTiming(0.4, { duration: 200 });
    }
  }, [active, active?.lastTickAt, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const insets = useSafeAreaInsets();

  // Hide on timer screen itself (already shown there in full)
  if (!active || pathname.startsWith('/timer')) return null;

  const open = () => {
    router.push(`/timer/${active.topicId}`);
  };

  const paused = active.lastTickAt === null;

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(18).stiffness(240)}
      exiting={FadeOutDown.duration(200)}
      style={[styles.wrap, { bottom: Math.max(insets.bottom, space.base) + space.sm }]}
      pointerEvents="box-none"
    >
      <HapticPressable haptic="tap" onPress={open} style={styles.pill}>
        <Animated.View style={[styles.dot, pulseStyle, { backgroundColor: paused ? colors.textTertiary : colors.accent }]} />
        <Text variant="bodyMedium" color="textPrimary">
          {formatTimer(elapsedSeconds)}
        </Text>
        <View style={styles.divider} />
        <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ maxWidth: 180 }}>
          {active.topicTitle}
        </Text>
        <SymbolView name="chevron.up" size={12} tintColor={colors.textTertiary} />
      </HapticPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surfaceHigh,
    paddingVertical: space.sm,
    paddingHorizontal: space.base,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderCurve: 'continuous' as any,
    ...Platform.select({
      ios: { boxShadow: '0 10px 30px rgba(0,0,0,0.35)' } as any,
      android: { elevation: 8 },
    }),
  },
  dot: { width: 8, height: 8, borderRadius: 999 },
  divider: { width: 1, height: 14, backgroundColor: colors.hairline },
});
