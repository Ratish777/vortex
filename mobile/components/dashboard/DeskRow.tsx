import { StyleSheet, View } from 'react-native';
import type { Desk } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton, AppCard, AppChip, AppMenu, AppText, ProgressRing } from '../ui';
import { formatShortDate } from './DeskCard';

interface DeskRowProps {
  desk: Desk;
  processing?: boolean;
  onPress: () => void;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function DeskRow({
  desk,
  processing = false,
  onPress,
  onRename,
  onArchive,
  onDelete,
}: DeskRowProps) {
  const { tokens, radius, space } = useTokens();
  const sourceLabel = `${desk.source_count} ${desk.source_count === 1 ? 'source' : 'sources'}`;

  return (
    <AppCard
      padding={space.md}
      style={{ marginBottom: space.sm }}
      onPress={onPress}
      testID={`desk-row-${desk.id}`}
      accessibilityLabel={`Open Desk ${desk.title}`}
    >
      <View style={[styles.row, { gap: space.md }]}>
        <View
          style={[
            styles.emojiTile,
            { backgroundColor: tokens.surface2, borderColor: tokens.border, borderRadius: radius.md },
          ]}
        >
          <AppText variant="body">{desk.emoji || '📘'}</AppText>
        </View>

        <View style={styles.textWrap}>
          <View style={[styles.titleLine, { gap: space.sm }]}>
            <AppText variant="body" weight="600" numberOfLines={1} style={styles.title}>
              {desk.title}
            </AppText>
            {desk.category ? <AppChip label={desk.category} tone="accent" /> : null}
          </View>
          <AppText variant="caption" muted numberOfLines={1}>
            {formatShortDate(desk.updated_at)} · {sourceLabel}
          </AppText>
        </View>

        {processing ? <ProgressRing progress={0.45} size={20} /> : null}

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
    </AppCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emojiTile: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    flexShrink: 1,
  },
});
