/**
 * Stats — the field-manual inspection page.
 *
 * Home answers "am I ready right now?"
 * Stats answers "what are my patterns, where am I weakest, am I consistent?"
 *
 * Six sections, varied density:
 *   1. Readiness meter     — lifetime + stacked bucket bar + tabular stats
 *   2. Last 30 days        — activity strip + behavioral summary
 *   3. Category readiness  — per-category bucket distribution (not raw minutes)
 *   4. Needs drilling      — weak quiz scores (only when present)
 *   5. All topics          — dense, sortable leaderboard
 *   6. Progress card       — shareable snapshot
 */
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, Share } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SymbolView } from 'expo-symbols';
import { Link } from 'expo-router';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { StackedBar, BucketLegend, BUCKET_META } from '@/components/StackedBar';
import { colors, radius, space } from '@/theme';
import { useApp } from '@/lib/store';
import { topics, categories, type CategoryId } from '@/lib/topics';
import { type FreshnessBucket } from '@/lib/freshness';
import { formatDuration, formatRelativeDay } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { db, activeDaysInLast } from '@/lib/db';

type TopicSortMode = 'most' | 'least' | 'oldest';

export default function Stats() {
  const insets = useSafeAreaInsets();
  const stats = useApp((s) => s.stats);
  const streak = useApp((s) => s.streak);
  const totalMinutes = useApp((s) => s.totalMinutes);
  const bucketOf = useApp((s) => s.bucketOf);
  const version = useApp((s) => s.version);
  const cardRef = useRef<View>(null);

  const [sortMode, setSortMode] = useState<TopicSortMode>('most');

  // Bucket counts across all topics
  const buckets = useMemo(() => {
    const b: Record<FreshnessBucket, number> = { crown: 0, fresh: 0, fading: 0, stale: 0, unreviewed: 0 };
    for (const t of topics) b[bucketOf(t.id)]++;
    return b;
  }, [bucketOf, stats]);

  const needsReview = buckets.stale + buckets.fading;

  // 30-day activity strip + behavioral summary
  const activity = useMemo(() => {
    const days = activeDaysInLast(30);
    const today = new Date();
    const d = db();
    const rows = d.getAllSync<{ day: string; total: number }>(
      `SELECT date(ended_at / 1000, 'unixepoch', 'localtime') as day,
              SUM(minutes) as total
         FROM sessions
        WHERE mode IN ('study','quiz') AND ended_at >= ?
        GROUP BY day`,
      Date.now() - 30 * 86400000,
    );
    const minutesByDay = new Map(rows.map((r) => [r.day, r.total]));

    const cells: Array<{ date: string; active: boolean; minutes: number }> = [];
    let totalMin = 0;
    for (let i = 29; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      const m = minutesByDay.get(key) ?? 0;
      totalMin += m;
      cells.push({ date: key, active: days.has(key), minutes: m });
    }
    const activeCount = cells.filter((c) => c.active).length;
    const avgPerActive = activeCount > 0 ? totalMin / activeCount : 0;
    return { cells, activeCount, avgPerActive, totalMin };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  // Per-category bucket distribution + minutes, sorted by weakness (stale+unreviewed share).
  // Zero-minute categories sink to the bottom regardless.
  const byCategory = useMemo(() => {
    const rows = (Object.keys(categories) as CategoryId[])
      .map((id) => {
        const list = topics.filter((t) => t.category === id);
        const counts: Record<FreshnessBucket, number> = { crown: 0, fresh: 0, fading: 0, stale: 0, unreviewed: 0 };
        let minutes = 0;
        for (const t of list) {
          counts[bucketOf(t.id)]++;
          minutes += stats[t.id]?.totalMinutes ?? 0;
        }
        const weakShare = list.length > 0 ? (counts.stale + counts.unreviewed) / list.length : 0;
        return { id, list, counts, minutes, weakShare };
      })
      .filter((r) => r.list.length > 0);

    rows.sort((a, b) => {
      // empty sinks
      if (a.minutes === 0 && b.minutes !== 0) return 1;
      if (b.minutes === 0 && a.minutes !== 0) return -1;
      return b.weakShare - a.weakShare;
    });
    return rows;
  }, [bucketOf, stats]);

  // Per-topic leaderboard
  const leaderboard = useMemo(() => {
    const list = topics.map((t) => ({
      topic: t,
      stats: stats[t.id],
      bucket: bucketOf(t.id),
    }));
    if (sortMode === 'most') {
      return list.sort((a, b) => (b.stats?.totalMinutes ?? 0) - (a.stats?.totalMinutes ?? 0));
    } else if (sortMode === 'least') {
      return list.sort((a, b) => (a.stats?.totalMinutes ?? 0) - (b.stats?.totalMinutes ?? 0));
    } else {
      return list.sort((a, b) => (a.stats?.lastStudiedAt ?? 0) - (b.stats?.lastStudiedAt ?? 0));
    }
  }, [stats, bucketOf, sortMode]);

  // Weak areas — topics where last quiz score is below 60%
  const weakAreas = useMemo(() => {
    return topics
      .map((t) => ({ topic: t, stats: stats[t.id] }))
      .filter((x) => x.stats?.lastQuizScore != null && (x.stats!.lastQuizScore as number) < 0.6)
      .sort((a, b) => (a.stats!.lastQuizScore as number) - (b.stats!.lastQuizScore as number));
  }, [stats]);

  const share = async () => {
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1.0 });
      haptic('success');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Prep progress' });
      } else {
        await Share.share({ url: uri });
      }
    } catch {
      haptic('error');
    }
  };

  // Empty state — nothing has been studied yet
  if (totalMinutes === 0) {
    return (
      <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + space.xxl }]}>
        <View style={styles.emptyInner}>
          <Text variant="label" color="textTertiary">No sessions logged</Text>
          <Text variant="title" style={{ marginTop: 2 }}>Nothing to inspect yet.</Text>
          <Text variant="body" color="textSecondary" style={{ marginTop: space.md, maxWidth: 320 }}>
            Run one study session or quiz and this page will fill in — activity, weak spots, readiness by
            category, and a shareable snapshot.
          </Text>
          <Link href="/" asChild>
            <View style={{ marginTop: space.lg }}>
              <Button label="Back to heatmap" icon="arrow.left" variant="secondary" haptic="tap" />
            </View>
          </Link>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + space.xxl }]}
    >
      {/* ─────── 1. Readiness meter ─────── */}
      <Animated.View entering={FadeIn.duration(320)} style={styles.hero}>
        <Text variant="label" color="textTertiary">Lifetime</Text>
        <Text variant="statBig" style={{ marginTop: space.xs }}>{formatDuration(totalMinutes)}</Text>

        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <StackedBar counts={buckets} total={topics.length} />
          <BucketLegend counts={buckets} />
        </View>

        <View style={styles.heroStats}>
          <HeroStat value={`${streak}`} unit="d" label="Streak" tint={streak > 0 ? colors.accent : colors.textSecondary} />
          <View style={styles.heroStatDiv} />
          <HeroStat value={`${buckets.crown}`} label="Mastered" tint={colors.crown} />
          <View style={styles.heroStatDiv} />
          <HeroStat value={`${needsReview}`} label="To review" tint={needsReview > 0 ? colors.fading : colors.textSecondary} />
        </View>
      </Animated.View>

      {/* ─────── 2. Last 30 days ─────── */}
      <Animated.View entering={FadeInDown.duration(320).delay(60)} style={styles.section}>
        <SectionLabel label="Last 30 days" />
        <View style={styles.activityRow}>
          {activity.cells.map((a) => {
            const intensity = a.minutes === 0 ? 0 : Math.min(1, a.minutes / 60);
            return (
              <View
                key={a.date}
                style={[
                  styles.activityCell,
                  a.active
                    ? { backgroundColor: lerpColor(colors.freshDim, colors.fresh, intensity) }
                    : { backgroundColor: colors.bgElevated },
                ]}
              />
            );
          })}
        </View>
        <View style={styles.activityAxis}>
          <Text variant="caption" color="textTertiary">30d ago</Text>
          <Text variant="caption" color="textTertiary">today</Text>
        </View>
        <View style={styles.activitySummary}>
          <Text variant="bodyMedium" color="textPrimary" style={{ fontVariant: ['tabular-nums'] }}>
            {activity.activeCount}
            <Text variant="caption" color="textTertiary"> /30 days active</Text>
          </Text>
          <View style={styles.dot} />
          <Text variant="bodyMedium" color="textPrimary" style={{ fontVariant: ['tabular-nums'] }}>
            {activity.avgPerActive < 1 ? '<1' : Math.round(activity.avgPerActive)}m
            <Text variant="caption" color="textTertiary"> avg per active day</Text>
          </Text>
        </View>
      </Animated.View>

      {/* ─────── 3. Category readiness ─────── */}
      <Animated.View entering={FadeInDown.duration(320).delay(120)} style={styles.section}>
        <SectionLabel label="Readiness by category" right="weakest first" />
        <View style={{ gap: space.md, marginTop: space.sm }}>
          {byCategory.map((c) => {
            const cat = categories[c.id];
            return (
              <View key={c.id} style={styles.catRow}>
                <SymbolView name={cat.symbol as any} size={14} tintColor={cat.accent} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.catTitleRow}>
                    <Text variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{cat.title}</Text>
                    <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
                      {c.list.length} topics · {formatDuration(c.minutes)}
                    </Text>
                  </View>
                  <StackedBar counts={c.counts} total={c.list.length} height={6} />
                </View>
              </View>
            );
          })}
        </View>
      </Animated.View>

      {/* ─────── 4. Needs drilling (conditional) ─────── */}
      {weakAreas.length > 0 ? (
        <Animated.View entering={FadeInDown.duration(320).delay(180)} style={styles.section}>
          <SectionLabel
            label="Needs drilling"
            right={`${weakAreas.length} topic${weakAreas.length === 1 ? '' : 's'} under 60%`}
          />
          <View style={{ gap: space.xs, marginTop: space.xs }}>
            {weakAreas.slice(0, 5).map((w) => {
              const cat = categories[w.topic.category];
              const pctNum = Math.round((w.stats!.lastQuizScore as number) * 100);
              const scoreColor = pctNum < 40 ? colors.stale : colors.fading;
              return (
                <Link key={w.topic.id} href={`/quiz/${w.topic.id}`} asChild>
                  <HapticPressable haptic="select" style={styles.weakRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="bodyMedium" numberOfLines={1}>{w.topic.title}</Text>
                      <Text variant="caption" color="textTertiary">{cat.title} · last quiz</Text>
                    </View>
                    <Text
                      color={scoreColor}
                      style={{
                        fontFamily: 'GeistMono_500Medium',
                        fontSize: 22,
                        lineHeight: 26,
                        fontVariant: ['tabular-nums'],
                        letterSpacing: -0.4,
                      }}
                    >
                      {pctNum}
                      <Text variant="caption" color={scoreColor}>%</Text>
                    </Text>
                    <SymbolView name="arrow.counterclockwise" size={14} tintColor={colors.textTertiary} />
                  </HapticPressable>
                </Link>
              );
            })}
            {weakAreas.length > 5 ? (
              <Text variant="caption" color="textTertiary" style={{ marginTop: space.xs, paddingHorizontal: space.sm }}>
                {weakAreas.length - 5} more below the threshold
              </Text>
            ) : null}
          </View>
        </Animated.View>
      ) : null}

      {/* ─────── 5. All topics ─────── */}
      <Animated.View entering={FadeInDown.duration(320).delay(220)} style={styles.section}>
        <SectionLabel label="All topics" right={`${topics.length} total`} />
        <View style={styles.sortRow}>
          {(['most', 'least', 'oldest'] as TopicSortMode[]).map((m) => (
            <HapticPressable
              key={m}
              haptic="select"
              onPress={() => setSortMode(m)}
              style={[styles.sortPill, sortMode === m && styles.sortPillActive]}
            >
              <Text variant="caption" color={sortMode === m ? 'bg' : 'textSecondary'}>
                {m === 'most' ? 'Most time' : m === 'least' ? 'Least time' : 'Oldest first'}
              </Text>
            </HapticPressable>
          ))}
        </View>
        <View style={{ gap: 0 }}>
          {leaderboard.map((row, i) => {
            const bucketColor = BUCKET_META[row.bucket].color;
            const last = row.stats?.lastStudiedAt
              ? `last ${formatRelativeDay(row.stats.lastStudiedAt)}`
              : 'never studied';
            return (
              <Link key={row.topic.id} href={`/topic/${row.topic.id}`} asChild>
                <HapticPressable
                  haptic="tap"
                  style={[
                    styles.leaderRow,
                    i !== leaderboard.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
                  ]}
                >
                  <View style={[styles.bucketDot, { backgroundColor: bucketColor }]} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" numberOfLines={1}>{row.topic.title}</Text>
                    <Text variant="caption" color="textTertiary">{last}</Text>
                  </View>
                  <Text variant="bodySm" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                    {row.stats?.totalMinutes ? formatDuration(row.stats.totalMinutes) : '—'}
                  </Text>
                </HapticPressable>
              </Link>
            );
          })}
        </View>
      </Animated.View>

      {/* ─────── 6. Progress card ─────── */}
      <Animated.View entering={FadeInDown.duration(320).delay(280)} style={styles.section}>
        <SectionLabel label="Progress card" />
        <View collapsable={false} style={styles.shareCardWrap}>
          <ViewShot ref={cardRef} style={styles.shareCard}>
            <View style={styles.shareHeader}>
              <Text variant="label" color="accent">Washington County EMS</Text>
              <Text variant="heading" color="textPrimary">Readiness</Text>
            </View>

            <View style={{ gap: space.sm }}>
              <StackedBar counts={buckets} total={topics.length} height={10} />
              <BucketLegend counts={buckets} />
            </View>

            <View style={styles.shareFooter}>
              <FooterStat label="Lifetime" value={formatDuration(totalMinutes)} />
              <FooterStat label="Streak" value={`${streak}d`} />
              <FooterStat label="Mastered" value={String(buckets.crown)} />
              <FooterStat label="Active 30d" value={`${activity.activeCount}`} />
            </View>
          </ViewShot>
        </View>
        <Button
          label="Share progress"
          icon="square.and.arrow.up"
          block
          haptic="confirm"
          onPress={share}
          style={{ marginTop: space.md }}
        />
      </Animated.View>
    </ScrollView>
  );
}

// ─────────────── Sub-components ───────────────

function HeroStat({ value, unit, label, tint }: { value: string; unit?: string; label: string; tint: string }) {
  return (
    <View style={styles.heroStatCol}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text
          color={tint}
          style={{
            fontFamily: 'GeistMono_500Medium',
            fontSize: 22,
            lineHeight: 26,
            fontVariant: ['tabular-nums'],
            letterSpacing: -0.4,
          }}
        >
          {value}
        </Text>
        {unit ? (
          <Text variant="bodySm" color="textSecondary" style={{ marginLeft: 2 }}>
            {unit}
          </Text>
        ) : null}
      </View>
      <Text variant="label" color="textTertiary">{label}</Text>
    </View>
  );
}

function SectionLabel({ label, right }: { label: string; right?: string }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Text variant="label" color="textSecondary">{label}</Text>
      {right ? <Text variant="caption" color="textTertiary">{right}</Text> : null}
    </View>
  );
}

function FooterStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="label" color="textTertiary">{label}</Text>
      <Text variant="stat">{value}</Text>
    </View>
  );
}

// ─────────────── Utilities ───────────────

function lerpColor(a: string, b: string, t: number): string {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  const r = Math.round(pa.r + (pb.r - pa.r) * t);
  const g = Math.round(pa.g + (pb.g - pa.g) * t);
  const bc = Math.round(pa.b + (pb.b - pa.b) * t);
  return `rgb(${r}, ${g}, ${bc})`;
}

function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.substring(0, 2), 16),
    g: parseInt(h.substring(2, 4), 16),
    b: parseInt(h.substring(4, 6), 16),
  };
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.xl,
  },

  // Empty state
  emptyWrap: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  emptyInner: {
    alignItems: 'flex-start',
  },

  // Hero
  hero: {
    paddingTop: space.sm,
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginTop: space.xl,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  heroStatCol: {
    flex: 1,
    gap: 2,
  },
  heroStatDiv: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
    marginHorizontal: space.md,
  },

  // Generic section
  section: { gap: space.sm },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },

  // Activity strip
  activityRow: {
    flexDirection: 'row',
    gap: 3,
    marginTop: space.xs,
  },
  activityCell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 2,
  },
  activityAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  activitySummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: colors.textTertiary,
  },

  // Category rows
  catRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingTop: 2,
  },
  catTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.sm,
  },

  // Weak areas
  weakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.base,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
  },

  // Leaderboard
  sortRow: {
    flexDirection: 'row',
    gap: space.xs,
    marginBottom: space.xs,
  },
  sortPill: {
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.bgElevated,
  },
  sortPillActive: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
  },
  bucketDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  // Share card
  shareCardWrap: { borderRadius: radius.lg, overflow: 'hidden' },
  shareCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.lg,
    gap: space.lg,
  },
  shareHeader: { gap: 2 },
  shareFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
});
