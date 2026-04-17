/**
 * Settings — notifications, AI status, data management, credits.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, Switch, Alert, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { AIBadge } from '@/components/AIBadge';
import { colors, radius, space } from '@/theme';
import { resetAll, getSetting, setSetting } from '@/lib/db';
import { useApp } from '@/lib/store';
import { usePersonalization } from '@/hooks/usePersonalization';
import { requestPermissionsIfNeeded, scheduleWeeklyReview } from '@/lib/notifications';
import { haptic } from '@/lib/haptics';
import { topics } from '@/lib/topics';
import { checkProtocolUpdates, getLastUpdateCheck } from '@/lib/protocol-updates';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const refresh = useApp((s) => s.refresh);
  const bucketOf = useApp((s) => s.bucketOf);
  const personalization = usePersonalization();

  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifPermission, setNotifPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [lastCheck, setLastCheck] = useState<string>(getLastUpdateCheck() ?? 'never');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [multipleChoice, setMultipleChoice] = useState(getSetting('quiz_mode') === 'multiple_choice');

  useEffect(() => {
    (async () => {
      const { status } = await Notifications.getPermissionsAsync();
      setNotifPermission(status as typeof notifPermission);
      setNotifEnabled(getSetting('notifications_enabled') === 'true' && status === 'granted');
    })();
  }, []);

  const toggleNotifications = async (v: boolean) => {
    haptic('select');
    if (v) {
      const granted = await requestPermissionsIfNeeded();
      if (!granted) {
        Alert.alert(
          'Notifications disabled',
          'Enable in Settings to receive stale-topic reminders.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
      const stale = topics.filter((t) => bucketOf(t.id) === 'stale').length;
      await scheduleWeeklyReview(stale);
      setSetting('notifications_enabled', 'true');
      setNotifEnabled(true);
      setNotifPermission('granted');
    } else {
      await Notifications.cancelAllScheduledNotificationsAsync();
      setSetting('notifications_enabled', 'false');
      setNotifEnabled(false);
    }
  };

  const confirmReset = () => {
    haptic('warning');
    Alert.alert(
      'Reset all data?',
      "This clears every study session, quiz result, and streak. Can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            resetAll();
            refresh();
            haptic('success');
          },
        },
      ],
    );
  };

  const checkUpdates = async () => {
    setCheckingUpdates(true);
    haptic('start');
    try {
      const result = await checkProtocolUpdates();
      setLastCheck(new Date().toISOString().slice(0, 10));
      haptic('success');
      Alert.alert(
        result.updated === 0 ? 'Protocols up to date' : `Updated ${result.updated} protocol${result.updated === 1 ? '' : 's'}`,
        result.updated === 0
          ? 'All 9 protocol PDFs are current.'
          : result.details.map((d) => `• ${d}`).join('\n'),
      );
    } catch (e: any) {
      haptic('error');
      Alert.alert('Update failed', e?.message ?? 'Check your connection and try again.');
    } finally {
      setCheckingUpdates(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + space.xxl }]}
    >
      <Animated.View entering={FadeInDown.duration(280)}>
        <SectionHeader label="Notifications" />
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Weekly stale-topic digest</Text>
            <Text variant="caption" color="textTertiary">
              Mondays at 9am. Never spams — only when something actually needs review.
            </Text>
          </View>
          <Switch
            value={notifEnabled}
            onValueChange={toggleNotifications}
            trackColor={{ false: colors.hairline, true: colors.accent }}
            thumbColor={colors.textPrimary}
            ios_backgroundColor={colors.hairline}
          />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(280).delay(60)}>
        <SectionHeader label="Personalization" />
        <View style={styles.card}>
          <View style={styles.rowTight}>
            <SymbolView
              name={personalization.capabilities.canGenerateCards ? 'sparkles' : 'sparkle'}
              size={20}
              tintColor={personalization.capabilities.canGenerateCards ? colors.accent : colors.textTertiary}
            />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMedium">
                {personalization.capabilities.canGenerateCards ? 'Apple Intelligence active' : 'Baseline only'}
              </Text>
              <Text variant="caption" color="textTertiary">
                {personalization.capabilities.canGenerateCards
                  ? 'On-device Foundation Models generate fresh questions, distractors, and scenarios.'
                  : 'Uses bundled flashcards. Apple Intelligence requires iOS 26+ and a supported device.'}
              </Text>
            </View>
            {personalization.capabilities.canGenerateCards && <AIBadge compact />}
          </View>
        </View>

        {personalization.capabilities.canGenerateDistractors ? (
          <View style={[styles.row, { marginTop: space.sm }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyMedium">Multiple-choice drill</Text>
              <Text variant="caption" color="textTertiary">
                Generates 3 plausible wrong answers per card on-device. Slower to start — worth it for harder practice.
              </Text>
            </View>
            <Switch
              value={multipleChoice}
              onValueChange={(v) => {
                haptic('select');
                setSetting('quiz_mode', v ? 'multiple_choice' : 'open');
                setMultipleChoice(v);
              }}
              trackColor={{ false: colors.hairline, true: colors.accent }}
              thumbColor={colors.textPrimary}
              ios_backgroundColor={colors.hairline}
            />
          </View>
        ) : null}
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(280).delay(120)}>
        <SectionHeader label="Protocols" />
        <View style={styles.card}>
          <View style={styles.rowTight}>
            <SymbolView name="arrow.clockwise" size={20} tintColor={colors.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMedium">Check for protocol updates</Text>
              <Text variant="caption" color="textTertiary">
                Last checked: {lastCheck}
              </Text>
            </View>
          </View>
          <Button
            label={checkingUpdates ? 'Checking…' : 'Check now'}
            variant="secondary"
            haptic="tap"
            disabled={checkingUpdates}
            onPress={checkUpdates}
            block
            style={{ marginTop: space.sm }}
          />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(280).delay(180)}>
        <SectionHeader label="Data" />
        <Button
          label="Reset all study history"
          variant="danger"
          icon="trash"
          haptic="warning"
          onPress={confirmReset}
          block
        />
      </Animated.View>

      <Animated.View entering={FadeIn.duration(280).delay(240)} style={styles.about}>
        <Text variant="label" color="textTertiary">About</Text>
        <Text variant="bodySm" color="textSecondary" style={{ marginTop: space.xs, lineHeight: 20 }}>
          Prep is a private study companion for Washington County EMS responders. All study logs stay on your device. Protocols are published by Washington County EMS Consortium. Not medical advice — verify every dose and destination criteria against the current official protocol before patient care.
        </Text>
      </Animated.View>
    </ScrollView>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text variant="label" color="textTertiary" style={{ marginTop: space.lg, marginBottom: space.sm }}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
    backgroundColor: colors.bgElevated,
    padding: space.base,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  rowTight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  card: {
    backgroundColor: colors.bgElevated,
    padding: space.base,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  about: {
    marginTop: space.xl,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
});
