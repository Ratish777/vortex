import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export type ButtonVariant = 'filled' | 'tonal' | 'outline' | 'text' | 'icon';

export interface AppButtonProps {
  variant?: ButtonVariant;
  label?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  iconSize?: number;
  danger?: boolean;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export function AppButton({
  variant = 'filled',
  label,
  icon,
  iconSize = 20,
  danger = false,
  loading = false,
  disabled = false,
  compact = false,
  accessibilityLabel,
  testID,
  onPress,
  style,
}: AppButtonProps) {
  const { tokens, radius, space, reduceMotion } = useTokens();
  const [hovered, setHovered] = useState(false);

  const isDisabled = disabled || loading;

  let bg = 'transparent';
  let borderColor = 'transparent';
  let fg = tokens.text;

  if (variant === 'filled') {
    bg = danger ? tokens.danger : tokens.primary;
    fg = danger ? tokens.surface : tokens.onPrimary;
    if (tokens.isDark && danger) fg = tokens.background;
  } else if (variant === 'tonal') {
    bg = danger ? tokens.dangerContainer : tokens.primaryContainer;
    fg = danger ? tokens.danger : tokens.primary;
  } else if (variant === 'outline') {
    bg = hovered && !isDisabled ? tokens.surface2 : 'transparent';
    borderColor = danger ? tokens.danger : tokens.border;
    fg = danger ? tokens.danger : tokens.text;
  } else if (variant === 'text') {
    bg = hovered && !isDisabled ? tokens.surface2 : 'transparent';
    fg = danger ? tokens.danger : tokens.primary;
  } else if (variant === 'icon') {
    bg = hovered && !isDisabled ? tokens.surface2 : 'transparent';
    fg = danger ? tokens.danger : tokens.textMuted;
  }

  const isIconOnly = variant === 'icon';
  const webTransition =
    Platform.OS === 'web' && !reduceMotion
      ? ({ transitionDuration: '150ms', transitionProperty: 'background-color, opacity, transform' } as unknown as ViewStyle)
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label ?? (icon ? String(icon) : 'Button')}
      testID={testID}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.base,
        isIconOnly ? styles.iconSize : compact ? styles.compactPad : styles.regularPad,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderRadius: isIconOnly ? radius.pill : radius.md,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : hovered && variant === 'filled' ? 0.92 : 1,
          gap: space.sm,
        },
        webTransition,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={iconSize} color={fg} />
      ) : null}
      {!isIconOnly && label ? (
        <AppText variant="small" weight="600" color={fg} style={styles.label}>
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  regularPad: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  compactPad: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  iconSize: {
    width: 44,
    height: 44,
    paddingHorizontal: 0,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
