import { type ReactNode, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';

export type GlassTint = 'neutral' | 'teal' | 'indigo' | 'danger' | 'dashed';

interface GlassCardProps {
  children: ReactNode;
  tint?: GlassTint;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  borderRadius?: number;
  padding?: number;
  fullHeight?: boolean;
  accessibilityLabel?: string;
}

export function GlassCard({
  children,
  tint = 'neutral',
  elevated = false,
  style,
  contentStyle,
  onPress,
  onLongPress,
  disabled = false,
  borderRadius = 16,
  padding = 16,
  fullHeight = false,
  accessibilityLabel,
}: GlassCardProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const scale = useRef(new Animated.Value(1)).current;

  let backgroundColor = elevated ? palette.glassElevated : palette.glass;
  let borderColor = palette.glassBorder;
  let borderStyle: 'solid' | 'dashed' = 'solid';

  if (tint === 'teal') {
    backgroundColor = palette.glassTeal;
    borderColor = palette.glassBorder;
  } else if (tint === 'indigo') {
    backgroundColor = palette.glassIndigo;
    borderColor = palette.glassBorder;
  } else if (tint === 'danger') {
    backgroundColor = palette.dangerGlass;
    borderColor = palette.danger;
  } else if (tint === 'dashed') {
    backgroundColor = palette.isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFD';
    borderColor = palette.glassBorder;
    borderStyle = 'dashed';
  }

  const cardSurfaceStyle: ViewStyle = {
    backgroundColor,
    borderColor,
    borderStyle,
    borderWidth: tint === 'dashed' ? 1.5 : 1,
    borderRadius,
    shadowColor: palette.shadowColor,
    shadowOpacity: palette.isDark ? 0.18 : 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: palette.isDark ? 3 : 2,
  };

  const inner = (
    <View style={[styles.surface, cardSurfaceStyle, fullHeight && styles.fill, style]}>
      <View style={[{ padding }, fullHeight && styles.fill, contentStyle]}>{children}</View>
    </View>
  );

  if (!onPress && !onLongPress) {
    return inner;
  }

  const animateTo = (value: number) => {
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: Platform.OS !== 'web',
      friction: 7,
      tension: 140,
    }).start();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, fullHeight && styles.fill]}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => animateTo(0.985)}
        onPressOut={() => animateTo(1)}
        style={({ pressed }) => [fullHeight && styles.fill, pressed ? { opacity: 0.94 } : undefined]}
      >
        {inner}
      </Pressable>
    </Animated.View>
  );
}

export function AmbientBackdrop({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  return <View style={[styles.backdrop, { backgroundColor: palette.bg }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  surface: {
    overflow: 'hidden',
    position: 'relative',
  },
});
