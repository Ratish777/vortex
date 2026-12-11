import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useTokens } from '../../theme/useTokens';

export interface ShimmerSkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function ShimmerLine({
  width = '100%',
  height = 16,
  borderRadius,
  style,
}: ShimmerSkeletonProps) {
  const { tokens, radius, reduceMotion } = useTokens();
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.75);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: borderRadius ?? radius.sm,
          backgroundColor: tokens.surface2,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function Skeleton({
  label,
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  const { tokens, radius, space } = useTokens();

  return (
    <View
      accessibilityLabel={label ?? 'Loading'}
      style={[
        styles.box,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          borderRadius: radius.lg,
          padding: space.lg,
          gap: space.md,
        },
      ]}
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <ShimmerLine
          key={idx}
          width={idx === 0 ? '45%' : idx === rows - 1 ? '72%' : '100%'}
          height={idx === 0 ? 18 : 14}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
  },
});
