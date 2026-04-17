/**
 * Home — the heatmap.
 *
 * Visual hierarchy (top → bottom, each step drops in weight):
 *   1. Hero urgency — one big contextual Geist Mono number the eye lands on
 *      (stale > fading > unreviewed > streak, whichever matters most now).
 *   2. Readiness bar — tall stacked bucket bar + legend + lifetime/streak line.
 *   3. Review next — up to 2 full-width detailed rows for the most urgent topics.
 *   4. Heatmap — per-category tile grid with a quiet header rule.
 */
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Text } from '@/components/Text';
import { TopicTile } from '@/components/TopicTile';
import { HapticPressable } from '@/components/HapticPressable';
import { StackedBar, BucketLegend, BUCKET_META } from '@/components/StackedBar';

import { colors, space, radius } from '@/theme';
import { useApp } from '@/lib/store';
import { topics, categories, type Topic, type CategoryId } from '@/lib/topics';
import { urgency, type FreshnessBucket } from '@/lib/freshness';
import { formatDuration, formatRelativeDay } from '@/lib/format';

type HeroUrgency = {
  num: number;
  label: string;
  tint: string;
  bucket: FreshnessBucket | 'streak' | 'idle';
};

function pickHero(params: {
  buckets: Record<FreshnessBucket, number>;
  streak: number;
}): HeroUrgency {
  const { buckets, streak } = params;
  if (buckets.stale > 0) {
    return { num: buckets.stale, label: 'stale — review today', tint: colors.stale, bucket: 'stale' };
  }
  if (buckets.fading > 0) {
    return { num: buckets.fading, label: 'fading — drill this week', tint: colors.fading, bucket: 'fading' };
  }
  if (buckets.unreviewed > 0) {
    return { num: buckets.unreviewed, label: 'untouched — start here', tint: colors.textSecondary, bucket: 'unreviewed' };
  }
  if (streak > 0) {
    return { num: streak, label: streak === 1 ? 'day streak — keep going' : 'day streak — keep going', tint: colors.accent, bucket: 'streak' };
  }
  return { num: buckets.crown, label: 'nothing urgent — stay sharp', tint: colors.crown, bucket: 'idle' };
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const stats = useApp((s) => s.stats);
  const streak = useApp((s) => s.streak);
  const totalMinutes = useApp((s) => s.totalMinutes);
  const refresh = useApp((s) => s.refresh);
  const bucketOf = useApp((s) => s.bucketOf);

  const buckets = useMemo(() => {
    const b: Record<FreshnessBucket, number> = { crown: 0, fresh: 0, fading: 0, stale: 0, unreviewed: 0 };
    for (const t of topics) b[bucketOf(t.id)]++;
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats]);

  const hero = useMemo(() => pickHero({ buckets, streak }), [buckets, streak]);

  // Top 2 urgent topics by the urgency score
  const upNext = useMemo(() => {
    return [...topics]
      .map((t) => ({
        t,
        u: urgency({
          lastStudiedAt: stats[t.id]?.lastStudiedAt ?? null,
          totalMinutes: stats[t.id]?.totalMinutes ?? 0,
        }),
      }))
      .sort((a, b) => b.u - a.u)
      .slice(0, 2)
      .map((x) => x.t);
  }, [stats]);

  const grouped = useMemo(() => {
    const g: Record<CategoryId, typeof topics> = {
      handoff: [], intro: [], scope: [], treatment: [], medications: [],
      procedures: [], operations: [], trauma: [], mci: [],
    };
    for (const t of topics) g[t.category].push(t);
    return g;
  }, []);

  const hasActivity = totalMinutes > 0;

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl }]}
      refreshControl={<RefreshControl tintColor={colors.textSecondary} onRefresh={refresh} refreshing={false} />}
      contentInsetAdjustmentBehavior="never"
    >
      {/* ─── Header ─── */}
      <Animated.View entering={FadeIn.duration(400)} style={styles.header}>
        <View>
          <Text variant="label" color="textTertiary">Washington County EMS</Text>
          <Text variant="title" style={{ marginTop: 2 }}>Prep</Text>
        </View>
        <View style={styles.headerRight}>
          <Link href="/search" asChild>
            <HapticPressable haptic="tap" style={styles.headerIcon}>
              <SymbolView name="magnifyingglass" size={18} tintColor={colors.textSecondary} />
            </HapticPressable>
          </Link>
          <Link href="/settings" asChild>
            <HapticPressable haptic="tap" style={styles.headerIcon}>
              <SymbolView name="gearshape" size={18} tintColor={colors.textSecondary} />
            </HapticPressable>
          </Link>
        </View>
      </Animated.View>

      {/* ─── Hero urgency number — THE focal point ─── */}
      <Animated.View entering={FadeInDown.duration(420)} style={styles.hero}>
        <View style={styles.heroRow}>
          <Text style={styles.heroNum} color={hero.tint}>
            {hero.num}
          </Text>
          <View style={styles.heroLabelCol}>
            <Text variant="label" color="textTertiary">Right now</Text>
            <Text variant="bodyMedium" color="textPrimary" style={{ marginTop: 4 }}>
              {hero.label}
            </Text>
          </View>
        </View>

        {/* Readiness bar — secondary weight, still prominent */}
        <Link href="/stats" asChild>
          <HapticPressable haptic="tap" style={{ marginTop: space.lg, gap: space.sm }}>
            <StackedBar counts={buckets} total={topics.length} height={20} />
            <BucketLegend counts={buckets} />
            <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'], marginTop: 2 }}>
              {streak === 0 ? 'no current streak' : `${streak} day streak`}
              {' · '}
              {hasActivity ? `${formatDuration(totalMinutes)} lifetime` : 'no sessions yet'}
            </Text>
          </HapticPressable>
        </Link>
      </Animated.View>

      {/* ─── Review next — detailed action rows ─── */}
      {upNext.length > 0 ? (
        <View style={styles.section}>
          <SectionRule label="Review next" delay={80} />
          <View style={{ gap: space.sm }}>
            {upNext.map((t, i) => (
              <ReviewNextRow
                key={t.id}
                topic={t}
                bucket={bucketOf(t.id)}
                lastStudiedAt={stats[t.id]?.lastStudiedAt ?? null}
                delay={120 + i * 60}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* ─── Heatmap — quiet category labels + tile grid ─── */}
      <View style={styles.section}>
        <SectionRule label="All topics" rightHint={`${topics.length} total`} delay={200} />
        <View style={{ gap: space.lg, marginTop: space.xs }}>
          {(Object.keys(grouped) as CategoryId[]).map((catId) => {
            const list = grouped[catId];
            if (!list.length) return null;
            return (
              <View key={catId} style={styles.catBlock}>
                <View style={styles.catLabelRow}>
                  <Text variant="bodyMedium" color="textSecondary">{categories[catId].title}</Text>
                  <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
                    {list.length}
                  </Text>
                </View>
                <View style={styles.grid}>
                  {list.map((t, i) => (
                    <TopicTile
                      key={t.id}
                      topic={t}
                      index={i}
                      bucket={bucketOf(t.id)}
                      lastStudiedAt={stats[t.id]?.lastStudiedAt ?? null}
                    />
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

// ─────────────── SectionRule — hairline + label anchor ───────────────

function SectionRule({
  label,
  rightHint,
  delay = 0,
}: {
  label: string;
  rightHint?: string;
  delay?: number;
}) {
  return (
    <Animated.View entering={FadeInDown.duration(320).delay(delay)} style={styles.sectionRule}>
      <View style={styles.sectionRuleLine} />
      <View style={styles.sectionRuleRow}>
        <Text variant="label" color="textSecondary">{label}</Text>
        {rightHint ? (
          <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
            {rightHint}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

// ─────────────── ReviewNextRow — full-width urgent action tile ───────────────

function ReviewNextRow({
  topic,
  bucket,
  lastStudiedAt,
  delay,
}: {
  topic: Topic;
  bucket: FreshnessBucket;
  lastStudiedAt: number | null;
  delay: number;
}) {
  const cat = categories[topic.category];
  const bucketColor = BUCKET_META[bucket].color;
  const tintedBg =
    bucket === 'stale'   ? colors.staleDim  :
    bucket === 'fading'  ? colors.fadingDim :
    bucket === 'crown'   ? colors.crownDim  :
    colors.bgElevated;

  const statusLabel = bucket === 'unreviewed'
    ? 'NEVER STUDIED'
    : `${BUCKET_META[bucket].label.toUpperCase()} · ${formatRelativeDay(lastStudiedAt).toUpperCase()}`;

  return (
    <Animated.View entering={FadeInDown.duration(380).delay(delay)}>
      <Link href={`/topic/${topic.id}`} asChild>
        <HapticPressable
          haptic="select"
          style={[
            styles.reviewRow,
            { backgroundColor: tintedBg, borderColor: bucketColor },
          ]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              color={bucketColor}
              style={{
                fontFamily: 'GeistMono_500Medium',
                fontSize: 11,
                lineHeight: 14,
                letterSpacing: 0.8,
                fontVariant: ['tabular-nums'],
              }}
            >
              {statusLabel}
            </Text>
            <Text
              numberOfLines={2}
              style={{
                fontFamily: 'Archivo_700Bold',
                fontSize: 20,
                lineHeight: 24,
                letterSpacing: -0.2,
                color: colors.textPrimary,
              }}
            >
              {topic.title}
            </Text>
            <Text variant="caption" color="textTertiary">{cat.title}</Text>
          </View>
          <SymbolView name="arrow.right" size={18} tintColor={colors.textSecondary} />
        </HapticPressable>
      </Link>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    gap: space.xxl,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
  },
  headerIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Hero block
  hero: {
    gap: 0,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.base,
  },
  heroNum: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 80,
    lineHeight: 82,
    letterSpacing: -3,
    fontVariant: ['tabular-nums'],
  },
  heroLabelCol: {
    flex: 1,
    paddingBottom: space.md,
  },

  // Section rule — hairline above + label row below it
  section: {
    gap: space.md,
  },
  sectionRule: {
    gap: space.sm,
  },
  sectionRuleLine: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
  sectionRuleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },

  // Review-next rows
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.base,
    paddingHorizontal: space.base,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
  },

  // Heatmap
  catBlock: {
    gap: space.sm,
  },
  catLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
});
