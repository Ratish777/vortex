import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentRef, RefObject } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTokens } from '../../theme/useTokens';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const WEB_INPUT_RESET =
  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : undefined;

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search Desks...',
  inputRef,
  testID = 'dashboard-search-input',
  style,
}: SearchBarProps) {
  const { tokens, radius, space, fonts, scaleType } = useTokens();
  const bodyType = scaleType('body');

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: tokens.surface2,
          borderColor: tokens.border,
          borderRadius: radius.pill,
          paddingHorizontal: space.lg,
          gap: space.sm,
        },
        style,
      ]}
    >
      <MaterialCommunityIcons name="magnify" size={20} color={tokens.textMuted} />
      <TextInput
        ref={inputRef}
        placeholder={placeholder}
        placeholderTextColor={tokens.textMuted}
        value={value}
        onChangeText={onChangeText}
        testID={testID}
        accessibilityLabel={placeholder}
        style={[
          styles.input,
          {
            color: tokens.text,
            fontSize: bodyType.fontSize,
            fontFamily: fonts.regular,
          },
          WEB_INPUT_RESET,
        ]}
        returnKeyType="search"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          testID="dashboard-search-clear"
          hitSlop={8}
        >
          <MaterialCommunityIcons name="close-circle-outline" size={18} color={tokens.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 46,
    minWidth: 180,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    paddingVertical: 8,
  },
});
