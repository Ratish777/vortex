import { type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTokens } from '../../theme/useTokens';

export type CardVariant = 'default' | 'surface2' | 'primary' | 'danger' | 'dashed';

export interface AppCardProps {
  children: ReactNode;
  variant?: CardVariant;
  padding?: number;
  radius?: number;
  fullHeight?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function AppCard({
  children,
  variant = 'default',
  padding,
  radius: radiusOverride,
  fullHeight = false,
  onPress,
  onLongPress,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
  contentStyle,
}: AppCardProps) {
  const { tokens, radius, space, isCompact, reduceMotion } = useTokens();
  const [hovered, setHovered] = useState(false);

  let bg = tokens.surface;
  let borderColor = tokens.border;
  let borderStyle: 'solid' | 'dashed' = 'solid';

  if (variant === 'surface2') {
    bg = tokens.surface2;
  } else if (variant === 'primary') {
    bg = tokens.primaryContainer;
    borderColor = tokens.primary;
  } else if (variant === 'danger') {
    bg = tokens.dangerContainer;
    borderColor = tokens.danger;
  } else if (variant === 'dashed') {
    bg = tokens.surface2;
    borderStyle = 'dashed';
  }

  const cardStyle: ViewStyle = {
    backgroundColor: bg,
    borderColor: hovered && onPress ? tokens.primary : borderColor,
    borderStyle,
    borderWidth: variant === 'dashed' ? 1.5 : 1,
    borderRadius: radiusOverride ?? radius.lg,
    shadowColor: tokens.shadow,
    shadowOpacity: tokens.isDark ? 0.14 : 0.05,
    shadowRadius: hovered && onPress ? 16 : 8,
    shadowOffset: { width: 0, height: hovered && onPress ? 6 : 2 },
    elevation: tokens.isDark ? 2 : 1,
  };

  const innerPad = padding ?? (isCompact ? space.md : space.lg);

  const box = (
    <View
      testID={!onPress && !onLongPress ? testID : undefined}
      accessibilityLabel={!onPress && !onLongPress ? accessibilityLabel : undefined}
      style={[styles.surface, cardStyle, fullHeight && styles.fill, style]}
    >
      <View style={[{ padding: innerPad }, fullHeight && styles.fill, contentStyle]}>{children}</View>
    </View>
  );

  if (!onPress && !onLongPress) {
    return box;
  }

  const hoverLift =
    Platform.OS === 'web' && hovered && !reduceMotion && !disabled
      ? { transform: [{ translateY: -2 }] }
      : undefined;
  const webTransition =
    Platform.OS === 'web' && !reduceMotion
      ? ({ transitionDuration: '150ms', transitionProperty: 'transform, border-color, box-shadow' } as unknown as ViewStyle)
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole={Platform.OS === 'web' ? undefined : 'button'}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        fullHeight && styles.fill,
        Platform.OS === 'web' && !disabled ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined,
        hoverLift,
        webTransition,
        pressed && { opacity: 0.92 },
      ]}
    >
      {box}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  surface: { overflow: 'hidden' },
});
