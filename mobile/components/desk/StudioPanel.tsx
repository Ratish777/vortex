import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  IconButton,
  List,
  Portal,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import {
  useDeleteStudio,
  useGenerateStudio,
  useOutline,
  useRegenerateStudio,
  useSaveStudioProgress,
  useStudioItems,
  useUpdateOutline,
} from '../../hooks/useStudio';
import type {
  FlashCardItem,
  OutlineChapter,
  QuizQuestionItem,
  StudioItem,
} from '../../lib/api';
import { getVortexPalette, glassDialogStyle } from '../../lib/theme';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { Skeleton } from '../common/Skeleton';
import { FlashCards } from '../studio/FlashCards';
import { FormulaSheet, type FormulaSheetData } from '../studio/FormulaSheet';
import { Infographic, type InfographicData } from '../studio/Infographic';
import { MindMap, type MindMapData } from '../studio/MindMap';
import { AudioPlayer, type AudioTurnItem } from '../studio/AudioPlayer';
import { Quiz } from '../studio/Quiz';
import { Report } from '../studio/Report';

const STUDIO_TOOL_BUTTONS = [
  { id: 'flashcards', label: 'Flash Cards', icon: 'cards-outline' },
  { id: 'mindmap', label: 'Mind Map', icon: 'sitemap-outline' },
  { id: 'infographic', label: 'Infographic', icon: 'chart-box-outline' },
  { id: 'formulas', label: 'Formulas', icon: 'function-variant' },
  { id: 'quiz', label: 'Quiz', icon: 'help-circle-outline' },
  { id: 'audio', label: 'Audio', icon: 'headphones' },
  { id: 'report', label: 'Report', icon: 'file-document-outline' },
];

export function StudioPanel({ deskId }: { deskId: string }) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { data: outline } = useOutline(deskId);
  const { data: items, isLoading, isError, error, refetch } = useStudioItems(deskId);
  const generateMut = useGenerateStudio(deskId);
  const regenerateMut = useRegenerateStudio(deskId);
  const deleteStudioMut = useDeleteStudio(deskId);
  const saveProgressMut = useSaveStudioProgress(deskId);
  const updateOutlineMut = useUpdateOutline(deskId);

  const [selectedScope, setSelectedScope] = useState<{
    chapter_id: string;
    topic_id: string;
    label: string;
  }>({ chapter_id: '', topic_id: '', label: 'All Sources' });
  const [activeItem, setActiveItem] = useState<StudioItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [draftTree, setDraftTree] = useState<OutlineChapter[]>([]);
  const [showAllChapters, setShowAllChapters] = useState(false);

  function openOutlineEditor() {
    setDraftTree((outline?.tree ?? []).map((ch) => ({ ...ch, topics: [...ch.topics] })));
    setEditOpen(true);
  }

  function renameChapter(idx: number, title: string) {
    setDraftTree((prev) => prev.map((c, i) => (i === idx ? { ...c, title } : c)));
  }

  function updateChapterPages(idx: number, start: string, end: string) {
    const ps = Math.max(1, parseInt(start || '1', 10) || 1);
    const pe = Math.max(ps, parseInt(end || String(ps), 10) || ps);
    setDraftTree((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, page_start: ps, page_end: pe } : c)),
    );
  }

  function splitChapter(idx: number) {
    const ch = draftTree[idx];
    if (!ch || ch.page_end <= ch.page_start) return;
    const mid = Math.floor((ch.page_start + ch.page_end) / 2);
    const first: OutlineChapter = { ...ch, title: `${ch.title} (Part 1)`, page_end: mid };
    const second: OutlineChapter = {
      ...ch,
      id: `${ch.id}-split-${Date.now()}`,
      title: `${ch.title} (Part 2)`,
      page_start: mid + 1,
      topics: [],
    };
    setDraftTree((prev) => [...prev.slice(0, idx), first, second, ...prev.slice(idx + 1)]);
  }

  function mergeWithNext(idx: number) {
    if (idx + 1 >= draftTree.length) return;
    const a = draftTree[idx];
    const b = draftTree[idx + 1];
    const merged: OutlineChapter = {
      ...a,
      title: `${a.title} + ${b.title}`,
      page_start: Math.min(a.page_start, b.page_start),
      page_end: Math.max(a.page_end, b.page_end),
      topics: [...a.topics, ...b.topics],
    };
    setDraftTree((prev) => [...prev.slice(0, idx), merged, ...prev.slice(idx + 2)]);
  }

  async function saveOutlineEdits() {
    await updateOutlineMut.mutateAsync(draftTree);
    setEditOpen(false);
  }

  const liveActiveItem = activeItem
    ? items?.find((i) => i.id === activeItem.id) ?? activeItem
    : null;

  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent}>
      <View style={styles.headerRow}>
        <Text variant="titleMedium" style={styles.heading}>
          Studio
        </Text>
        <Button compact mode="text" icon="pencil-outline" onPress={openOutlineEditor}>
          Edit Outline
        </Button>
      </View>

      {/* Chapter > Topic scope selector */}
      <Text variant="labelMedium" style={styles.sectionLabel}>
        1. Study Scope · {selectedScope.label}
      </Text>
      <View style={styles.scopeRow}>
        <Chip
          compact
          selected={!selectedScope.chapter_id}
          onPress={() =>
            setSelectedScope({ chapter_id: '', topic_id: '', label: 'All Sources' })
          }
        >
          All Sources
        </Chip>
        {(showAllChapters ? outline?.tree : outline?.tree.slice(0, 4))?.map((ch) => (
          <Chip
            key={ch.id}
            compact
            selected={selectedScope.chapter_id === ch.id && !selectedScope.topic_id}
            onPress={() =>
              setSelectedScope({ chapter_id: ch.id, topic_id: '', label: ch.title })
            }
          >
            {ch.title} (p.{ch.page_start}-{ch.page_end})
          </Chip>
        ))}
        {(outline?.tree.length ?? 0) > 4 ? (
          <Chip
            compact
            mode="outlined"
            onPress={() => setShowAllChapters((prev) => !prev)}
          >
            {showAllChapters
              ? 'Show fewer'
              : `+${(outline?.tree.length ?? 0) - 4} more chapters`}
          </Chip>
        ) : null}
      </View>

      <Divider style={styles.divider} />

      {/* Tool launchers (all 7 tools) */}
      <Text variant="labelMedium" style={styles.sectionLabel}>
        2. Generate Studio Tool · {selectedScope.label}
      </Text>
      <View style={styles.toolsRow}>
        {STUDIO_TOOL_BUTTONS.map((btn) => (
          <Button
            key={btn.id}
            mode="contained-tonal"
            compact
            icon={btn.icon}
            loading={generateMut.isPending}
            onPress={() =>
              generateMut.mutate({
                tool: btn.id,
                chapter_id: selectedScope.chapter_id,
                topic_id: selectedScope.topic_id,
                label: selectedScope.label,
              })
            }
          >
            {btn.label}
          </Button>
        ))}
      </View>

      <Divider style={styles.divider} />

      {/* Active Studio Viewer */}
      {liveActiveItem && liveActiveItem.status === 'ready' ? (
        <Card
          mode="outlined"
          style={[
            styles.viewerCard,
            { backgroundColor: palette.glassElevated, borderColor: palette.glassBorderTeal },
          ]}
        >
          <Card.Content style={styles.viewerContent}>
            <View style={styles.headerRow}>
              <Text variant="titleSmall" style={styles.heading}>
                {liveActiveItem.tool.toUpperCase()} · {liveActiveItem.scope.label}
              </Text>
              <IconButton icon="close" size={18} onPress={() => setActiveItem(null)} />
            </View>
            {liveActiveItem.tool === 'flashcards' ? (
              <FlashCards
                cards={(liveActiveItem.content.cards as FlashCardItem[]) || []}
                onSaveCards={(cards) =>
                  saveProgressMut.mutate({ itemId: liveActiveItem.id, cards })
                }
              />
            ) : liveActiveItem.tool === 'mindmap' ? (
              <MindMap data={liveActiveItem.content as unknown as MindMapData} />
            ) : liveActiveItem.tool === 'infographic' ? (
              <Infographic data={liveActiveItem.content as unknown as InfographicData} />
            ) : liveActiveItem.tool === 'formulas' ? (
              <FormulaSheet data={liveActiveItem.content as unknown as FormulaSheetData} />
            ) : liveActiveItem.tool === 'audio' ? (
              <AudioPlayer
                itemId={liveActiveItem.id}
                hasAudio={Boolean(liveActiveItem.audio_key)}
                turns={(liveActiveItem.content.turns as AudioTurnItem[]) || []}
              />
            ) : liveActiveItem.tool === 'quiz' ? (
              <Quiz
                questions={(liveActiveItem.content.questions as QuizQuestionItem[]) || []}
                attempts={liveActiveItem.attempts || []}
                onSaveAttempt={(quiz_attempt) =>
                  saveProgressMut.mutate({ itemId: liveActiveItem.id, quiz_attempt })
                }
              />
            ) : (
              <Report
                title={`Report: ${liveActiveItem.scope.label}`}
                markdown={String(liveActiveItem.content.markdown || '')}
              />
            )}
          </Card.Content>
        </Card>
      ) : null}

      {/* Saved items */}
      <Text variant="labelMedium" style={styles.sectionLabel}>
        3. Saved Studio Items {items && items.length > 0 ? '· Tap any ready item to open' : ''}
      </Text>
      {isLoading ? (
        <Skeleton label="Loading Studio items..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !items || items.length === 0 ? (
        <EmptyState
          title="No Studio items yet"
          description="Pick a chapter or All Sources above, then generate Flash Cards, a Quiz, or a Report."
        />
      ) : (
        <View style={styles.itemsList}>
          {items.map((item) => (
            <Card
              key={item.id}
              mode="outlined"
              style={[
                styles.itemCard,
                { backgroundColor: palette.glass, borderColor: palette.glassBorder },
              ]}
              onPress={() => (item.status === 'ready' ? setActiveItem(item) : undefined)}
            >
              <Card.Content style={styles.itemRow}>
                <View style={styles.itemInfo}>
                  <Text variant="titleSmall">
                    {item.tool.toUpperCase()} · {item.scope.label}
                  </Text>
                  <Text variant="labelSmall" style={styles.meta}>
                    {item.status === 'generating'
                      ? 'Generating...'
                      : `${item.model || 'studio'}`}
                  </Text>
                </View>

                {item.status === 'generating' ? <ActivityIndicator size="small" /> : null}
                {item.stale ? (
                  <Chip
                    compact
                    mode="outlined"
                    textStyle={{ color: theme.colors.error }}
                    style={{ borderColor: theme.colors.error }}
                  >
                    Stale
                  </Chip>
                ) : null}
                {item.stale || item.status === 'failed' ? (
                  <Button
                    compact
                    mode="outlined"
                    onPress={() => regenerateMut.mutate(item.id)}
                  >
                    Regenerate
                  </Button>
                ) : null}
                <IconButton
                  icon="delete-outline"
                  size={18}
                  iconColor={palette.danger}
                  disabled={deleteStudioMut.isPending}
                  onPress={() => {
                    if (activeItem?.id === item.id) {
                      setActiveItem(null);
                    }
                    deleteStudioMut.mutate(item.id);
                  }}
                />
              </Card.Content>
            </Card>
          ))}
        </View>
      )}

      {/* Outline editor modal (F12) */}
      <Portal>
        <Dialog
          visible={editOpen}
          onDismiss={() => setEditOpen(false)}
          style={glassDialogStyle(palette, 540)}
        >
          <Dialog.Title>Edit Outline</Dialog.Title>
          <Dialog.ScrollArea style={styles.dialogScroll}>
            <ScrollView contentContainerStyle={styles.dialogList}>
              {draftTree.length === 0 ? (
                <Text variant="bodyMedium">No chapters in outline yet.</Text>
              ) : (
                draftTree.map((ch, idx) => (
                  <View key={ch.id} style={styles.chapterEditBox}>
                    <TextInput
                      label={`Chapter ${idx + 1}`}
                      mode="outlined"
                      dense
                      value={ch.title}
                      onChangeText={(t) => renameChapter(idx, t)}
                    />
                    <View style={styles.pageRangeRow}>
                      <TextInput
                        label="Start p."
                        mode="outlined"
                        dense
                        keyboardType="numeric"
                        value={String(ch.page_start)}
                        onChangeText={(v) => updateChapterPages(idx, v, String(ch.page_end))}
                        style={styles.pageInput}
                      />
                      <TextInput
                        label="End p."
                        mode="outlined"
                        dense
                        keyboardType="numeric"
                        value={String(ch.page_end)}
                        onChangeText={(v) => updateChapterPages(idx, String(ch.page_start), v)}
                        style={styles.pageInput}
                      />
                      <Button compact onPress={() => splitChapter(idx)}>
                        Split
                      </Button>
                      {idx + 1 < draftTree.length ? (
                        <Button compact onPress={() => mergeWithNext(idx)}>
                          Merge Next
                        </Button>
                      ) : null}
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setEditOpen(false)}>Cancel</Button>
            <Button
              mode="contained"
              loading={updateOutlineMut.isPending}
              onPress={saveOutlineEdits}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  panelContent: { padding: 12, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontWeight: '700' },
  sectionLabel: { opacity: 0.75 },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  toolsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  divider: { marginVertical: 4 },
  viewerCard: { marginBottom: 6, borderRadius: 20, borderWidth: 1 },
  viewerContent: { gap: 8 },
  itemsList: { gap: 8 },
  itemCard: { borderRadius: 18, borderWidth: 1 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  itemInfo: { flex: 1, gap: 2 },
  meta: { opacity: 0.65 },
  dialogScroll: { maxHeight: 360 },
  dialogList: { gap: 12, paddingVertical: 8 },
  chapterEditBox: { gap: 6 },
  pageRangeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  pageInput: { width: 82 },
});
