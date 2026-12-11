import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  IconButton,
  Menu,
  Portal,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ErrorState } from '../../../components/common/ErrorState';
import { AmbientBackdrop } from '../../../components/common/GlassCard';
import { Skeleton } from '../../../components/common/Skeleton';
import { DeskLayout } from '../../../components/desk/DeskLayout';
import { SettingsPopup } from '../../../components/settings/SettingsPopup';
import { useDeleteDesk, useDesk, useUpdateDesk } from '../../../hooks/useDesks';
import { getVortexPalette, glassDialogStyle } from '../../../lib/theme';

const PRESET_EMOJIS = ['📘', '🤖', '📐', '🧬', '💻', '🔒', '⚛️', '📊', '🌍', '🎨', '🧠', '📝'];

export default function DeskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const deskId = id ?? '';

  const { data: desk, isLoading, isError, error, refetch } = useDesk(deskId);
  const updateDeskMut = useUpdateDesk();
  const deleteDeskMut = useDeleteDesk();

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('📘');
  const [draftCategory, setDraftCategory] = useState('');

  function openEdit() {
    setMenuOpen(false);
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
  }

  async function handleDeleteDesk() {
    setMenuOpen(false);
    if (!deskId) return;
    await deleteDeskMut.mutateAsync(deskId);
    router.replace('/(main)');
  }

  return (
    <AmbientBackdrop>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={[styles.topBar, { borderBottomColor: palette.glassBorder }]}>
          <View style={styles.leftRow}>
            <Pressable
              onPress={() => router.back()}
              accessibilityLabel="Back to dashboard"
              style={({ pressed }) => [
                styles.iconPill,
                { backgroundColor: palette.pillBg },
                pressed && { opacity: 0.75 },
              ]}
            >
              <IconButton icon="arrow-left" size={19} iconColor={palette.textPrimary} style={{ margin: 0 }} />
            </Pressable>

            <Text style={styles.headerEmoji}>{desk?.emoji || '📘'}</Text>
            <Text
              variant="titleMedium"
              numberOfLines={1}
              style={[styles.title, { color: palette.textPrimary }]}
            >
              {desk?.title ?? 'Desk'}
            </Text>
            {desk?.category ? (
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: palette.pillBg, borderColor: palette.glassBorder },
                ]}
              >
                <Text variant="labelSmall" style={{ color: palette.accentTeal, fontWeight: '600' }}>
                  {desk.category}
                </Text>
              </View>
            ) : null}
            {desk ? (
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: palette.pillBg, borderColor: palette.glassBorder },
                ]}
              >
                <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                  {desk.source_count} {desk.source_count === 1 ? 'source' : 'sources'}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.rightRow}>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              accessibilityLabel="Settings"
              style={({ pressed }) => [
                styles.iconPill,
                { backgroundColor: palette.pillBg },
                pressed && { opacity: 0.75 },
              ]}
            >
              <MaterialCommunityIcons name="cog-outline" size={18} color={palette.textPrimary} />
            </Pressable>

            <Menu
              visible={menuOpen}
              onDismiss={() => setMenuOpen(false)}
              anchor={
                <Pressable
                  onPress={() => setMenuOpen(true)}
                  accessibilityLabel="Desk menu"
                  style={({ pressed }) => [
                    styles.iconPill,
                    { backgroundColor: palette.pillBg },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <IconButton
                    icon="dots-vertical"
                    size={19}
                    iconColor={palette.textPrimary}
                    style={{ margin: 0 }}
                  />
                </Pressable>
              }
            >
              <Menu.Item leadingIcon="pencil-outline" onPress={openEdit} title="Edit Desk & emoji" />
              <Menu.Item
                leadingIcon="delete-outline"
                onPress={handleDeleteDesk}
                title="Delete Desk"
              />
            </Menu>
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

        <Portal>
          <Dialog
            visible={editOpen}
            onDismiss={() => setEditOpen(false)}
            style={glassDialogStyle(palette, 480)}
          >
            <Dialog.Title>Edit Desk</Dialog.Title>
            <Dialog.Content style={{ gap: 12 }}>
              <View style={styles.editRow}>
                <TextInput
                  label="Emoji"
                  mode="outlined"
                  value={draftEmoji}
                  onChangeText={(t) => setDraftEmoji(t.slice(0, 4))}
                  style={{ width: 72 }}
                  contentStyle={{ textAlign: 'center', fontSize: 22 }}
                  outlineStyle={{ borderRadius: 12 }}
                />
                <TextInput
                  label="Desk name"
                  mode="outlined"
                  value={draftTitle}
                  onChangeText={setDraftTitle}
                  style={{ flex: 1 }}
                  outlineStyle={{ borderRadius: 12 }}
                />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {PRESET_EMOJIS.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => setDraftEmoji(e)}
                    style={[
                      styles.emojiChip,
                      {
                        backgroundColor: draftEmoji === e ? palette.glassIndigo : palette.pillBg,
                        borderColor: draftEmoji === e ? palette.accentIndigo : palette.glassBorder,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18 }}>{e}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput
                label="Category (optional)"
                mode="outlined"
                value={draftCategory}
                onChangeText={setDraftCategory}
                outlineStyle={{ borderRadius: 12 }}
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setEditOpen(false)}>Cancel</Button>
              <Button
                mode="contained"
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={{ borderRadius: 999 }}
                loading={updateDeskMut.isPending}
                disabled={!draftTitle.trim() || updateDeskMut.isPending}
                onPress={saveEdit}
              >
                Save
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </SafeAreaView>
    </AmbientBackdrop>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEmoji: {
    fontSize: 22,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
  metaPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  body: { flex: 1 },
  statePad: { padding: 16 },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emojiChip: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
