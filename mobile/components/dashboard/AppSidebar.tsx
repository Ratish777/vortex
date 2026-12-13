import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Desk } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { VortexLogo } from '../common/VortexLogo';
import { AppButton, AppMenu, AppText, Avatar, Tooltip } from '../ui';

interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNewDesk: () => void;
  onFocusSearch?: () => void;
  showArchived: boolean;
  onSelectArchived: (archived: boolean) => void;
  recentDesks: Desk[];
  onOpenDesk: (deskId: string) => void;
  userName: string;
  userEmail: string;
  onOpenSettings: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  onNewDesk,
  onFocusSearch,
  showArchived,
  onSelectArchived,
  recentDesks,
  onOpenDesk,
  userName,
  userEmail,
  onOpenSettings,
  onSwitchAccount,
  onSignOut,
}: AppSidebarProps) {
  const { tokens, radius, space } = useTokens();
  const width = collapsed ? 72 : 280;

  return (
    <View
      style={[
        styles.sidebar,
        {
          width,
          backgroundColor: tokens.surface,
          borderRightColor: tokens.border,
          paddingHorizontal: collapsed ? space.sm : space.md,
          paddingVertical: space.md,
          gap: space.md,
        },
      ]}
    >
      {/* Top logo + collapse toggle */}
      <View style={[styles.topRow, collapsed && styles.topRowCollapsed]}>
        <VortexLogo size={30} showWordmark={!collapsed} />
        <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <AppButton
            variant="icon"
            icon={collapsed ? 'chevron-right' : 'chevron-left'}
            accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onPress={onToggleCollapse}
          />
        </Tooltip>
      </View>

      {/* New Desk CTA */}
      {collapsed ? (
        <Tooltip label="New Desk">
          <AppButton
            variant="filled"
            icon="plus"
            testID="sidebar-new-desk-btn"
            accessibilityLabel="New Desk"
            onPress={onNewDesk}
            style={{ width: 48, alignSelf: 'center', borderRadius: radius.pill }}
          />
        </Tooltip>
      ) : (
        <AppButton
          variant="filled"
          icon="plus"
          label="New Desk"
          testID="sidebar-new-desk-btn"
          onPress={onNewDesk}
          style={{ borderRadius: radius.pill }}
        />
      )}

      {/* Navigation items */}
      <View style={{ gap: space.xs }}>
        {collapsed && onFocusSearch ? (
          <Tooltip label="Search Desks">
            <Pressable
              onPress={onFocusSearch}
              accessibilityRole="button"
              accessibilityLabel="Search Desks"
              style={({ pressed }) => [
                styles.navItem,
                styles.navCollapsed,
                { borderRadius: radius.md, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <MaterialCommunityIcons name="magnify" size={20} color={tokens.textMuted} />
            </Pressable>
          </Tooltip>
        ) : null}

        <Pressable
          onPress={() => onSelectArchived(false)}
          testID="sidebar-all-desks"
          accessibilityRole="button"
          accessibilityLabel="All Desks"
          style={({ pressed }) => [
            styles.navItem,
            collapsed && styles.navCollapsed,
            {
              borderRadius: radius.md,
              backgroundColor: !showArchived ? tokens.primaryContainer : 'transparent',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="view-grid-outline"
            size={20}
            color={!showArchived ? tokens.primary : tokens.textMuted}
          />
          {!collapsed ? (
            <AppText
              variant="small"
              weight="600"
              color={!showArchived ? tokens.primary : tokens.text}
            >
              All Desks
            </AppText>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => onSelectArchived(true)}
          testID="sidebar-archived-desks"
          accessibilityRole="button"
          accessibilityLabel="Archived Desks"
          style={({ pressed }) => [
            styles.navItem,
            collapsed && styles.navCollapsed,
            {
              borderRadius: radius.md,
              backgroundColor: showArchived ? tokens.primaryContainer : 'transparent',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="archive-outline"
            size={20}
            color={showArchived ? tokens.primary : tokens.textMuted}
          />
          {!collapsed ? (
            <AppText
              variant="small"
              weight="600"
              color={showArchived ? tokens.primary : tokens.text}
            >
              Archived
            </AppText>
          ) : null}
        </Pressable>
      </View>

      {/* Recent Desks list */}
      {!collapsed ? (
        <View style={[styles.recentSection, { borderTopColor: tokens.border, paddingTop: space.md }]}>
          <AppText variant="caption" muted style={{ paddingHorizontal: space.sm, marginBottom: space.xs }}>
            Recent Desks
          </AppText>
          <ScrollView style={styles.recentList} showsVerticalScrollIndicator={false}>
            {recentDesks.slice(0, 8).map((d) => (
              <Pressable
                key={d.id}
                onPress={() => onOpenDesk(d.id)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${d.title}`}
                style={({ pressed }) => [
                  styles.recentRow,
                  {
                    borderRadius: radius.md,
                    backgroundColor: pressed ? tokens.surface2 : 'transparent',
                  },
                ]}
              >
                <AppText variant="small">{d.emoji || '📘'}</AppText>
                <AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>
                  {d.title}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      {/* Bottom Profile Menu */}
      <View style={[styles.footer, { borderTopColor: tokens.border, paddingTop: space.sm }]}>
        <AppMenu
          renderAnchor={(open) => (
            <Pressable
              onPress={open}
              testID="sidebar-account-menu"
              accessibilityRole="button"
              accessibilityLabel="Account menu"
              style={({ pressed }) => [
                styles.profileRow,
                collapsed && styles.navCollapsed,
                {
                  borderRadius: radius.md,
                  backgroundColor: pressed ? tokens.surface2 : 'transparent',
                },
              ]}
            >
              <Avatar name={userName} size={34} />
              {!collapsed ? (
                <View style={styles.profileInfo}>
                  <AppText variant="small" weight="600" numberOfLines={1}>
                    {userName}
                  </AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {userEmail}
                  </AppText>
                </View>
              ) : null}
              {!collapsed ? (
                <MaterialCommunityIcons name="dots-vertical" size={18} color={tokens.textMuted} />
              ) : null}
            </Pressable>
          )}
          items={[
            { label: 'Settings', icon: 'cog-outline', testID: 'menu-settings', onPress: onOpenSettings },
            { label: 'Switch account', icon: 'account-switch-outline', testID: 'menu-switch-account', onPress: onSwitchAccount },
            { label: 'Sign out', icon: 'logout', danger: true, testID: 'menu-sign-out', onPress: onSignOut },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    borderRightWidth: 1,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topRowCollapsed: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  navItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  navCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  recentSection: {
    flex: 1,
    borderTopWidth: 1,
    minHeight: 0,
  },
  recentList: {
    flex: 1,
  },
  recentRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  footer: {
    borderTopWidth: 1,
  },
  profileRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 10,
  },
  profileInfo: {
    flex: 1,
    gap: 1,
  },
});
