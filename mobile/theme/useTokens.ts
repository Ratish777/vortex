import { useColorScheme } from 'react-native';
import { useAppStore } from '../stores/useAppStore';
import {
  FONT_FAMILY,
  FONT_SIZE_MULTIPLIER,
  getColorTokens,
  MOTION,
  RADIUS,
  SPACE,
  TYPE_SCALE,
} from './tokens';

/** Returns active color tokens, scaled typography helpers, density, and motion settings. */
export function useTokens() {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const accentPreset = useAppStore((s) => s.accentPreset);
  const fontSize = useAppStore((s) => s.fontSize);
  const density = useAppStore((s) => s.density);
  const chatWidth = useAppStore((s) => s.chatWidth);
  const reduceMotion = useAppStore((s) => s.reduceMotion);

  const isDark = (themeMode === 'system' ? systemScheme : themeMode) === 'dark';
  const tokens = getColorTokens(isDark, accentPreset);
  const fontScale = FONT_SIZE_MULTIPLIER[fontSize];
  const isCompact = density === 'compact';

  const scaleType = (variant: keyof typeof TYPE_SCALE) => {
    const base = TYPE_SCALE[variant];
    const weight = base.fontWeight;
    const fontFamily =
      weight === '600'
        ? FONT_FAMILY.semibold
        : weight === '500'
          ? FONT_FAMILY.medium
          : FONT_FAMILY.regular;
    return {
      fontSize: Math.round(base.fontSize * fontScale),
      lineHeight: Math.round(base.lineHeight * fontScale),
      fontWeight: weight,
      fontFamily,
    };
  };

  const motionMs = (ms: number) => (reduceMotion ? 0 : ms);

  return {
    tokens,
    isDark,
    accentPreset,
    fontSize,
    fontScale,
    density,
    isCompact,
    chatWidth,
    reduceMotion,
    radius: RADIUS,
    space: SPACE,
    motion: MOTION,
    fonts: FONT_FAMILY,
    scaleType,
    motionMs,
  };
}
