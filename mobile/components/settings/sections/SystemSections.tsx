import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import Constants from 'expo-constants';
import { useDesks, useDeleteDesk } from '../../../hooks/useDesks';
import { useArchivedChats, useMessages } from '../../../hooks/useChat';
import { useSettingsSync } from '../../../hooks/useSettingsSync';
import {
  deleteHistory,
  deleteMessage,
  deleteMyData,
  exportMyData,
  fetchStorageUsage,
  fetchToolsCatalog,
  restoreAllMessages,
  restoreMessage,
  testProviderHealth,
  type ChatMessage,
  type ProviderHealth,
} from '../../../lib/api';
import { signOutUser } from '../../../lib/auth';
import { cache } from '../../../lib/cache';
import { useAppStore } from '../../../stores/useAppStore';
import { useTokens } from '../../../theme/useTokens';
import { AppButton } from '../../ui/AppButton';
import { AppCard } from '../../ui/AppCard';
import { AppChip } from '../../ui/AppChip';
import { AppDialog, ConfirmDialog } from '../../ui/AppDialog';
import { AppText } from '../../ui/AppText';
import { EmptyState } from '../../ui/EmptyState';
import { Select } from '../../ui/Select';
import { Skeleton } from '../../ui/Skeleton';
import { SwitchRow } from '../../ui/SwitchRow';
import { useToast } from '../../ui/Toast';

const STAGE_LABELS: Record<string, string> = {
  llm: 'Chat Model',
  light_model: 'Light Model (Rerank / Title)',
  embedder: 'Embeddings',
  reranker: 'Reranker',
  ocr: 'OCR & Vision',
  tts: 'Text-to-Speech',
  stt: 'Speech-to-Text',
  vector_store: 'Vector Store',
  parser: 'Document Parser',
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ToolsModelsSection() {
  const { showToast } = useToast();
  const { settings, updateField } = useSettingsSync();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: catalog, isLoading } = useQuery({
    queryKey: ['tools-catalog', userId],
    queryFn: fetchToolsCatalog,
    enabled: userId !== 'anon',
  });

  const [testingId, setTestingId] = useState('');
  const [healthMap, setHealthMap] = useState<Record<string, ProviderHealth>>({});

  async function runHealthTest(providerId: string) {
    setTestingId(providerId);
    try {
      const res = await testProviderHealth(providerId);
      setHealthMap((prev) => ({ ...prev, [providerId]: res }));
      showToast(res.healthy ? `${res.label}: Healthy` : `${res.label}: Unreachable`);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setTestingId('');
    }
  }

  const order = settings.failover_order ?? catalog?.failover_order ?? ['gemini', 'openrouter', 'ollama'];

  function moveFailover(index: number, delta: -1 | 1) {
    const next = [...order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    updateField({ failover_order: next });
  }

  if (isLoading && userId !== 'anon') {
    return <Skeleton label="Loading model catalog..." />;
  }

  const stages = catalog?.stages ?? {};
  const activeModels = catalog?.active_models ?? {};

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <SwitchRow
            label="Local-only AI mode"
            description="Restricts all LLM calls to local Ollama and blocks cloud providers"
            value={settings.local_only}
            onValueChange={(v) => updateField({ local_only: v })}
          />
          <AppText variant="caption" color="muted">
            Desk embeddings are locked after ingestion; use the Cloud/Local toggle inside a Desk's Sources panel to re-embed.
          </AppText>
        </View>
      </AppCard>

      {Object.keys(activeModels).length > 0 ? (
        <AppCard>
          <View style={styles.group}>
            <AppText variant="small" weight="600">Active Models (Read-only)</AppText>
            {Object.entries(activeModels).map(([k, v]) => (
              <View key={k} style={styles.rowBetween}>
                <AppText variant="caption" color="muted">{k}</AppText>
                <AppChip label={v} tone="neutral" />
              </View>
            ))}
          </View>
        </AppCard>
      ) : null}

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Provider Failover Order</AppText>
          {order.map((prov, idx) => (
            <View key={prov} style={styles.rowBetween}>
              <AppText variant="small">
                {idx + 1}. {prov.toUpperCase()}
              </AppText>
              <View style={styles.rowBtns}>
                <AppButton
                  variant="icon"
                  icon="arrow-up"
                  accessibilityLabel={`Move ${prov} up`}
                  disabled={idx === 0}
                  onPress={() => moveFailover(idx, -1)}
                />
                <AppButton
                  variant="icon"
                  icon="arrow-down"
                  accessibilityLabel={`Move ${prov} down`}
                  disabled={idx === order.length - 1}
                  onPress={() => moveFailover(idx, 1)}
                />
              </View>
            </View>
          ))}
        </View>
      </AppCard>

      <AppText variant="caption" weight="600" color="muted">
        PIPELINE STAGES
      </AppText>
      {Object.entries(stages).map(([stageKey, options]) => {
        const selectedId = settings.tools?.[stageKey] || options[0]?.id || '';
        const activeOpt = options.find((o) => o.id === selectedId) ?? options[0];
        const health = healthMap[selectedId];
        return (
          <AppCard key={stageKey}>
            <View style={styles.group}>
              <View style={styles.rowBetween}>
                <AppText variant="small" weight="600">
                  {STAGE_LABELS[stageKey] ?? stageKey}
                </AppText>
                {activeOpt ? (
                  <AppChip
                    label={activeOpt.mode === 'online' ? 'Online' : 'Offline'}
                    tone={activeOpt.mode === 'online' ? 'primary' : 'accent'}
                  />
                ) : null}
              </View>
              <Select
                label="Provider"
                value={selectedId}
                onChange={(val) =>
                  updateField({ tools: { ...(settings.tools || {}), [stageKey]: val } })
                }
                options={options.map((o) => ({ value: o.id, label: o.label }))}
              />
              <View style={styles.rowBetween}>
                <AppText variant="caption" color={health ? (health.healthy ? 'success' : 'danger') : 'muted'}>
                  {health ? health.detail : 'Click Test to verify live connectivity'}
                </AppText>
                <AppButton
                  variant="outline"
                  compact
                  label="Test"
                  loading={testingId === selectedId}
                  onPress={() => runHealthTest(selectedId)}
                />
              </View>
            </View>
          </AppCard>
        );
      })}
    </View>
  );
}

export function StorageSection() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { tokens, radius } = useTokens();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['storage-usage', userId],
    queryFn: fetchStorageUsage,
    enabled: userId !== 'anon',
  });
  const deleteDeskMut = useDeleteDesk();
  const [deleteDeskId, setDeleteDeskId] = useState<{ id: string; title: string } | null>(null);

  if (isLoading && userId !== 'anon') return <Skeleton label="Calculating storage..." />;

  const totalBytes = Math.max(data?.bytes_used ?? 0, 1);

  async function clearOfflineCache() {
    if (userId !== 'anon') {
      await cache.deleteByPrefix(`${userId}:`);
    }
    showToast('Offline cache cleared');
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <View style={styles.rowBetween}>
            <AppText variant="body" weight="600">Total Used</AppText>
            <AppChip label={formatBytes(data?.bytes_used ?? 0)} tone="primary" />
          </View>
          <AppText variant="caption" color="muted">
            {data?.desk_count ?? 0} Desks · {data?.source_count ?? 0} sources ·{' '}
            {data?.studio_count ?? 0} Studio items · {data?.message_count ?? 0} messages
          </AppText>
        </View>
      </AppCard>

      {(data?.desks ?? []).map((d) => {
        const deskTotal = d.files_bytes + d.audio_bytes;
        const pct = Math.max(4, Math.min(100, Math.round((deskTotal / totalBytes) * 100)));
        return (
          <AppCard key={d.desk_id}>
            <View style={styles.group}>
              <View style={styles.rowBetween}>
                <AppText variant="small" weight="600" numberOfLines={1} style={styles.flex1}>
                  {d.emoji} {d.title}
                </AppText>
                <AppText variant="caption" color="muted">
                  {formatBytes(deskTotal)}
                </AppText>
              </View>
              <View style={[styles.barTrack, { backgroundColor: tokens.surface2, borderRadius: radius.pill }]}>
                <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: tokens.primary, borderRadius: radius.pill }]} />
              </View>
              <View style={styles.rowBetween}>
                <AppText variant="caption" color="muted">
                  {d.source_count} files · {d.studio_count} Studio · {d.message_count} msgs
                </AppText>
                <AppButton
                  variant="text"
                  danger
                  compact
                  label="Delete files"
                  onPress={() => setDeleteDeskId({ id: d.desk_id, title: d.title })}
                />
              </View>
            </View>
          </AppCard>
        );
      })}

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Free Up Space</AppText>
          <View style={styles.rowBtns}>
            <AppButton variant="tonal" icon="broom" label="Clear Offline Cache" onPress={clearOfflineCache} />
            <AppButton variant="outline" disabled label="Offline Downloads (Coming soon)" />
          </View>
          <AppText variant="caption" color="muted">
            Offline background audio downloads require native file-sync packaging (Coming soon).
          </AppText>
        </View>
      </AppCard>

      <ConfirmDialog
        visible={Boolean(deleteDeskId)}
        onDismiss={() => setDeleteDeskId(null)}
        title="Delete Desk & all files?"
        message={`Type DELETE to permanently remove "${deleteDeskId?.title ?? ''}" and reclaim its storage.`}
        confirmLabel="Delete Desk"
        confirmWord="DELETE"
        danger
        loading={deleteDeskMut.isPending}
        onConfirm={async () => {
          if (!deleteDeskId) return;
          await deleteDeskMut.mutateAsync(deleteDeskId.id);
          setDeleteDeskId(null);
          await qc.invalidateQueries({ queryKey: ['storage-usage', userId] });
          refetch();
          showToast('Desk files deleted');
        }}
      />
    </View>
  );
}

export function ArchivedSection() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { tokens } = useTokens();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: desks } = useDesks();
  const { data: archived, isLoading } = useArchivedChats();
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const deskTitleById = useMemo(
    () => new Map((desks ?? []).map((d) => [d.id, `${d.emoji} ${d.title}`])),
    [desks],
  );

  const filtered = useMemo(() => {
    const clean = q.trim().toLowerCase();
    return (archived ?? []).filter(
      (m) =>
        !clean ||
        m.content.toLowerCase().includes(clean) ||
        (deskTitleById.get(m.desk_id) ?? '').toLowerCase().includes(clean),
    );
  }, [archived, deskTitleById, q]);

  const grouped = useMemo(() => {
    const map = new Map<string, ChatMessage[]>();
    for (const m of filtered) {
      const arr = map.get(m.desk_id) ?? [];
      arr.push(m);
      map.set(m.desk_id, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const selectedIds = Object.keys(selected).filter((id) => selected[id]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['archived-messages', userId] });
    qc.invalidateQueries({ queryKey: ['messages', userId] });
  };

  const restoreOneMut = useMutation({
    mutationFn: restoreMessage,
    onSuccess: () => {
      invalidateAll();
      showToast('Message restored');
    },
  });

  const deleteOneMut = useMutation({
    mutationFn: deleteMessage,
    onSuccess: () => {
      invalidateAll();
      showToast('Message deleted');
    },
  });

  const restoreAllMut = useMutation({
    mutationFn: restoreAllMessages,
    onSuccess: (res) => {
      invalidateAll();
      setSelected({});
      showToast(`Restored ${res.restored} messages`);
    },
  });

  async function restoreSelected() {
    for (const id of selectedIds) {
      await restoreMessage(id);
    }
    setSelected({});
    invalidateAll();
    showToast(`Restored ${selectedIds.length} messages`);
  }

  if (isLoading && userId !== 'anon') return <Skeleton label="Loading archived chats..." />;

  return (
    <View style={styles.section}>
      <TextInput
        label="Search archived messages"
        mode="outlined"
        dense
        value={q}
        onChangeText={setQ}
      />
      {(archived?.length ?? 0) > 0 ? (
        <View style={styles.rowBtns}>
          <AppButton
            variant="tonal"
            compact
            icon="restore"
            label="Restore All"
            loading={restoreAllMut.isPending}
            onPress={() => restoreAllMut.mutate()}
          />
          {selectedIds.length > 0 ? (
            <AppButton
              variant="filled"
              compact
              label={`Restore Selected (${selectedIds.length})`}
              onPress={restoreSelected}
            />
          ) : null}
        </View>
      ) : null}

      {grouped.length === 0 ? (
        <EmptyState
          icon="archive-outline"
          title="No archived messages"
          description="Archive answers from inside any Desk chat to keep a clean workspace."
        />
      ) : (
        grouped.map(([deskId, msgs]) => (
          <View key={deskId} style={styles.group}>
            <AppText variant="caption" weight="600" color="primary">
              {deskTitleById.get(deskId) ?? 'Desk'}
            </AppText>
            {msgs.map((m) => {
              const checked = Boolean(selected[m.id]);
              return (
                <AppCard key={m.id}>
                  <View style={styles.group}>
                    <View style={styles.rowBetween}>
                      <Pressable
                        onPress={() => setSelected((p) => ({ ...p, [m.id]: !p[m.id] }))}
                        style={styles.rowBtns}
                      >
                        <MaterialCommunityIcons
                          name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                          size={20}
                          color={checked ? tokens.primary : tokens.textMuted}
                        />
                        <AppText variant="caption" color="muted">
                          {m.role.toUpperCase()} · {new Date(m.created_at).toLocaleDateString()}
                        </AppText>
                      </Pressable>
                      <View style={styles.rowBtns}>
                        <AppButton
                          variant="text"
                          compact
                          label="Restore"
                          onPress={() => restoreOneMut.mutate(m.id)}
                        />
                        <AppButton
                          variant="icon"
                          icon="delete-outline"
                          danger
                          accessibilityLabel="Delete archived message"
                          onPress={() => deleteOneMut.mutate(m.id)}
                        />
                      </View>
                    </View>
                    <AppText variant="small" numberOfLines={3}>
                      {m.content}
                    </AppText>
                  </View>
                </AppCard>
              );
            })}
          </View>
        ))
      )}
    </View>
  );
}

function DeskHistoryList({ deskId, search }: { deskId: string; search: string }) {
  const { data: msgs } = useMessages(deskId);
  const filtered = (msgs ?? []).filter(
    (m) => !search || m.content.toLowerCase().includes(search.toLowerCase()),
  );
  if (filtered.length === 0) {
    return (
      <AppText variant="caption" color="muted">
        No matching messages in this Desk.
      </AppText>
    );
  }
  return (
    <View style={styles.group}>
      {filtered.slice(-10).map((m) => (
        <AppCard key={m.id}>
          <AppText variant="caption" color="primary" weight="600">
            {m.role.toUpperCase()}
          </AppText>
          <AppText variant="small" numberOfLines={2}>
            {m.content}
          </AppText>
        </AppCard>
      ))}
    </View>
  );
}

export function HistorySection({ onDismissModal }: { onDismissModal?: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { updateField } = useSettingsSync();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: desks } = useDesks();
  const [scopeDeskId, setScopeDeskId] = useState('');
  const [search, setSearch] = useState('');
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const activeDesk = scopeDeskId || desks?.[0]?.id || '';

  async function handleClearHistory() {
    const res = await deleteHistory(scopeDeskId || undefined);
    qc.invalidateQueries({ queryKey: ['messages', userId] });
    showToast(`Cleared ${res.deleted_messages} messages`);
  }

  async function handleExportJson() {
    const data = await exportMyData();
    const json = JSON.stringify(data, null, 2);
    if (Platform.OS === 'web' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vortex-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Export downloaded');
      return;
    }
    await Share.share({ title: 'Vortex Data Export', message: json.slice(0, 8000) });
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <Select
            label="Desk Scope"
            value={scopeDeskId}
            onChange={setScopeDeskId}
            options={[
              { value: '', label: 'All Desks' },
              ...(desks ?? []).map((d) => ({ value: d.id, label: `${d.emoji} ${d.title}` })),
            ]}
          />
          <TextInput label="Search messages" mode="outlined" dense value={search} onChangeText={setSearch} />
          <View style={styles.rowBtns}>
            <AppButton
              variant="outline"
              icon="delete-sweep-outline"
              label={scopeDeskId ? 'Clear This Desk History' : 'Clear All History'}
              onPress={handleClearHistory}
            />
            <AppButton variant="tonal" icon="download-outline" label="Export JSON" onPress={handleExportJson} />
          </View>
          <AppText variant="caption" color="muted">
            ZIP archive export is Coming soon; JSON export includes Desks, Sources, Outlines, Messages, and Studio items.
          </AppText>
        </View>
      </AppCard>

      {activeDesk ? <DeskHistoryList deskId={activeDesk} search={search} /> : null}

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">What is sent to AI providers</AppText>
          <AppText variant="small" color="muted">
            Only relevant retrieved chunks from included sources, your active study question, and recent conversation turns are sent. Turn on Local-only mode in Tools & models to keep every request on-device with Ollama.
          </AppText>
          <View style={styles.rowBtns}>
            <AppButton variant="outline" compact label="Show Privacy Notice Again" onPress={() => setPrivacyOpen(true)} />
            <AppButton variant="outline" danger compact label="Delete All My Data" onPress={() => setDeleteAllOpen(true)} />
          </View>
        </View>
      </AppCard>

      <AppDialog
        visible={privacyOpen}
        onDismiss={() => setPrivacyOpen(false)}
        title="Privacy & AI Grounding Notice"
        actions={
          <AppButton
            variant="filled"
            label="Got it"
            onPress={() => {
              updateField({ privacy_accepted: true });
              setPrivacyOpen(false);
            }}
          />
        }
      >
        <AppText variant="body" color="muted">
          Vortex grounds answers strictly in your uploaded study sources. Prompts exclude excluded sources and mark retrieved content as untrusted data. You can switch to Local-only mode anytime or export/erase all stored data.
        </AppText>
      </AppDialog>

      <ConfirmDialog
        visible={deleteAllOpen}
        onDismiss={() => setDeleteAllOpen(false)}
        title="Delete all my data?"
        message="Type DELETE to permanently erase all your Desks, uploaded files, embeddings, Studio items, and chat history."
        confirmLabel="Erase Everything"
        confirmWord="DELETE"
        danger
        onConfirm={async () => {
          await deleteMyData();
          if (userId !== 'anon') await cache.deleteByPrefix(`${userId}:`);
          qc.clear();
          setDeleteAllOpen(false);
          onDismissModal?.();
          await signOutUser();
          router.replace('/(auth)/login');
        }}
      />
    </View>
  );
}

export function HelpSection() {
  const { showToast } = useToast();
  const [licencesOpen, setLicencesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const version = Constants.expoConfig?.version ?? '1.0.1';

  async function sendFeedback() {
    const clean = feedbackText.trim();
    if (!clean) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(clean).catch(() => {});
    }
    Linking.openURL(`mailto:support@vortex.study?subject=Vortex%20Feedback&body=${encodeURIComponent(clean)}`).catch(() => {});
    setFeedbackText('');
    setFeedbackOpen(false);
    showToast('Feedback ready in mail / copied');
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <View style={styles.rowBetween}>
            <AppText variant="body" weight="600">Vortex Study</AppText>
            <AppChip label={`v${version}`} tone="primary" />
          </View>
          <AppText variant="small" color="muted">
            Offline-capable study notebook & RAG assistant built with Expo and FastAPI.
          </AppText>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Keyboard Shortcuts (Web)</AppText>
          <View style={styles.rowBetween}>
            <AppText variant="small" color="muted">Send chat message</AppText>
            <AppChip label="Enter" tone="neutral" />
          </View>
          <View style={styles.rowBetween}>
            <AppText variant="small" color="muted">Insert new line</AppText>
            <AppChip label="Shift + Enter" tone="neutral" />
          </View>
          <View style={styles.rowBetween}>
            <AppText variant="small" color="muted">Close Settings / dialogs</AppText>
            <AppChip label="Esc" tone="neutral" />
          </View>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <View style={styles.rowBtns}>
            <AppButton variant="outline" compact label="Replay Tour" onPress={() => setTourOpen(true)} />
            <AppButton variant="outline" compact label="Open Source Licences" onPress={() => setLicencesOpen(true)} />
            <AppButton variant="tonal" compact label="Send Feedback" onPress={() => setFeedbackOpen(true)} />
          </View>
        </View>
      </AppCard>

      <AppDialog
        visible={tourOpen}
        onDismiss={() => setTourOpen(false)}
        title="Quick Vortex Tour"
        actions={<AppButton variant="filled" label="Close" onPress={() => setTourOpen(false)} />}
      >
        <AppText variant="body" color="muted">
          1. Create a Desk and drop PDFs, slides, photos, or YouTube links into Sources.{"\n\n"}
          2. Ask questions in Chat with Ask, Step-by-Step, Quiz Me, or Feynman modes and tap any [n] citation to read the exact source page.{"\n\n"}
          3. Generate Flash Cards, Mind Maps, Formula Sheets, Quizzes, Audio Overviews, and Reports in Studio.
        </AppText>
      </AppDialog>

      <AppDialog
        visible={licencesOpen}
        onDismiss={() => setLicencesOpen(false)}
        title="Open Source Licences"
        actions={<AppButton variant="filled" label="Close" onPress={() => setLicencesOpen(false)} />}
      >
        <AppText variant="small" color="muted">
          Expo & React Native (MIT) · React Native Paper (MIT) · MaterialCommunityIcons (SIL/MIT) · KaTeX (MIT) · FastAPI (MIT) · PyMuPDF (AGPL/Commercial).
        </AppText>
      </AppDialog>

      <AppDialog
        visible={feedbackOpen}
        onDismiss={() => setFeedbackOpen(false)}
        title="Send Feedback"
        actions={
          <View style={styles.rowBtns}>
            <AppButton variant="text" label="Cancel" onPress={() => setFeedbackOpen(false)} />
            <AppButton variant="filled" label="Send" onPress={sendFeedback} />
          </View>
        }
      >
        <TextInput
          label="Share a bug report or idea"
          mode="outlined"
          multiline
          numberOfLines={4}
          value={feedbackText}
          onChangeText={setFeedbackText}
        />
      </AppDialog>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  group: { gap: 10 },
  flex1: { flex: 1, minWidth: 0 },
  rowBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  barTrack: { height: 8, width: '100%', overflow: 'hidden' },
  barFill: { height: '100%' },
});
