import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  type TextInput as RNTextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VortexLogo } from '../../components/common/VortexLogo';
import { AppSidebar } from '../../components/dashboard/AppSidebar';
import { DeskCard, DeskGridSpacer } from '../../components/dashboard/DeskCard';
import { DeskRow } from '../../components/dashboard/DeskRow';
import { SearchBar } from '../../components/dashboard/SearchBar';
import { ViewToggle } from '../../components/dashboard/ViewToggle';
import { SettingsPopup } from '../../components/settings/SettingsPopup';
import {
  AppButton,
  AppChip,
  AppDialog,
  AppMenu,
  AppText,
  Avatar,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
  useToast,
} from '../../components/ui';
import {
  useCreateDesk,
  useDeleteDesk,
  useDesks,
  useUpdateDesk,
} from '../../hooks/useDesks';
import { fetchSettings, updateSettings, type Desk } from '../../lib/api';
import { signOutUser } from '../../lib/auth';
import { cache } from '../../lib/cache';
import { flushOutbox } from '../../lib/outbox';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';

type GridItem = Desk | { id: string; __spacer: true };

const PRESET_EMOJIS = ['📘', '🤖', '📐', '🧬', '💻', '🔒', '⚛️', '📊', '🌍', '🎨', '🧠', '📝'];
const DEFAULT_CATEGORIES = ['Math', 'Science'];

function greetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardScreen() {
  const { tokens, radius, space } = useTokens();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { showToast } = useToast();

  const isPhone = width < 600;
  const isWide = width >= 1024;
  const [sidebarManual, setSidebarManual] = useState<boolean | null>(null);
  const sidebarCollapsed = sidebarManual ?? !isWide;

  const user = useAppStore((s) => s.user);
  const userId = user?.uid ?? 'anon';
  const userName = user?.name || user?.email?.split('@')[0] || 'Student';
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const setPrefillEmail = useAppStore((s) => s.setPrefillEmail);

  const searchRef = useRef<ComponentRef<typeof RNTextInput> | null>(null);
  const [phoneSearchOpen, setPhoneSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [savedCategories, setSavedCategories] = useState<string[]>(DEFAULT_CATEGORIES);

  // Create / Edit Desk modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDesk, setEditingDesk] = useState<Desk | null>(null);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('📘');
  const [description, setDescription] = useState('');
  const [deskCategory, setDeskCategory] = useState('');
  const [inlineCategory, setInlineCategory] = useState('');

  // Standalone Category modal + Delete confirm + Sign out confirm + Settings + Privacy
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Desk | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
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

  const { data: allDesks, isLoading, isError, error, refetch } = useDesks(query, showArchived);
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

  const contentWidth = isPhone ? width : width - (sidebarCollapsed ? 72 : 280);
  const numColumns = isPhone ? 1 : contentWidth >= 980 ? 3 : contentWidth >= 600 ? 2 : 1;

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
      showToast('Desk updated', 'success');
    } else {
      await createDesk.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        emoji: emoji.trim() || '📘',
        category: finalCat,
      });
      showToast('Desk created', 'success');
    }
    setModalOpen(false);
  }

  async function handleToggleArchive(desk: Desk) {
    await updateDeskMut.mutateAsync({ id: desk.id, archived: !desk.archived });
    showToast(desk.archived ? 'Restored from archive' : 'Desk archived', 'success');
  }

  async function confirmDeleteDesk() {
    if (!deleteTarget) return;
    await deleteDesk.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
    showToast('Desk deleted', 'success');
  }

  async function handleChangeViewMode(mode: 'tile' | 'list') {
    setViewMode(mode);
    if (userId !== 'anon') {
      try {
        const cached = (await cache.get<Record<string, unknown>>(`${userId}:settings_cache`)) ?? {};
        await cache.set(`${userId}:settings_cache`, { ...cached, default_view: mode });
      } catch {}
      updateSettings({ default_view: mode }).catch(() => {});
    }
  }

  async function handleSwitchAccount() {
    setPrefillEmail('');
    await cache.deleteByPrefix(`${userId}:`);
    await signOutUser();
  }

  async function handleSignOutConfirmed() {
    setSignOutOpen(false);
    await cache.deleteByPrefix(`${userId}:`);
    await signOutUser();
  }

  return (
    <View style={[styles.root, { backgroundColor: tokens.background }]}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.shellRow}>
          {!isPhone ? (
            <AppSidebar
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarManual((prev) => !(prev ?? !isWide))}
              onNewDesk={openNewDeskModal}
              onFocusSearch={() => searchRef.current?.focus()}
              showArchived={showArchived}
              onSelectArchived={setShowArchived}
              recentDesks={allDesks ?? []}
              onOpenDesk={(id) => router.push(`/(main)/desk/${id}`)}
              userName={userName}
              userEmail={user?.email || ''}
              onOpenSettings={() => setSettingsOpen(true)}
              onSwitchAccount={handleSwitchAccount}
              onSignOut={() => setSignOutOpen(true)}
            />
          ) : null}

          <View style={styles.main}>
            {/* Phone top app bar */}
            {isPhone ? (
              <View
                style={[
                  styles.phoneBar,
                  {
                    backgroundColor: tokens.surface,
                    borderBottomColor: tokens.border,
                    paddingHorizontal: space.lg,
                    paddingVertical: space.sm,
                  },
                ]}
              >
                <VortexLogo size={30} />
                <View style={[styles.phoneRight, { gap: space.xs }]}>
                  <AppButton
                    variant="icon"
                    icon="magnify"
                    testID="dashboard-search-toggle"
                    accessibilityLabel="Toggle search"
                    onPress={() => setPhoneSearchOpen((v) => !v)}
                  />
                  <AppMenu
                    renderAnchor={(open) => (
                      <Pressable
                        onPress={open}
                        testID="dashboard-profile-menu"
                        accessibilityRole="button"
                        accessibilityLabel="Open profile menu"
                        style={styles.avatarTouch}
                      >
                        <Avatar name={userName} size={34} />
                      </Pressable>
                    )}
                    items={[
                      {
                        label: showArchived ? 'All Desks' : 'Archived Desks',
                        icon: 'archive-outline',
                        testID: 'menu-archived-desks',
                        onPress: () => setShowArchived((v) => !v),
                      },
                      { label: 'Settings', icon: 'cog-outline', testID: 'menu-settings', onPress: () => setSettingsOpen(true) },
                      {
                        label: 'Switch account',
                        icon: 'account-switch-outline',
                        testID: 'menu-switch-account',
                        onPress: handleSwitchAccount,
                      },
                      {
                        label: 'Sign out',
                        icon: 'logout',
                        danger: true,
                        testID: 'menu-sign-out',
                        onPress: () => setSignOutOpen(true),
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            {/* Main content container */}
            <View
              style={[
                styles.mainInner,
                {
                  paddingHorizontal: isPhone ? space.lg : space.xxl,
                  paddingTop: isPhone ? space.lg : space.xl,
                  gap: space.lg,
                },
              ]}
            >
              {/* Greeting header + View toggle */}
              <View style={styles.headerRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="display">
                    {greetingPrefix()}, {userName.split(/\s+/)[0]}
                  </AppText>
                  <AppText variant="small" muted>
                    {showArchived ? 'Archived Desks' : 'Your study Desks'} · {filteredDesks.length}
                  </AppText>
                </View>
                <ViewToggle value={viewMode} onChange={handleChangeViewMode} />
              </View>

              {/* Search pill + category filter row */}
              {(!isPhone || phoneSearchOpen || query.length > 0) ? (
                <SearchBar
                  inputRef={searchRef}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search Desks..."
                />
              ) : null}

              <View style={[styles.catsRow, { gap: space.sm }]}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: space.sm, alignItems: 'center' }}
                  style={{ flex: 1 }}
                >
                  <AppChip
                    label="All"
                    selected={!selectedCategory}
                    onPress={() => setSelectedCategory('')}
                  />
                  {categories.map((cat) => {
                    const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <AppChip
                        key={cat}
                        label={cat}
                        selected={active}
                        onPress={() => setSelectedCategory(active ? '' : cat)}
                      />
                    );
                  })}
                  <AppChip
                    label="New category"
                    icon="plus"
                    onPress={() => setCategoryModalOpen(true)}
                  />
                </ScrollView>
              </View>

              {/* Body list / grid / loading / empty */}
              <View style={styles.listArea}>
                {isLoading ? (
                  <View style={{ gap: space.md }}>
                    <Skeleton rows={3} label="Loading Desks..." />
                    <Skeleton rows={3} />
                  </View>
                ) : isError ? (
                  <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
                ) : filteredDesks.length === 0 ? (
                  <EmptyState
                    testID="dashboard-empty-state"
                    actionTestID="dashboard-empty-create-btn"
                    icon={showArchived ? 'archive-outline' : 'notebook-outline'}
                    title={
                      showArchived
                        ? 'No archived Desks'
                        : query || selectedCategory
                          ? 'No matching Desks'
                          : 'Welcome to Vortex'
                    }
                    description={
                      showArchived
                        ? 'Desks you archive will stay safely tucked here.'
                        : query || selectedCategory
                          ? 'Try a different keyword or clear the category filter.'
                          : 'Create your first Desk to organize textbooks, ask grounded questions, and generate study tools.'
                    }
                    actionLabel={!showArchived && !query ? 'Create your first Desk' : undefined}
                    onAction={!showArchived && !query ? openNewDeskModal : undefined}
                  />
                ) : viewMode === 'tile' ? (
                  <FlatList
                    key={`tile-${numColumns}`}
                    data={tileData}
                    keyExtractor={(item) => item.id}
                    numColumns={numColumns}
                    columnWrapperStyle={numColumns > 1 ? { gap: space.lg } : undefined}
                    contentContainerStyle={{ gap: space.lg, paddingBottom: 96 }}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item }) =>
                      '__spacer' in item ? (
                        <DeskGridSpacer />
                      ) : (
                        <DeskCard
                          desk={item as Desk}
                          onPress={() => router.push(`/(main)/desk/${item.id}`)}
                          onRename={() => openEditDeskModal(item as Desk)}
                          onArchive={() => handleToggleArchive(item as Desk)}
                          onDelete={() => setDeleteTarget(item as Desk)}
                        />
                      )
                    }
                  />
                ) : (
                  <FlatList
                    key="list"
                    data={filteredDesks}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={{ paddingBottom: 96 }}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item }) => (
                      <DeskRow
                        desk={item}
                        onPress={() => router.push(`/(main)/desk/${item.id}`)}
                        onRename={() => openEditDeskModal(item)}
                        onArchive={() => handleToggleArchive(item)}
                        onDelete={() => setDeleteTarget(item)}
                      />
                    )}
                  />
                )}
              </View>
            </View>

            {/* Phone Floating New Desk Button */}
            {isPhone ? (
              <View style={[styles.fabWrap, { right: space.lg, bottom: space.lg }]}>
                <AppButton
                  variant="filled"
                  icon="plus"
                  label="New Desk"
                  testID="dashboard-new-desk-fab"
                  accessibilityLabel="New Desk"
                  onPress={openNewDeskModal}
                  style={{ borderRadius: radius.pill }}
                />
              </View>
            ) : null}
          </View>
        </View>

        <SettingsPopup visible={settingsOpen} onDismiss={() => setSettingsOpen(false)} />

        {/* New / Edit Desk Dialog */}
        <AppDialog
          visible={modalOpen}
          onDismiss={() => setModalOpen(false)}
          title={editingDesk ? 'Edit Desk' : 'New Desk'}
          maxWidth={500}
          actions={
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <AppButton variant="text" label="Cancel" testID="desk-modal-cancel-btn" onPress={() => setModalOpen(false)} />
              <AppButton
                variant="filled"
                label={editingDesk ? 'Save' : 'Create'}
                testID="desk-modal-save-btn"
                loading={createDesk.isPending || updateDeskMut.isPending}
                disabled={!title.trim() || createDesk.isPending || updateDeskMut.isPending}
                onPress={handleSaveDesk}
              />
            </View>
          }
        >
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <TextInput
                label="Emoji"
                mode="outlined"
                value={emoji}
                onChangeText={(t) => setEmoji(t.slice(0, 4))}
                style={{ width: 68 }}
                contentStyle={{ textAlign: 'center', fontSize: 22 }}
                outlineStyle={{ borderRadius: radius.md }}
              />
              <TextInput
                label="Desk Name"
                mode="outlined"
                value={title}
                onChangeText={setTitle}
                testID="desk-modal-title-input"
                accessibilityLabel="Desk Name"
                style={{ flex: 1 }}
                outlineStyle={{ borderRadius: radius.md }}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: space.xs }}
            >
              {PRESET_EMOJIS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => setEmoji(e)}
                  accessibilityRole="button"
                  accessibilityLabel={`Choose emoji ${e}`}
                  style={[
                    styles.emojiChip,
                    {
                      backgroundColor: emoji === e ? tokens.primaryContainer : tokens.surface2,
                      borderColor: emoji === e ? tokens.primary : tokens.border,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <AppText variant="body">{e}</AppText>
                </Pressable>
              ))}
            </ScrollView>

            <TextInput
              label="Description (optional)"
              mode="outlined"
              value={description}
              onChangeText={setDescription}
              testID="desk-modal-desc-input"
              accessibilityLabel="Description"
              outlineStyle={{ borderRadius: radius.md }}
            />

            <AppText variant="caption" muted>
              Category
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              <AppChip label="None" selected={!deskCategory} onPress={() => setDeskCategory('')} />
              {categories.map((cat) => (
                <AppChip
                  key={cat}
                  label={cat}
                  selected={deskCategory.toLowerCase() === cat.toLowerCase()}
                  onPress={() => setDeskCategory(cat)}
                />
              ))}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <TextInput
                label="Add new category"
                mode="outlined"
                dense
                value={inlineCategory}
                onChangeText={setInlineCategory}
                onSubmitEditing={addCategoryInline}
                style={{ flex: 1 }}
                outlineStyle={{ borderRadius: radius.md }}
              />
              <AppButton
                variant="outline"
                compact
                label="Add"
                disabled={!inlineCategory.trim()}
                onPress={addCategoryInline}
              />
            </View>
          </View>
        </AppDialog>

        {/* New Category Dialog */}
        <AppDialog
          visible={categoryModalOpen}
          onDismiss={() => setCategoryModalOpen(false)}
          title="New Category"
          maxWidth={400}
          actions={
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <AppButton variant="text" label="Cancel" onPress={() => setCategoryModalOpen(false)} />
              <AppButton
                variant="filled"
                label="Add"
                disabled={!newCategoryName.trim()}
                onPress={handleAddCategoryStandalone}
              />
            </View>
          }
        >
          <TextInput
            label="Category name (e.g. Physics, AI)"
            mode="outlined"
            value={newCategoryName}
            onChangeText={setNewCategoryName}
            onSubmitEditing={handleAddCategoryStandalone}
            outlineStyle={{ borderRadius: radius.md }}
          />
        </AppDialog>

        {/* Delete Desk Confirm Dialog (type-to-confirm) */}
        <ConfirmDialog
          visible={Boolean(deleteTarget)}
          onDismiss={() => setDeleteTarget(null)}
          onConfirm={confirmDeleteDesk}
          title={`Delete "${deleteTarget?.title ?? ''}"?`}
          message="This permanently removes this Desk, all uploaded files, chunks, messages, and Studio items."
          confirmWord="DELETE"
          confirmLabel="Delete Desk"
          testIDPrefix="delete-desk-dialog"
          danger
          loading={deleteDesk.isPending}
        />

        {/* Sign Out Confirm Dialog */}
        <ConfirmDialog
          visible={signOutOpen}
          onDismiss={() => setSignOutOpen(false)}
          onConfirm={handleSignOutConfirmed}
          title="Sign out of Vortex?"
          message="Signing out clears this user's local offline cache on this device."
          confirmLabel="Sign out"
          testIDPrefix="signout-dialog"
        />

        {/* First-run Privacy Dialog */}
        <AppDialog
          visible={privacyOpen}
          onDismiss={() => {}}
          title="AI Privacy & Study Data"
          actions={
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <AppButton variant="outline" label="Use Local-Only" testID="privacy-local-btn" onPress={() => acceptPrivacy(true)} />
              <AppButton variant="filled" label="Accept & Continue" testID="privacy-accept-btn" onPress={() => acceptPrivacy(false)} />
            </View>
          }
        >
          <AppText variant="body" muted>
            Study materials and chat questions are sent only to the AI provider configured in
            Settings (Gemini by default). You can switch to Local-Only Ollama mode anytime.
          </AppText>
        </AppDialog>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  shellRow: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0, position: 'relative' },
  phoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  phoneRight: { flexDirection: 'row', alignItems: 'center' },
  avatarTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  mainInner: { flex: 1, width: '100%', maxWidth: 1200, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  catsRow: { flexDirection: 'row', alignItems: 'center' },
  listArea: { flex: 1, minHeight: 0 },
  fabWrap: { position: 'absolute', zIndex: 20 },
  emojiChip: {
    width: 38,
    height: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
