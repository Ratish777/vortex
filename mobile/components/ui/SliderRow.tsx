import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export interface SliderRowProps {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue?: (val: number) => string;
  onChange: (next: number) => void;
  disabled?: boolean;
}

export function SliderRow({
  label,
  description,
  value,
  min,
  max,
  step = 0.1,
  formatValue,
  onChange,
  disabled = false,
}: SliderRowProps) {
  const { tokens, radius, space } = useTokens();
  const clamped = Math.min(max, Math.max(min, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  const steps: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= Math.min(count, 12); i += 1) {
    const raw = min + (i * (max - min)) / Math.max(Math.min(count, 12), 1);
    steps.push(Number(raw.toFixed(2)));
  }

  function nudge(dir: -1 | 1) {
    if (disabled) return;
    const next = Number((clamped + dir * step).toFixed(2));
    onChange(Math.min(max, Math.max(min, next)));
  }

  return (
    <View style={[styles.wrap, { gap: space.sm, opacity: disabled ? 0.55 : 1 }]}>
      <View style={styles.topRow}>
        <View style={styles.labelCol}>
          <AppText variant="body" weight="500">
            {label}
          </AppText>
          {description ? (
            <AppText variant="small" muted>
              {description}
            </AppText>
          ) : null}
        </View>
        <AppText variant="small" weight="600" color={tokens.primary}>
          {formatValue ? formatValue(clamped) : String(clamped)}
        </AppText>
      </View>

      <View style={[styles.controlsRow, { gap: space.sm }]}>
        <Pressable
          onPress={() => nudge(-1)}
          disabled={disabled || clamped <= min}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: tokens.surface2,
              borderColor: tokens.border,
              borderRadius: radius.pill,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="minus" size={18} color={tokens.text} />
        </Pressable>

        <View
          style={[
            styles.track,
            { backgroundColor: tokens.surface2, borderColor: tokens.border, borderRadius: radius.pill },
          ]}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${Math.round(ratio * 100)}%`,
                backgroundColor: tokens.primary,
                borderRadius: radius.pill,
              },
            ]}
          />
          <View style={styles.dotsOverlay}>
            {steps.map((s) => (
              <Pressable
                key={s}
                onPress={() => !disabled && onChange(s)}
                accessibilityRole="button"
                accessibilityLabel={`${label} ${formatValue ? formatValue(s) : s}`}
                style={styles.dotTouch}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: s <= clamped ? tokens.onPrimary : tokens.textMuted,
                      opacity: Math.abs(s - clamped) < step / 2 ? 1 : 0.45,
                    },
                  ]}
                />
              </Pressable>
            ))}
          </View>
        </View>

        <Pressable
          onPress={() => nudge(1)}
          disabled={disabled || clamped >= max}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: tokens.surface2,
              borderColor: tokens.border,
              borderRadius: radius.pill,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="plus" size={18} color={tokens.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  labelCol: { flex: 1, gap: 2 },
  controlsRow: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    flex: 1,
    height: 12,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  dotsOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  dotTouch: {
    minWidth: 16,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
