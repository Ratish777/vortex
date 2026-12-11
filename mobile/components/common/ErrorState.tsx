import { StyleSheet } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';
import { GlassCard } from './GlassCard';

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  return (
    <GlassCard tint="danger" borderRadius={22} padding={24} contentStyle={styles.container}>
      <Text variant="titleMedium" style={{ color: palette.danger, fontWeight: '700' }}>
        Something went wrong
      </Text>
      <Text variant="bodyMedium" style={[styles.msg, { color: palette.textPrimary }]}>
        {message}
      </Text>
      {onRetry ? (
        <Button
          mode="outlined"
          onPress={onRetry}
          textColor={palette.danger}
          style={{ borderColor: palette.danger, borderRadius: 999 }}
        >
          Retry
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
  msg: { opacity: 0.88, textAlign: 'center', maxWidth: 380 },
});
