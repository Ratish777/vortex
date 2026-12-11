import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';

export function StatusChip({ label, compact = true }: { label: string; compact?: boolean }) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const lower = label.toLowerCase();

  let bg = palette.pillBg;
  let border = palette.glassBorder;
  let fg = palette.textPrimary;

  if (['ready', 'searchable', 'outlined', 'completed', 'active'].some((k) => lower.includes(k))) {
    bg = palette.glassTeal;
    border = palette.glassBorderTeal;
    fg = palette.accentTeal;
  } else if (['failed', 'error', 'stale'].some((k) => lower.includes(k))) {
    bg = palette.dangerGlass;
    border = palette.danger;
    fg = palette.danger;
  } else if (
    ['processing', 'queued', 'running', 'validat', 'pars', 'chunk', 'embed', 'index'].some((k) =>
      lower.includes(k),
    )
  ) {
    bg = palette.glassIndigo;
    border = palette.glassBorderIndigo;
    fg = palette.isDark ? '#C4B5FD' : palette.accentIndigo;
  }

  return (
    <View
      style={[
        styles.pill,
        compact ? styles.compact : styles.regular,
        { backgroundColor: bg, borderColor: border },
      ]}
    >
      <Text variant="labelSmall" style={[styles.text, { color: fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  regular: {
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  text: {
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
