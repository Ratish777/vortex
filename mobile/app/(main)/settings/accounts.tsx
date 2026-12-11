import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../components/settings/SettingsShell';
import { signOutUser } from '../../../lib/auth';
import {
  getRecentAccounts,
  removeRecentAccount,
  type RecentAccount,
} from '../../../lib/recentAccounts';
import { getVortexPalette } from '../../../lib/theme';
import { useAppStore } from '../../../stores/useAppStore';

export default function AccountsScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const user = useAppStore((s) => s.user);
  const setPrefillEmail = useAppStore((s) => s.setPrefillEmail);
  const [recent, setRecent] = useState<RecentAccount[]>([]);

  useEffect(() => {
    getRecentAccounts().then(setRecent).catch(() => {});
  }, [user?.uid]);

  async function switchToAccount(email: string) {
    setPrefillEmail(email);
    await signOutUser();
  }

  async function addNewAccount() {
    setPrefillEmail('');
    await signOutUser();
  }

  async function handleForget(uid: string) {
    const next = await removeRecentAccount(uid);
    setRecent(next);
  }

  const otherAccounts = recent.filter((acc) => acc.uid !== user?.uid);

  return (
    <SettingsShell
      title="Accounts"
      subtitle="Each signed-in user has isolated MongoDB records and a separated local cache prefix."
      icon="account-switch-outline"
    >
      <SettingsGroup title="Current Session" tint="indigo">
        <SettingsRowHeader
          icon="account-check-outline"
          title={user?.name || 'Vortex User'}
          description={user?.email || user?.uid || ''}
          right={<StatusChip label="Active" />}
        />
        <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
          Cache namespace: {user?.uid ? `${user.uid.slice(0, 12)}...` : 'anon'}
        </Text>
      </SettingsGroup>

      <SettingsGroup title="Saved Accounts on This Device">
        {otherAccounts.length === 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textSecondary, lineHeight: 20 }}>
            No other accounts have signed in on this device yet. Tap "Add Another Account" below to
            sign in or register another student account.
          </Text>
        ) : (
          <View style={styles.list}>
            {otherAccounts.map((acc) => (
              <View
                key={acc.uid}
                style={[
                  styles.accountRow,
                  { backgroundColor: palette.bg, borderColor: palette.glassBorder },
                ]}
              >
                <View style={styles.accountInfo}>
                  <Text variant="titleSmall" style={{ color: palette.textPrimary, fontWeight: '700' }}>
                    {acc.name || acc.email}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                    {acc.email}
                  </Text>
                </View>
                <Button
                  mode="contained-tonal"
                  compact
                  style={{ borderRadius: 999 }}
                  onPress={() => switchToAccount(acc.email)}
                >
                  Switch
                </Button>
                <IconButton
                  icon="close"
                  size={18}
                  iconColor={palette.textSecondary}
                  onPress={() => handleForget(acc.uid)}
                />
              </View>
            ))}
          </View>
        )}

        <Button
          mode="contained"
          icon="account-plus-outline"
          buttonColor={palette.accentIndigo}
          textColor={palette.onPrimary}
          style={styles.pillBtn}
          onPress={addNewAccount}
        >
          Add Another Account
        </Button>
      </SettingsGroup>
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  accountInfo: {
    flex: 1,
    gap: 2,
  },
  pillBtn: {
    borderRadius: 999,
    marginTop: 2,
  },
});
