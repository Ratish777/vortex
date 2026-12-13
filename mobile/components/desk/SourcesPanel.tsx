import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createElement, type ReactNode, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useDesk } from '../../hooks/useDesks';
import { useJob, useRetryJob } from '../../hooks/useJob';
import {
  useAddSourceLink,
  useDeleteSource,
  useSources,
  useUpdateSource,
  useUploadSourceFile,
} from '../../hooks/useSources';
import { reembedDesk, type Job, type Source } from '../../lib/api';
import { pickStudyDocument, pickStudyImage } from '../../lib/filePicker';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppDialog, ConfirmDialog } from '../ui/AppDialog';
import { AppMenu } from '../ui/AppMenu';
import { AppText } from '../ui/AppText';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { ProgressRing } from '../ui/ProgressRing';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';

const VISIBLE_STAGES = ['validated', 'parsed', 'embedded', 'searchable', 'enriched'];

function iconForSource(source: Source): keyof typeof MaterialCommunityIcons.glyphMap {
  if (source.type === 'link') {
    const low = (source.url || source.name).toLowerCase();
    return low.includes('youtube') || low.includes('youtu.be') ? 'youtube' : 'web';
  }
  const mime = (source.mime || '').toLowerCase();
  const low = source.name.toLowerCase();
  if (mime.includes('pdf') || low.endsWith('.pdf')) return 'file-pdf-box';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(low)) return 'image-outline';
  if (low.endsWith('.docx') || low.endsWith('.doc')) return 'file-word-outline';
  if (low.endsWith('.pptx') || low.endsWith('.ppt')) return 'file-powerpoint-outline';
  return 'file-document-outline';
}

function stageSummary(source: Source, job?: Job): { label: string; progress: number; tone: 'success' | 'danger' | 'primary' | 'neutral' } {
  const isFailed = source.status === 'failed' || job?.status === 'failed';
  if (isFailed) return { label: 'Failed', progress: job?.progress ?? 0, tone: 'danger' };
  const isDone = source.status === 'ready' || job?.status === 'completed';
  if (isDone) return { label: 'Enriched', progress: 1, tone: 'success' };
  const stage = job?.stage || source.status || 'queued';
  return { label: stage.charAt(0).toUpperCase() + stage.slice(1), progress: Math.max(0.12, job?.progress ?? 0.25), tone: 'primary' };
}

export function SourceRowCard({
  source,
  job,
  onToggleInclude,
  onRename,
  onRetry,
  onDelete,
}: {
  source: Source;
  job?: Job;
  onToggleInclude: (source: Source) => void;
  onRename: (source: Source) => void;
  onRetry?: (jobId: string) => void;
  onDelete: (source: Source) => void;
}) {
  const { tokens, radius } = useTokens();
  const included = source.included !== false;
  const isFailed = source.status === 'failed' || job?.status === 'failed';
  const isActive = job?.status === 'queued' || job?.status === 'running';
  const statusInfo = stageSummary(source, job);

  return (
    <AppCard
      testID={`source-row-${source.id}`}
      accessibilityLabel={`Source ${source.name}`}
      style={[
        styles.sourceCard,
        !included && { opacity: 0.65 },
      ]}
    >
      <View style={styles.sourceTopRow}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: included }}
          accessibilityLabel={`${included ? 'Exclude' : 'Include'} ${source.name} in chat`}
          onPress={() => onToggleInclude(source)}
          style={({ pressed }) => [styles.checkboxHit, pressed && { opacity: 0.7 }]}
        >
          <View
            style={[
              styles.checkboxBox,
              {
                borderColor: included ? tokens.primary : tokens.border,
                backgroundColor: included ? tokens.primary : 'transparent',
                borderRadius: 6,
              },
            ]}
          >
            {included ? (
              <MaterialCommunityIcons name="check" size={14} color={tokens.onPrimary} />
            ) : null}
          </View>
        </Pressable>

        <View
          style={[
            styles.fileBadge,
            { backgroundColor: tokens.surface2, borderRadius: radius.sm },
          ]}
        >
          <MaterialCommunityIcons
            name={iconForSource(source)}
            size={20}
            color={tokens.primary}
          />
        </View>

        <View style={styles.sourceTitleWrap}>
          <AppText variant="small" weight="600" numberOfLines={1}>
            {source.name}
          </AppText>
          <AppText variant="caption" color="muted" numberOfLines={1}>
            {source.type.toUpperCase()}
            {source.pages ? ` · ${source.pages} pages` : ''}
          </AppText>
        </View>

        <AppMenu
          renderAnchor={(openMenu) => (
            <AppButton
              variant="icon"
              icon="dots-vertical"
              accessibilityLabel={`Options for ${source.name}`}
              onPress={openMenu}
            />
          )}
          items={[
            {
              label: 'Rename',
              icon: 'pencil-outline',
              onPress: () => onRename(source),
            },
            ...(isFailed && job && onRetry
              ? [
                  {
                    label: 'Retry ingestion',
                    icon: 'refresh' as const,
                    onPress: () => onRetry(job.id),
                  },
                ]
              : []),
            {
              label: 'Delete',
              icon: 'delete-outline',
              danger: true,
              onPress: () => onDelete(source),
            },
          ]}
        />
      </View>

      <View style={styles.statusRow}>
        {isActive && job ? (
          <ProgressRing
            size={22}
            strokeWidth={2.5}
            progress={statusInfo.progress}
          />
        ) : null}
        <AppChip label={statusInfo.label} tone={statusInfo.tone} testID={`source-status-chip-${source.id}`} />
        {job ? (
          <View style={styles.stageMiniRow}>
            {VISIBLE_STAGES.map((st) => {
              const rec = job.stages.find((s) => s.name === st);
              const done = rec?.status === 'completed';
              const running = rec?.status === 'running';
              const failed = rec?.status === 'failed';
              return (
                <AppChip
                  key={st}
                  label={st}
                  testID={`source-stage-${source.id}-${st}`}
                  tone={failed ? 'danger' : running ? 'primary' : done ? 'success' : 'neutral'}
                />
              );
            })}
          </View>
        ) : null}
      </View>

      {isFailed && (source.error || job?.last_error) ? (
        <AppText variant="caption" color="danger" numberOfLines={3}>
          {source.error || job?.last_error}
        </AppText>
      ) : null}
    </AppCard>
  );
}

function WebDropZone({
  dragging,
  onDraggingChange,
  onFilesDropped,
  children,
}: {
  dragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onFilesDropped: (files: FileList) => void;
  children: ReactNode;
}) {
  const { tokens, radius } = useTokens();

  if (Platform.OS !== 'web') {
    return <View style={styles.panel}>{children}</View>;
  }

  return createElement(
    'div',
    {
      onDragOver: (e: DragEvent) => {
        e.preventDefault();
        if (!dragging) onDraggingChange(true);
      },
      onDragLeave: (e: DragEvent) => {
        e.preventDefault();
        onDraggingChange(false);
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        onDraggingChange(false);
        if (e.dataTransfer?.files?.length) {
          onFilesDropped(e.dataTransfer.files);
        }
      },
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        position: 'relative',
        backgroundColor: dragging ? tokens.primaryContainer : 'transparent',
        borderRadius: radius.md,
        transition: 'background-color 150ms ease',
      },
    },
    children,
  );
}

export function SourcesPanel({ deskId }: { deskId: string }) {
  const { tokens, radius } = useTokens();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: desk } = useDesk(deskId);
  const { data: sources, isLoading, isError, error, refetch } = useSources(deskId);
  const { data: jobs } = useJob(deskId);
  const uploadFile = useUploadSourceFile(deskId);
  const addLink = useAddSourceLink(deskId);
  const updateSourceMut = useUpdateSource(deskId);
  const deleteSourceMut = useDeleteSource(deskId);
  const retryJob = useRetryJob(deskId);

  const isOfflineEmbed = (desk?.embed_key ?? '').startsWith('local:');
  const reembedJob = jobs?.find((j) => j.kind === 'reembed');
  const isReembedding = reembedJob?.status === 'queued' || reembedJob?.status === 'running';

  const [dragging, setDragging] = useState(false);
  const [linkDialog, setLinkDialog] = useState(false);
  const [url, setUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [renameTarget, setRenameTarget] = useState<Source | null>(null);
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Source | null>(null);
  const [actionError, setActionError] = useState('');
  const [embedNote, setEmbedNote] = useState('');

  const reembedMut = useMutation({
    mutationFn: (mode: 'online' | 'offline') => reembedDesk(deskId, mode),
    onMutate: () => {
      setActionError('');
      setEmbedNote('');
    },
    onSuccess: (job, mode) => {
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desks', userId] });
      setEmbedNote(
        job.status === 'completed'
          ? `Using ${mode === 'offline' ? 'Local (Ollama)' : 'Cloud (Gemini)'} embeddings.`
          : `Re-embedding with ${mode === 'offline' ? 'Local' : 'Cloud'}...`,
      );
    },
    onError: (err) => {
      setEmbedNote('');
      setActionError((err as Error).message);
    },
  });

  async function handlePickFile() {
    setActionError('');
    try {
      const picked = await pickStudyDocument();
      if (!picked) return;
      await uploadFile.mutateAsync(picked);
      showToast(`Uploaded ${picked.name}`);
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handlePickImage() {
    setActionError('');
    try {
      const picked = await pickStudyImage();
      if (!picked) return;
      await uploadFile.mutateAsync(picked);
      showToast(`Uploaded ${picked.name}`);
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handleWebDrop(fileList: FileList) {
    setActionError('');
    for (let i = 0; i < fileList.length; i += 1) {
      const f = fileList.item(i);
      if (!f) continue;
      try {
        await uploadFile.mutateAsync({
          name: f.name,
          type: f.type || 'application/octet-stream',
          webFile: f,
        });
        showToast(`Uploaded ${f.name}`);
      } catch (err) {
        setActionError((err as Error).message);
        break;
      }
    }
  }

  async function handleAddLink() {
    if (!url.trim()) return;
    setActionError('');
    try {
      await addLink.mutateAsync({ url: url.trim(), name: linkName.trim() });
      setUrl('');
      setLinkName('');
      setLinkDialog(false);
      showToast('Link queued for ingestion');
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handleSaveRename() {
    if (!renameTarget || !renameText.trim()) return;
    try {
      await updateSourceMut.mutateAsync({
        sourceId: renameTarget.id,
        payload: { name: renameText.trim() },
      });
      setRenameTarget(null);
      showToast('Source renamed');
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handleToggleInclude(src: Source) {
    const nextIncluded = src.included === false;
    try {
      await updateSourceMut.mutateAsync({
        sourceId: src.id,
        payload: { included: nextIncluded },
      });
      showToast(nextIncluded ? 'Included in chat' : 'Excluded from chat');
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  return (
    <WebDropZone
      dragging={dragging}
      onDraggingChange={setDragging}
      onFilesDropped={handleWebDrop}
    >
      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <AppText variant="body" weight="600">
            Study Sources
          </AppText>
          <AppMenu
            renderAnchor={(openMenu) => (
              <AppButton
                variant="tonal"
                compact
                icon="plus"
                label="Add"
                testID="sources-add-button"
                accessibilityLabel="Add source"
                loading={uploadFile.isPending}
                onPress={openMenu}
              />
            )}
            items={[
              {
                label: 'Upload File (PDF, DOCX, PPTX, TXT)',
                icon: 'upload',
                testID: 'sources-menu-upload-file',
                onPress: handlePickFile,
              },
              {
                label: 'Photo / Whiteboard Notes',
                icon: 'camera-outline',
                testID: 'sources-menu-upload-photo',
                onPress: handlePickImage,
              },
              {
                label: 'Web or YouTube Link',
                icon: 'link-plus',
                testID: 'sources-menu-add-link',
                onPress: () => setLinkDialog(true),
              },
            ]}
          />
        </View>

        {/* Cloud vs Local Embedding Control */}
        {desk ? (
          <View
            style={[
              styles.embedBox,
              {
                backgroundColor: tokens.surface2,
                borderColor: tokens.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <SegmentedControl
              value={isOfflineEmbed ? 'offline' : 'online'}
              onChange={(mode) => {
                if (reembedMut.isPending || isReembedding) return;
                reembedMut.mutate(mode as 'online' | 'offline');
              }}
              options={[
                { value: 'online', label: 'Cloud', icon: 'cloud-outline' },
                { value: 'offline', label: 'Local', icon: 'laptop' },
              ]}
            />
            <AppText variant="caption" color="muted">
              {isReembedding
                ? 'Re-embedding Desk chunks...'
                : isOfflineEmbed
                  ? 'Local Ollama embeddings stay private on your device.'
                  : 'Cloud Gemini embeddings deliver top retrieval accuracy.'}
            </AppText>
          </View>
        ) : null}

        {Platform.OS === 'web' && dragging ? (
          <View
            style={[
              styles.dropBanner,
              {
                borderColor: tokens.primary,
                backgroundColor: tokens.primaryContainer,
                borderRadius: radius.md,
              },
            ]}
          >
            <MaterialCommunityIcons name="tray-arrow-down" size={24} color={tokens.primary} />
            <AppText variant="small" weight="600" color="primary">
              Drop files to upload to this Desk
            </AppText>
          </View>
        ) : null}

        {reembedJob?.status === 'failed' && reembedJob.last_error ? (
          <AppText variant="caption" color="danger">
            Embedding switch failed: {reembedJob.last_error}
          </AppText>
        ) : null}
        {embedNote ? (
          <AppText variant="caption" color="primary">
            {embedNote}
          </AppText>
        ) : null}
        {actionError ? (
          <AppText variant="caption" color="danger">
            {actionError}
          </AppText>
        ) : null}

        {isLoading ? (
          <Skeleton label="Loading sources..." />
        ) : isError ? (
          <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
        ) : !sources || sources.length === 0 ? (
          <EmptyState
            testID="sources-empty-state"
            actionTestID="sources-empty-upload-button"
            icon="file-upload-outline"
            title="No sources yet"
            description="Drop files here on web or click Add for PDF, DOCX, PPTX, TXT, MD, photos, or links."
            actionLabel="Upload File"
            onAction={handlePickFile}
          />
        ) : (
          <FlatList
            data={sources}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const job = jobs?.find((j) => j.source_id === item.id);
              return (
                <SourceRowCard
                  source={item}
                  job={job}
                  onToggleInclude={handleToggleInclude}
                  onRename={(src) => {
                    setRenameTarget(src);
                    setRenameText(src.name);
                  }}
                  onRetry={(jobId) => retryJob.mutate(jobId)}
                  onDelete={(src) => setDeleteTarget(src)}
                />
              );
            }}
          />
        )}

        <AppDialog
          visible={linkDialog}
          onDismiss={() => setLinkDialog(false)}
          title="Add Web or YouTube Link"
          actions={
            <View style={styles.dialogActions}>
              <AppButton variant="text" label="Cancel" onPress={() => setLinkDialog(false)} />
              <AppButton
                variant="filled"
                label="Add Link"
                loading={addLink.isPending}
                disabled={!url.trim() || addLink.isPending}
                onPress={handleAddLink}
              />
            </View>
          }
        >
          <View style={styles.dialogBody}>
            <TextInput
              label="URL (https://...)"
              mode="outlined"
              autoCapitalize="none"
              value={url}
              onChangeText={setUrl}
            />
            <TextInput
              label="Label (optional)"
              mode="outlined"
              value={linkName}
              onChangeText={setLinkName}
            />
          </View>
        </AppDialog>

        <AppDialog
          visible={Boolean(renameTarget)}
          onDismiss={() => setRenameTarget(null)}
          title="Rename Source"
          actions={
            <View style={styles.dialogActions}>
              <AppButton variant="text" label="Cancel" onPress={() => setRenameTarget(null)} />
              <AppButton
                variant="filled"
                label="Save"
                loading={updateSourceMut.isPending}
                disabled={!renameText.trim() || updateSourceMut.isPending}
                onPress={handleSaveRename}
              />
            </View>
          }
        >
          <TextInput
            label="Source name"
            mode="outlined"
            value={renameText}
            onChangeText={setRenameText}
          />
        </AppDialog>

        <ConfirmDialog
          visible={Boolean(deleteTarget)}
          onDismiss={() => setDeleteTarget(null)}
          title="Delete source?"
          message={`Remove "${deleteTarget?.name ?? 'this source'}" and its indexed chunks? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          loading={deleteSourceMut.isPending}
          onConfirm={async () => {
            if (!deleteTarget) return;
            await deleteSourceMut.mutateAsync(deleteTarget.id);
            setDeleteTarget(null);
            showToast('Source deleted');
          }}
        />
      </View>
    </WebDropZone>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, padding: 12, gap: 10 },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  embedBox: {
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  dropBanner: {
    borderWidth: 2,
    borderStyle: 'dashed',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  listContent: { gap: 10, paddingBottom: 16 },
  sourceCard: { gap: 8 },
  sourceTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkboxHit: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadge: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTitleWrap: { flex: 1, minWidth: 0, gap: 2 },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  stageMiniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 4,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  dialogBody: { gap: 10 },
});
