import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, Menu, Text, useTheme } from 'react-native-paper';
import type { Desk } from '../../lib/api';
import { getVortexPalette } from '../../lib/theme';
import { GlassCard } from '../common/GlassCard';

interface DeskCardProps {
  desk: Desk;
  onPress: () => void;
  onEdit: () => void;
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

export function DeskCard({ desk, onPress, onEdit, onDelete }: DeskCardProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const [menuOpen, setMenuOpen] = useState(false);
  const sourceLabel = `${desk.source_count} ${desk.source_count === 1 ? 'source' : 'sources'}`;

  return (
    <View style={styles.cell}>
      <GlassCard
        borderRadius={16}
        padding={16}
        fullHeight
        contentStyle={styles.cardBody}
        onPress={onPress}
      >
        <View style={styles.topRow}>
          <Text style={styles.emoji}>{desk.emoji || '📘'}</Text>
          <Menu
            visible={menuOpen}
            onDismiss={() => setMenuOpen(false)}
            anchor={
              <IconButton
                icon="dots-vertical"
                size={18}
                iconColor={palette.textSecondary}
                onPress={() => setMenuOpen(true)}
                style={styles.menuBtn}
                accessibilityLabel={`Options for ${desk.title}`}
              />
            }
          >
            <Menu.Item
              leadingIcon="pencil-outline"
              onPress={() => {
                setMenuOpen(false);
                onEdit();
              }}
              title="Edit emoji & category"
            />
            <Menu.Item
              leadingIcon="delete-outline"
              onPress={() => {
                setMenuOpen(false);
                onDelete();
              }}
              title="Delete Desk"
            />
          </Menu>
        </View>

        <View style={styles.middle}>
          <Text
            variant="titleMedium"
            numberOfLines={2}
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
              <Text variant="labelSmall" style={{ color: palette.accentTeal }} numberOfLines={1}>
                {desk.category}
              </Text>
            </View>
          ) : null}
        </View>

        <Text variant="bodySmall" style={{ color: palette.textSecondary }} numberOfLines={1}>
          {formatShortDate(desk.updated_at)} · {sourceLabel}
        </Text>
      </GlassCard>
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
    minHeight: 158,
  },
  cardBody: {
    justifyContent: 'space-between',
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emoji: {
    fontSize: 30,
    lineHeight: 36,
  },
  menuBtn: {
    margin: -8,
  },
  middle: {
    gap: 6,
  },
  title: {
    fontWeight: '600',
    lineHeight: 22,
  },
  catPill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
});
