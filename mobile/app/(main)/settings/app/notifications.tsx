import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { Divider, HelperText, Switch, Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { fetchSettings, updateSettings } from '../../../../lib/api';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

export default function NotificationsScreen() {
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
    mutationFn: (notifications: boolean) => updateSettings({ notifications }),
    onSuccess: (updated) => qc.setQueryData(['settings', userId], updated),
  });

  const enabled = data?.notifications ?? true;

  return (
    <SettingsShell
      title="Notifications"
      subtitle="Control background source indexing alerts and Studio completion notifications."
      icon="bell-outline"
    >
      <SettingsGroup title="Preferences">
        <SettingsRowHeader
          icon={enabled ? 'bell-ring-outline' : 'bell-off-outline'}
          title="Study & Indexing Alerts"
          description="Show alerts when PDFs finish embedding or flashcards, quizzes, and audio overviews are ready."
          tone={enabled ? 'indigo' : 'violet'}
          right={
            <Switch
              value={enabled}
              onValueChange={(v) => mut.mutate(v)}
              color={palette.accentIndigo}
              disabled={mut.isPending}
            />
          }
        />

        <Divider style={{ opacity: 0.18 }} />

        <View style={styles.statusRow}>
          <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
            Current notification status
          </Text>
          <StatusChip label={enabled ? 'Enabled' : 'Muted'} />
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
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
