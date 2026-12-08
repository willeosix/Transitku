import React from 'react';
import { DimensionValue, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { radius as radii } from '../theme/tokens';

interface SkeletonProps {
  width?: DimensionValue;
  height: number;
  radius?: number;
  onHeader?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Static placeholder bar in the shape of the content. No spinner (design-system section 7). */
export function Skeleton({ width = '100%', height, radius = radii.xs, onHeader, style }: SkeletonProps) {
  const { c } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: onHeader ? c.headerSkeleton : c.skeleton }, style]}
    />
  );
}
