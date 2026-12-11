import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Divider, IconButton, Switch, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchSettings, updateSettings, type UserSettings } from '../../lib/api';
import { signOutUser } from '../../lib/auth';
import { cache } from '../../lib/cache';
import { THEME_CACHE_KEY } from '../../lib/recentAccounts';
import { getVortexPalette } from '../../lib/theme';
import { useAppStore, type ThemeMode } from '../../stores/useAppStore';

interface SettingsPopupProps {
  visible: boolean;
  onDismiss: () => void;
}

export function SettingsPopup({ visible, onDismiss }: SettingsPopupProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  const user = useAppStore((s) => s.user);
  const userId = user?.uid ?? 'anon';
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);

  const [themeExpanded, setThemeExpanded] = useState(false);
  const [voiceExpanded, setVoiceExpanded] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings', userId],
    queryFn: fetchSettings,
    enabled: visible && userId !== 'anon',
  });

  const patchMut = useMutation({
    mutationFn: (payload: Partial<UserSettings>) => updateSettings(payload),
    onSuccess: (updated) => {
      qc.setQueryData(['settings', userId], updated);
      qc.invalidateQueries({ queryKey: ['tools-catalog', userId] });
    },
  });

  function goTo(path: string) {
    onDismiss();
    router.push(path as never);
  }

  async function selectTheme(mode: ThemeMode) {
    setThemeMode(mode);
    cache.set(THEME_CACHE_KEY, mode).catch(() => {});
    try {
      await patchMut.mutateAsync({ appearance: mode });
    } catch {
      // Saved locally even if offline.
    }
  }

  async function handleSignOut() {
    onDismiss();
    await signOutUser();
  }

  const themeOptions: Array<{ mode: ThemeMode; label: string }> = [
    { mode: 'system', label: 'System' },
    { mode: 'light', label: 'Light' },
    { mode: 'dark', label: 'Dark' },
  ];

  const voiceOptions = [
    { id: 'default', label: 'Balanced' },
    { id: 'calm', label: 'Calm' },
    { id: 'energetic', label: 'Energetic' },
  ];

  const menuRows: Array<{
    label: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    path: string;
  }> = [
    { label: 'My profile', icon: 'account-circle-outline', path: '/(main)/settings/profile' },
    { label: 'Add or switch account', icon: 'account-switch-outline', path: '/(main)/settings/accounts' },
    { label: 'Account details', icon: 'card-account-details-outline', path: '/(main)/settings/account/details' },
    { label: 'Security & App Policies', icon: 'shield-check-outline', path: '/(main)/settings/account/security' },
  ];

  const multiPageAppRows: Array<{
    label: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    path: string;
  }> = [
    { label: 'Storage', icon: 'database-outline', path: '/(main)/settings/app/storage' },
    { label: 'Archived chats', icon: 'archive-outline', path: '/(main)/settings/app/archived' },
    { label: 'History & data', icon: 'history', path: '/(main)/settings/app/history' },
    { label: 'Tools & models', icon: 'tune-variant', path: '/(main)/settings/app/tools' },
  ];

  const currentVoice = settings?.voice || 'default';

  const bodyContent = (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={isWide ? styles.scrollWide : styles.scrollMobile}
      contentContainerStyle={!isWide ? styles.mobileScrollContent : undefined}
    >
      {!isWide ? (
        <View style={[styles.mobileTopBar, { borderBottomColor: palette.glassBorder }]}>
          <Text variant="titleLarge" style={{ color: palette.textPrimary, fontWeight: '700' }}>
            Settings
          </Text>
          <Pressable
            onPress={onDismiss}
            accessibilityLabel="Close settings"
            style={({ pressed }) => [
              styles.mobileCloseBtn,
              { backgroundColor: palette.pillBg, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <IconButton icon="close" size={20} iconColor={palette.textPrimary} style={{ margin: 0 }} />
          </Pressable>
        </View>
      ) : null}

      <Pressable
        onPress={() => goTo('/(main)/settings/profile')}
        style={({ pressed }) => [
          styles.userHeader,
          pressed && { backgroundColor: palette.pillBg },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: palette.accentIndigo }]}>
          <Text variant="labelLarge" style={[styles.avatarText, { color: palette.onPrimary }]}>
            {(user?.name?.[0] || user?.email?.[0] || 'V').toUpperCase()}
          </Text>
        </View>
        <View style={styles.userInfo}>
          <Text
            variant="titleSmall"
            numberOfLines={1}
            style={{ color: palette.textPrimary, fontWeight: '600' }}
          >
            {user?.name || 'Student'}
          </Text>
          <Text variant="bodySmall" numberOfLines={1} style={{ color: palette.textSecondary }}>
            {user?.email || user?.uid}
          </Text>
        </View>
      </Pressable>

      <Divider style={{ opacity: 0.25 }} />

      <View style={styles.group}>
        {menuRows.map((row) => (
          <Pressable
            key={row.path}
            onPress={() => goTo(row.path)}
            style={({ pressed }) => [
              styles.menuRow,
              pressed && { backgroundColor: palette.pillBg },
            ]}
          >
            <MaterialCommunityIcons name={row.icon} size={20} color={palette.textSecondary} />
            <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
              {row.label}
            </Text>
            {!isWide ? (
              <MaterialCommunityIcons name="chevron-right" size={18} color={palette.textSecondary} />
            ) : null}
          </Pressable>
        ))}
      </View>

      <Divider style={{ opacity: 0.25 }} />

      <View style={styles.group}>
        <Pressable
          onPress={() => setThemeExpanded((prev) => !prev)}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: palette.pillBg },
          ]}
        >
          <MaterialCommunityIcons name="weather-night" size={20} color={palette.textSecondary} />
          <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
            Dark mode
          </Text>
          <Text variant="labelSmall" style={{ color: palette.textSecondary, marginRight: 4 }}>
            {themeMode}
          </Text>
          <MaterialCommunityIcons
            name={themeExpanded ? 'chevron-down' : 'chevron-right'}
            size={18}
            color={palette.textSecondary}
          />
        </Pressable>
        {themeExpanded ? (
          <View style={styles.inlinePills}>
            {themeOptions.map((opt) => {
              const active = themeMode === opt.mode;
              return (
                <Pressable
                  key={opt.mode}
                  onPress={() => selectTheme(opt.mode)}
                  style={[
                    styles.inlinePill,
                    { backgroundColor: active ? palette.accentIndigo : palette.pillBg },
                  ]}
                >
                  <Text
                    variant="labelSmall"
                    style={{
                      color: active ? palette.onPrimary : palette.textPrimary,
                      fontWeight: active ? '700' : '500',
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Pressable
          onPress={() => patchMut.mutate({ notifications: !(settings?.notifications ?? true) })}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: palette.pillBg },
          ]}
        >
          <MaterialCommunityIcons name="bell-outline" size={20} color={palette.textSecondary} />
          <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
            Notifications
          </Text>
          <Switch
            value={Boolean(settings?.notifications ?? true)}
            disabled={patchMut.isPending}
            onValueChange={(val) => patchMut.mutate({ notifications: val })}
          />
        </Pressable>

        <Pressable
          onPress={() => patchMut.mutate({ local_only: !Boolean(settings?.local_only) })}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: palette.pillBg },
          ]}
        >
          <MaterialCommunityIcons name="laptop" size={20} color={palette.textSecondary} />
          <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
            Local-only AI
          </Text>
          <Switch
            value={Boolean(settings?.local_only)}
            disabled={patchMut.isPending}
            onValueChange={(val) => patchMut.mutate({ local_only: val })}
          />
        </Pressable>

        <Pressable
          onPress={() => setVoiceExpanded((prev) => !prev)}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: palette.pillBg },
          ]}
        >
          <MaterialCommunityIcons name="microphone-outline" size={20} color={palette.textSecondary} />
          <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
            Voice
          </Text>
          <Text variant="labelSmall" style={{ color: palette.textSecondary, marginRight: 4 }}>
            {voiceOptions.find((v) => v.id === currentVoice)?.label || currentVoice}
          </Text>
          <MaterialCommunityIcons
            name={voiceExpanded ? 'chevron-down' : 'chevron-right'}
            size={18}
            color={palette.textSecondary}
          />
        </Pressable>
        {voiceExpanded ? (
          <View style={styles.inlinePills}>
            {voiceOptions.map((opt) => {
              const active = currentVoice === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => patchMut.mutate({ voice: opt.id })}
                  style={[
                    styles.inlinePill,
                    { backgroundColor: active ? palette.accentIndigo : palette.pillBg },
                  ]}
                >
                  <Text
                    variant="labelSmall"
                    style={{
                      color: active ? palette.onPrimary : palette.textPrimary,
                      fontWeight: active ? '700' : '500',
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {multiPageAppRows.map((row) => (
          <Pressable
            key={row.path}
            onPress={() => goTo(row.path)}
            style={({ pressed }) => [
              styles.menuRow,
              pressed && { backgroundColor: palette.pillBg },
            ]}
          >
            <MaterialCommunityIcons name={row.icon} size={20} color={palette.textSecondary} />
            <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.textPrimary }]}>
              {row.label}
            </Text>
            {!isWide ? (
              <MaterialCommunityIcons name="chevron-right" size={18} color={palette.textSecondary} />
            ) : null}
          </Pressable>
        ))}
      </View>

      <Divider style={{ opacity: 0.25 }} />

      <View style={styles.group}>
        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: palette.dangerGlass },
          ]}
        >
          <MaterialCommunityIcons name="logout" size={20} color={palette.danger} />
          <Text variant="bodyMedium" style={[styles.rowLabel, { color: palette.danger }]}>
            Sign out
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      {isWide ? (
        <View style={styles.backdropWide}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
          <View
            style={[
              styles.cardWide,
              {
                backgroundColor: palette.glassElevated,
                borderColor: palette.glassBorder,
                shadowColor: palette.shadowColor,
              },
            ]}
          >
            {bodyContent}
          </View>
        </View>
      ) : (
        <View style={[styles.mobileFull, { backgroundColor: palette.bg }]}>
          <SafeAreaView style={styles.mobileFull} edges={['top', 'bottom']}>
            {bodyContent}
          </SafeAreaView>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropWide: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  cardWide: {
    position: 'absolute',
    top: 62,
    right: 24,
    width: 330,
    maxHeight: '86%',
    borderRadius: 18,
    borderWidth: 1,
    shadowOpacity: 0.32,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
    overflow: 'hidden',
  },
  mobileFull: {
    flex: 1,
    width: '100%',
  },
  mobileTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  mobileCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollWide: {
    maxHeight: 620,
  },
  scrollMobile: {
    flex: 1,
  },
  mobileScrollContent: {
    paddingBottom: 28,
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  group: {
    paddingVertical: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  rowLabel: {
    flex: 1,
  },
  inlinePills: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 18,
    paddingBottom: 10,
    paddingTop: 2,
  },
  inlinePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    alignItems: 'center',
  },
});
