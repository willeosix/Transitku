import React from 'react';
import { StyleProp, Text, TextProps, TextStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { ThemeColors, type as typeScale } from '../theme/tokens';

export type TextVariant = Exclude<keyof typeof typeScale, 'tabular'>;

interface TProps extends TextProps {
  variant?: TextVariant;
  color?: keyof ThemeColors;
  tabular?: boolean;
  style?: StyleProp<TextStyle>;
}

/** Text with the type scale and a theme colour. Wraps by default; never set a fixed height on text. */
export function T({ variant = 'body', color = 'text', tabular, style, ...rest }: TProps) {
  const { c } = useTheme();
  return (
    <Text
      {...rest}
      style={[typeScale[variant], { color: c[color] }, tabular && typeScale.tabular, style]}
    />
  );
}
