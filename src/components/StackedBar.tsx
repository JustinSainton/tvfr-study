/**
 * StackedBar + BucketLegend — the readiness primitive.
 *
 * One horizontal bar divided into proportional segments colored by freshness
 * bucket (crown · fresh · fading · stale · unreviewed). Used on both Home
 * (hero readiness) and Stats (readiness meter + per-category rows + share
 * card). Same component everywhere so the visual language is literally
 * identical, not just similar.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors, space } from '@/theme';
import type { FreshnessBucket } from '@/lib/freshness';

export const BUCKET_ORDER: FreshnessBucket[] = ['crown', 'fresh', 'fading', 'stale', 'unreviewed'];

export const BUCKET_META: Record<FreshnessBucket, { label: string; color: string }> = {
  crown:      { label: 'Mastered',   color: colors.crown },
  fresh:      { label: 'Fresh',      color: colors.fresh },
  fading:     { label: 'Fading',     color: colors.fading },
  stale:      { label: 'Stale',      color: colors.stale },
  unreviewed: { label: 'Unreviewed', color: colors.unreviewed },
};

export function StackedBar({
  counts,
  total,
  height = 12,
}: {
  counts: Record<FreshnessBucket, number>;
  total: number;
  height?: number;
}) {
  if (total === 0) {
    return <View style={[styles.stackedBar, { height, backgroundColor: colors.bgElevated }]} />;
  }
  return (
    <View style={[styles.stackedBar, { height }]}>
      {BUCKET_ORDER.map((b, i) => {
        const n = counts[b];
        if (n === 0) return null;
        return (
          <View
            key={b}
            style={{
              flex: n,
              backgroundColor: BUCKET_META[b].color,
              marginLeft: i === 0 ? 0 : 1,
            }}
          />
        );
      })}
    </View>
  );
}

export function BucketLegend({ counts }: { counts: Record<FreshnessBucket, number> }) {
  return (
    <View style={styles.legendRow}>
      {BUCKET_ORDER.map((b) => (
        <View key={b} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: BUCKET_META[b].color }]} />
          <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
            {counts[b]}
          </Text>
          <Text variant="caption" color="textTertiary" style={{ opacity: 0.75 }}>
            {BUCKET_META[b].label.toLowerCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stackedBar: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderRadius: 2,
    overflow: 'hidden',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: space.xs,
    columnGap: space.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
});
