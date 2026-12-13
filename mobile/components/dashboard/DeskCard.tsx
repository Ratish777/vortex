import { StyleSheet, View } from 'react-native';
import type { Desk } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton, AppCard, AppChip, AppMenu, AppText, ProgressRing } from '../ui';

interface DeskCardProps {
  desk: Desk;
  processing?: boolean;
  onPress: () => void;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function formatShortDate(iso?: string): string {
  if (!iso) return 'Today';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Today';
  return new Date(ts).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DeskCard({
  desk,
  processing = false,
  onPress,
  onRename,
  onArchive,
  onDelete,
}: DeskCardProps) {
  const { tokens, radius, space, isCompact } = useTokens();
  const sourceLabel = `${desk.source_count} ${desk.source_count === 1 ? 'source' : 'sources'}`;

  return (
    <View style={styles.cell}>
      <AppCard
        fullHeight
        padding={isCompact ? space.md : space.lg}
        contentStyle={styles.cardBody}
        onPress={onPress}
        testID={`desk-card-${desk.id}`}
        accessibilityLabel={`Open Desk ${desk.title}`}
      >
        <View style={styles.topRow}>
          <View
            style={[
              styles.emojiTile,
              {
                backgroundColor: tokens.surface2,
                borderColor: tokens.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <AppText variant="title">{desk.emoji || '📘'}</AppText>
          </View>

          <View style={styles.topRight}>
            {processing ? <ProgressRing progress={0.45} size={22} /> : null}
            <AppMenu
              renderAnchor={(open) => (
                <AppButton
                  variant="icon"
                  icon="dots-vertical"
                  testID={`desk-menu-${desk.id}`}
                  accessibilityLabel={`Options for ${desk.title}`}
                  onPress={open}
                />
              )}
              items={[
                { label: 'Rename & edit', icon: 'pencil-outline', testID: 'desk-menu-rename', onPress: onRename },
                {
                  label: desk.archived ? 'Restore from archive' : 'Archive Desk',
                  icon: desk.archived ? 'archive-arrow-up-outline' : 'archive-arrow-down-outline',
                  testID: 'desk-menu-archive',
                  onPress: onArchive,
                },
                { label: 'Delete Desk', icon: 'delete-outline', danger: true, testID: 'desk-menu-delete', onPress: onDelete },
              ]}
            />
          </View>
        </View>

        <View style={[styles.middle, { gap: space.xs }]}>
          <AppText variant="body" weight="600" numberOfLines={2}>
            {desk.title}
          </AppText>
          {desk.category ? <AppChip label={desk.category} tone="accent" /> : null}
        </View>

        <AppText variant="caption" muted numberOfLines={1}>
          {formatShortDate(desk.updated_at)} · {sourceLabel}
        </AppText>
      </AppCard>
    </View>
  );
}

export function DeskGridSpacer() {
  return <View style={styles.cell} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 168,
  },
  cardBody: {
    justifyContent: 'space-between',
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emojiTile: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: -8,
  },
  middle: {
    minHeight: 48,
  },
});
