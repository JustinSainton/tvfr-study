/**
 * PDF viewer — WebView hosting the bundled PDF.
 *
 * Mode toggle: "Study" (counts toward freshness) vs "Reference" (doesn't).
 * On close: if study mode and >1min, we log it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Asset from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { HapticPressable } from '@/components/HapticPressable';

import { colors, radius, space } from '@/theme';
import { useApp } from '@/lib/store';
import { topicById, categories } from '@/lib/topics';
import { getLocalPdfUri } from '@/lib/protocol-updates';
import { haptic } from '@/lib/haptics';

const PDF_SOURCES: Record<string, number> = {
  'als-to-bls-handoff-checklist.pdf':         require('@assets/pdfs/als-to-bls-handoff-checklist.pdf'),
  '2026-ems-consortium-protocols-intro.pdf':  require('@assets/pdfs/2026-ems-consortium-protocols-intro.pdf'),
  'scope-of-practice.pdf':                    require('@assets/pdfs/scope-of-practice.pdf'),
  'treatment.pdf':                            require('@assets/pdfs/treatment.pdf'),
  'medications.pdf':                          require('@assets/pdfs/medications.pdf'),
  'procedures.pdf':                           require('@assets/pdfs/procedures.pdf'),
  'operations.pdf':                           require('@assets/pdfs/operations.pdf'),
  'trauma-systems.pdf':                       require('@assets/pdfs/trauma-systems.pdf'),
  'multi-casualty-incidents.pdf':             require('@assets/pdfs/multi-casualty-incidents.pdf'),
};

export default function PdfViewer() {
  const { id, mode: initialMode } = useLocalSearchParams<{ id: string; mode?: 'study' | 'reference' }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const logSession = useApp((s) => s.logSession);
  const topic = topicById(id!);

  const [pdfUri, setPdfUri] = useState<string | null>(null);
  const [mode, setMode] = useState<'study' | 'reference'>(initialMode ?? 'reference');
  const startedAt = useRef<number>(Date.now());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!topic) return;
      const cat = categories[topic.category];

      // Prefer refreshed copy from documentDirectory if present.
      const localUri = await getLocalPdfUri(cat.pdfFile);
      if (localUri && !cancelled) {
        setPdfUri(localUri);
        return;
      }

      const mod = PDF_SOURCES[cat.pdfFile];
      const asset = Asset.Asset.fromModule(mod);
      await asset.downloadAsync();
      if (!cancelled) setPdfUri(asset.localUri ?? asset.uri);
    })();
    return () => { cancelled = true; };
  }, [topic]);

  const close = () => {
    const elapsedMs = Date.now() - startedAt.current;
    if (mode === 'study' && elapsedMs >= 60_000 && topic) {
      logSession({
        topicId: topic.id,
        startedAt: startedAt.current,
        endedAt: Date.now(),
        mode: 'study',
        note: 'Read protocol',
      });
    }
    router.back();
  };

  const toggleMode = () => {
    haptic('select');
    setMode((m) => (m === 'study' ? 'reference' : 'study'));
    startedAt.current = Date.now();
  };

  if (!topic) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <Animated.View entering={FadeIn.duration(260)} style={styles.topBar}>
        <Pressable hitSlop={12} onPress={close} style={styles.iconBtn}>
          <SymbolView name="xmark" size={16} tintColor={colors.textPrimary} />
        </Pressable>
        <View style={styles.titleCol}>
          <Text variant="label" color="textTertiary">{categories[topic.category].title}</Text>
          <Text variant="bodyMedium" numberOfLines={1}>{topic.title}</Text>
        </View>
        <HapticPressable haptic="select" onPress={toggleMode} style={[styles.modeTag, mode === 'study' && styles.modeStudy]}>
          <SymbolView
            name={mode === 'study' ? 'book.closed.fill' : 'eye'}
            size={12}
            tintColor={mode === 'study' ? colors.bg : colors.textSecondary}
          />
          <Text variant="caption" color={mode === 'study' ? 'bg' : 'textSecondary'}>
            {mode === 'study' ? 'Study' : 'Reference'}
          </Text>
        </HapticPressable>
      </Animated.View>

      <View style={styles.webContainer}>
        {pdfUri ? (
          <WebView
            source={{ uri: pdfUri }}
            style={{ flex: 1, backgroundColor: colors.bg }}
            originWhitelist={['*']}
          />
        ) : (
          <View style={styles.loading}>
            <Text color="textSecondary">Preparing PDF…</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
    paddingHorizontal: space.base,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  iconBtn: {
    width: 34, height: 34,
    borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.bgElevated,
    borderWidth: 1, borderColor: colors.hairline,
  },
  titleCol: { flex: 1, gap: 0 },
  modeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.bgElevated,
  },
  modeStudy: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  webContainer: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
