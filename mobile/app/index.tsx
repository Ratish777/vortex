import { StyleSheet } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { AmbientBackdrop, GlassCard } from '../components/common/GlassCard';
import { VortexLogo } from '../components/common/VortexLogo';
import { getVortexPalette } from '../lib/theme';

export default function SplashScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  return (
    <AmbientBackdrop style={styles.container}>
      <GlassCard elevated borderRadius={32} padding={32} contentStyle={styles.card}>
        <VortexLogo size={76} showWordmark={false} />
        <Text variant="headlineMedium" style={[styles.title, { color: palette.textPrimary }]}>
          Vortex
        </Text>
        <Text variant="bodySmall" style={[styles.tagline, { color: palette.textSecondary }]}>
          AI Study Workspace
        </Text>
        <ActivityIndicator size="large" color={palette.accentTeal} style={styles.spinner} />
        <Text variant="bodyMedium" style={{ color: palette.textSecondary }}>
          Restoring your study session...
        </Text>
      </GlassCard>
    </AmbientBackdrop>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    alignItems: 'center',
    gap: 10,
    minWidth: 270,
  },
  title: {
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  tagline: {
    letterSpacing: 0.4,
  },
  spinner: {
    marginTop: 10,
  },
});
