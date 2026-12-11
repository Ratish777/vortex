import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';
import type { ViewMode } from '../../stores/useAppStore';

interface ViewToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function ViewToggle({ value, onChange }: ViewToggleProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  const options: Array<{
    key: ViewMode;
    label: string;
    icon: 'view-grid-outline' | 'format-list-bulleted';
  }> = [
    { key: 'tile', label: 'Grid view', icon: 'view-grid-outline' },
    { key: 'list', label: 'List view', icon: 'format-list-bulleted' },
  ];

  return (
    <View
      style={[
        styles.shell,
        { backgroundColor: palette.glass, borderColor: palette.glassBorder },
      ]}
    >
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <Pressable
            key={opt.key}
            accessibilityLabel={opt.label}
            onPress={() => onChange(opt.key)}
            style={({ pressed }) => [
              styles.btn,
              active && { backgroundColor: palette.pillBg },
              pressed && { opacity: 0.75 },
            ]}
          >
            <MaterialCommunityIcons
              name={opt.icon}
              size={18}
              color={active ? palette.accentTeal : palette.textSecondary}
            />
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
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  btn: {
    width: 34,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
