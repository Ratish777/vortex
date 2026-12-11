import type { MD3Theme } from 'react-native-paper';
import {
  buildPaperTheme,
  DARK_TOKENS,
  getColorTokens,
  LIGHT_TOKENS,
  RADIUS,
  type AccentPresetId,
  type ColorTokens,
} from '../theme/tokens';

export interface VortexPalette {
  isDark: boolean;
  bg: string;
  orbIndigo: string;
  orbTeal: string;
  orbViolet: string;
  glass: string;
  glassElevated: string;
  glassTeal: string;
  glassIndigo: string;
  glassBorder: string;
  glassBorderTeal: string;
  glassBorderIndigo: string;
  specularTop: string;
  textPrimary: string;
  textSecondary: string;
  accentIndigo: string;
  accentViolet: string;
  accentTeal: string;
  accentTealDeep: string;
  onPrimary: string;
  danger: string;
  dangerGlass: string;
  success: string;
  warning: string;
  pillBg: string;
  shadowColor: string;
}

export function tokensToPalette(t: ColorTokens): VortexPalette {
  return {
    isDark: t.isDark,
    bg: t.background,
    orbIndigo: 'transparent',
    orbTeal: 'transparent',
    orbViolet: 'transparent',
    glass: t.surface,
    glassElevated: t.surface,
    glassTeal: t.surface2,
    glassIndigo: t.primaryContainer,
    glassBorder: t.border,
    glassBorderTeal: t.border,
    glassBorderIndigo: t.primary,
    specularTop: t.surface2,
    textPrimary: t.text,
    textSecondary: t.textMuted,
    accentIndigo: t.primary,
    accentViolet: t.primary,
    accentTeal: t.accent,
    accentTealDeep: t.accent,
    onPrimary: t.onPrimary,
    danger: t.danger,
    dangerGlass: t.dangerContainer,
    success: t.success,
    warning: t.warning,
    pillBg: t.surface2,
    shadowColor: t.shadow,
  };
}

export const darkPalette: VortexPalette = tokensToPalette(DARK_TOKENS);
export const lightPalette: VortexPalette = tokensToPalette(LIGHT_TOKENS);

export function getVortexPalette(
  isDark: boolean,
  accentPreset: AccentPresetId = 'indigo',
): VortexPalette {
  return tokensToPalette(getColorTokens(isDark, accentPreset));
}

export function glassDialogStyle(palette: VortexPalette, maxWidth = 480) {
  return {
    width: '92%' as const,
    maxWidth,
    alignSelf: 'center' as const,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: palette.glassBorder,
    backgroundColor: palette.glassElevated,
  };
}

export const lightTheme: MD3Theme = buildPaperTheme(false, 'indigo', true);
export const darkTheme: MD3Theme = buildPaperTheme(true, 'indigo', true);
