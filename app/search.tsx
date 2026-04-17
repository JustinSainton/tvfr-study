/**
 * Protocol search — type a query, get heading + snippet results from all
 * bundled PDFs. Tap a result to open the PDF at that page in reference mode.
 */
import React, { useMemo, useState } from 'react';
import { View, StyleSheet, TextInput, FlatList, Pressable } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Text } from '@/components/Text';
import { HapticPressable } from '@/components/HapticPressable';
import { colors, radius, space } from '@/theme';
import { search, type SearchResult } from '@/lib/search';
import { categories } from '@/lib/topics';
import { haptic } from '@/lib/haptics';

export default function Search() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');

  const results = useMemo(() => search(q), [q]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.topBar}>
        <Pressable hitSlop={12} onPress={() => router.back()}>
          <SymbolView name="chevron.left" size={18} tintColor={colors.textSecondary} />
        </Pressable>
        <View style={styles.searchField}>
          <SymbolView name="magnifyingglass" size={14} tintColor={colors.textTertiary} />
          <TextInput
            placeholder="Search protocols…"
            placeholderTextColor={colors.textTertiary}
            value={q}
            onChangeText={setQ}
            style={styles.input}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {q.length < 2 ? (
        <Animated.View entering={FadeIn.duration(240)} style={styles.empty}>
          <SymbolView name="text.magnifyingglass" size={36} tintColor={colors.textTertiary} />
          <Text variant="body" color="textSecondary" align="center" style={{ paddingHorizontal: space.xl }}>
            Search every page of every protocol. Try {"\"epinephrine\""}, {"\"cardiac arrest\""}, {"\"START triage\""}.
          </Text>
        </Animated.View>
      ) : results.length === 0 ? (
        <Animated.View entering={FadeIn.duration(240)} style={styles.empty}>
          <SymbolView name="minus.magnifyingglass" size={36} tintColor={colors.textTertiary} />
          <Text variant="body" color="textSecondary">No matches.</Text>
        </Animated.View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.sm }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            <Text variant="caption" color="textTertiary" style={{ marginBottom: space.xs }}>
              {results.length} {results.length === 1 ? 'result' : 'results'}
            </Text>
          }
          renderItem={({ item, index }) => (
            <ResultRow
              r={item}
              index={index}
              onPress={() => {
                haptic('tap');
                // TODO: route with page query when PDF viewer supports deep-link-to-page
                router.push(`/pdf/by-cat/${item.catId}?page=${item.pageNumber}` as any);
              }}
              query={q}
            />
          )}
        />
      )}
    </View>
  );
}

function ResultRow({ r, index, onPress, query }: { r: SearchResult; index: number; onPress: () => void; query: string }) {
  const cat = categories[r.catId];
  return (
    <Animated.View entering={FadeInDown.duration(220).delay(Math.min(index * 20, 300))}>
      <HapticPressable haptic="tap" onPress={onPress} style={styles.row}>
        <View style={[styles.catIcon, { borderColor: cat.accent }]}>
          <SymbolView name={cat.symbol as any} size={14} tintColor={cat.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
            <Text variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
              {r.heading}
            </Text>
            <Text variant="caption" color="textTertiary" style={{ fontVariant: ['tabular-nums'] }}>
              p.{r.pageNumber}
            </Text>
          </View>
          <Text variant="caption" color="textTertiary" numberOfLines={2}>
            <HighlightedText text={r.snippet} query={query} />
          </Text>
          <Text variant="caption" color={cat.accent}>
            {cat.title}
          </Text>
        </View>
        <SymbolView name="chevron.right" size={12} tintColor={colors.textTertiary} />
      </HapticPressable>
    </Animated.View>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <Text variant="caption" color="textPrimary">{text.slice(idx, idx + q.length)}</Text>
      {text.slice(idx + q.length)}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontFamily: 'Geist_400Regular',
    fontSize: 16,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    backgroundColor: colors.bgElevated,
    padding: space.base,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  catIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
