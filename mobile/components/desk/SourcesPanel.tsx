import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  Dialog,
  HelperText,
  IconButton,
  Portal,
  ProgressBar,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { useDesk } from '../../hooks/useDesks';
import { useJob, useRetryJob } from '../../hooks/useJob';
import {
  useAddSourceLink,
  useDeleteSource,
  useSources,
  useUploadSourceFile,
} from '../../hooks/useSources';
import { reembedDesk, type Job, type Source } from '../../lib/api';
import { pickStudyDocument, pickStudyImage } from '../../lib/filePicker';
import { useAppStore } from '../../stores/useAppStore';
import { getVortexPalette, glassDialogStyle } from '../../lib/theme';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { Skeleton } from '../common/Skeleton';

const VISIBLE_STAGES = [
  'validated',
  'parsed',
  'chunked',
  'embedded',
  'searchable',
  'enriched',
];

function SourceItem({
  source,
  job,
  onRetry,
  onDelete,
}: {
  source: Source;
  job?: Job;
  onRetry: (jobId: string) => void;
  onDelete: (sourceId: string) => void;
}) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const isFailed = source.status === 'failed' || job?.status === 'failed';
  const isActive = job?.status === 'queued' || job?.status === 'running';

  return (
    <Card
      style={[
        styles.sourceCard,
        { backgroundColor: palette.glass, borderColor: palette.glassBorder },
      ]}
      mode="outlined"
    >
      <Card.Content style={styles.sourceContent}>
        <View style={styles.sourceHeader}>
          <View style={styles.sourceTitleWrap}>
            <Text variant="titleSmall" numberOfLines={1}>
              {source.name}
            </Text>
            <Text variant="labelSmall" style={styles.meta}>
              {source.type.toUpperCase()} {source.pages ? `· ${source.pages} pages` : ''} ·{' '}
              {source.status}
            </Text>
          </View>
          {isFailed && job ? (
            <IconButton icon="refresh" size={18} onPress={() => onRetry(job.id)} />
          ) : null}
          <IconButton icon="delete-outline" size={18} onPress={() => onDelete(source.id)} />
        </View>

        {isActive && job ? <ProgressBar progress={job.progress} style={styles.progress} /> : null}

        {job ? (
          <View style={styles.chipsRow}>
            {VISIBLE_STAGES.map((stageName) => {
              const rec = job.stages.find((s) => s.name === stageName);
              const done = rec?.status === 'completed';
              const running = rec?.status === 'running';
              const failed = rec?.status === 'failed';
              return (
                <Chip
                  key={stageName}
                  compact
                  mode={done ? 'flat' : 'outlined'}
                  selected={done}
                  style={
                    failed
                      ? { borderColor: theme.colors.error }
                      : running
                        ? { borderColor: theme.colors.primary }
                        : undefined
                  }
                >
                  {stageName}
                </Chip>
              );
            })}
          </View>
        ) : null}

        {isFailed && (source.error || job?.last_error) ? (
          <HelperText type="error" visible>
            {source.error || job?.last_error}
          </HelperText>
        ) : null}
      </Card.Content>
    </Card>
  );
}

export function SourcesPanel({ deskId }: { deskId: string }) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: desk } = useDesk(deskId);
  const { data: sources, isLoading, isError, error, refetch } = useSources(deskId);
  const { data: jobs } = useJob(deskId);
  const uploadFile = useUploadSourceFile(deskId);
  const addLink = useAddSourceLink(deskId);
  const deleteSource = useDeleteSource(deskId);
  const retryJob = useRetryJob(deskId);

  const isOfflineEmbed = (desk?.embed_key ?? '').startsWith('local:');
  const reembedJob = jobs?.find((j) => j.kind === 'reembed');
  const isReembedding = reembedJob?.status === 'queued' || reembedJob?.status === 'running';

  const [linkDialog, setLinkDialog] = useState(false);
  const [url, setUrl] = useState('');
  const [linkName, setLinkName] = useState('');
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
      if (job.status === 'completed') {
        setEmbedNote(`Switched to ${mode === 'offline' ? 'Local (Offline)' : 'Cloud (Online)'} embeddings.`);
      } else {
        setEmbedNote(`Switching to ${mode === 'offline' ? 'Local' : 'Cloud'} embeddings...`);
      }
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
    } catch (err) {
      setActionError((err as Error).message);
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
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  return (
    <View style={[styles.panel, { borderColor: theme.colors.outlineVariant }]}>
      <View style={styles.panelHeader}>
        <Text variant="titleMedium" style={styles.heading}>
          Sources
        </Text>
        <View style={styles.actions}>
            <Button
              mode="contained-tonal"
              compact
              icon="upload"
              loading={uploadFile.isPending}
              onPress={handlePickFile}
              style={{ borderRadius: 999 }}
            >
              File
            </Button>
            <Button
              mode="outlined"
              compact
              icon="camera-outline"
              loading={uploadFile.isPending}
              onPress={handlePickImage}
              style={{ borderRadius: 999 }}
            >
              Photo
            </Button>
            <Button
              mode="outlined"
              compact
              icon="link-plus"
              onPress={() => setLinkDialog(true)}
              style={{ borderRadius: 999 }}
            >
              Link
            </Button>
        </View>
      </View>

      {desk ? (
        <View style={styles.embedRow}>
          <Chip compact icon={isOfflineEmbed ? 'laptop' : 'cloud-outline'}>
            {isOfflineEmbed ? 'Local (Offline)' : 'Cloud (Online)'}
          </Chip>
          <Button
            compact
            mode="outlined"
            style={{ borderRadius: 999 }}
            loading={reembedMut.isPending || isReembedding}
            disabled={reembedMut.isPending || isReembedding}
            onPress={() => reembedMut.mutate(isOfflineEmbed ? 'online' : 'offline')}
          >
            {isReembedding
              ? 'Switching...'
              : isOfflineEmbed
                ? 'Switch to Cloud'
                : 'Switch to Local'}
          </Button>
        </View>
      ) : null}

      {reembedJob?.status === 'failed' && reembedJob.last_error ? (
        <HelperText type="error" visible>
          Embedding switch failed: {reembedJob.last_error}
        </HelperText>
      ) : null}
      {embedNote ? (
        <HelperText type="info" visible>
          {embedNote}
        </HelperText>
      ) : null}

      {actionError ? (
        <HelperText type="error" visible>
          {actionError}
        </HelperText>
      ) : null}

      {isLoading ? (
        <Skeleton label="Loading sources..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !sources || sources.length === 0 ? (
        <EmptyState
          title="No sources yet"
          description="Upload a PDF, DOCX, PPTX, TXT, MD, a whiteboard/handwritten note photo (JPG/PNG), or add a web/YouTube link."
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
              <SourceItem
                source={item}
                job={job}
                onRetry={(jobId) => retryJob.mutate(jobId)}
                onDelete={(sourceId) => deleteSource.mutate(sourceId)}
              />
            );
          }}
        />
      )}

      <Portal>
        <Dialog
          visible={linkDialog}
          onDismiss={() => setLinkDialog(false)}
          style={glassDialogStyle(palette)}
        >
          <Dialog.Title>Add Web or YouTube Link</Dialog.Title>
          <Dialog.Content style={styles.dialogContent}>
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
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setLinkDialog(false)}>Cancel</Button>
            <Button
              mode="contained"
              loading={addLink.isPending}
              disabled={!url.trim() || addLink.isPending}
              onPress={handleAddLink}
            >
              Add
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, padding: 12 },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  heading: { fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  embedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  listContent: { gap: 10, paddingBottom: 16 },
  sourceCard: { overflow: 'hidden', borderRadius: 18, borderWidth: 1 },
  sourceContent: { gap: 8 },
  sourceHeader: { flexDirection: 'row', alignItems: 'center' },
  sourceTitleWrap: { flex: 1, gap: 2 },
  meta: { opacity: 0.65 },
  progress: { height: 5, borderRadius: 4 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dialogContent: { gap: 10 },
});
