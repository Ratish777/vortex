import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { getVortexPalette } from '../../lib/theme';
import { useAppStore, type DeskTab } from '../../stores/useAppStore';
import { GlassCard } from '../common/GlassCard';
import { ChatPanel } from './ChatPanel';
import { SourcesPanel } from './SourcesPanel';
import { StudioPanel } from './StudioPanel';

/**
 * Responsive Desk container matching Google NotebookLM layout:
 * - >= 1024px: 3 clean full-height columns side-by-side (Sources, Chat, Studio)
 * - < 1024px: active panel fills screen with clean bottom tab pills
 * Never fetches data itself.
 */
export function DeskLayout({ deskId }: { deskId: string }) {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const activeTab = useAppStore((s) => s.activeDeskTab);
  const setActiveTab = useAppStore((s) => s.setActiveDeskTab);

  if (width >= 1024) {
    return (
      <View style={styles.wideRow}>
        <GlassCard borderRadius={16} padding={0} style={styles.sideCol} contentStyle={styles.panelFill}>
          <SourcesPanel deskId={deskId} />
        </GlassCard>
        <GlassCard borderRadius={16} padding={0} style={styles.centerCol} contentStyle={styles.panelFill}>
          <ChatPanel deskId={deskId} />
        </GlassCard>
        <GlassCard borderRadius={16} padding={0} style={styles.sideCol} contentStyle={styles.panelFill}>
          <StudioPanel deskId={deskId} />
        </GlassCard>
      </View>
    );
  }

  const tabs: Array<{
    key: DeskTab;
    label: string;
    icon: 'file-document-outline' | 'chat-processing-outline' | 'creation';
  }> = [
    { key: 'sources', label: 'Sources', icon: 'file-document-outline' },
    { key: 'chat', label: 'Chat', icon: 'chat-processing-outline' },
    { key: 'studio', label: 'Studio', icon: 'creation' },
  ];

  return (
    <View style={styles.narrowWrap}>
      <View style={styles.tabBody}>
        <GlassCard borderRadius={16} padding={0} style={styles.panelFill} contentStyle={styles.panelFill}>
          {activeTab === 'sources' ? (
            <SourcesPanel deskId={deskId} />
          ) : activeTab === 'chat' ? (
            <ChatPanel deskId={deskId} />
          ) : (
            <StudioPanel deskId={deskId} />
          )}
        </GlassCard>
      </View>

      <View style={styles.bottomDock}>
        <GlassCard elevated borderRadius={20} padding={5} contentStyle={styles.tabRow}>
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => [
                  styles.tabBtn,
                  active && {
                    backgroundColor: palette.glassIndigo,
                    borderColor: palette.glassBorderIndigo,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialCommunityIcons
                  name={tab.icon}
                  size={18}
                  color={active ? palette.accentTeal : palette.textSecondary}
                />
                <Text
                  variant="labelMedium"
                  style={{
                    color: active ? palette.textPrimary : palette.textSecondary,
                    fontWeight: active ? '600' : '500',
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </GlassCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wideRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  sideCol: {
    flex: 1,
    maxWidth: 420,
  },
  centerCol: {
    flex: 1.45,
  },
  panelFill: {
    flex: 1,
  },
  narrowWrap: {
    flex: 1,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  tabBody: {
    flex: 1,
  },
  bottomDock: {
    width: '100%',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
