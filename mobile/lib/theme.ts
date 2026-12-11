import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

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
  danger: string;
  dangerGlass: string;
  pillBg: string;
  shadowColor: string;
}

export const darkPalette: VortexPalette = {
  isDark: true,
  bg: '#0f172a',
  orbIndigo: 'transparent',
  orbTeal: 'transparent',
  orbViolet: 'transparent',
  glass: '#1e293b',
  glassElevated: '#1e293b',
  glassTeal: '#1e293b',
  glassIndigo: 'rgba(99, 102, 241, 0.16)',
  glassBorder: 'rgba(148, 163, 184, 0.22)',
  glassBorderTeal: 'rgba(139, 92, 246, 0.36)',
  glassBorderIndigo: 'rgba(99, 102, 241, 0.45)',
  specularTop: 'rgba(248, 250, 252, 0.06)',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
  accentIndigo: '#6366f1',
  accentViolet: '#8b5cf6',
  accentTeal: '#8b5cf6',
  accentTealDeep: '#6366f1',
  danger: '#f87171',
  dangerGlass: 'rgba(248, 113, 113, 0.12)',
  pillBg: 'rgba(148, 163, 184, 0.14)',
  shadowColor: '#020617',
};

export const lightPalette: VortexPalette = {
  isDark: false,
  bg: '#F8FAFC',
  orbIndigo: 'transparent',
  orbTeal: 'transparent',
  orbViolet: 'transparent',
  glass: '#FFFFFF',
  glassElevated: '#FFFFFF',
  glassTeal: '#F1F5F9',
  glassIndigo: '#EEF2FF',
  glassBorder: '#E2E8F0',
  glassBorderTeal: '#DDD6FE',
  glassBorderIndigo: '#C7D2FE',
  specularTop: 'rgba(255, 255, 255, 0.9)',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  accentIndigo: '#6366f1',
  accentViolet: '#8b5cf6',
  accentTeal: '#6366f1',
  accentTealDeep: '#4F46E5',
  danger: '#DC2626',
  dangerGlass: 'rgba(220, 38, 38, 0.08)',
  pillBg: '#EEF2F6',
  shadowColor: '#0F172A',
};

export function getVortexPalette(isDark: boolean): VortexPalette {
  return isDark ? darkPalette : lightPalette;
}

export function glassDialogStyle(palette: VortexPalette, maxWidth = 480) {
  return {
    width: '92%' as const,
    maxWidth,
    alignSelf: 'center' as const,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.glassBorder,
    backgroundColor: palette.glassElevated,
  };
}

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 5,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#6366f1',
    onPrimary: '#FFFFFF',
    primaryContainer: '#E0E7FF',
    secondary: '#8b5cf6',
    onSecondary: '#FFFFFF',
    secondaryContainer: '#EDE9FE',
    background: lightPalette.bg,
    surface: '#FFFFFF',
    surfaceVariant: '#F1F5F9',
    onSurface: lightPalette.textPrimary,
    onSurfaceVariant: lightPalette.textSecondary,
    outline: '#CBD5E1',
    error: '#DC2626',
  },
};

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 5,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#6366f1',
    onPrimary: '#f8fafc',
    primaryContainer: 'rgba(99, 102, 241, 0.22)',
    secondary: '#8b5cf6',
    onSecondary: '#f8fafc',
    secondaryContainer: 'rgba(139, 92, 246, 0.20)',
    background: darkPalette.bg,
    surface: '#1e293b',
    surfaceVariant: '#273549',
    onSurface: darkPalette.textPrimary,
    onSurfaceVariant: darkPalette.textSecondary,
    outline: 'rgba(148, 163, 184, 0.24)',
    error: '#f87171',
  },
};
