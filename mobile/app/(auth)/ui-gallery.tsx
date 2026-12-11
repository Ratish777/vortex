import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { VortexLogo } from '../../components/common/VortexLogo';
import { AppSidebar } from '../../components/dashboard/AppSidebar';
import { DeskCard } from '../../components/dashboard/DeskCard';
import { DeskRow } from '../../components/dashboard/DeskRow';
import { SearchBar } from '../../components/dashboard/SearchBar';
import { ViewToggle } from '../../components/dashboard/ViewToggle';
import {
  AppButton,
  AppCard,
  AppChip,
  AppMenu,
  AppText,
  Avatar,
  BottomSheet,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  ProgressRing,
  SegmentedControl,
  Select,
  Skeleton,
  SliderRow,
  SwitchRow,
  Tooltip,
  useToast,
} from '../../components/ui';
import { ChatComposer } from '../../components/desk/ChatComposer';
import { ChatMessageItem } from '../../components/desk/ChatMessageItem';
import type { ChatMessage, ChatMode, Desk } from '../../lib/api';
import { useAppStore } from '../../stores/useAppStore';
import { LIGHT_TOKENS } from '../../theme/tokens';
import { useTokens } from '../../theme/useTokens';

const DEMO_MESSAGES: ChatMessage[] = [
  {
    id: 'm1',
    desk_id: 'demo-1',
    user_id: 'preview',
    role: 'user',
    content: 'Compare PCA and SVD and show the reconstruction formula.',
    citations: [],
    provider_used: '',
    archived: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'm2',
    desk_id: 'demo-1',
    user_id: 'preview',
    role: 'assistant',
    content:
      '## Singular Value Decomposition & PCA\n- **SVD** factorizes any matrix into orthogonal bases and singular values [1].\n- **PCA** centers the data first and keeps the top singular vectors.\n\n$$A = U \\Sigma V^T$$\n\n| Method | Input | Complexity |\n| --- | --- | --- |\n| SVD | Any matrix | O(mn^2) |\n| PCA | Covariance | O(nd^2) |\n\n```python\nu, s, vt = np.linalg.svd(X_centered)\n```',
    citations: [
      {
        index: 1,
        chunk_id: 'c1',
        source_id: 's1',
        source_name: 'FODS text book.pdf',
        page: 112,
        chapter: 'Ch 5 · Dimensionality Reduction',
        excerpt: 'Every real matrix admits a singular value decomposition.',
      },
    ],
    provider_used: 'ollama',
    archived: false,
    created_at: new Date().toISOString(),
  },
];

const DEMO_DESKS: Desk[] = [
  {
    id: 'demo-1',
    user_id: 'preview',
    title: 'Foundations of Data Science',
    description: 'Textbook & notes',
    emoji: '📊',
    category: 'Data Science',
    color: LIGHT_TOKENS.primary,
    embed_key: 'gemini-embedding-2:768',
    source_count: 3,
    archived: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-2',
    user_id: 'preview',
    title: 'Operating Systems',
    description: 'MIT 6.828',
    emoji: '💻',
    category: 'Systems',
    color: LIGHT_TOKENS.accent,
    embed_key: 'gemini-embedding-2:768',
    source_count: 5,
    archived: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-3',
    user_id: 'preview',
    title: 'Linear Algebra',
    description: 'Eigenvalues & SVD',
    emoji: '📐',
    category: 'Math',
    color: LIGHT_TOKENS.primary,
    embed_key: 'gemini-embedding-2:768',
    source_count: 2,
    archived: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export default function UiGalleryScreen() {
  const { tokens, space, isDark } = useTokens();
  const { width } = useWindowDimensions();
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const { showToast } = useToast();

  const [tab, setTab] = useState<'chat' | 'dashboard' | 'primitives'>('chat');
  const [chatText, setChatText] = useState('');
  const [chatMode, setChatMode] = useState<ChatMode>('normal');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(width < 1024);
  const [viewMode, setViewMode] = useState<'tile' | 'list'>('tile');
  const [searchQ, setSearchQ] = useState('');
  const [seg, setSeg] = useState<'ask' | 'quiz' | 'feynman'>('ask');
  const [sw, setSw] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const [sel, setSel] = useState('college');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isPhone = width < 600;
  const effectiveCollapsed = width < 1024 ? true : sidebarCollapsed;

  return (
    <View style={[styles.screen, { backgroundColor: tokens.background }]}>
      {tab === 'chat' ? (
        <View style={{ flex: 1, maxWidth: 820, width: '100%', alignSelf: 'center', padding: space.lg, gap: space.md }}>
          <View style={styles.header}>
            <AppText variant="title">Chat Redesign Preview</AppText>
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <SegmentedControl
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'chat', label: 'Chat' },
                  { value: 'dashboard', label: 'Desks' },
                  { value: 'primitives', label: 'UI' },
                ]}
                style={{ minWidth: 196 }}
              />
              <SegmentedControl
                value={isDark ? 'dark' : 'light'}
                onChange={(m) => setThemeMode(m)}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
                style={{ minWidth: 132 }}
              />
            </View>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.lg, paddingVertical: space.md }}>
            {DEMO_MESSAGES.map((m) => (
              <ChatMessageItem
                key={m.id}
                msg={m}
                onSelectCitation={(c) => showToast(`Opened ${c.source_name} p.${c.page}`)}
                onRegenerate={m.role === 'assistant' ? () => showToast('Regenerating') : undefined}
              />
            ))}
          </ScrollView>
          <ChatComposer
            value={chatText}
            onChangeText={setChatText}
            mode={chatMode}
            onChangeMode={setChatMode}
            isStreaming={false}
            recording={false}
            onSend={() => showToast('Sent')}
            onStop={() => {}}
            onMicPress={() => {}}
            onAttachPress={() => {}}
          />
        </View>
      ) : tab === 'dashboard' ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          {!isPhone ? (
            <AppSidebar
              collapsed={effectiveCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
              onNewDesk={() => showToast('New Desk')}
              showArchived={false}
              onSelectArchived={() => {}}
              recentDesks={DEMO_DESKS}
              onOpenDesk={() => {}}
              userName="Ratis Student"
              userEmail="student@university.edu"
              onOpenSettings={() => showToast('Settings modal')}
              onSwitchAccount={() => {}}
              onSignOut={() => setConfirmOpen(true)}
            />
          ) : null}

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isPhone ? space.lg : space.xxl, gap: space.lg, maxWidth: 1120, width: '100%', alignSelf: 'center' }}>
            {isPhone ? (
              <View style={[styles.header, { borderBottomWidth: 1, borderBottomColor: tokens.border, paddingBottom: space.sm }]}>
                <VortexLogo size={28} />
                <Avatar name="Ratis" size={32} />
              </View>
            ) : null}

            <View style={styles.header}>
              <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                <AppText variant="display">Good morning, Ratis</AppText>
                <AppText variant="small" muted>
                  Your study Desks · {DEMO_DESKS.length}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                <SegmentedControl
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: 'dashboard', label: 'Dashboard' },
                    { value: 'primitives', label: 'Primitives' },
                  ]}
                  style={{ minWidth: 220 }}
                />
                <SegmentedControl
                  value={isDark ? 'dark' : 'light'}
                  onChange={(m) => setThemeMode(m)}
                  options={[
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]}
                  style={{ minWidth: 148 }}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', flexWrap: 'wrap' }}>
              <SearchBar value={searchQ} onChangeText={setSearchQ} style={{ flex: 1, minWidth: 200 }} />
              <ViewToggle value={viewMode} onChange={setViewMode} />
            </View>

            {viewMode === 'tile' ? (
              <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: space.lg }}>
                {DEMO_DESKS.map((d, idx) => (
                  <DeskCard
                    key={d.id}
                    desk={d}
                    processing={idx === 0}
                    onPress={() => {}}
                    onRename={() => {}}
                    onArchive={() => {}}
                    onDelete={() => setConfirmOpen(true)}
                  />
                ))}
              </View>
            ) : (
              <View>
                {DEMO_DESKS.map((d, idx) => (
                  <DeskRow
                    key={d.id}
                    desk={d}
                    processing={idx === 0}
                    onPress={() => {}}
                    onRename={() => {}}
                    onArchive={() => {}}
                    onDelete={() => setConfirmOpen(true)}
                  />
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      ) : (
      <ScrollView contentContainerStyle={[styles.scroll, { padding: space.lg, gap: space.lg }]}>
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="display">UI Gallery</AppText>
            <AppText variant="small" muted>
              Phase U1 shared primitives ({isDark ? 'Dark' : 'Light'} theme)
            </AppText>
          </View>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'dashboard', label: 'Dashboard' },
              { value: 'primitives', label: 'Primitives' },
            ]}
            style={{ width: 170 }}
          />
          <SegmentedControl
            value={isDark ? 'dark' : 'light'}
            onChange={(m) => setThemeMode(m)}
            options={[
              { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
              { value: 'dark', label: 'Dark', icon: 'weather-night' },
            ]}
            style={{ width: 170 }}
          />
        </View>

        <AppCard>
          <View style={{ gap: space.md }}>
            <AppText variant="title">Typography Scale</AppText>
            <AppText variant="display">Display 28/36 Semibold</AppText>
            <AppText variant="title">Title 20/28 Semibold</AppText>
            <AppText variant="body">Body 16/24 Regular</AppText>
            <AppText variant="chatBody">Chat Body 16/26 Comfortable</AppText>
            <AppText variant="small" muted>
              Small 14/20 Muted
            </AppText>
            <AppText variant="caption" muted>
              Caption 12/16
            </AppText>
          </View>
        </AppCard>

        <AppCard>
          <View style={{ gap: space.md }}>
            <AppText variant="title">Buttons, Chips & Badges</AppText>
            <View style={[styles.rowWrap, { gap: space.sm }]}>
              <AppButton variant="filled" label="Filled" icon="plus" onPress={() => showToast('Saved', 'success')} />
              <AppButton variant="tonal" label="Tonal" icon="creation" onPress={() => showToast('Generated')} />
              <AppButton variant="outline" label="Outline" onPress={() => setSheetOpen(true)} />
              <AppButton variant="text" label="Confirm" danger onPress={() => setConfirmOpen(true)} />
              <Tooltip label="Icon action">
                <AppButton variant="icon" icon="cog-outline" accessibilityLabel="Settings icon" />
              </Tooltip>
            </View>
            <View style={[styles.rowWrap, { gap: space.sm }]}>
              <AppChip label="Neutral" />
              <AppChip label="Selected" selected icon="check" />
              <AppChip label="Teal Accent" tone="accent" />
              <AppChip label="Success" tone="success" />
              <AppChip label="Warning" tone="warning" />
              <AppChip label="Danger" tone="danger" onClose={() => {}} />
            </View>
            <View style={[styles.rowWrap, { gap: space.md }]}>
              <Avatar name="Ratis Student" size={40} />
              <ProgressRing progress={0.68} size={28} />
              <AppMenu
                renderAnchor={(open) => (
                  <AppButton variant="outline" compact label="Open Menu" icon="dots-vertical" onPress={open} />
                )}
                items={[
                  { label: 'Rename', icon: 'pencil-outline', onPress: () => {} },
                  { label: 'Delete', icon: 'delete-outline', danger: true, onPress: () => {} },
                ]}
              />
            </View>
          </View>
        </AppCard>

        <AppCard>
          <View style={{ gap: space.sm }}>
            <AppText variant="title">Controls</AppText>
            <SegmentedControl
              value={seg}
              onChange={setSeg}
              options={[
                { value: 'ask', label: 'Ask' },
                { value: 'quiz', label: 'Quiz Me' },
                { value: 'feynman', label: 'Feynman' },
              ]}
            />
            <SwitchRow
              icon="bell-outline"
              label="Study reminders"
              description="Notify when ingestion or Studio generation finishes"
              value={sw}
              onValueChange={setSw}
            />
            <SliderRow
              label="Speaking speed"
              value={speed}
              min={0.5}
              max={2.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={setSpeed}
            />
            <Select
              label="Explanation level"
              description="Controls Study chat depth"
              value={sel}
              onChange={setSel}
              options={[
                { value: 'school', label: 'School' },
                { value: 'college', label: 'College' },
                { value: 'expert', label: 'Expert' },
              ]}
            />
          </View>
        </AppCard>

        <Skeleton rows={3} />
        <EmptyState
          title="Empty State Card"
          description="Calm, spacious state card using tokens and shared button primitive."
          actionLabel="Create your first Desk"
          onAction={() => {}}
        />
        <ErrorState message="Example error card using shared danger surface tokens." onRetry={() => {}} />
      </ScrollView>
      )}

      <BottomSheet visible={sheetOpen} onDismiss={() => setSheetOpen(false)} title="Bottom Sheet">
        <AppText variant="body" muted>
          Sheet motion respects the user&apos;s reduce-motion preference.
        </AppText>
      </BottomSheet>

      <ConfirmDialog
        visible={confirmOpen}
        onDismiss={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        title="Delete item?"
        message="This tests the type-to-confirm dialog primitive."
        confirmWord="DELETE"
        confirmLabel="Delete"
        danger
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { maxWidth: 920, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
