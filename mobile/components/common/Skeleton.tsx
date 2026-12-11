import { StyleSheet } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';
import { GlassCard } from './GlassCard';

export function Skeleton({ label = 'Loading...' }: { label?: string }) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  return (
    <GlassCard borderRadius={20} padding={24} style={styles.wrap} contentStyle={styles.box}>
      <ActivityIndicator size="small" color={palette.accentTeal} />
      <Text variant="bodyMedium" style={{ color: palette.textSecondary }}>
        {label}
      </Text>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 8 },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
});
