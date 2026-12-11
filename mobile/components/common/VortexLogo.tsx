import { Image, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';

interface VortexLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

const ICON_ASSET = require('../../assets/icon.png');

export function VortexLogo({
  size = 38,
  showWordmark = true,
  subtitle,
}: VortexLogoProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const radius = Math.round(size * 0.27);

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.iconRing,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: palette.glassBorder,
            shadowColor: palette.accentIndigo,
          },
        ]}
      >
        <Image
          source={ICON_ASSET}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
          accessibilityLabel="Vortex logo"
        />
      </View>
      {showWordmark ? (
        <View>
          <Text
            variant={size >= 52 ? 'headlineSmall' : 'titleLarge'}
            style={[styles.wordmark, { color: palette.textPrimary }]}
          >
            Vortex
          </Text>
          {subtitle ? (
            <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconRing: {
    overflow: 'hidden',
    borderWidth: 1,
    shadowOpacity: 0.38,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  wordmark: {
    fontWeight: '700',
    letterSpacing: -0.4,
  },
});
