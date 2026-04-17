/**
 * Pressable with baked-in haptic feedback + a subtle scale micro-animation.
 * Use this everywhere a user can tap; it's the tactile baseline.
 */
import React from 'react';
import { Pressable, type PressableProps, type ViewStyle, type StyleProp } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';
import { spring, duration } from '@/theme';

type Props = Omit<PressableProps, 'onPress' | 'style'> & {
  onPress?: () => void;
  haptic?: 'tap' | 'select' | 'start' | 'stop' | 'confirm' | 'success' | 'warning' | 'error' | 'crown' | 'none';
  scale?: number;            // target scale on press (0.94 default)
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  activeOpacity?: number;
};

export function HapticPressable({
  onPress,
  haptic: h = 'tap',
  scale = 0.96,
  style,
  children,
  activeOpacity = 0.78,
  ...rest
}: Props) {
  const s = useSharedValue(1);
  const o = useSharedValue(1);

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
    opacity: o.value,
  }));

  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        s.value = withSpring(scale, spring.snappy);
        o.value = withTiming(activeOpacity, { duration: duration.instant });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, spring.snappy);
        o.value = withTiming(1, { duration: duration.fast });
        rest.onPressOut?.(e);
      }}
      onPress={() => {
        if (h !== 'none') haptic(h);
        onPress?.();
      }}
    >
      <Animated.View style={[style, animated]}>{children}</Animated.View>
    </Pressable>
  );
}
