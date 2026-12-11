import { StyleSheet, View } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import type { Desk } from '../../lib/api';
import { getVortexPalette } from '../../lib/theme';
import { GlassCard } from '../common/GlassCard';
import { formatShortDate } from './DeskCard';

interface DeskRowProps {
  desk: Desk;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function DeskRow({ desk, onPress, onEdit, onDelete }: DeskRowProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const sourceLabel = `${desk.source_count} ${desk.source_count === 1 ? 'source' : 'sources'}`;

  return (
    <GlassCard borderRadius={14} padding={12} style={styles.rowCard} onPress={onPress}>
      <View style={styles.row}>
        <Text style={styles.emoji}>{desk.emoji || '📘'}</Text>
        <View style={styles.textWrap}>
          <View style={styles.titleLine}>
            <Text
              variant="titleSmall"
              numberOfLines={1}
              style={[styles.title, { color: palette.textPrimary }]}
            >
              {desk.title}
            </Text>
            {desk.category ? (
              <View
                style={[
                  styles.catPill,
                  { backgroundColor: palette.pillBg, borderColor: palette.glassBorder },
                ]}
              >
                <Text variant="labelSmall" style={{ color: palette.accentTeal }}>
                  {desk.category}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="labelSmall" style={{ color: palette.textSecondary }} numberOfLines={1}>
            {formatShortDate(desk.updated_at)} · {sourceLabel}
          </Text>
        </View>
        <IconButton
          icon="pencil-outline"
          size={18}
          iconColor={palette.textSecondary}
          onPress={onEdit}
          style={{ margin: 0 }}
          accessibilityLabel={`Edit ${desk.title}`}
        />
        <IconButton
          icon="delete-outline"
          size={18}
          iconColor={palette.textSecondary}
          onPress={onDelete}
          style={{ margin: 0 }}
          accessibilityLabel={`Delete ${desk.title}`}
        />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  rowCard: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emoji: {
    fontSize: 24,
    marginLeft: 2,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
  catPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
});
