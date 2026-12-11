import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { ErrorState } from '../../../../components/common/ErrorState';
import { Skeleton } from '../../../../components/common/Skeleton';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { fetchStorageUsage } from '../../../../lib/api';
import { cache } from '../../../../lib/cache';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function StorageScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const [cacheNotice, setCacheNotice] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['storage-usage', userId],
    queryFn: fetchStorageUsage,
    enabled: userId !== 'anon',
  });

  async function handleClearCache() {
    await cache.deleteByPrefix(`${userId}:`);
    setCacheNotice('Offline cache cleared for this account.');
  }

  const metrics: Array<{
    label: string;
    value: number;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
  }> = [
    { label: 'Desks', value: data?.desk_count ?? 0, icon: 'notebook-outline' },
    { label: 'Sources', value: data?.source_count ?? 0, icon: 'file-document-multiple-outline' },
    { label: 'Studio Items', value: data?.studio_count ?? 0, icon: 'creation' },
    { label: 'Messages', value: data?.message_count ?? 0, icon: 'message-text-outline' },
  ];

  return (
    <SettingsShell
      title="Storage & Cache"
      subtitle="Monitor uploaded study files and clear locally cached data without deleting your cloud Desks."
      icon="database-outline"
    >
      {isLoading ? (
        <Skeleton label="Calculating storage usage..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <>
          <SettingsGroup title="Cloud Workspace" tint="indigo">
            <SettingsRowHeader
              icon="cloud-check-outline"
              title={formatBytes(data?.bytes_used ?? 0)}
              description="Total uploaded source storage used across your account."
            />

            <View style={styles.grid}>
              {metrics.map((m) => (
                <View
                  key={m.label}
                  style={[
                    styles.metricTile,
                    { backgroundColor: palette.bg, borderColor: palette.glassBorder },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={m.icon}
                    size={18}
                    color={palette.accentViolet}
                  />
                  <Text variant="titleLarge" style={{ color: palette.textPrimary, fontWeight: '800' }}>
                    {m.value}
                  </Text>
                  <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                    {m.label}
                  </Text>
                </View>
              ))}
            </View>
          </SettingsGroup>

          <SettingsGroup title="On-Device Offline Cache">
            <SettingsRowHeader
              icon="broom"
              title="Local Cache"
              description="Clears offline cached Desks, outlines, Studio items, and chat history on this device."
              tone="violet"
            />
            {cacheNotice ? (
              <Text variant="labelMedium" style={{ color: palette.accentIndigo, fontWeight: '600' }}>
                {cacheNotice}
              </Text>
            ) : null}
            <Button
              mode="contained-tonal"
              icon="delete-sweep-outline"
              style={styles.pillBtn}
              onPress={handleClearCache}
            >
              Clear Local Cache
            </Button>
          </SettingsGroup>
        </>
      )}
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricTile: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  pillBtn: {
    borderRadius: 999,
  },
});
