import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Menu } from 'react-native-paper';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export interface SelectProps<T extends string> {
  label: string;
  description?: string;
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (next: T) => void;
  disabled?: boolean;
  testID?: string;
}

export function Select<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
  disabled = false,
  testID,
}: SelectProps<T>) {
  const { tokens, radius, space } = useTokens();
  const { width } = useWindowDimensions();
  const useMenuOnWeb = Platform.OS === 'web' && width >= 600;
  const [open, setOpen] = useState(false);

  const selected = options.find((o) => o.value === value) ?? options[0];

  const trigger = (
    <Pressable
      onPress={() => !disabled && setOpen(true)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${selected?.label ?? value}`}
      testID={testID}
      style={({ pressed }) => [
        styles.trigger,
        {
          backgroundColor: tokens.surface2,
          borderColor: tokens.border,
          borderRadius: radius.md,
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <AppText variant="small" weight="500" numberOfLines={1} style={styles.triggerLabel}>
        {selected?.label ?? value}
      </AppText>
      <MaterialCommunityIcons name="chevron-down" size={18} color={tokens.textMuted} />
    </Pressable>
  );

  return (
    <View style={[styles.row, { gap: space.md, paddingVertical: space.sm }]}>
      <View style={styles.infoCol}>
        <AppText variant="body" weight="500">
          {label}
        </AppText>
        {description ? (
          <AppText variant="small" muted>
            {description}
          </AppText>
        ) : null}
      </View>

      {useMenuOnWeb ? (
        <Menu
          visible={open}
          onDismiss={() => setOpen(false)}
          anchor={trigger}
          contentStyle={{
            backgroundColor: tokens.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: tokens.border,
          }}
        >
          {options.map((opt) => (
            <Menu.Item
              key={opt.value}
              title={opt.label}
              leadingIcon={opt.value === value ? 'check' : undefined}
              onPress={() => {
                setOpen(false);
                onChange(opt.value);
              }}
            />
          ))}
        </Menu>
      ) : (
        <>
          {trigger}
          <BottomSheet visible={open} onDismiss={() => setOpen(false)} title={label}>
            <View style={{ gap: space.sm, paddingBottom: space.lg }}>
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    testID={testID ? `${testID}-opt-${opt.value}` : undefined}
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    onPress={() => {
                      setOpen(false);
                      onChange(opt.value);
                    }}
                    style={({ pressed }) => [
                      styles.sheetOption,
                      {
                        backgroundColor: active ? tokens.primaryContainer : tokens.surface2,
                        borderColor: active ? tokens.primary : tokens.border,
                        borderRadius: radius.md,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText
                        variant="body"
                        weight="600"
                        color={active ? tokens.primary : tokens.text}
                      >
                        {opt.label}
                      </AppText>
                      {opt.description ? (
                        <AppText variant="small" muted>
                          {opt.description}
                        </AppText>
                      ) : null}
                    </View>
                    {active ? (
                      <MaterialCommunityIcons name="check" size={20} color={tokens.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </BottomSheet>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoCol: {
    flex: 1,
    gap: 2,
  },
  trigger: {
    minHeight: 44,
    minWidth: 120,
    maxWidth: 220,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  triggerLabel: {
    flexShrink: 1,
  },
  sheetOption: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
