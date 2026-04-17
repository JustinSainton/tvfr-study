/**
 * Small streak indicator. Not pulsating — just present.
 * Haptic on tap for a delight moment.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { HapticPressable } from './HapticPressable';
import { Text } from './Text';
import { colors, radius, space, spring } from '@/theme';

type Props = { days: number; onPress?: () => void };

export function StreakBadge({ days, onPress }: Props) {
  const rot = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value}deg` }],
  }));

  const handlePress = () => {
    rot.value = withSequence(
      withTiming(-6, { duration: 80 }),
      withTiming(6, { duration: 80 }),
      withSpring(0, spring.snappy),
    );
    onPress?.();
  };

  return (
    <HapticPressable haptic="select" onPress={handlePress} style={styles.wrap}>
      <Animated.View style={[styles.inner, style]}>
        <SymbolView name="flame.fill" size={14} tintColor={days > 0 ? colors.accent : colors.textTertiary} />
        <Text variant="bodyMedium" color={days > 0 ? 'textPrimary' : 'textSecondary'}>
          {days} {days === 1 ? 'day' : 'days'}
        </Text>
      </Animated.View>
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.bgElevated,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderCurve: 'continuous' as any,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
});
