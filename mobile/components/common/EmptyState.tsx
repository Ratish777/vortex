import { StyleSheet } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';
import { GlassCard } from './GlassCard';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  return (
    <GlassCard borderRadius={22} padding={28} contentStyle={styles.container}>
      <Text variant="titleMedium" style={[styles.title, { color: palette.textPrimary }]}>
        {title}
      </Text>
      <Text variant="bodyMedium" style={[styles.desc, { color: palette.textSecondary }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Button
          mode="contained"
          onPress={onAction}
          style={styles.btn}
          buttonColor={palette.accentIndigo}
          textColor={palette.onPrimary}
        >
          {actionLabel}
        </Button>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: { fontWeight: '700', textAlign: 'center' },
  desc: { textAlign: 'center', maxWidth: 360, lineHeight: 20 },
  btn: { marginTop: 8, borderRadius: 999 },
});
