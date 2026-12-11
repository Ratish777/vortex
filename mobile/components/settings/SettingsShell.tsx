import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getVortexPalette } from '../../lib/theme';

interface SettingsShellProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  children: ReactNode;
}

/** Modern top-to-bottom settings sheet container with cohesive header and grouped scroll layout. */
export function SettingsShell({ title, subtitle, icon, children }: SettingsShellProps) {
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  return (
    <View style={[styles.backdrop, { backgroundColor: palette.bg }]}>
      <SafeAreaView style={styles.safeFull} edges={['top', 'bottom']}>
        <View
          style={[
            styles.sheet,
            isWide && styles.sheetWide,
            {
              backgroundColor: palette.bg,
              borderColor: palette.glassBorder,
            },
          ]}
        >
          <View
            style={[
              styles.headerRow,
              {
                backgroundColor: palette.glass,
                borderBottomColor: palette.glassBorder,
              },
            ]}
          >
            <Pressable
              onPress={() => router.back()}
              accessibilityLabel="Back"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: palette.pillBg,
                  borderColor: palette.glassBorder,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons name="arrow-left" size={19} color={palette.textPrimary} />
            </Pressable>

            <View style={styles.titleWrap}>
              {icon ? (
                <View
                  style={[
                    styles.headerIconBadge,
                    { backgroundColor: palette.glassIndigo, borderColor: palette.glassBorderIndigo },
                  ]}
                >
                  <MaterialCommunityIcons name={icon} size={16} color={palette.accentIndigo} />
                </View>
              ) : null}
              <Text
                variant="titleMedium"
                style={[styles.title, { color: palette.textPrimary }]}
                numberOfLines={1}
              >
                {title}
              </Text>
            </View>

            <Pressable
              onPress={() => router.replace('/(main)')}
              accessibilityLabel="Close to dashboard"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: palette.pillBg,
                  borderColor: palette.glassBorder,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons name="close" size={19} color={palette.textPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {subtitle ? (
              <Text variant="bodyMedium" style={[styles.subtitle, { color: palette.textSecondary }]}>
                {subtitle}
              </Text>
            ) : null}
            {children}
          </ScrollView>
        </View>
      </SafeAreaView>
    </View>
  );
}

interface SettingsGroupProps {
  title?: string;
  tint?: 'neutral' | 'indigo' | 'violet' | 'danger';
  children: ReactNode;
}

/** Modern rounded card container with optional uppercase section label. */
export function SettingsGroup({ title, tint = 'neutral', children }: SettingsGroupProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  const borderColor =
    tint === 'indigo'
      ? palette.glassBorderIndigo
      : tint === 'violet'
        ? palette.glassBorderTeal
        : tint === 'danger'
          ? 'rgba(248, 113, 113, 0.35)'
          : palette.glassBorder;

  const backgroundColor =
    tint === 'indigo'
      ? palette.glassIndigo
      : tint === 'danger'
        ? palette.dangerGlass
        : palette.glass;

  return (
    <View style={styles.groupWrap}>
      {title ? (
        <Text variant="labelSmall" style={[styles.groupTitle, { color: palette.textSecondary }]}>
          {title.toUpperCase()}
        </Text>
      ) : null}
      <View style={[styles.groupCard, { backgroundColor, borderColor }]}>{children}</View>
    </View>
  );
}

interface SettingsRowHeaderProps {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  description?: string;
  tone?: 'indigo' | 'violet' | 'danger';
  right?: ReactNode;
}

/** Icon badge + title + muted subtitle row used across modern Settings cards. */
export function SettingsRowHeader({
  icon,
  title,
  description,
  tone = 'indigo',
  right,
}: SettingsRowHeaderProps) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);

  const accentColor =
    tone === 'violet'
      ? palette.accentViolet
      : tone === 'danger'
        ? palette.danger
        : palette.accentIndigo;

  const badgeBg =
    tone === 'violet'
      ? 'rgba(139, 92, 246, 0.16)'
      : tone === 'danger'
        ? palette.dangerGlass
        : 'rgba(99, 102, 241, 0.16)';

  return (
    <View style={styles.rowHeader}>
      <View style={[styles.badge, { backgroundColor: badgeBg }]}>
        <MaterialCommunityIcons name={icon} size={20} color={accentColor} />
      </View>
      <View style={styles.rowTextWrap}>
        <Text variant="titleSmall" style={[styles.rowTitle, { color: palette.textPrimary }]}>
          {title}
        </Text>
        {description ? (
          <Text variant="bodySmall" style={[styles.rowDesc, { color: palette.textSecondary }]}>
            {description}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.rowRight}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  safeFull: {
    flex: 1,
  },
  sheet: {
    flex: 1,
    width: '100%',
  },
  sheetWide: {
    maxWidth: 740,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  headerIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
    gap: 18,
  },
  subtitle: {
    lineHeight: 20,
    paddingHorizontal: 2,
  },
  groupWrap: {
    gap: 8,
  },
  groupTitle: {
    fontWeight: '700',
    letterSpacing: 0.8,
    paddingHorizontal: 6,
  },
  groupCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontWeight: '700',
  },
  rowDesc: {
    lineHeight: 18,
  },
  rowRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
