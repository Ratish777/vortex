import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { ErrorState } from '../../../../components/common/ErrorState';
import { Skeleton } from '../../../../components/common/Skeleton';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { useArchivedChats } from '../../../../hooks/useChat';
import { getVortexPalette } from '../../../../lib/theme';

export default function ArchivedChatsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { data, isLoading, isError, error, refetch } = useArchivedChats();

  return (
    <SettingsShell
      title="Archived Chats"
      subtitle="Saved messages archived out of active Desk threads so you can revisit key answers anytime."
      icon="archive-outline"
    >
      {isLoading ? (
        <Skeleton label="Loading archived messages..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <SettingsGroup title="Archive">
          <SettingsRowHeader
            icon="archive-off-outline"
            title="No archived chats yet"
            description="Tap the archive button on any message inside a Desk conversation to save it here."
            tone="violet"
          />
        </SettingsGroup>
      ) : (
        <View style={styles.list}>
          {data.map((msg) => {
            const isUser = msg.role === 'user';
            const dateLabel = msg.created_at
              ? new Date(msg.created_at).toLocaleDateString()
              : '';
            return (
              <SettingsGroup key={msg.id} tint={isUser ? 'indigo' : 'neutral'}>
                <View style={styles.cardHeader}>
                  <View style={styles.chipRow}>
                    <StatusChip label={isUser ? 'You' : 'Vortex'} />
                    {msg.provider_used ? <StatusChip label={msg.provider_used} /> : null}
                  </View>
                  {dateLabel ? (
                    <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                      {dateLabel}
                    </Text>
                  ) : null}
                </View>

                <Text variant="bodyMedium" style={{ color: palette.textPrimary, lineHeight: 21 }}>
                  {msg.content}
                </Text>

                <View style={styles.cardFooter}>
                  <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                    {msg.citations?.length
                      ? `${msg.citations.length} source citation${msg.citations.length === 1 ? '' : 's'}`
                      : 'Archived snippet'}
                  </Text>
                  {msg.desk_id ? (
                    <Button
                      mode="text"
                      compact
                      textColor={palette.accentIndigo}
                      onPress={() => router.push(`/(main)/desk/${msg.desk_id}`)}
                    >
                      Open Desk
                    </Button>
                  ) : null}
                </View>
              </SettingsGroup>
            );
          })}
        </View>
      )}
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
});
