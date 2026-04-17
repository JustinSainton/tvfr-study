/**
 * Study Timer — a *view* on the global timer store.
 *
 * Supports "Open reference while studying": timer keeps running, this screen
 * dismisses, the PDF opens, the FloatingTimer pill appears at the bottom.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  withSequence,
  cancelAnimation,
  FadeIn,
} from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';

import { colors, radius, space, duration as dur } from '@/theme';
import { useApp } from '@/lib/store';
import { useTimer } from '@/lib/timer-store';
import { topicById } from '@/lib/topics';
import { formatTimer } from '@/lib/format';
import { haptic } from '@/lib/haptics';

const MIN_RECORDED_SECONDS = 60;

export default function TimerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const logSession = useApp((s) => s.logSession);
  const topic = topicById(id!);

  const active = useTimer((s) => s.active);
  const elapsed = useTimer((s) => s.elapsedSeconds());
  const start = useTimer((s) => s.start);
  const pause = useTimer((s) => s.pause);
  const resume = useTimer((s) => s.resume);
  const setNote = useTimer((s) => s.setNote);
  const reset = useTimer((s) => s.reset);

  const [noteDraft, setNoteDraft] = useState(active?.note ?? '');

  // If navigated here with a topic id and no active timer, auto-start
  useEffect(() => {
    if (!topic) return;
    if (!active || active.topicId !== topic.id) {
      start(topic.id, topic.title);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic?.id]);

  useEffect(() => {
    setNote(noteDraft);
  }, [noteDraft, setNote]);

  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{ scale: 0.85 + pulse.value * 0.15 }],
  }));

  const running = active?.lastTickAt !== null;

  useEffect(() => {
    if (running) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 700 }),
          withTiming(0.4, { duration: 700 }),
        ),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0.25, { duration: dur.base });
    }
  }, [running, pulse]);

  const save = () => {
    if (!active || !topic) return;
    if (elapsed < MIN_RECORDED_SECONDS) {
      haptic('warning');
      return;
    }
    const now = Date.now();
    logSession({
      topicId: active.topicId,
      startedAt: active.startedAt,
      endedAt: now,
      mode: 'study',
      note: active.note.trim() || null,
    });
    reset();
    router.back();
  };

  const discard = () => {
    haptic('tap');
    reset();
    router.back();
  };

  const minimizeToReference = () => {
    if (!topic) return;
    haptic('select');
    router.replace(`/pdf/${topic.id}?mode=study`);
  };

  const minimize = () => {
    haptic('tap');
    router.back();
  };

  if (!topic) return null;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={[styles.container, { paddingTop: insets.top + space.base, paddingBottom: insets.bottom + space.lg }]}>
      <Stack.Screen options={{ presentation: 'modal', headerShown: false }} />

      <View style={styles.topBar}>
        <Pressable hitSlop={12} onPress={discard}>
          <Text variant="caption" color="textTertiary">Discard</Text>
        </Pressable>
        <Text variant="label" color="textTertiary" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {topic.title}
        </Text>
        <Pressable hitSlop={12} onPress={minimize}>
          <SymbolView name="chevron.down" size={18} tintColor={colors.textSecondary} />
        </Pressable>
      </View>

      <Animated.View entering={FadeIn.duration(260)} style={styles.timerBlock}>
        <Animated.View style={[styles.pulseDot, pulseStyle, { backgroundColor: running ? colors.accent : colors.textTertiary }]} />
        <Text variant="timer">{formatTimer(elapsed)}</Text>
        <Text variant="label" color="textTertiary">
          {running ? 'recording' : elapsed === 0 ? 'ready' : 'paused'}
        </Text>
      </Animated.View>

      <View style={styles.noteBlock}>
        <Text variant="label" color="textTertiary" style={{ marginBottom: space.xs }}>
          Note (optional)
        </Text>
        <TextInput
          value={noteDraft}
          onChangeText={setNoteDraft}
          placeholder="What did you cover? TIL …"
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={240}
          style={styles.input}
        />
      </View>

      <View style={styles.controls}>
        {running ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Pause"
                icon="pause.fill"
                variant="secondary"
                haptic="stop"
                onPress={pause}
                block
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Read protocol"
                icon="doc.text"
                variant="secondary"
                haptic="select"
                onPress={minimizeToReference}
                block
              />
            </View>
          </View>
        ) : (
          <Button
            label={elapsed === 0 ? 'Start' : 'Resume'}
            icon="play.fill"
            variant="primary"
            haptic="start"
            block
            onPress={() => (active ? resume() : start(topic.id, topic.title))}
          />
        )}

        {elapsed > 0 && !running ? (
          <>
            <Button
              label={`Save session · ${formatTimer(elapsed)}`}
              icon="checkmark"
              variant="primary"
              haptic="confirm"
              block
              onPress={save}
              disabled={elapsed < MIN_RECORDED_SECONDS}
            />
            {elapsed < MIN_RECORDED_SECONDS ? (
              <Text variant="caption" color="textTertiary" align="center">
                Sessions under 1 minute aren't recorded.
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    gap: space.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
  },
  timerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  pulseDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    marginBottom: space.xs,
  },
  noteBlock: {
    gap: space.xs,
  },
  input: {
    backgroundColor: colors.bgElevated,
    color: colors.textPrimary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderCurve: 'continuous' as any,
    padding: space.base,
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  controls: {
    gap: space.sm,
  },
});
