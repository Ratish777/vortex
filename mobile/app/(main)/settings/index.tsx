import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SETTINGS_NAV_ITEMS } from '../../../components/settings/SettingsNavConfig';
import { SettingsShell } from '../../../components/settings/SettingsShell';
import { AppButton } from '../../../components/ui/AppButton';
import { AppCard } from '../../../components/ui/AppCard';
import { ConfirmDialog } from '../../../components/ui/AppDialog';
import { AppText } from '../../../components/ui/AppText';
import { Avatar } from '../../../components/ui/Avatar';
import { signOutUser } from '../../../lib/auth';
import { cache } from '../../../lib/cache';
import { useAppStore } from '../../../stores/useAppStore';
import { useTokens } from '../../../theme/useTokens';

const GROUPS = ['Account', 'App Preferences', 'Data & System'] as const;

export default function SettingsIndexScreen() {
  const router = useRouter();
  const { tokens, radius } = useTokens();
  const user = useAppStore((s) => s.user);
  const [signOutOpen, setSignOutOpen] = useState(false);

  return (
    <SettingsShell title="Settings" icon="cog-outline">
      <AppCard>
        <View style={styles.profileHeader}>
          <Avatar name={user?.name || user?.email || 'Student'} size={44} />
          <View style={styles.flex1}>
            <AppText variant="body" weight="600" numberOfLines={1}>
              {user?.name || 'Student'}
            </AppText>
            <AppText variant="small" color="muted" numberOfLines={1}>
              {user?.email || 'Signed in'}
            </AppText>
          </View>
        </View>
      </AppCard>

      {GROUPS.map((groupName) => {
        const items = SETTINGS_NAV_ITEMS.filter((i) => i.group === groupName);
        return (
          <View key={groupName} style={styles.group}>
            <AppText variant="caption" weight="600" color="muted">
              {groupName.toUpperCase()}
            </AppText>
            <AppCard style={styles.groupCard}>
              {items.map((item, idx) => (
                <Pressable
                  key={item.id}
                  testID={`settings-row-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={() => router.push(item.route as never)}
                  style={({ pressed }) => [
                    styles.navRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.border },
                    pressed && { backgroundColor: tokens.surface2, borderRadius: radius.sm },
                  ]}
                >
                  <MaterialCommunityIcons name={item.icon} size={20} color={tokens.primary} />
                  <View style={styles.flex1}>
                    <AppText variant="body" weight="500">
                      {item.label}
                    </AppText>
                    <AppText variant="caption" color="muted" numberOfLines={1}>
                      {item.subtitle}
                    </AppText>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={tokens.textMuted} />
                </Pressable>
              ))}
            </AppCard>
          </View>
        );
      })}

      <AppButton
        variant="outline"
        danger
        icon="logout"
        label="Sign out"
        testID="settings-sign-out-button"
        onPress={() => setSignOutOpen(true)}
      />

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
          await signOutUser();
        }}
      />
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1, minWidth: 0 },
  group: { gap: 8 },
  groupCard: { paddingVertical: 4 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    minHeight: 52,
  },
});
