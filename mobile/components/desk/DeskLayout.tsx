import { MaterialCommunityIcons } from '@expo/vector-icons';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { cache } from '../../lib/cache';
import { type DeskTab, useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Tooltip } from '../ui/Tooltip';
import { ChatPanel } from './ChatPanel';
import { SourcesPanel } from './SourcesPanel';
import { StudioPanel } from './StudioPanel';

interface RailPrefs {
  sourcesCollapsed: boolean;
  studioCollapsed: boolean;
  drawerPane: 'sources' | 'studio';
  drawerCollapsed: boolean;
}

const DEFAULT_PREFS: RailPrefs = {
  sourcesCollapsed: false,
  studioCollapsed: false,
  drawerPane: 'sources',
  drawerCollapsed: false,
};

const TABS: Array<{
  key: DeskTab;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}> = [
  { key: 'sources', label: 'Sources', icon: 'file-document-multiple-outline' },
  { key: 'chat', label: 'Chat', icon: 'chat-outline' },
  { key: 'studio', label: 'Studio', icon: 'auto-fix' },
];

export function DeskLayout({
  deskId,
  sourcesSlot,
  chatSlot,
  studioSlot,
}: {
  deskId: string;
  sourcesSlot?: ReactNode;
  chatSlot?: ReactNode;
  studioSlot?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const { tokens, radius } = useTokens();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const activeTab = useAppStore((s) => s.activeDeskTab);
  const setActiveTab = useAppStore((s) => s.setActiveDeskTab);

  const [prefs, setPrefs] = useState<RailPrefs>(DEFAULT_PREFS);
  const prefsKey = `${userId}:desk_rails:${deskId || 'default'}`;

  useEffect(() => {
    let alive = true;
    cache.get<RailPrefs>(prefsKey).then((stored) => {
      if (alive && stored) {
        setPrefs({ ...DEFAULT_PREFS, ...stored });
      }
    });
    return () => {
      alive = false;
    };
  }, [prefsKey]);

  function updatePrefs(patch: Partial<RailPrefs>) {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      cache.set(prefsKey, next).catch(() => undefined);
      return next;
    });
  }

  const renderSources = () => sourcesSlot ?? <SourcesPanel deskId={deskId} />;
  const renderChat = () => chatSlot ?? <ChatPanel deskId={deskId} />;
  const renderStudio = () => studioSlot ?? <StudioPanel deskId={deskId} />;

  // 1024px+ -> Three collapsible panels with 8px gaps and soft borders
  if (width >= 1024) {
    return (
      <View style={styles.threeColRow}>
        {/* Sources Panel or 52px Slim Icon Rail */}
        {prefs.sourcesCollapsed ? (
          <View
            style={[
              styles.rail,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <Tooltip label="Expand Sources">
              <AppButton
                variant="icon"
                icon="dock-left"
                accessibilityLabel="Expand Sources panel"
                onPress={() => updatePrefs({ sourcesCollapsed: false })}
              />
            </Tooltip>
            <Tooltip label="Sources">
              <AppButton
                variant="icon"
                icon="file-document-multiple-outline"
                accessibilityLabel="Open Sources panel"
                onPress={() => updatePrefs({ sourcesCollapsed: false })}
              />
            </Tooltip>
          </View>
        ) : (
          <View
            style={[
              styles.sidePane,
              styles.sourcesWidth,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={[styles.collapseBar, { borderBottomColor: tokens.border }]}>
              <View style={styles.collapseTitleRow}>
                <MaterialCommunityIcons
                  name="file-document-multiple-outline"
                  size={18}
                  color={tokens.primary}
                />
                <AppText variant="small" weight="600">
                  Sources
                </AppText>
              </View>
              <Tooltip label="Collapse Sources">
                <AppButton
                  variant="icon"
                  icon="chevron-left"
                  accessibilityLabel="Collapse Sources panel"
                  onPress={() => updatePrefs({ sourcesCollapsed: true })}
                />
              </Tooltip>
            </View>
            <View style={styles.paneBody}>{renderSources()}</View>
          </View>
        )}

        {/* Center Chat Panel */}
        <View
          style={[
            styles.centerPane,
            {
              backgroundColor: tokens.background,
              borderColor: tokens.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          {renderChat()}
        </View>

        {/* Studio Panel or 52px Slim Icon Rail */}
        {prefs.studioCollapsed ? (
          <View
            style={[
              styles.rail,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <Tooltip label="Expand Studio">
              <AppButton
                variant="icon"
                icon="dock-right"
                accessibilityLabel="Expand Studio panel"
                onPress={() => updatePrefs({ studioCollapsed: false })}
              />
            </Tooltip>
            <Tooltip label="Studio">
              <AppButton
                variant="icon"
                icon="auto-fix"
                accessibilityLabel="Open Studio panel"
                onPress={() => updatePrefs({ studioCollapsed: false })}
              />
            </Tooltip>
          </View>
        ) : (
          <View
            style={[
              styles.sidePane,
              styles.studioWidth,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={[styles.collapseBar, { borderBottomColor: tokens.border }]}>
              <View style={styles.collapseTitleRow}>
                <MaterialCommunityIcons name="auto-fix" size={18} color={tokens.accent} />
                <AppText variant="small" weight="600">
                  Studio
                </AppText>
              </View>
              <Tooltip label="Collapse Studio">
                <AppButton
                  variant="icon"
                  icon="chevron-right"
                  accessibilityLabel="Collapse Studio panel"
                  onPress={() => updatePrefs({ studioCollapsed: true })}
                />
              </Tooltip>
            </View>
            <View style={styles.paneBody}>{renderStudio()}</View>
          </View>
        )}
      </View>
    );
  }

  // 600px .. 1023px -> Two panes: Chat + switchable Sources / Studio side drawer
  if (width >= 600) {
    return (
      <View style={styles.threeColRow}>
        <View
          style={[
            styles.centerPane,
            {
              backgroundColor: tokens.background,
              borderColor: tokens.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          {renderChat()}
        </View>

        {prefs.drawerCollapsed ? (
          <View
            style={[
              styles.rail,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <AppButton
              variant="icon"
              icon="file-document-multiple-outline"
              testID="desk-drawer-open-sources"
              accessibilityLabel="Open Sources drawer"
              onPress={() => updatePrefs({ drawerCollapsed: false, drawerPane: 'sources' })}
            />
            <AppButton
              variant="icon"
              icon="auto-fix"
              testID="desk-drawer-open-studio"
              accessibilityLabel="Open Studio drawer"
              onPress={() => updatePrefs({ drawerCollapsed: false, drawerPane: 'studio' })}
            />
          </View>
        ) : (
          <View
            style={[
              styles.sidePane,
              styles.tabletDrawerWidth,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={[styles.collapseBar, { borderBottomColor: tokens.border }]}>
              <SegmentedControl
                testID="desk-drawer-switcher"
                value={prefs.drawerPane}
                onChange={(val) => updatePrefs({ drawerPane: val as 'sources' | 'studio' })}
                options={[
                  { value: 'sources', label: 'Sources' },
                  { value: 'studio', label: 'Studio' },
                ]}
                style={styles.drawerSwitcher}
              />
              <AppButton
                variant="icon"
                icon="chevron-right"
                accessibilityLabel="Collapse side drawer"
                onPress={() => updatePrefs({ drawerCollapsed: true })}
              />
            </View>
            <View style={styles.paneBody}>
              {prefs.drawerPane === 'sources' ? renderSources() : renderStudio()}
            </View>
          </View>
        )}
      </View>
    );
  }

  // Under 600px -> Full-screen active tab + compact bottom tab bar
  return (
    <View style={styles.mobileContainer}>
      <View style={styles.mobileContent}>
        {activeTab === 'sources'
          ? renderSources()
          : activeTab === 'studio'
            ? renderStudio()
            : renderChat()}
      </View>

      <View
        style={[
          styles.bottomTabs,
          {
            backgroundColor: tokens.surface,
            borderTopColor: tokens.border,
          },
        ]}
      >
        {TABS.map((t) => {
          const selected = activeTab === t.key;
          return (
            <Pressable
              key={t.key}
              testID={`desk-tab-${t.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`${t.label} tab`}
              onPress={() => setActiveTab(t.key)}
              style={({ pressed }) => [
                styles.tabBtn,
                selected && {
                  backgroundColor: tokens.primaryContainer,
                  borderRadius: radius.md,
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              <MaterialCommunityIcons
                name={t.icon}
                size={20}
                color={selected ? tokens.primary : tokens.textMuted}
              />
              <AppText
                variant="caption"
                weight={selected ? '600' : '400'}
                color={selected ? 'primary' : 'muted'}
              >
                {t.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  threeColRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 8,
  },
  sidePane: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  sourcesWidth: {
    width: 320,
    minWidth: 320,
    maxWidth: 320,
  },
  studioWidth: {
    width: 360,
    minWidth: 360,
    maxWidth: 360,
  },
  tabletDrawerWidth: {
    width: 320,
    minWidth: 300,
    maxWidth: 340,
  },
  centerPane: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rail: {
    width: 52,
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  collapseBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    gap: 8,
  },
  collapseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  drawerSwitcher: {
    flex: 1,
  },
  paneBody: {
    flex: 1,
    minHeight: 0,
  },
  mobileContainer: {
    flex: 1,
  },
  mobileContent: {
    flex: 1,
  },
  bottomTabs: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
  },
});
