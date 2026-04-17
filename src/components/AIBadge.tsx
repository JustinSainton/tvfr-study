/**
 * Small "Apple Intelligence" indicator. Appears only when the provider is
 * active — quiet affordance for an optional power feature.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from './Text';
import { colors, radius, space } from '@/theme';

type Props = { label?: string; compact?: boolean };

export function AIBadge({ label = 'Apple Intelligence', compact }: Props) {
  return (
    <Animated.View entering={FadeIn.duration(320)} style={[styles.wrap, compact && styles.compact]}>
      <SymbolView name="sparkles" size={compact ? 10 : 12} tintColor={colors.accent} />
      {!compact && (
        <Text variant="caption" color="accent">
          {label}
        </Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderCurve: 'continuous' as any,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
});
