// Tokens from docs/design-system.md section 3. Colours come from the active theme (useTheme).

export const lightColors = {
  background: '#F0F2F5',
  surface: '#FFFFFF',
  border: '#D9DFEA',
  line: '#E1E6EF',
  header: '#1D4FC4',
  headerText: '#FFFFFF',
  headerText2: '#DCE6FF',
  headerLink: '#FFFFFF',
  headerSkeleton: '#FFFFFF33',
  text: '#0F1A33',
  text2: '#5B6478',
  primary: '#1D4FC4',
  onPrimary: '#FFFFFF',
  primaryText: '#1D4FC4',
  primarySoft: '#E3EAF8',
  onPrimarySoft: '#0F2552',
  ledHousing: '#0F2552',
  led: '#FFB21A',
  ledPlateText: '#0F2552',
  crowdLowText: '#1E7B46',
  crowdLowBg: '#E3F2E8',
  crowdMidText: '#8A5A00',
  crowdMidBg: '#FCEFD2',
  crowdHighText: '#B3261E',
  crowdHighBg: '#FBE3E1',
  error: '#B3261E',
  skeleton: '#E6EAF0',
  scrim: '#0F1A3366',
  snackbar: '#0F1A33',
  onSnackbar: '#FFFFFF',
  snackbarAction: '#8FB0FF',
  neutralTag: '#E1E6EF',
  onNeutralTag: '#0F1A33',
  tmbPlate: '#0F2552',
  mapLand: '#E8ECF2',
} as const;

export type ThemeColors = { [K in keyof typeof lightColors]: string };

export const darkColors: ThemeColors = {
  background: '#0E1524',
  surface: '#141C2E',
  border: '#26324A',
  line: '#26324A',
  header: '#16264A',
  headerText: '#E8EEFF',
  headerText2: '#A3ADC2',
  headerLink: '#8FB0FF',
  headerSkeleton: '#FFFFFF1F',
  text: '#E8EEFF',
  text2: '#A3ADC2',
  primary: '#7AA2FF',
  onPrimary: '#0A1430',
  primaryText: '#8FB0FF',
  primarySoft: '#1D2B4A',
  onPrimarySoft: '#E8EEFF',
  ledHousing: '#0A1430',
  led: '#FFB21A',
  ledPlateText: '#0A1430',
  crowdLowText: '#4CC27A',
  crowdLowBg: '#173326',
  crowdMidText: '#F2C14E',
  crowdMidBg: '#3A2E10',
  crowdHighText: '#FF6B5E',
  crowdHighBg: '#3D1A1A',
  error: '#FF6B5E',
  skeleton: '#1E2940',
  scrim: '#00000099',
  snackbar: '#E8EEFF',
  onSnackbar: '#0E1524',
  snackbarAction: '#1D4FC4',
  neutralTag: '#2A3650',
  onNeutralTag: '#E8EEFF',
  tmbPlate: '#2E4A85',
  mapLand: '#141C2E',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { xs: 4, sm: 8, md: 12, lg: 16, pill: 999 } as const;

/** Minimum touch target. */
export const TOUCH = 48;

const tabular = { fontVariant: ['tabular-nums' as const] };

export const type = {
  hero: { fontSize: 48, lineHeight: 52, fontWeight: '600' as const, ...tabular },
  display: { fontSize: 24, lineHeight: 30, fontWeight: '600' as const },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  secondary: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  secondaryStrong: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  tabular,
};
