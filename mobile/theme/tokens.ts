import { MD3DarkTheme, MD3LightTheme, configureFonts, type MD3Theme } from 'react-native-paper';

export type AccentPresetId = 'indigo' | 'violet' | 'teal' | 'blue' | 'emerald' | 'rose';
export type FontSizeKey = 'small' | 'medium' | 'large' | 'xlarge';
export type DensityKey = 'comfortable' | 'compact';
export type ChatWidthKey = 'standard' | 'wide';

export interface ColorTokens {
  isDark: boolean;
  background: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  onPrimaryContainer: string;
  accent: string;
  accentText: string;
  danger: string;
  dangerContainer: string;
  dangerText: string;
  success: string;
  successContainer: string;
  successText: string;
  warning: string;
  warningContainer: string;
  warningText: string;
  shadow: string;
  overlay: string;
}

export const ACCENT_PRESETS: Array<{
  id: AccentPresetId;
  label: string;
  lightPrimary: string;
  lightContainer: string;
  darkPrimary: string;
  darkContainer: string;
}> = [
  {
    id: 'indigo',
    label: 'Vortex Indigo',
    lightPrimary: '#4A3AE0',
    lightContainer: '#E9E6FF',
    darkPrimary: '#8B7CFF',
    darkContainer: '#2A2563',
  },
  {
    id: 'violet',
    label: 'Royal Violet',
    lightPrimary: '#6D28D9',
    lightContainer: '#EDE9FE',
    darkPrimary: '#A78BFA',
    darkContainer: '#31235C',
  },
  {
    id: 'teal',
    label: 'Studio Teal',
    lightPrimary: '#0D9488',
    lightContainer: '#CCFBF1',
    darkPrimary: '#2DD4BF',
    darkContainer: '#133D3B',
  },
  {
    id: 'blue',
    label: 'Azure',
    lightPrimary: '#2563EB',
    lightContainer: '#DBEAFE',
    darkPrimary: '#60A5FA',
    darkContainer: '#1E3259',
  },
  {
    id: 'emerald',
    label: 'Sage',
    lightPrimary: '#059669',
    lightContainer: '#D1FAE5',
    darkPrimary: '#34D399',
    darkContainer: '#143B2E',
  },
  {
    id: 'rose',
    label: 'Coral',
    lightPrimary: '#E11D48',
    lightContainer: '#FFE4E6',
    darkPrimary: '#FB7185',
    darkContainer: '#4C1D29',
  },
];

export const LIGHT_TOKENS: ColorTokens = {
  isDark: false,
  background: '#F8F9FC',
  surface: '#FFFFFF',
  surface2: '#F1F3F9',
  border: '#E3E6EF',
  text: '#1B1B2F',
  textMuted: '#5F6475',
  primary: '#4A3AE0',
  primaryContainer: '#E9E6FF',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#3729B8',
  accent: '#0FB5A3',
  accentText: '#0F766E',
  danger: '#DC2626',
  dangerContainer: '#FEE2E2',
  dangerText: '#B91C1C',
  success: '#16A34A',
  successContainer: '#DCFCE7',
  successText: '#166534',
  warning: '#D97706',
  warningContainer: '#FEF3C7',
  warningText: '#92400E',
  shadow: '#1B1B2F',
  overlay: 'rgba(15, 17, 23, 0.48)',
};

export const DARK_TOKENS: ColorTokens = {
  isDark: true,
  background: '#0F1117',
  surface: '#171923',
  surface2: '#1F2230',
  border: '#2B2F42',
  text: '#ECEEF7',
  textMuted: '#9AA0B8',
  primary: '#8B7CFF',
  primaryContainer: '#2A2563',
  onPrimary: '#0F1117',
  onPrimaryContainer: '#D6CEFF',
  accent: '#2DD4BF',
  accentText: '#2DD4BF',
  danger: '#F87171',
  dangerContainer: 'rgba(248, 113, 113, 0.16)',
  dangerText: '#FCA5A5',
  success: '#4ADE80',
  successContainer: 'rgba(74, 222, 128, 0.16)',
  successText: '#86EFAC',
  warning: '#FBBF24',
  warningContainer: 'rgba(251, 191, 36, 0.16)',
  warningText: '#FDE68A',
  shadow: '#000000',
  overlay: 'rgba(0, 0, 0, 0.65)',
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const TYPE_SCALE = {
  display: { fontSize: 28, lineHeight: 36, fontWeight: '600' as const },
  title: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  chatBody: { fontSize: 16, lineHeight: 26, fontWeight: '400' as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
} as const;

export const FONT_SIZE_MULTIPLIER: Record<FontSizeKey, number> = {
  small: 0.9,
  medium: 1.0,
  large: 1.12,
  xlarge: 1.24,
};

export const MOTION = {
  fast: 150,
  medium: 200,
  sheet: 300,
} as const;

export const FONT_FAMILY = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export function getColorTokens(
  isDark: boolean,
  accentPreset: AccentPresetId = 'indigo',
): ColorTokens {
  const base = isDark ? DARK_TOKENS : LIGHT_TOKENS;
  const preset = ACCENT_PRESETS.find((p) => p.id === accentPreset);
  if (!preset || preset.id === 'indigo') {
    return base;
  }
  return {
    ...base,
    primary: isDark ? preset.darkPrimary : preset.lightPrimary,
    primaryContainer: isDark ? preset.darkContainer : preset.lightContainer,
    onPrimaryContainer: isDark ? base.text : preset.lightPrimary,
  };
}

export function buildPaperTheme(
  isDark: boolean,
  accentPreset: AccentPresetId = 'indigo',
  fontsLoaded = true,
): MD3Theme {
  const t = getColorTokens(isDark, accentPreset);
  const base = isDark ? MD3DarkTheme : MD3LightTheme;
  const fontFamily = fontsLoaded ? FONT_FAMILY.regular : undefined;
  const mediumFamily = fontsLoaded ? FONT_FAMILY.medium : undefined;
  const fonts = fontFamily
    ? configureFonts({
        config: {
          fontFamily,
          ...(mediumFamily ? {} : {}),
        },
      })
    : base.fonts;

  return {
    ...base,
    roundness: 3,
    fonts,
    colors: {
      ...base.colors,
      primary: t.primary,
      onPrimary: t.onPrimary,
      primaryContainer: t.primaryContainer,
      onPrimaryContainer: t.text,
      secondary: t.accent,
      onSecondary: t.onPrimary,
      secondaryContainer: t.surface2,
      onSecondaryContainer: t.text,
      background: t.background,
      surface: t.surface,
      surfaceVariant: t.surface2,
      onSurface: t.text,
      onSurfaceVariant: t.textMuted,
      outline: t.border,
      outlineVariant: t.border,
      error: t.danger,
    },
  };
}
