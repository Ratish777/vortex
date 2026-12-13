import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';

interface SettingsShellProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  children: ReactNode;
}

export function SettingsShell({ title, subtitle, icon, children }: SettingsShellProps) {
  const router = useRouter();
  const { tokens, radius } = useTokens();

  return (
    <SafeAreaView
      style={[styles.safeFull, { backgroundColor: tokens.background }]}
      edges={['top', 'bottom']}
    >
      <View
        style={[
          styles.headerRow,
          { backgroundColor: tokens.surface, borderBottomColor: tokens.border },
        ]}
      >
        <AppButton
          variant="icon"
          icon="arrow-left"
          testID="settings-back-button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <View style={styles.titleWrap}>
          {icon ? (
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: tokens.primaryContainer, borderRadius: radius.sm },
              ]}
            >
              <MaterialCommunityIcons name={icon} size={18} color={tokens.primary} />
            </View>
          ) : null}
          <AppText variant="title" weight="600" numberOfLines={1} style={styles.flex1}>
            {title}
          </AppText>
        </View>
        <AppButton
          variant="icon"
          icon="close"
          testID="settings-close-button"
          accessibilityLabel="Close to dashboard"
          onPress={() => router.replace('/(main)')}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {subtitle ? (
          <AppText variant="small" color="muted">
            {subtitle}
          </AppText>
        ) : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeFull: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  iconBadge: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  content: {
    padding: 16,
    gap: 14,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 36,
  },
});
