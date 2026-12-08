import React from 'react';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import { IconName, svgData } from './svgData';

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  /** Force a theme variant, e.g. the header icons that sit on the blue band. */
  variant?: 'light' | 'dark';
  opacity?: number;
}

/** Icons are decorative by default; the control around them carries the accessibility label. */
export function Icon({ name, size = 24, variant, opacity }: IconProps) {
  const { scheme } = useTheme();
  const xml = svgData[name][variant ?? scheme];
  return (
    <SvgXml
      xml={xml}
      width={size}
      height={size}
      opacity={opacity}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
