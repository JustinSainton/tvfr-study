/**
 * Button — primary / secondary / ghost. Built on HapticPressable.
 */
import React from 'react';
import { View, StyleSheet, type ViewStyle } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { HapticPressable } from './HapticPressable';
import { Text } from './Text';
import { colors, radius, space } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: SymbolViewProps['name'];
  disabled?: boolean;
  haptic?: React.ComponentProps<typeof HapticPressable>['haptic'];
  style?: ViewStyle;
  block?: boolean;
};

const palette: Record<Variant, { bg: string; fg: string; border?: string }> = {
  primary:   { bg: colors.accent,       fg: '#1b1a12' },
  secondary: { bg: colors.surface,      fg: colors.textPrimary, border: colors.hairline },
  ghost:     { bg: 'transparent',       fg: colors.textSecondary, border: colors.hairline },
  danger:    { bg: colors.stale,        fg: '#fff' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  haptic = 'confirm',
  style,
  block,
}: Props) {
  const p = palette[variant];
  return (
    <HapticPressable
      haptic={disabled ? 'none' : haptic}
      onPress={disabled ? undefined : onPress}
      style={[
        styles.base,
        {
          backgroundColor: p.bg,
          borderColor: p.border ?? 'transparent',
          borderWidth: p.border ? 1 : 0,
          opacity: disabled ? 0.5 : 1,
          alignSelf: block ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <SymbolView name={icon} size={16} tintColor={p.fg} weight="semibold" /> : null}
        <Text variant="button" color={p.fg}>{label}</Text>
      </View>
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderCurve: 'continuous' as any,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
