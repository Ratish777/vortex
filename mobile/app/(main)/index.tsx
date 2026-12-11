import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, Chip, Dialog, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { AmbientBackdrop } from '../../components/common/GlassCard';
import { Skeleton } from '../../components/common/Skeleton';
import { VortexLogo } from '../../components/common/VortexLogo';
import { DeskCard, DeskGridSpacer } from '../../components/dashboard/DeskCard';
import { DeskRow } from '../../components/dashboard/DeskRow';
import { SearchBar } from '../../components/dashboard/SearchBar';
import { ViewToggle } from '../../components/dashboard/ViewToggle';
import { SettingsPopup } from '../../components/settings/SettingsPopup';
import {
  useCreateDesk,
  useDeleteDesk,
  useDesks,
  useUpdateDesk,
} from '../../hooks/useDesks';
import { fetchSettings, updateSettings, type Desk } from '../../lib/api';
import { cache } from '../../lib/cache';
import { flushOutbox } from '../../lib/outbox';
import { getVortexPalette, glassDialogStyle } from '../../lib/theme';
import { useAppStore } from '../../stores/useAppStore';

type GridItem = Desk | { id: string; __spacer: true };

const PRESET_EMOJIS = ['📘', '🤖', '📐', '🧬', '💻', '🔒', '⚛️', '📊', '🌍', '🎨', '🧠', '📝'];
const DEFAULT_CATEGORIES = ['Math', 'Science'];

export default function DashboardScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { width } = useWindowDimensions();
  const router = useRouter();
  const isWide = width >= 920;

  const user = useAppStore((s) => s.user);
  const userId = user?.uid ?? 'anon';
  const userName = user?.name || user?.email || 'User';
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [savedCategories, setSavedCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const catScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const catScrollXRef = useRef(0);

  // Create / Edit Desk modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDesk, setEditingDesk] = useState<Desk | null>(null);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('📘');
  const [description, setDescription] = useState('');
  const [deskCategory, setDeskCategory] = useState('');
  const [inlineCategory, setInlineCategory] = useState('');

  // Standalone "+ Category" dialog
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Settings popup & First-run privacy dialog
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const { data: settingsData } = useQuery({
    queryKey: ['settings', userId],
    queryFn: fetchSettings,
    enabled: userId !== 'anon',
  });

  useEffect(() => {
    if (userId === 'anon') return;
    flushOutbox(userId).catch(() => {});
    cache.get<boolean>(`${userId}:privacy_seen`).then((seen) => {
      if (!seen && settingsData && !settingsData.privacy_accepted) {
        setPrivacyOpen(true);
      }
    });
    cache.get<string[]>(`${userId}:categories`).then((cats) => {
      if (Array.isArray(cats) && cats.length > 0) {
        setSavedCategories(cats);
      }
    });
  }, [settingsData, userId]);

  async function persistCategories(next: string[]) {
    const clean = Array.from(new Set(next.map((c) => c.trim()).filter(Boolean)));
    setSavedCategories(clean);
    if (userId !== 'anon') {
      await cache.set(`${userId}:categories`, clean).catch(() => {});
    }
  }

  async function acceptPrivacy(localOnly: boolean) {
    setPrivacyOpen(false);
    if (userId !== 'anon') {
      await cache.set(`${userId}:privacy_seen`, true);
    }
    try {
      await updateSettings({ privacy_accepted: true, local_only: localOnly });
    } catch {
      // Continue cleanly even if offline.
    }
  }

  // Always fetch all Desks for the user so categories & counts stay accurate, then filter smoothly.
  const { data: allDesks, isLoading, isError, error, refetch } = useDesks(query);
  const createDesk = useCreateDesk();
  const updateDeskMut = useUpdateDesk();
  const deleteDesk = useDeleteDesk();

  const categories = useMemo(() => {
    const deskCats = (allDesks ?? []).map((d) => (d.category || '').trim()).filter(Boolean);
    return Array.from(new Set([...savedCategories, ...deskCats]));
  }, [allDesks, savedCategories]);

  const filteredDesks = useMemo(() => {
    const list = allDesks ?? [];
    if (!selectedCategory) return list;
    return list.filter(
      (d) => (d.category || '').trim().toLowerCase() === selectedCategory.toLowerCase(),
    );
  }, [allDesks, selectedCategory]);

  const numColumns =
    width >= 1360 ? 5 : width >= 1060 ? 4 : width >= 760 ? 3 : width >= 500 ? 2 : 1;

  const tileData = useMemo<GridItem[]>(() => {
    if (filteredDesks.length === 0) return [];
    const base: GridItem[] = [...filteredDesks];
    const rem = base.length % numColumns;
    if (rem !== 0) {
      for (let i = 0; i < numColumns - rem; i += 1) {
        base.push({ id: `__spacer_${i}`, __spacer: true });
      }
    }
    return base;
  }, [filteredDesks, numColumns]);

  function openNewDeskModal() {
    setEditingDesk(null);
    setTitle('');
    setEmoji('📘');
    setDescription('');
    setDeskCategory(selectedCategory);
    setInlineCategory('');
    setModalOpen(true);
  }

  function openEditDeskModal(desk: Desk) {
    setEditingDesk(desk);
    setTitle(desk.title);
    setEmoji(desk.emoji || '📘');
    setDescription(desk.description || '');
    setDeskCategory(desk.category || '');
    setInlineCategory('');
    setModalOpen(true);
  }

  async function addCategoryInline() {
    const clean = inlineCategory.trim();
    if (!clean) return;
    await persistCategories([...categories, clean]);
    setDeskCategory(clean);
    setInlineCategory('');
  }

  async function handleAddCategoryStandalone() {
    const clean = newCategoryName.trim();
    if (!clean) return;
    await persistCategories([...categories, clean]);
    setSelectedCategory(clean);
    setNewCategoryName('');
    setCategoryModalOpen(false);
  }

  async function handleRemoveCategory(cat: string) {
    const next = savedCategories.filter((c) => c.toLowerCase() !== cat.toLowerCase());
    await persistCategories(next);
    if (selectedCategory.toLowerCase() === cat.toLowerCase()) {
      setSelectedCategory('');
    }
  }

  async function handleSaveDesk() {
    if (!title.trim()) return;
    const finalCat = deskCategory.trim();
    if (finalCat && !categories.includes(finalCat)) {
      await persistCategories([...categories, finalCat]);
    }
    if (editingDesk) {
      await updateDeskMut.mutateAsync({
        id: editingDesk.id,
        title: title.trim(),
        description: description.trim(),
        emoji: emoji.trim() || '📘',
        category: finalCat,
      });
    } else {
      await createDesk.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        emoji: emoji.trim() || '📘',
        category: finalCat,
      });
    }
    setModalOpen(false);
  }

  const avatarInitial = (userName[0] || 'V').toUpperCase();
  const horizontalPad = isWide ? 24 : 14;
  // Cap visible category strip to max ~4 pills; Flexbox flexShrink prevents overlap with Search.
  const canSlideCats = categories.length >= 4;

  function slideCategories(delta: number) {
    const nextX = Math.max(0, catScrollXRef.current + delta);
    catScrollXRef.current = nextX;
    catScrollRef.current?.scrollTo({ x: nextX, animated: true });
  }

  return (
    <AmbientBackdrop>
      <SafeAreaView style={styles.screen} edges={['top']}>
        {/* Full-screen Google NotebookLM style top bar */}
        <View
          style={[
            styles.topBar,
            {
              paddingHorizontal: horizontalPad,
              borderBottomColor: palette.glassBorder,
            },
          ]}
        >
          <View style={styles.topLeft}>
            <VortexLogo size={32} />
            {isWide ? (
              <View style={styles.catBarGroup}>
                {canSlideCats ? (
                  <Pressable
                    onPress={() => slideCategories(-140)}
                    accessibilityLabel="Previous categories"
                    style={({ pressed }) => [
                      styles.slideArrow,
                      { backgroundColor: palette.pillBg },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <MaterialCommunityIcons name="chevron-left" size={16} color={palette.textSecondary} />
                  </Pressable>
                ) : null}

                <View style={[styles.catScrollBox, { maxWidth: 410 }]}>
                  <ScrollView
                    ref={catScrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    scrollEventThrottle={16}
                    onScroll={(e) => {
                      catScrollXRef.current = e.nativeEvent.contentOffset.x;
                    }}
                    contentContainerStyle={styles.navCats}
                  >
                    <Pressable
                      onPress={() => setSelectedCategory('')}
                      style={[
                        styles.catTab,
                        !selectedCategory && { backgroundColor: palette.pillBg },
                      ]}
                    >
                      <Text
                        variant="labelLarge"
                        numberOfLines={1}
                        style={{
                          color: !selectedCategory ? palette.textPrimary : palette.textSecondary,
                          fontWeight: !selectedCategory ? '600' : '500',
                        }}
                      >
                        All
                      </Text>
                    </Pressable>
                    {categories.map((cat) => {
                      const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setSelectedCategory(active ? '' : cat)}
                          style={[
                            styles.catTab,
                            active && { backgroundColor: palette.pillBg },
                          ]}
                        >
                          <Text
                            variant="labelLarge"
                            numberOfLines={1}
                            style={{
                              color: active ? palette.textPrimary : palette.textSecondary,
                              fontWeight: active ? '600' : '500',
                            }}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {canSlideCats ? (
                  <Pressable
                    onPress={() => slideCategories(140)}
                    accessibilityLabel="Next categories"
                    style={({ pressed }) => [
                      styles.slideArrow,
                      { backgroundColor: palette.pillBg },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <MaterialCommunityIcons name="chevron-right" size={16} color={palette.textSecondary} />
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => setCategoryModalOpen(true)}
                  style={[styles.catAddBtn, { backgroundColor: palette.pillBg, borderColor: palette.glassBorder }]}
                >
                  <MaterialCommunityIcons name="plus" size={15} color={palette.accentTeal} />
                  <Text variant="labelMedium" numberOfLines={1} style={{ color: palette.accentTeal, fontWeight: '600' }}>
                    Categories
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.topRight}>
            {isWide ? (
              <SearchBar value={query} onChangeText={setQuery} style={styles.wideSearch} />
            ) : null}
            <ViewToggle value={viewMode} onChange={setViewMode} />
            <Pressable
              onPress={() => setSettingsOpen(true)}
              accessibilityLabel="Settings"
              style={({ pressed }) => [
                styles.iconCircle,
                { backgroundColor: palette.glass, borderColor: palette.glassBorder },
                pressed && { opacity: 0.75 },
              ]}
            >
              <MaterialCommunityIcons name="cog-outline" size={20} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/(main)/settings/profile')}
              accessibilityLabel="Profile"
              style={({ pressed }) => [
                styles.avatarCircle,
                { backgroundColor: palette.accentIndigo },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text variant="labelLarge" style={[styles.avatarText, { color: palette.onPrimary }]}>
                {avatarInitial}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Mobile / Narrow Search + Categories strip */}
        {!isWide ? (
          <View style={[styles.narrowFilterWrap, { paddingHorizontal: horizontalPad }]}>
            <SearchBar value={query} onChangeText={setQuery} />
            <View style={styles.catBarGroup}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flex: 1 }}
                contentContainerStyle={styles.navCats}
              >
                <Chip selected={!selectedCategory} compact onPress={() => setSelectedCategory('')}>
                  All
                </Chip>
                {categories.map((cat) => (
                  <Chip
                    key={cat}
                    compact
                    selected={selectedCategory.toLowerCase() === cat.toLowerCase()}
                    onPress={() =>
                      setSelectedCategory(
                        selectedCategory.toLowerCase() === cat.toLowerCase() ? '' : cat,
                      )
                    }
                  >
                    {cat}
                  </Chip>
                ))}
              </ScrollView>
              <Chip icon="plus" compact onPress={() => setCategoryModalOpen(true)}>
                Categories
              </Chip>
            </View>
          </View>
        ) : null}

        {/* Section Header + + New Desk pill matching Google NotebookLM */}
        <View style={[styles.subHeader, { paddingHorizontal: horizontalPad }]}>
          <View style={styles.subHeaderLeft}>
            <Text variant="headlineSmall" style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {selectedCategory ? selectedCategory : 'My Desks'}
            </Text>
            <View style={[styles.countChip, { backgroundColor: palette.pillBg }]}>
              <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                {filteredDesks.length}
              </Text>
            </View>
            {selectedCategory ? (
              <Pressable
                onPress={() => handleRemoveCategory(selectedCategory)}
                style={[styles.clearCatPill, { backgroundColor: palette.pillBg }]}
              >
                <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                  Remove filter tag ×
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Button
            mode="contained"
            icon="plus"
            onPress={openNewDeskModal}
            buttonColor={palette.accentIndigo}
            textColor={palette.onPrimary}
            style={styles.newDeskBtn}
            contentStyle={styles.newDeskBtnInner}
          >
            New Desk
          </Button>
        </View>

        {/* Full-screen Desks Grid / List */}
        <View style={[styles.body, { paddingHorizontal: horizontalPad }]}>
          {isLoading ? (
            <Skeleton label="Loading your Desks..." />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : filteredDesks.length === 0 ? (
            <EmptyState
              title={
                query || selectedCategory
                  ? 'No matching Desks'
                  : 'No Desks yet'
              }
              description={
                query || selectedCategory
                  ? 'Try another search term or switch categories.'
                  : 'Create your first Desk to start organizing sources, chatting, and generating study tools.'
              }
              actionLabel={query ? undefined : 'New Desk'}
              onAction={query ? undefined : openNewDeskModal}
            />
          ) : viewMode === 'tile' ? (
            <FlatList
              key={`tile-${numColumns}`}
              data={tileData}
              keyExtractor={(item) => item.id}
              numColumns={numColumns}
              columnWrapperStyle={numColumns > 1 ? styles.gridRow : undefined}
              contentContainerStyle={styles.gridContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) =>
                '__spacer' in item ? (
                  <DeskGridSpacer />
                ) : (
                  <DeskCard
                    desk={item as Desk}
                    onPress={() => router.push(`/(main)/desk/${item.id}`)}
                    onEdit={() => openEditDeskModal(item as Desk)}
                    onDelete={() => deleteDesk.mutate(item.id)}
                  />
                )
              }
            />
          ) : (
            <FlatList
              key="list"
              data={filteredDesks}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <DeskRow
                  desk={item}
                  onPress={() => router.push(`/(main)/desk/${item.id}`)}
                  onEdit={() => openEditDeskModal(item)}
                  onDelete={() => deleteDesk.mutate(item.id)}
                />
              )}
            />
          )}
        </View>

        {/* Google-style Settings Popover Menu */}
        <SettingsPopup visible={settingsOpen} onDismiss={() => setSettingsOpen(false)} />

        <Portal>
          {/* New / Edit Desk Modal with Emoji beside Name & Category assignment */}
          <Dialog
            visible={modalOpen}
            onDismiss={() => setModalOpen(false)}
            style={glassDialogStyle(palette, 500)}
          >
            <Dialog.Title>{editingDesk ? 'Edit Desk' : 'New Desk'}</Dialog.Title>
            <Dialog.Content style={styles.dialogContent}>
              <View style={styles.nameEmojiRow}>
                <TextInput
                  label="Emoji"
                  mode="outlined"
                  value={emoji}
                  onChangeText={(t) => setEmoji(t.slice(0, 4))}
                  style={styles.emojiInput}
                  contentStyle={{ textAlign: 'center', fontSize: 22 }}
                  outlineStyle={{ borderRadius: 12 }}
                />
                <TextInput
                  label="Desk Name"
                  mode="outlined"
                  value={title}
                  onChangeText={setTitle}
                  style={{ flex: 1 }}
                  outlineStyle={{ borderRadius: 12 }}
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.emojiStrip}
              >
                {PRESET_EMOJIS.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => setEmoji(e)}
                    style={[
                      styles.emojiChip,
                      {
                        backgroundColor: emoji === e ? palette.glassIndigo : palette.pillBg,
                        borderColor: emoji === e ? palette.accentIndigo : palette.glassBorder,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18 }}>{e}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              <TextInput
                label="Description (optional)"
                mode="outlined"
                value={description}
                onChangeText={setDescription}
                outlineStyle={{ borderRadius: 12 }}
              />

              <Text variant="labelMedium" style={{ color: palette.textSecondary, marginTop: 2 }}>
                Category
              </Text>
              <View style={styles.catChipsWrap}>
                <Chip
                  compact
                  selected={!deskCategory}
                  onPress={() => setDeskCategory('')}
                >
                  None
                </Chip>
                {categories.map((cat) => (
                  <Chip
                    key={cat}
                    compact
                    selected={deskCategory.toLowerCase() === cat.toLowerCase()}
                    onPress={() => setDeskCategory(cat)}
                  >
                    {cat}
                  </Chip>
                ))}
              </View>

              <View style={styles.inlineCatRow}>
                <TextInput
                  label="Add new category (e.g. Math, Biology)"
                  mode="outlined"
                  dense
                  value={inlineCategory}
                  onChangeText={setInlineCategory}
                  onSubmitEditing={addCategoryInline}
                  style={{ flex: 1 }}
                  outlineStyle={{ borderRadius: 12 }}
                />
                <Button
                  mode="outlined"
                  compact
                  disabled={!inlineCategory.trim()}
                  onPress={addCategoryInline}
                  style={{ borderRadius: 999 }}
                >
                  Add
                </Button>
              </View>
            </Dialog.Content>
            <Dialog.Actions style={styles.dialogActions}>
              <Button onPress={() => setModalOpen(false)}>Cancel</Button>
              <Button
                mode="contained"
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={{ borderRadius: 999 }}
                loading={createDesk.isPending || updateDeskMut.isPending}
                disabled={!title.trim() || createDesk.isPending || updateDeskMut.isPending}
                onPress={handleSaveDesk}
              >
                {editingDesk ? 'Save' : 'Create'}
              </Button>
            </Dialog.Actions>
          </Dialog>

          {/* Standalone + Category Modal */}
          <Dialog
            visible={categoryModalOpen}
            onDismiss={() => setCategoryModalOpen(false)}
            style={glassDialogStyle(palette, 420)}
          >
            <Dialog.Title>New Category</Dialog.Title>
            <Dialog.Content>
              <TextInput
                label="Category name (e.g. Maths, Science)"
                mode="outlined"
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                onSubmitEditing={handleAddCategoryStandalone}
                outlineStyle={{ borderRadius: 12 }}
              />
            </Dialog.Content>
            <Dialog.Actions style={styles.dialogActions}>
              <Button onPress={() => setCategoryModalOpen(false)}>Cancel</Button>
              <Button
                mode="contained"
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={{ borderRadius: 999 }}
                disabled={!newCategoryName.trim()}
                onPress={handleAddCategoryStandalone}
              >
                Add Category
              </Button>
            </Dialog.Actions>
          </Dialog>

          {/* First-run privacy notice (F15) */}
          <Dialog
            visible={privacyOpen}
            dismissable={false}
            style={glassDialogStyle(palette)}
          >
            <Dialog.Title>AI Privacy & App Policies</Dialog.Title>
            <Dialog.Content>
              <Text variant="bodyMedium">
                Uploaded study materials and chat questions are sent to the AI providers selected in
                your Settings (Gemini by default). You can switch to Local-Only mode anytime under
                Settings → History and data, or review App Policies under Security & Login.
              </Text>
            </Dialog.Content>
            <Dialog.Actions style={styles.dialogActions}>
              <Button onPress={() => acceptPrivacy(true)}>Use Local-Only</Button>
              <Button
                mode="contained"
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={{ borderRadius: 999 }}
                onPress={() => acceptPrivacy(false)}
              >
                Accept & Continue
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  topLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minWidth: 0,
    overflow: 'hidden',
  },
  catBarGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  catScrollBox: {
    overflow: 'hidden',
    flexShrink: 1,
  },
  slideArrow: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  navCats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    maxWidth: 112,
  },
  catAddBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wideSearch: {
    width: 240,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '700',
  },
  narrowFilterWrap: {
    paddingTop: 10,
    gap: 10,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 18,
    paddingBottom: 14,
    gap: 12,
  },
  subHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sectionTitle: {
    fontWeight: '600',
  },
  countChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  clearCatPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  newDeskBtn: {
    borderRadius: 999,
    justifyContent: 'center',
  },
  newDeskBtnInner: {
    height: 40,
    paddingHorizontal: 6,
  },
  body: {
    flex: 1,
  },
  gridRow: {
    gap: 14,
  },
  gridContent: {
    gap: 14,
    paddingBottom: 32,
  },
  listContent: {
    paddingBottom: 32,
  },
  dialogContent: {
    gap: 12,
  },
  dialogActions: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 8,
  },
  nameEmojiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emojiInput: {
    width: 72,
  },
  emojiStrip: {
    gap: 6,
  },
  emojiChip: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  inlineCatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
