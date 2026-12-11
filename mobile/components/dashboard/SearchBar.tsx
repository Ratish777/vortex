import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  style?: StyleProp<ViewStyle>;
}

const WEB_INPUT_RESET =
  Platform.OS === 'web'
    ? ({ outlineStyle: 'none' } as unknown as TextStyle)
    : undefined;

export function SearchBar({ value, onChangeText, style }: SearchBarProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: palette.glass,
          borderColor: palette.glassBorder,
        },
        style,
      ]}
    >
      <MaterialCommunityIcons name="magnify" size={18} color={palette.textSecondary} />
      <TextInput
        placeholder="Search Desks"
        placeholderTextColor={palette.textSecondary}
        value={value}
        onChangeText={onChangeText}
        style={[styles.input, { color: palette.textPrimary }, WEB_INPUT_RESET]}
        returnKeyType="search"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityLabel="Clear search"
          hitSlop={8}
        >
          <MaterialCommunityIcons name="close-circle" size={16} color={palette.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 40,
    minWidth: 180,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
    height: '100%',
  },
});
