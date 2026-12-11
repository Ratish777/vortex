import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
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
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';

export default function UiGalleryScreen() {
  const { tokens, space, isDark } = useTokens();
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const { showToast } = useToast();

  const [seg, setSeg] = useState<'ask' | 'quiz' | 'feynman'>('ask');
  const [sw, setSw] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const [sel, setSel] = useState('college');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <View style={[styles.screen, { backgroundColor: tokens.background }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { padding: space.lg, gap: space.lg }]}>
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="display">UI Gallery</AppText>
            <AppText variant="small" muted>
              Phase U1 shared primitives ({isDark ? 'Dark' : 'Light'} theme)
            </AppText>
          </View>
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
