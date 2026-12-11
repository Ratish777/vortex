import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export interface SwitchRowProps {
  label: string;
  description?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({
  label,
  description,
  icon,
  value,
  onValueChange,
  disabled = false,
}: SwitchRowProps) {
  const { tokens, radius, space, isCompact } = useTokens();

  return (
    <Pressable
      onPress={() => !disabled && onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        {
          paddingVertical: isCompact ? space.sm : space.md,
          gap: space.md,
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconBox,
            { backgroundColor: tokens.surface2, borderRadius: radius.md },
          ]}
        >
          <MaterialCommunityIcons name={icon} size={20} color={tokens.primary} />
        </View>
      ) : null}

      <View style={styles.textWrap}>
        <AppText variant="body" weight="500">
          {label}
        </AppText>
        {description ? (
          <AppText variant="small" muted>
            {description}
          </AppText>
        ) : null}
      </View>

      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        color={tokens.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
});
