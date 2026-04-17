/**
 * App Text — wraps RN Text with theme defaults + a `variant` prop.
 * Always selectable so copy-paste works on data.
 */
import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { colors, type } from '@/theme';

type Variant = keyof typeof type;

type Props = RNTextProps & {
  variant?: Variant;
  color?: keyof typeof colors | string;
  align?: 'left' | 'center' | 'right';
  style?: RNTextProps['style'];
};

export function Text({ variant = 'body', color = 'textPrimary', align, style, ...rest }: Props) {
  const resolvedColor = (colors as any)[color] ?? color;
  const variantStyle = type[variant] as TextStyle;
  return (
    <RNText
      selectable
      {...rest}
      style={[variantStyle, { color: resolvedColor, textAlign: align }, style]}
    />
  );
}
