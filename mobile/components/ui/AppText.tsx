import { Platform, Text, type TextProps, type TextStyle } from 'react-native';
import { TYPE_SCALE } from '../../theme/tokens';
import { useTokens } from '../../theme/useTokens';

export type AppTextColorTone =
  | 'default'
  | 'muted'
  | 'primary'
  | 'danger'
  | 'success'
  | 'accent'
  | 'warning'
  | (string & {});

export interface AppTextProps extends TextProps {
  variant?: keyof typeof TYPE_SCALE;
  muted?: boolean;
  color?: AppTextColorTone;
  weight?: '400' | '500' | '600' | '700';
}

export function AppText({
  variant = 'body',
  muted = false,
  color,
  weight,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { tokens, fonts, scaleType } = useTokens();
  const scaled = scaleType(variant);
  const resolvedFont =
    weight === '700'
      ? fonts.bold
      : weight === '600'
        ? fonts.semibold
        : weight === '500'
          ? fonts.medium
          : weight === '400'
            ? fonts.regular
            : scaled.fontFamily;

  const resolvedColor =
    color === 'muted'
      ? tokens.textMuted
      : color === 'primary'
        ? tokens.primary
        : color === 'danger'
          ? tokens.danger
          : color === 'success'
            ? tokens.success
            : color === 'accent'
              ? tokens.accent
              : color === 'warning'
                ? tokens.warning
                : color === 'default'
                  ? tokens.text
                  : color ?? (muted ? tokens.textMuted : tokens.text);

  // Static Inter TTFs already encode weight; passing fontWeight alongside them on Android
  // triggers synthetic bolding and width mismeasurement inside Fabric flex rows.
  const textStyle: TextStyle = {
    fontSize: scaled.fontSize,
    lineHeight: scaled.lineHeight,
    ...(Platform.OS === 'android' ? {} : { fontWeight: weight ?? scaled.fontWeight }),
    fontFamily: resolvedFont,
    color: resolvedColor,
  };

  return (
    <Text style={[textStyle, style]} {...rest}>
      {children}
    </Text>
  );
}
