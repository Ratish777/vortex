import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { ErrorState } from '../../../../components/common/ErrorState';
import { Skeleton } from '../../../../components/common/Skeleton';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import {
  fetchToolsCatalog,
  testProviderHealth,
  updateSettings,
  type ProviderHealth,
} from '../../../../lib/api';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

const STAGE_META: Record<string, { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = {
  llm: { label: 'Chat & Studio LLM', icon: 'robot-outline' },
  embeddings: { label: 'Vector Embeddings', icon: 'vector-polyline' },
  vision: { label: 'Image & OCR Vision', icon: 'eye-outline' },
  stt: { label: 'Speech-to-Text', icon: 'microphone-outline' },
  tts: { label: 'Audio Overview TTS', icon: 'volume-high' },
};

export default function ToolsModelsScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const [healthByStage, setHealthByStage] = useState<Record<string, ProviderHealth>>({});

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['tools-catalog', userId],
    queryFn: fetchToolsCatalog,
    enabled: userId !== 'anon',
  });

  const selectMut = useMutation({
    mutationFn: ({ stage, id }: { stage: string; id: string }) => {
      const nextTools = { ...(data?.selected ?? {}), [stage]: id };
      return updateSettings({ tools: nextTools });
    },
    onSuccess: (updated) => {
      qc.setQueryData(['settings', userId], updated);
      qc.invalidateQueries({ queryKey: ['tools-catalog', userId] });
    },
  });

  const testMut = useMutation({
    mutationFn: ({ provider }: { stage: string; provider: string }) => testProviderHealth(provider),
    onSuccess: (res, vars) => {
      setHealthByStage((prev) => ({ ...prev, [vars.stage]: res }));
    },
  });

  const stages = data?.stages ?? {};
  const selected = data?.selected ?? {};

  return (
    <SettingsShell
      title="Tools & AI Models"
      subtitle="Select cloud or local Ollama providers per pipeline stage and run live health checks."
      icon="tune-variant"
    >
      {isLoading ? (
        <Skeleton label="Loading model catalog..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <View style={styles.list}>
          {Object.entries(stages).map(([stageKey, options]) => {
            const activeId = selected[stageKey] || options[0]?.id || '';
            const meta = STAGE_META[stageKey] ?? {
              label: stageKey.toUpperCase(),
              icon: 'cog-outline',
            };
            const health = healthByStage[stageKey];

            return (
              <SettingsGroup key={stageKey} title={meta.label}>
                <SettingsRowHeader
                  icon={meta.icon}
                  title={meta.label}
                  description={`Active provider: ${activeId || 'Default'}`}
                  right={
                    activeId ? (
                      <Button
                        mode="contained-tonal"
                        compact
                        style={styles.pillBtn}
                        loading={testMut.isPending && testMut.variables?.stage === stageKey}
                        onPress={() => testMut.mutate({ stage: stageKey, provider: activeId })}
                      >
                        Test
                      </Button>
                    ) : null
                  }
                />

                <View style={styles.optionsCol}>
                  {options.map((opt) => {
                    const isSelected = activeId === opt.id;
                    const isOffline = opt.mode === 'offline';
                    return (
                      <Pressable
                        key={opt.id}
                        disabled={selectMut.isPending}
                        onPress={() => selectMut.mutate({ stage: stageKey, id: opt.id })}
                        style={({ pressed }) => [
                          styles.providerCard,
                          {
                            backgroundColor: isSelected ? palette.glassIndigo : palette.bg,
                            borderColor: isSelected ? palette.accentIndigo : palette.glassBorder,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <View style={styles.providerInfo}>
                          <Text
                            variant="titleSmall"
                            style={{ color: palette.textPrimary, fontWeight: '700' }}
                          >
                            {opt.label}
                          </Text>
                          <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                            {opt.id}
                          </Text>
                        </View>
                        <View style={styles.providerRight}>
                          <StatusChip label={isOffline ? 'Offline' : 'Cloud'} />
                          <MaterialCommunityIcons
                            name={isSelected ? 'check-circle' : 'circle-outline'}
                            size={20}
                            color={isSelected ? palette.accentIndigo : palette.textSecondary}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                {health ? (
                  <View
                    style={[
                      styles.healthBanner,
                      {
                        backgroundColor: health.healthy ? palette.glassIndigo : palette.dangerGlass,
                        borderColor: health.healthy
                          ? palette.glassBorderIndigo
                          : 'rgba(248, 113, 113, 0.35)',
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={health.healthy ? 'check-decagram-outline' : 'alert-circle-outline'}
                      size={18}
                      color={health.healthy ? palette.accentIndigo : palette.danger}
                    />
                    <Text
                      variant="bodySmall"
                      style={{
                        flex: 1,
                        color: health.healthy ? palette.textPrimary : palette.danger,
                      }}
                    >
                      {health.healthy ? 'Healthy: ' : 'Issue: '}
                      {health.detail || (health.healthy ? 'Ready' : 'Unavailable')}
                    </Text>
                  </View>
                ) : null}
              </SettingsGroup>
            );
          })}

          {selectMut.isError || testMut.isError ? (
            <HelperText type="error" visible>
              {((selectMut.error || testMut.error) as Error)?.message}
            </HelperText>
          ) : null}
        </View>
      )}
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 16,
  },
  optionsCol: {
    gap: 8,
  },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  providerInfo: {
    flex: 1,
    gap: 2,
  },
  providerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  healthBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pillBtn: {
    borderRadius: 999,
  },
});
