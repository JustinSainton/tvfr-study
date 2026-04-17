/**
 * PDF viewer opened by category (from search). Same renderer as topic PDF,
 * but keyed on a CategoryId + optional page number.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Asset from 'expo-asset';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { colors, radius, space } from '@/theme';
import { categories, type CategoryId } from '@/lib/topics';
import { getLocalPdfUri } from '@/lib/protocol-updates';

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

export default function PdfByCategory() {
  const { catId, page } = useLocalSearchParams<{ catId: CategoryId; page?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const cat = catId ? categories[catId] : null;
  const [pdfUri, setPdfUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cat) return;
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
  }, [cat]);

  if (!cat) return null;

  const finalUri = pdfUri && page ? `${pdfUri}#page=${page}` : pdfUri;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <Animated.View entering={FadeIn.duration(260)} style={styles.topBar}>
        <Pressable hitSlop={12} onPress={() => router.back()} style={styles.iconBtn}>
          <SymbolView name="xmark" size={16} tintColor={colors.textPrimary} />
        </Pressable>
        <View style={[styles.catBadge, { borderColor: cat.accent }]}>
          <SymbolView name={cat.symbol as any} size={12} tintColor={cat.accent} />
        </View>
        <View style={styles.titleCol}>
          <Text variant="label" color="textTertiary">{cat.title}</Text>
          {page ? (
            <Text variant="bodySm" color="textSecondary">Page {page}</Text>
          ) : null}
        </View>
      </Animated.View>

      <View style={styles.webContainer}>
        {finalUri ? (
          <WebView source={{ uri: finalUri }} style={{ flex: 1, backgroundColor: colors.bg }} originWhitelist={['*']} />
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
  catBadge: {
    width: 28, height: 28,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.bgElevated,
  },
  titleCol: { flex: 1, gap: 0 },
  webContainer: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
