import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import { HelperText, Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { fetchSettings, updateSettings } from '../../../../lib/api';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

const VOICE_OPTIONS: Array<{
  value: string;
  title: string;
  desc: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}> = [
  {
    value: 'default',
    title: 'Balanced',
    desc: 'Clear, steady academic delivery ideal for everyday lectures and summaries.',
    icon: 'tune-variant',
  },
  {
    value: 'calm',
    title: 'Calm',
    desc: 'Relaxed pacing and softer cadence tailored for late-night revision sessions.',
    icon: 'weather-night',
  },
  {
    value: 'energetic',
    title: 'Energetic',
    desc: 'Upbeat, conversational tone that keeps longer audio overviews engaging.',
    icon: 'lightning-bolt-outline',
  },
];

export default function VoiceScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data } = useQuery({
    queryKey: ['settings', userId],
    queryFn: fetchSettings,
    enabled: userId !== 'anon',
  });

  const mut = useMutation({
    mutationFn: (voice: string) => updateSettings({ voice }),
    onSuccess: (updated) => qc.setQueryData(['settings', userId], updated),
  });

  const active = data?.voice ?? 'default';

  return (
    <SettingsShell
      title="Voice & Audio"
      subtitle="Choose the default narration style for Studio Audio Overviews and voice playback."
      icon="microphone-outline"
    >
      <SettingsGroup title="Narration Tone">
        <View style={styles.list}>
          {VOICE_OPTIONS.map((opt) => {
            const selected = active === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => mut.mutate(opt.value)}
                disabled={mut.isPending}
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
                    styles.iconBox,
                    {
                      backgroundColor: selected
                        ? 'rgba(99, 102, 241, 0.24)'
                        : palette.pillBg,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={opt.icon}
                    size={20}
                    color={selected ? palette.accentIndigo : palette.textSecondary}
                  />
                </View>

                <View style={styles.optionText}>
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

        {mut.isError ? (
          <HelperText type="error" visible>
            {(mut.error as Error).message}
          </HelperText>
        ) : null}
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
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
