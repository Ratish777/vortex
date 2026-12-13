import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeskLayout } from '../../../components/desk/DeskLayout';
import { SettingsPopup } from '../../../components/settings/SettingsPopup';
import { AppButton } from '../../../components/ui/AppButton';
import { AppChip } from '../../../components/ui/AppChip';
import { AppDialog, ConfirmDialog } from '../../../components/ui/AppDialog';
import { AppMenu } from '../../../components/ui/AppMenu';
import { AppText } from '../../../components/ui/AppText';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/Toast';
import { useDeleteDesk, useDesk, useUpdateDesk } from '../../../hooks/useDesks';
import { useTokens } from '../../../theme/useTokens';

const PRESET_EMOJIS = ['📘', '🤖', '📐', '🧬', '💻', '🔒', '⚛️', '📊', '🌍', '🎨', '🧠', '📝'];

export default function DeskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { tokens, radius } = useTokens();
  const { showToast } = useToast();
  const deskId = id ?? '';

  const { data: desk, isLoading, isError, error, refetch } = useDesk(deskId);
  const updateDeskMut = useUpdateDesk();
  const deleteDeskMut = useDeleteDesk();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('📘');
  const [draftCategory, setDraftCategory] = useState('');

  function openEdit() {
    setDraftTitle(desk?.title ?? '');
    setDraftEmoji(desk?.emoji || '📘');
    setDraftCategory(desk?.category || '');
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!draftTitle.trim() || !deskId) return;
    await updateDeskMut.mutateAsync({
      id: deskId,
      title: draftTitle.trim(),
      emoji: draftEmoji.trim() || '📘',
      category: draftCategory.trim(),
    });
    setEditOpen(false);
    showToast('Desk updated');
  }

  async function handleDeleteDesk() {
    if (!deskId) return;
    await deleteDeskMut.mutateAsync(deskId);
    setDeleteConfirmOpen(false);
    showToast('Desk deleted');
    router.replace('/(main)');
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: tokens.background }]}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      <SafeAreaView
        style={[styles.screen, { backgroundColor: tokens.background }]}
        edges={['top']}
      >
      <View
        style={[
          styles.topBar,
          { backgroundColor: tokens.surface, borderBottomColor: tokens.border },
        ]}
      >
        <View style={styles.leftRow}>
          <AppButton
            variant="icon"
            icon="arrow-left"
            testID="desk-back-button"
            accessibilityLabel="Back to dashboard"
            onPress={() => router.back()}
          />
          <AppText variant="title" style={styles.headerEmoji}>
            {desk?.emoji || '📘'}
          </AppText>
          <AppText variant="body" weight="600" numberOfLines={1} style={styles.title} testID="desk-header-title">
            {desk?.title ?? 'Desk'}
          </AppText>
          {desk?.category ? <AppChip label={desk.category} tone="accent" /> : null}
          {desk ? (
            <AppChip
              label={`${desk.source_count} ${desk.source_count === 1 ? 'source' : 'sources'}`}
              tone="neutral"
            />
          ) : null}
        </View>

        <View style={styles.rightRow}>
          <AppButton
            variant="icon"
            icon="cog-outline"
            testID="desk-settings-button"
            accessibilityLabel="Settings"
            onPress={() => setSettingsOpen(true)}
          />
          <AppMenu
            renderAnchor={(openMenu) => (
              <AppButton
                variant="icon"
                icon="dots-vertical"
                testID="desk-options-button"
                accessibilityLabel="Desk options"
                onPress={openMenu}
              />
            )}
            items={[
              {
                label: 'Rename & emoji',
                icon: 'pencil-outline',
                onPress: openEdit,
              },
              {
                label: desk?.archived ? 'Unarchive Desk' : 'Archive Desk',
                icon: desk?.archived ? 'archive-arrow-up-outline' : 'archive-outline',
                onPress: async () => {
                  if (!desk) return;
                  await updateDeskMut.mutateAsync({
                    id: desk.id,
                    archived: !desk.archived,
                  });
                  showToast(desk.archived ? 'Desk restored' : 'Desk archived');
                },
              },
              {
                label: 'Delete Desk',
                icon: 'delete-outline',
                danger: true,
                onPress: () => setDeleteConfirmOpen(true),
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.body}>
        {isLoading ? (
          <View style={styles.statePad}>
            <Skeleton label="Loading Desk..." />
          </View>
        ) : isError ? (
          <View style={styles.statePad}>
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          </View>
        ) : (
          <DeskLayout deskId={deskId} />
        )}
      </View>

      <SettingsPopup visible={settingsOpen} onDismiss={() => setSettingsOpen(false)} />

      <AppDialog
        visible={editOpen}
        onDismiss={() => setEditOpen(false)}
        title="Edit Desk"
        maxWidth={480}
        actions={
          <View style={styles.dialogActions}>
            <AppButton variant="text" label="Cancel" onPress={() => setEditOpen(false)} />
            <AppButton
              variant="filled"
              label="Save"
              loading={updateDeskMut.isPending}
              disabled={!draftTitle.trim() || updateDeskMut.isPending}
              onPress={saveEdit}
            />
          </View>
        }
      >
        <View style={styles.dialogBody}>
          <View style={styles.editRow}>
            <TextInput
              label="Emoji"
              mode="outlined"
              value={draftEmoji}
              onChangeText={(t) => setDraftEmoji(t.slice(0, 4))}
              style={styles.emojiInput}
              contentStyle={styles.emojiContent}
            />
            <TextInput
              label="Desk name"
              mode="outlined"
              value={draftTitle}
              onChangeText={setDraftTitle}
              style={styles.flex1}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiRow}>
            {PRESET_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => setDraftEmoji(e)}
                style={[
                  styles.emojiChip,
                  {
                    backgroundColor: draftEmoji === e ? tokens.primaryContainer : tokens.surface2,
                    borderColor: draftEmoji === e ? tokens.primary : tokens.border,
                    borderRadius: radius.sm,
                  },
                ]}
              >
                <AppText variant="body">{e}</AppText>
              </Pressable>
            ))}
          </ScrollView>
          <TextInput
            label="Category (optional)"
            mode="outlined"
            value={draftCategory}
            onChangeText={setDraftCategory}
          />
        </View>
      </AppDialog>

      <ConfirmDialog
        visible={deleteConfirmOpen}
        onDismiss={() => setDeleteConfirmOpen(false)}
        title="Delete Desk?"
        message={`Type DELETE to permanently remove "${desk?.title ?? 'this Desk'}" and all uploaded sources, embeddings, and Studio items.`}
        confirmLabel="Delete"
        danger
        confirmWord="DELETE"
        loading={deleteDeskMut.isPending}
        onConfirm={handleDeleteDesk}
      />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerEmoji: { fontSize: 20 },
  title: { flexShrink: 1 },
  body: { flex: 1 },
  statePad: { flex: 1, padding: 16, justifyContent: 'center' },
  dialogBody: { gap: 12 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  editRow: { flexDirection: 'row', gap: 10 },
  emojiInput: { width: 72 },
  emojiContent: { textAlign: 'center', fontSize: 22 },
  flex1: { flex: 1 },
  emojiRow: { gap: 6 },
  emojiChip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
