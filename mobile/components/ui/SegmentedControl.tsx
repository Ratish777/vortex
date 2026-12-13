import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  testID?: string;
  style?: ViewStyle;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
  style,
}: SegmentedControlProps<T>) {
  const { tokens, radius, reduceMotion } = useTokens();
  const webTransition =
    Platform.OS === 'web' && !reduceMotion
      ? ({ transitionDuration: '150ms', transitionProperty: 'background-color, opacity' } as unknown as ViewStyle)
      : undefined;

  return (
    <View
      testID={testID}
      style={[
        styles.shell,
        {
          backgroundColor: tokens.surface2,
          borderColor: tokens.border,
          borderRadius: radius.pill,
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            accessibilityLabel={opt.label}
            testID={testID ? `${testID}-${opt.value}` : undefined}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.item,
              {
                borderRadius: radius.pill,
                backgroundColor: active ? tokens.primary : 'transparent',
                opacity: pressed ? 0.85 : 1,
              },
              webTransition,
            ]}
          >
            {opt.icon ? (
              <MaterialCommunityIcons
                name={opt.icon}
                size={16}
                color={active ? tokens.onPrimary : tokens.textMuted}
              />
            ) : null}
            <AppText
              variant="caption"
              weight="600"
              color={active ? tokens.onPrimary : tokens.textMuted}
              numberOfLines={1}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  item: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
