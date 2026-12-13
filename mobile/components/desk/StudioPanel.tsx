import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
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
import { useTokens } from '../../theme/useTokens';
import { AudioPlayer, type AudioTurnItem } from '../studio/AudioPlayer';
import { FlashCards } from '../studio/FlashCards';
import { FormulaSheet, type FormulaSheetData } from '../studio/FormulaSheet';
import { Infographic, type InfographicData } from '../studio/Infographic';
import { MindMap, type MindMapData } from '../studio/MindMap';
import { Quiz } from '../studio/Quiz';
import { Report } from '../studio/Report';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppDialog } from '../ui/AppDialog';
import { AppText } from '../ui/AppText';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';

export const STUDIO_TOOL_BUTTONS: Array<{
  id: string;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}> = [
  { id: 'flashcards', label: 'Flash Cards', icon: 'cards-outline' },
  { id: 'mindmap', label: 'Mind Map', icon: 'sitemap-outline' },
  { id: 'infographic', label: 'Infographic', icon: 'chart-box-outline' },
  { id: 'formulas', label: 'Formula Sheet', icon: 'function-variant' },
  { id: 'quiz', label: 'Quiz', icon: 'help-circle-outline' },
  { id: 'audio', label: 'Audio Overview', icon: 'headphones' },
  { id: 'report', label: 'Report', icon: 'file-document-outline' },
];

export function renderStudioContent(
  item: StudioItem,
  onSaveProgress?: (args: {
    itemId: string;
    cards?: FlashCardItem[];
    quiz_attempt?: { score: number; total: number; weak_topics: string[] };
  }) => void,
) {
  if (item.tool === 'flashcards') {
    return (
      <FlashCards
        initialCards={(item.content.cards as FlashCardItem[]) || []}
        onSaveProgress={(cards) => onSaveProgress?.({ itemId: item.id, cards })}
      />
    );
  }
  if (item.tool === 'mindmap') {
    return <MindMap data={item.content as unknown as MindMapData} />;
  }
  if (item.tool === 'infographic') {
    return <Infographic data={item.content as unknown as InfographicData} />;
  }
  if (item.tool === 'formulas') {
    return <FormulaSheet data={item.content as unknown as FormulaSheetData} />;
  }
  if (item.tool === 'audio') {
    return (
      <AudioPlayer
        itemId={item.id}
        hasAudio={Boolean(item.audio_key)}
        turns={(item.content.turns as AudioTurnItem[]) || []}
      />
    );
  }
  if (item.tool === 'quiz') {
    return (
      <Quiz
        questions={(item.content.questions as QuizQuestionItem[]) || []}
        attempts={item.attempts || []}
        onSaveAttempt={(quiz_attempt) =>
          onSaveProgress?.({ itemId: item.id, quiz_attempt })
        }
      />
    );
  }
  return (
    <Report
      data={{
        title: `Report: ${item.scope.label}`,
        markdown: String(item.content.markdown || ''),
      }}
    />
  );
}

export function StudioToolGrid({
  items,
  selectedScopeLabel,
  generating,
  onGenerate,
}: {
  items: StudioItem[];
  selectedScopeLabel: string;
  generating?: boolean;
  onGenerate: (toolId: string) => void;
}) {
  const { tokens, radius } = useTokens();

  return (
    <View style={styles.section}>
      <AppText variant="caption" weight="600" color="muted">
        STUDIO TOOLS · {selectedScopeLabel.toUpperCase()}
      </AppText>
      <View style={styles.tileGrid}>
        {STUDIO_TOOL_BUTTONS.map((tool) => {
          const matching = items.filter((i) => i.tool === tool.id);
          const isGenerating = matching.some((i) => i.status === 'generating');
          const hasStale = matching.some((i) => i.stale);
          const isReady = matching.some((i) => i.status === 'ready');

          return (
            <Pressable
              key={tool.id}
              testID={`studio-tool-tile-${tool.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Generate ${tool.label}`}
              disabled={generating}
              onPress={() => onGenerate(tool.id)}
              style={({ pressed }) => [
                styles.toolTile,
                {
                  backgroundColor: tokens.surface2,
                  borderColor: tokens.border,
                  borderRadius: radius.md,
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={styles.tileTopRow}>
                <View
                  style={[
                    styles.tileIconWrap,
                    { backgroundColor: tokens.primaryContainer, borderRadius: radius.sm },
                  ]}
                >
                  <MaterialCommunityIcons name={tool.icon} size={20} color={tokens.primary} />
                </View>
                {isGenerating ? (
                  <ActivityIndicator size="small" color={tokens.primary} />
                ) : hasStale ? (
                  <AppChip label="Stale" tone="warning" />
                ) : isReady ? (
                  <AppChip label="Ready" tone="success" />
                ) : null}
              </View>
              <AppText variant="small" weight="600" numberOfLines={1}>
                {tool.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function StudioPanel({ deskId }: { deskId: string }) {
  const { tokens, radius } = useTokens();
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
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [editOpen, setEditOpen] = useState(false);
  const [draftTree, setDraftTree] = useState<OutlineChapter[]>([]);

  function toggleChapter(id: string) {
    setExpandedChapters((prev) => ({ ...prev, [id]: !prev[id] }));
  }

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
    ? items?.find((it) => it.id === activeItem.id) ?? activeItem
    : null;

  // Full-height opened Studio Result view with Back button
  if (liveActiveItem && liveActiveItem.status === 'ready') {
    const toolMeta = STUDIO_TOOL_BUTTONS.find((t) => t.id === liveActiveItem.tool);
    return (
      <View style={styles.viewerShell}>
        <View style={[styles.viewerBar, { borderBottomColor: tokens.border }]}>
          <AppButton
            variant="text"
            compact
            icon="arrow-left"
            label="Back"
            testID="studio-viewer-back-btn"
            onPress={() => setActiveItem(null)}
          />
          <View style={styles.viewerMeta}>
            <AppText variant="small" weight="600" numberOfLines={1}>
              {toolMeta?.label ?? liveActiveItem.tool.toUpperCase()}
            </AppText>
            <AppText variant="caption" color="muted" numberOfLines={1}>
              {liveActiveItem.scope.label}
            </AppText>
          </View>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.viewerBody}>
          {renderStudioContent(liveActiveItem, (args) => saveProgressMut.mutate(args))}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
      <StudioToolGrid
        items={items ?? []}
        selectedScopeLabel={selectedScope.label}
        generating={generateMut.isPending}
        onGenerate={(toolId) =>
          generateMut.mutate({
            tool: toolId,
            chapter_id: selectedScope.chapter_id,
            topic_id: selectedScope.topic_id,
            label: selectedScope.label,
          })
        }
      />

      {/* Collapsible Chapter & Topic Tree */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <AppText variant="caption" weight="600" color="muted">
            CHAPTER & TOPIC TREE
          </AppText>
          {(outline?.tree?.length ?? 0) > 0 ? (
            <AppButton variant="text" compact label="Edit" onPress={openOutlineEditor} />
          ) : null}
        </View>

        <View style={styles.treeList}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedScope({ chapter_id: '', topic_id: '', label: 'All Sources' })}
            style={[
              styles.treeRow,
              {
                backgroundColor:
                  !selectedScope.chapter_id && !selectedScope.topic_id
                    ? tokens.primaryContainer
                    : tokens.surface2,
                borderColor: tokens.border,
                borderRadius: radius.sm,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="book-open-variant"
              size={18}
              color={!selectedScope.chapter_id ? tokens.primary : tokens.textMuted}
            />
            <AppText
              variant="small"
              weight={!selectedScope.chapter_id ? '600' : '400'}
              color={!selectedScope.chapter_id ? 'primary' : 'default'}
            >
              All Sources
            </AppText>
          </Pressable>

          {(outline?.tree ?? []).map((ch) => {
            const isChSelected =
              selectedScope.chapter_id === ch.id && !selectedScope.topic_id;
            const expanded = Boolean(expandedChapters[ch.id]);
            const hasTopics = (ch.topics?.length ?? 0) > 0;
            return (
              <View key={ch.id} style={styles.chapterGroup}>
                <View
                  style={[
                    styles.treeRow,
                    {
                      backgroundColor: isChSelected ? tokens.primaryContainer : tokens.surface2,
                      borderColor: tokens.border,
                      borderRadius: radius.sm,
                    },
                  ]}
                >
                  {hasTopics ? (
                    <Pressable
                      accessibilityLabel={`Toggle ${ch.title} topics`}
                      onPress={() => toggleChapter(ch.id)}
                      style={styles.chevronBtn}
                    >
                      <MaterialCommunityIcons
                        name={expanded ? 'chevron-down' : 'chevron-right'}
                        size={18}
                        color={tokens.textMuted}
                      />
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={styles.chapterLabelBtn}
                    onPress={() =>
                      setSelectedScope({ chapter_id: ch.id, topic_id: '', label: ch.title })
                    }
                  >
                    <AppText
                      variant="small"
                      weight={isChSelected ? '600' : '400'}
                      color={isChSelected ? 'primary' : 'default'}
                      numberOfLines={1}
                    >
                      {ch.title}
                    </AppText>
                    <AppText variant="caption" color="muted">
                      p.{ch.page_start}-{ch.page_end}
                    </AppText>
                  </Pressable>
                </View>

                {expanded && hasTopics ? (
                  <View style={styles.topicChildren}>
                    {ch.topics.map((tp) => {
                      const isTpSelected = selectedScope.topic_id === tp.id;
                      return (
                        <Pressable
                          key={tp.id}
                          onPress={() =>
                            setSelectedScope({
                              chapter_id: ch.id,
                              topic_id: tp.id,
                              label: `${ch.title} > ${tp.title}`,
                            })
                          }
                          style={[
                            styles.topicRow,
                            {
                              backgroundColor: isTpSelected
                                ? tokens.primaryContainer
                                : 'transparent',
                              borderRadius: radius.sm,
                            },
                          ]}
                        >
                          <AppText
                            variant="caption"
                            color={isTpSelected ? 'primary' : 'muted'}
                            numberOfLines={1}
                          >
                            • {tp.title} (p.{tp.page_start})
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* Saved Studio Items */}
      <View style={styles.section}>
        <AppText variant="caption" weight="600" color="muted">
          SAVED ITEMS {items && items.length > 0 ? `(${items.length})` : ''}
        </AppText>

        {isLoading ? (
          <Skeleton label="Loading Studio items..." />
        ) : isError ? (
          <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon="auto-fix"
            title="No Studio items yet"
            description="Tap a tool above to generate Flash Cards, a Mind Map, Quiz, or Report."
          />
        ) : (
          <View style={styles.itemsList}>
            {items.map((item) => {
              const meta = STUDIO_TOOL_BUTTONS.find((t) => t.id === item.tool);
              return (
                <AppCard
                  key={item.id}
                  testID={`studio-saved-item-${item.tool}-${item.id}`}
                  accessibilityLabel={`${meta?.label ?? item.tool} saved item`}
                  onPress={item.status === 'ready' ? () => setActiveItem(item) : undefined}
                >
                  <View style={styles.itemRow}>
                    <MaterialCommunityIcons
                      name={meta?.icon ?? 'star-four-points-outline'}
                      size={20}
                      color={tokens.primary}
                    />
                    <View style={styles.itemInfo}>
                      <AppText variant="small" weight="600" numberOfLines={1}>
                        {meta?.label ?? item.tool.toUpperCase()} · {item.scope.label}
                      </AppText>
                      <AppText variant="caption" color="muted">
                        {item.status === 'generating' ? 'Generating...' : item.model || 'studio'}
                      </AppText>
                    </View>
                    {item.status === 'generating' ? (
                      <ActivityIndicator size="small" color={tokens.primary} />
                    ) : item.stale ? (
                      <AppChip label="Stale" tone="warning" />
                    ) : item.status === 'failed' ? (
                      <AppChip label="Failed" tone="danger" />
                    ) : null}
                    {item.stale || item.status === 'failed' ? (
                      <AppButton
                        variant="outline"
                        compact
                        label="Retry"
                        onPress={() => regenerateMut.mutate(item.id)}
                      />
                    ) : null}
                    <AppButton
                      variant="icon"
                      icon="delete-outline"
                      danger
                      accessibilityLabel={`Delete ${item.tool}`}
                      disabled={deleteStudioMut.isPending}
                      onPress={() => {
                        if (activeItem?.id === item.id) setActiveItem(null);
                        deleteStudioMut.mutate(item.id);
                      }}
                    />
                  </View>
                </AppCard>
              );
            })}
          </View>
        )}
      </View>

      {/* Outline Editor Dialog */}
      <AppDialog
        visible={editOpen}
        onDismiss={() => setEditOpen(false)}
        title="Edit Chapter Outline"
        maxWidth={560}
        actions={
          <View style={styles.dialogActions}>
            <AppButton variant="text" label="Cancel" onPress={() => setEditOpen(false)} />
            <AppButton
              variant="filled"
              label="Save Outline"
              loading={updateOutlineMut.isPending}
              onPress={saveOutlineEdits}
            />
          </View>
        }
      >
        <ScrollView style={styles.dialogScroll}>
          <View style={styles.dialogBody}>
            {draftTree.map((ch, idx) => (
              <AppCard key={ch.id}>
                <View style={styles.editChapterBox}>
                  <TextInput
                    label={`Chapter ${idx + 1} title`}
                    mode="outlined"
                    dense
                    value={ch.title}
                    onChangeText={(t) => renameChapter(idx, t)}
                  />
                  <View style={styles.pageRow}>
                    <TextInput
                      label="Start"
                      mode="outlined"
                      dense
                      keyboardType="numeric"
                      value={String(ch.page_start)}
                      onChangeText={(v) => updateChapterPages(idx, v, String(ch.page_end))}
                      style={styles.pageInput}
                    />
                    <TextInput
                      label="End"
                      mode="outlined"
                      dense
                      keyboardType="numeric"
                      value={String(ch.page_end)}
                      onChangeText={(v) => updateChapterPages(idx, String(ch.page_start), v)}
                      style={styles.pageInput}
                    />
                  </View>
                  <View style={styles.editBtns}>
                    <AppButton
                      variant="outline"
                      compact
                      label="Split"
                      disabled={ch.page_end <= ch.page_start}
                      onPress={() => splitChapter(idx)}
                    />
                    <AppButton
                      variant="outline"
                      compact
                      label="Merge Next"
                      disabled={idx + 1 >= draftTree.length}
                      onPress={() => mergeWithNext(idx)}
                    />
                  </View>
                </View>
              </AppCard>
            ))}
          </View>
        </ScrollView>
      </AppDialog>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  panel: { padding: 12, gap: 16, paddingBottom: 28 },
  viewerShell: { flex: 1 },
  viewerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  viewerMeta: { flex: 1, minWidth: 0 },
  viewerBody: { padding: 14, gap: 12, paddingBottom: 32 },
  section: { gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolTile: {
    width: '48.5%',
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  tileIconWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  treeList: { gap: 6 },
  chapterGroup: { gap: 4 },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    minHeight: 42,
  },
  chevronBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterLabelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
  },
  topicChildren: { paddingLeft: 26, gap: 4 },
  topicRow: { paddingHorizontal: 10, paddingVertical: 6 },
  itemsList: { gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemInfo: { flex: 1, minWidth: 0, gap: 2 },
  dialogScroll: { maxHeight: 380 },
  dialogBody: { gap: 10 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  editChapterBox: { gap: 8 },
  pageRow: { flexDirection: 'row', gap: 8 },
  pageInput: { flex: 1 },
  editBtns: { flexDirection: 'row', gap: 8 },
});
