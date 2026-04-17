/**
 * TopicTile — color-coded by freshness bucket, anchored by a category glyph.
 *
 * Design choices:
 *   • Full 1px border carries the bucket signal (green/orange/red/gold) —
 *     no side-stripe accent, which always reads as templated.
 *   • Stale bucket ALSO gets a tinted background, because staleness is the
 *     one state that demands extra attention.
 *   • Category symbol lives in the top-right, in the category accent hue.
 *     It's subtle (12pt, 72% opacity) and gives the grid its texture.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Link } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import { HapticPressable } from './HapticPressable';
import { Text } from './Text';
import { colors, radius, space } from '@/theme';
import { categories, type Topic } from '@/lib/topics';
import type { FreshnessBucket } from '@/lib/freshness';
import { formatRelativeDay } from '@/lib/format';

type Props = {
  topic: Topic;
  bucket: FreshnessBucket;
  lastStudiedAt: number | null;
  index: number;
};

const bucketStyle: Record<FreshnessBucket, { bg: string; border: string; fg: string }> = {
  unreviewed: { bg: colors.bgElevated,  border: colors.hairline,  fg: colors.textSecondary },
  fresh:      { bg: colors.bgElevated,  border: colors.fresh,     fg: colors.textPrimary  },
  fading:     { bg: colors.bgElevated,  border: colors.fading,    fg: colors.textPrimary  },
  stale:      { bg: colors.staleDim,    border: colors.stale,     fg: colors.textPrimary  },
  crown:      { bg: colors.bgElevated,  border: colors.crown,     fg: colors.textPrimary  },
};

export function TopicTile({ topic, bucket, lastStudiedAt, index }: Props) {
  const s = bucketStyle[bucket];
  const cat = categories[topic.category];

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(22).stiffness(260).delay(index * 18)}
      style={styles.wrapper}
    >
      <Link href={`/topic/${topic.id}`} asChild>
        <HapticPressable
          haptic="tap"
          style={[styles.tile, { backgroundColor: s.bg, borderColor: s.border }]}
        >
          <View style={styles.glyph}>
            <SymbolView
              name={cat.symbol as any}
              size={12}
              tintColor={bucket === 'unreviewed' ? colors.textTertiary : cat.accent}
            />
          </View>

          {bucket === 'crown' ? (
            <View style={styles.crown}>
              <SymbolView name="crown.fill" size={12} tintColor={colors.crown} />
            </View>
          ) : null}

          <View style={styles.body}>
            <Text variant="bodyMedium" color={s.fg} numberOfLines={2} style={styles.title}>
              {topic.title}
            </Text>
            <Text variant="caption" color="textTertiary">
              {bucket === 'unreviewed' ? 'never studied' : formatRelativeDay(lastStudiedAt)}
            </Text>
          </View>
        </HapticPressable>
      </Link>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    // flexBasis 48% + flexGrow 0 keeps tiles at consistent width even when
    // a category has only one topic — no more awkward full-width stretch.
    flexBasis: '48%',
    flexGrow: 0,
  },
  tile: {
    minHeight: 96,
    borderRadius: radius.md,
    borderWidth: 1,
    borderCurve: 'continuous' as any,
    overflow: 'hidden',
    position: 'relative',
  },
  glyph: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    opacity: 0.75,
  },
  crown: {
    position: 'absolute',
    bottom: space.sm,
    right: space.sm,
  },
  body: {
    padding: space.md,
    flex: 1,
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: { fontFamily: 'Archivo_500Medium', fontSize: 15, lineHeight: 18 },
});
