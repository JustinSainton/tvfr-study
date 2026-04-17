/**
 * Horizontal legend showing the five freshness buckets at a glance.
 * Subtle — educates without nagging.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors, space, radius } from '@/theme';

const items = [
  { key: 'fresh',      color: colors.fresh,      label: 'Fresh' },
  { key: 'fading',     color: colors.fading,     label: 'Fading' },
  { key: 'stale',      color: colors.stale,      label: 'Stale' },
  { key: 'crown',      color: colors.crown,      label: 'Mastered' },
];

export function FreshnessKey() {
  return (
    <View style={styles.row}>
      {items.map((i) => (
        <View key={i.key} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: i.color }]} />
          <Text variant="caption" color="textSecondary">{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.base,
    flexWrap: 'wrap',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
});
