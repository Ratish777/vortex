import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../../components/common/StatusChip';
import { SettingsGroup, SettingsShell } from '../../../../components/settings/SettingsShell';
import { updateSettings } from '../../../../lib/api';
import { cache } from '../../../../lib/cache';
import { THEME_CACHE_KEY } from '../../../../lib/recentAccounts';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore, type ThemeMode } from '../../../../stores/useAppStore';
import { DARK_TOKENS, LIGHT_TOKENS } from '../../../../theme/tokens';

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  title: string;
  desc: string;
  swatchBg: string;
  swatchAccent: string;
  icon: 'cellphone-cog' | 'white-balance-sunny' | 'weather-night';
}> = [
  {
    mode: 'system',
    title: 'System Default',
    desc: 'Automatically switches between Light and Dark themes to match your device.',
    swatchBg: DARK_TOKENS.surface2,
    swatchAccent: DARK_TOKENS.accent,
    icon: 'cellphone-cog',
  },
  {
    mode: 'light',
    title: 'Light',
    desc: 'Bright clean surfaces with crisp borders and Vortex indigo accents.',
    swatchBg: LIGHT_TOKENS.background,
    swatchAccent: LIGHT_TOKENS.primary,
    icon: 'white-balance-sunny',
  },
  {
    mode: 'dark',
    title: 'Dark',
    desc: 'Deep midnight slate surfaces with soft borders and indigo accents.',
    swatchBg: DARK_TOKENS.background,
    swatchAccent: DARK_TOKENS.primary,
    icon: 'weather-night',
  },
];

export default function AppearanceScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);

  async function handleChange(mode: ThemeMode) {
    setThemeMode(mode);
    cache.set(THEME_CACHE_KEY, mode).catch(() => {});
    try {
      await updateSettings({ appearance: mode });
    } catch {
      // Theme persists locally via cache even when backend is offline.
    }
  }

  return (
    <SettingsShell
      title="Appearance"
      subtitle="Choose light, dark, or match your system. Your selection saves locally and syncs to your account."
      icon="theme-light-dark"
    >
      <SettingsGroup title="Theme Mode">
        <View style={styles.list}>
          {THEME_OPTIONS.map((opt) => {
            const selected = themeMode === opt.mode;
            return (
              <Pressable
                key={opt.mode}
                onPress={() => handleChange(opt.mode)}
                style={({ pressed }) => [
                  styles.optionCard,
                  {
                    backgroundColor: selected ? palette.glassIndigo : palette.bg,
                    borderColor: selected ? palette.accentIndigo : palette.glassBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: opt.swatchBg, borderColor: opt.swatchAccent },
                  ]}
                >
                  <MaterialCommunityIcons name={opt.icon} size={22} color={opt.swatchAccent} />
                </View>
                <View style={styles.info}>
                  <View style={styles.titleRow}>
                    <Text
                      variant="titleSmall"
                      style={{ color: palette.textPrimary, fontWeight: '700' }}
                    >
                      {opt.title}
                    </Text>
                    {selected ? <StatusChip label="Active" /> : null}
                  </View>
                  <Text variant="bodySmall" style={{ color: palette.textSecondary, lineHeight: 18 }}>
                    {opt.desc}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </SettingsGroup>
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  swatch: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
