import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { ErrorState } from '../../../components/common/ErrorState';
import { Skeleton } from '../../../components/common/Skeleton';
import { StatusChip } from '../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../components/settings/SettingsShell';
import { fetchMe } from '../../../lib/api';
import { getVortexPalette } from '../../../lib/theme';
import { useAppStore } from '../../../stores/useAppStore';

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['me', userId],
    queryFn: fetchMe,
    enabled: userId !== 'anon',
  });

  const displayName = data?.name || 'Student';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'VX';

  return (
    <SettingsShell
      title="My Profile"
      subtitle="Your student identity, routing preference, and quick account actions."
      icon="account-circle-outline"
    >
      {isLoading ? (
        <Skeleton label="Loading profile..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <>
          <SettingsGroup title="Account Summary" tint="indigo">
            <View style={styles.topRow}>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: palette.accentIndigo, borderColor: palette.glassBorderIndigo },
                ]}
              >
                <Text variant="titleLarge" style={[styles.avatarText, { color: palette.onPrimary }]}>
                  {initials}
                </Text>
              </View>
              <View style={styles.info}>
                <Text variant="titleLarge" style={[styles.name, { color: palette.textPrimary }]}>
                  {displayName}
                </Text>
                <Text variant="bodyMedium" style={{ color: palette.textSecondary }}>
                  {data?.email}
                </Text>
                <View style={styles.chipRow}>
                  <StatusChip
                    label={data?.settings?.local_only ? 'Local-Only AI' : 'Cloud + Hybrid'}
                  />
                </View>
              </View>
            </View>
          </SettingsGroup>

          <SettingsGroup title="Academic Details">
            <SettingsRowHeader
              icon="school-outline"
              title={data?.college || 'College not set'}
              description={
                [data?.course || 'Course not set', data?.age ? `Age ${data.age}` : null]
                  .filter(Boolean)
                  .join(' · ')
              }
              tone="violet"
            />
            <View style={styles.actionsRow}>
              <Button
                mode="contained"
                icon="account-edit-outline"
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={styles.pillBtn}
                onPress={() => router.push('/(main)/settings/account/details')}
              >
                Edit Profile Details
              </Button>
              <Button
                mode="outlined"
                icon="account-switch-outline"
                style={styles.pillBtn}
                onPress={() => router.push('/(main)/settings/accounts')}
              >
                Switch Account
              </Button>
            </View>
          </SettingsGroup>
        </>
      )}
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '800',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  pillBtn: {
    borderRadius: 999,
  },
});
