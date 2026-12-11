import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Divider, Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../components/settings/SettingsShell';
import { signOutUser } from '../../../lib/auth';
import { getVortexPalette } from '../../../lib/theme';
import { useAppStore } from '../../../stores/useAppStore';

export default function SettingsIndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const user = useAppStore((s) => s.user);
  const themeMode = useAppStore((s) => s.themeMode);

  const navRow = (
    title: string,
    description: string | undefined,
    icon: keyof typeof MaterialCommunityIcons.glyphMap,
    route: string,
    tone: 'indigo' | 'violet' = 'indigo',
    badge?: string,
  ) => (
    <Pressable
      onPress={() => router.push(route as never)}
      style={({ pressed }) => [styles.pressRow, { opacity: pressed ? 0.75 : 1 }]}
    >
      <SettingsRowHeader
        icon={icon}
        title={title}
        description={description}
        tone={tone}
        right={
          <View style={styles.rightWrap}>
            {badge ? <StatusChip label={badge} /> : null}
            <MaterialCommunityIcons name="chevron-right" size={20} color={palette.textSecondary} />
          </View>
        }
      />
    </Pressable>
  );

  return (
    <SettingsShell
      title="Settings"
      subtitle="Manage your profile, multi-user accounts, policies, and app preferences."
      icon="cog-outline"
    >
      <SettingsGroup title="My Profile" tint="indigo">
        {navRow(
          user?.name || 'Student Profile',
          user?.email || user?.uid || 'View college, course, and account summary',
          'account-circle-outline',
          '/(main)/settings/profile',
          'indigo',
        )}
      </SettingsGroup>

      <SettingsGroup title="Accounts">
        {navRow(
          'Add or switch account',
          'Isolated local cache and MongoDB workspace per user',
          'account-switch-outline',
          '/(main)/settings/accounts',
          'violet',
        )}
      </SettingsGroup>

      <SettingsGroup title="Account & Security">
        {navRow(
          'Security, login & App Policies',
          'Privacy controls, SSRF/upload rules, Firebase auth',
          'shield-lock-outline',
          '/(main)/settings/account/security',
          'indigo',
        )}
        <Divider style={{ opacity: 0.18 }} />
        {navRow(
          'Account details',
          'Name, age, college, course',
          'card-account-details-outline',
          '/(main)/settings/account/details',
          'indigo',
        )}
      </SettingsGroup>

      <SettingsGroup title="App Preferences">
        {navRow(
          'Appearance',
          'Dark slate, light frost, or system default',
          'theme-light-dark',
          '/(main)/settings/app/appearance',
          'violet',
          themeMode,
        )}
        <Divider style={{ opacity: 0.18 }} />
        {navRow('Notifications', 'Study & indexing alerts', 'bell-outline', '/(main)/settings/app/notifications', 'violet')}
        <Divider style={{ opacity: 0.18 }} />
        {navRow('Voice & Audio', 'Audio overview narration style', 'microphone-outline', '/(main)/settings/app/voice', 'violet')}
        <Divider style={{ opacity: 0.18 }} />
        {navRow('Storage & Cache', 'Workspace usage & offline cache', 'database-outline', '/(main)/settings/app/storage', 'indigo')}
        <Divider style={{ opacity: 0.18 }} />
        {navRow('Archived chats', 'Saved messages from Desk threads', 'archive-outline', '/(main)/settings/app/archived', 'indigo')}
        <Divider style={{ opacity: 0.18 }} />
        {navRow(
          'History and data',
          'Local-only mode, JSON export & full wipe',
          'history',
          '/(main)/settings/app/history',
          'indigo',
        )}
        <Divider style={{ opacity: 0.18 }} />
        {navRow('Tools and models', 'Cloud & offline AI model selection', 'tune-variant', '/(main)/settings/app/tools', 'violet')}
      </SettingsGroup>

      <SettingsGroup title="Session" tint="danger">
        <Button
          mode="text"
          icon="logout"
          textColor={palette.danger}
          onPress={() => signOutUser()}
        >
          Sign out of Vortex
        </Button>
      </SettingsGroup>
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  pressRow: {
    paddingVertical: 2,
  },
  rightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
