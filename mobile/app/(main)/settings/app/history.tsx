import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  Divider,
  HelperText,
  Portal,
  Switch,
  Text,
  useTheme,
} from 'react-native-paper';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import {
  deleteHistory,
  deleteMyData,
  exportMyData,
  fetchSettings,
  updateSettings,
} from '../../../../lib/api';
import { signOutUser } from '../../../../lib/auth';
import { cache } from '../../../../lib/cache';
import { getVortexPalette, glassDialogStyle } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

export default function HistoryDataScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');

  const [notice, setNotice] = useState('');
  const [exportSummary, setExportSummary] = useState('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings', userId],
    queryFn: fetchSettings,
    enabled: userId !== 'anon',
  });

  const localOnlyMut = useMutation({
    mutationFn: (local_only: boolean) => updateSettings({ local_only }),
    onSuccess: (updated) => {
      qc.setQueryData(['settings', userId], updated);
      qc.invalidateQueries({ queryKey: ['me', userId] });
      setNotice(
        updated.local_only
          ? 'Local-Only AI enabled. Cloud LLM and embedding calls are paused.'
          : 'Cloud + Hybrid AI restored.',
      );
    },
  });

  const exportMut = useMutation({
    mutationFn: exportMyData,
    onSuccess: (payload) => {
      const jsonStr = JSON.stringify(payload);
      const kb = (jsonStr.length / 1024).toFixed(1);
      setExportSummary(`Exported JSON archive (${kb} KB) ready in memory.`);
      setNotice('Data export completed.');
    },
  });

  const clearHistoryMut = useMutation({
    mutationFn: deleteHistory,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['messages'] });
      qc.invalidateQueries({ queryKey: ['archived-messages'] });
      setNotice(`Cleared ${res.deleted_messages} chat message(s).`);
    },
  });

  const deleteAllMut = useMutation({
    mutationFn: deleteMyData,
    onSuccess: async () => {
      setConfirmDeleteAll(false);
      await cache.deleteByPrefix(`${userId}:`);
      await signOutUser();
    },
  });

  const localOnly = settings?.local_only ?? false;

  return (
    <SettingsShell
      title="History & Data"
      subtitle="Control local-only privacy, export your study records, or delete chat history and account data."
      icon="history"
    >
      <SettingsGroup title="AI Privacy Controls" tint={localOnly ? 'violet' : 'neutral'}>
        <SettingsRowHeader
          icon={localOnly ? 'laptop' : 'cloud-outline'}
          title="Local-Only AI Mode"
          description="Restricts chat and embeddings to local Ollama models so prompts stay on your host."
          tone="violet"
          right={
            <Switch
              value={localOnly}
              onValueChange={(v) => localOnlyMut.mutate(v)}
              color={palette.accentViolet}
              disabled={localOnlyMut.isPending}
            />
          }
        />
        <View style={styles.rowBetween}>
          <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
            Active routing mode
          </Text>
          <StatusChip label={localOnly ? 'Local-Only' : 'Cloud + Hybrid'} />
        </View>
      </SettingsGroup>

      <SettingsGroup title="Export & Chat History">
        <SettingsRowHeader
          icon="database-export-outline"
          title="Export Study Archive"
          description="Generate a portable JSON snapshot of your Desks, notes, and chat history."
        />
        {exportSummary ? (
          <Text variant="labelMedium" style={{ color: palette.accentIndigo, fontWeight: '600' }}>
            {exportSummary}
          </Text>
        ) : null}
        <View style={styles.btnRow}>
          <Button
            mode="contained-tonal"
            icon="download-outline"
            loading={exportMut.isPending}
            disabled={exportMut.isPending}
            style={styles.pillBtn}
            onPress={() => exportMut.mutate()}
          >
            Export JSON
          </Button>
          <Button
            mode="outlined"
            icon="message-minus-outline"
            loading={clearHistoryMut.isPending}
            disabled={clearHistoryMut.isPending}
            style={styles.pillBtn}
            onPress={() => clearHistoryMut.mutate()}
          >
            Clear History
          </Button>
        </View>
      </SettingsGroup>

      {notice ? (
        <Text variant="labelMedium" style={{ color: palette.accentIndigo, paddingHorizontal: 4 }}>
          {notice}
        </Text>
      ) : null}

      {localOnlyMut.isError || exportMut.isError || clearHistoryMut.isError ? (
        <HelperText type="error" visible>
          {((localOnlyMut.error || exportMut.error || clearHistoryMut.error) as Error)?.message}
        </HelperText>
      ) : null}

      <SettingsGroup title="Danger Zone" tint="danger">
        <SettingsRowHeader
          icon="alert-octagon-outline"
          title="Delete All My Data"
          description="Permanently erases all Desks, uploaded sources, Studio items, messages, and local cache."
          tone="danger"
        />
        <Divider style={{ opacity: 0.18 }} />
        <Button
          mode="contained"
          buttonColor={palette.danger}
          textColor={palette.onPrimary}
          icon="delete-forever-outline"
          style={styles.pillBtn}
          onPress={() => setConfirmDeleteAll(true)}
        >
          Delete All Account Data
        </Button>
      </SettingsGroup>

      <Portal>
        <Dialog
          visible={confirmDeleteAll}
          onDismiss={() => setConfirmDeleteAll(false)}
          style={glassDialogStyle(palette, 440)}
        >
          <Dialog.Title>Delete all your data?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={{ color: palette.textSecondary, lineHeight: 20 }}>
              This permanently removes every Desk, PDF/link source, chat message, and Studio item
              tied to your account and signs you out. This action cannot be undone.
            </Text>
            {deleteAllMut.isError ? (
              <HelperText type="error" visible>
                {(deleteAllMut.error as Error).message}
              </HelperText>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmDeleteAll(false)}>Cancel</Button>
            <Button
              textColor={palette.danger}
              loading={deleteAllMut.isPending}
              disabled={deleteAllMut.isPending}
              onPress={() => deleteAllMut.mutate()}
            >
              Erase Forever
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pillBtn: {
    borderRadius: 999,
  },
});
