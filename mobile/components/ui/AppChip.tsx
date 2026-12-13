import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export type ChipTone = 'neutral' | 'primary' | 'accent' | 'danger' | 'success' | 'warning';

export interface AppChipProps {
  label: string;
  selected?: boolean;
  tone?: ChipTone;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress?: () => void;
  onClose?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: ViewStyle;
}

export function AppChip({
  label,
  selected = false,
  tone = 'neutral',
  icon,
  onPress,
  onClose,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: AppChipProps) {
  const { tokens, radius, reduceMotion } = useTokens();

  let bg = tokens.surface2;
  let borderColor = tokens.border;
  let fg = tokens.textMuted;

  if (selected || tone === 'primary') {
    bg = tokens.primaryContainer;
    borderColor = tokens.primary;
    fg = tokens.onPrimaryContainer;
  } else if (tone === 'accent') {
    bg = tokens.surface2;
    borderColor = tokens.accent;
    fg = tokens.accentText;
  } else if (tone === 'danger') {
    bg = tokens.dangerContainer;
    borderColor = tokens.danger;
    fg = tokens.dangerText;
  } else if (tone === 'success') {
    bg = tokens.successContainer;
    borderColor = tokens.success;
    fg = tokens.successText;
  } else if (tone === 'warning') {
    bg = tokens.warningContainer;
    borderColor = tokens.warning;
    fg = tokens.warningText;
  }

  const content = (
    <View
      testID={!onPress ? testID : undefined}
      accessibilityLabel={!onPress ? (accessibilityLabel ?? label) : undefined}
      style={[
        styles.chip,
        {
          backgroundColor: bg,
          borderColor,
          borderRadius: radius.pill,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={16} color={fg} /> : null}
      <AppText variant="caption" weight="600" color={fg} numberOfLines={1}>
        {label}
      </AppText>
      {onClose ? (
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
        >
          <MaterialCommunityIcons name="close" size={14} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );

  if (!onPress) {
    return content;
  }

  const webTransition =
    Platform.OS === 'web' && !reduceMotion
      ? ({ transitionDuration: '150ms', transitionProperty: 'opacity, background-color' } as unknown as ViewStyle)
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.touchWrap, pressed && { opacity: 0.8 }, webTransition]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touchWrap: {
    minHeight: 36,
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
