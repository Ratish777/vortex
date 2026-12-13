import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOutUser } from '../../lib/auth';
import { cache } from '../../lib/cache';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { ConfirmDialog } from '../ui/AppDialog';
import { AppText } from '../ui/AppText';
import { Avatar } from '../ui/Avatar';
import {
  AccountsSection,
  DetailsSection,
  ProfileSection,
  SecuritySection,
} from './sections/AccountSections';
import {
  AppearanceSection,
  NotificationsSection,
  StudyPrefsSection,
  VoiceSection,
} from './sections/PreferenceSections';
import {
  ArchivedSection,
  HelpSection,
  HistorySection,
  StorageSection,
  ToolsModelsSection,
} from './sections/SystemSections';
import { SETTINGS_NAV_ITEMS, type SettingsSectionId } from './SettingsNavConfig';

interface SettingsPopupProps {
  visible: boolean;
  onDismiss: () => void;
  initialSection?: SettingsSectionId;
  forceModal?: boolean;
}

export function renderSettingsSectionContent(
  sectionId: SettingsSectionId,
  onDismissModal?: () => void,
) {
  switch (sectionId) {
    case 'profile':
      return <ProfileSection />;
    case 'accounts':
      return <AccountsSection onDismissModal={onDismissModal} />;
    case 'security':
      return <SecuritySection onDismissModal={onDismissModal} />;
    case 'details':
      return <DetailsSection />;
    case 'appearance':
      return <AppearanceSection />;
    case 'notifications':
      return <NotificationsSection />;
    case 'voice':
      return <VoiceSection />;
    case 'study':
      return <StudyPrefsSection />;
    case 'tools':
      return <ToolsModelsSection />;
    case 'storage':
      return <StorageSection />;
    case 'archived':
      return <ArchivedSection />;
    case 'history':
      return <HistorySection onDismissModal={onDismissModal} />;
    case 'help':
      return <HelpSection />;
  }
}

export function SettingsPopup({
  visible,
  onDismiss,
  initialSection = 'appearance',
  forceModal = false,
}: SettingsPopupProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { tokens, radius, reduceMotion } = useTokens();
  const user = useAppStore((s) => s.user);
  const [activeId, setActiveId] = useState<SettingsSectionId>(initialSection);
  const [phoneShowDetail, setPhoneShowDetail] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const isPhoneLayout = width < 720;
  const shouldRedirectToPhoneRoutes = isPhoneLayout && !forceModal;

  useEffect(() => {
    if (visible) {
      setActiveId(initialSection);
      setPhoneShowDetail(false);
    }
  }, [initialSection, visible]);

  // On phone viewports outside preview mode, open the full-screen native stack at /(main)/settings cleanly.
  useEffect(() => {
    if (visible && shouldRedirectToPhoneRoutes) {
      onDismiss();
      router.push('/(main)/settings' as never);
    }
  }, [onDismiss, router, shouldRedirectToPhoneRoutes, visible]);

  // Esc closes the desktop settings modal on web.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss, visible]);

  if (!visible || shouldRedirectToPhoneRoutes) return null;

  const activeNav = SETTINGS_NAV_ITEMS.find((i) => i.id === activeId) ?? SETTINGS_NAV_ITEMS[0];

  if (isPhoneLayout) {
    return (
      <Modal
        visible
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={onDismiss}
      >
        <Portal.Host>
          <SafeAreaView
            style={[styles.phoneFull, { backgroundColor: tokens.background }]}
            edges={['top', 'bottom']}
          >
          <View
            style={[
              styles.rightHeader,
              { backgroundColor: tokens.surface, borderBottomColor: tokens.border },
            ]}
          >
            {phoneShowDetail ? (
              <AppButton
                variant="icon"
                icon="arrow-left"
                accessibilityLabel="Back to settings list"
                onPress={() => setPhoneShowDetail(false)}
              />
            ) : null}
            <View style={styles.flex1}>
              <AppText variant="title" weight="600" numberOfLines={1}>
                {phoneShowDetail ? activeNav.label : 'Settings'}
              </AppText>
            </View>
            <AppButton
              variant="icon"
              icon="close"
              accessibilityLabel="Close settings"
              onPress={onDismiss}
            />
          </View>

          {phoneShowDetail ? (
            <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailBody}>
              {renderSettingsSectionContent(activeId, onDismiss)}
            </ScrollView>
          ) : (
            <ScrollView style={styles.navScroll} contentContainerStyle={styles.navScrollBody}>
              {SETTINGS_NAV_ITEMS.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setActiveId(item.id);
                    setPhoneShowDetail(true);
                  }}
                  style={({ pressed }) => [
                    styles.navRow,
                    { borderBottomWidth: 1, borderBottomColor: tokens.border, minHeight: 52 },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <MaterialCommunityIcons name={item.icon} size={20} color={tokens.primary} />
                  <View style={styles.flex1}>
                    <AppText variant="body" weight="500">{item.label}</AppText>
                    <AppText variant="caption" color="muted" numberOfLines={1}>{item.subtitle}</AppText>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={tokens.textMuted} />
                </Pressable>
              ))}
              <Pressable
                testID="settings-popup-sign-out-button"
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={() => setSignOutOpen(true)}
                style={[styles.navRow, styles.signOutNav, { minHeight: 52 }]}
              >
                <MaterialCommunityIcons name="logout" size={20} color={tokens.danger} />
                <AppText variant="body" color="danger" weight="600">Sign out</AppText>
              </Pressable>
            </ScrollView>
          )}

          <ConfirmDialog
            visible={signOutOpen}
            onDismiss={() => setSignOutOpen(false)}
            title="Sign out?"
            message="This wipes cached offline study data for this account on this device and returns to login."
            confirmLabel="Sign out"
            danger
            onConfirm={async () => {
              if (user?.uid) {
                await cache.deleteByPrefix(`${user.uid}:`);
              }
              setSignOutOpen(false);
              onDismiss();
              await signOutUser();
            }}
          />
          </SafeAreaView>
        </Portal.Host>
      </Modal>
    );
  }

  return (
    <Modal
      visible
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onDismiss}
    >
      <Portal.Host>
        <SafeAreaView style={styles.overlayWrap} edges={['top', 'bottom']}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: tokens.overlay }]}
          onPress={onDismiss}
          accessibilityLabel="Close settings backdrop"
        />

        <View
          style={[
            styles.modalShell,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          {/* Left Navigation Sidebar */}
          <View
            style={[
              styles.leftNav,
              {
                backgroundColor: tokens.surface2,
                borderRightColor: tokens.border,
              },
            ]}
          >
            <View style={[styles.userMiniHeader, { borderBottomColor: tokens.border }]}>
              <Avatar name={user?.name || user?.email || 'Student'} size={34} />
              <View style={styles.flex1}>
                <AppText variant="small" weight="600" numberOfLines={1}>
                  {user?.name || 'Student'}
                </AppText>
                <AppText variant="caption" color="muted" numberOfLines={1}>
                  {user?.email || 'Local session'}
                </AppText>
              </View>
            </View>

            <ScrollView style={styles.navScroll} contentContainerStyle={styles.navScrollBody}>
              {SETTINGS_NAV_ITEMS.map((item) => {
                const selected = item.id === activeId;
                return (
                  <Pressable
                    key={item.id}
                    testID={`settings-row-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => setActiveId(item.id)}
                    style={({ pressed }) => [
                      styles.navRow,
                      selected && { backgroundColor: tokens.primaryContainer },
                      { borderRadius: radius.md },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={18}
                      color={selected ? tokens.primary : tokens.textMuted}
                    />
                    <AppText
                      variant="small"
                      weight={selected ? '600' : '400'}
                      color={selected ? 'primary' : 'default'}
                      numberOfLines={1}
                    >
                      {item.label}
                    </AppText>
                  </Pressable>
                );
              })}

              <Pressable
                testID="settings-popup-sign-out-button"
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={() => setSignOutOpen(true)}
                style={({ pressed }) => [
                  styles.navRow,
                  styles.signOutNav,
                  { borderRadius: radius.md },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialCommunityIcons name="logout" size={18} color={tokens.danger} />
                <AppText variant="small" color="danger" weight="600">
                  Sign out
                </AppText>
              </Pressable>
            </ScrollView>
          </View>

          {/* Right Scrollable Detail Content */}
          <View style={styles.rightPane}>
            <View style={[styles.rightHeader, { borderBottomColor: tokens.border }]}>
              <View style={styles.flex1}>
                <AppText variant="title" weight="600">
                  {activeNav.label}
                </AppText>
                <AppText variant="caption" color="muted">
                  {activeNav.subtitle}
                </AppText>
              </View>
              <AppButton
                variant="icon"
                icon="close"
                testID="settings-close-button"
                accessibilityLabel="Close settings"
                onPress={onDismiss}
              />
            </View>

            <ScrollView
              style={styles.detailScroll}
              contentContainerStyle={styles.detailBody}
              showsVerticalScrollIndicator
            >
              {renderSettingsSectionContent(activeId, onDismiss)}
            </ScrollView>
          </View>
        </View>

        <ConfirmDialog
          visible={signOutOpen}
          onDismiss={() => setSignOutOpen(false)}
          title="Sign out?"
          message="This wipes cached offline study data for this account on this device and returns to login."
          confirmLabel="Sign out"
          testIDPrefix="settings-signout-dialog"
          danger
          onConfirm={async () => {
            if (user?.uid) {
              await cache.deleteByPrefix(`${user.uid}:`);
            }
            setSignOutOpen(false);
            onDismiss();
            await signOutUser();
          }}
        />
        </SafeAreaView>
      </Portal.Host>
    </Modal>
  );
}

const styles = StyleSheet.create({
  phoneFull: { flex: 1 },
  overlayWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  modalShell: {
    width: '100%',
    maxWidth: 880,
    height: '88%',
    maxHeight: 640,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  leftNav: {
    width: 248,
    borderRightWidth: 1,
  },
  userMiniHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
  },
  navScroll: {
    flex: 1,
  },
  navScrollBody: {
    padding: 10,
    gap: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    minHeight: 40,
  },
  signOutNav: {
    marginTop: 8,
  },
  rightPane: {
    flex: 1,
    minWidth: 0,
  },
  rightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  detailScroll: {
    flex: 1,
  },
  detailBody: {
    padding: 20,
    paddingBottom: 32,
  },
  flex1: {
    flex: 1,
    minWidth: 0,
  },
});
