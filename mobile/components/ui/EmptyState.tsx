import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon = 'book-open-page-variant-outline',
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { tokens, radius, space } = useTokens();

  return (
    <AppCard padding={space.xxl} contentStyle={[styles.container, { gap: space.md }]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: tokens.primaryContainer, borderRadius: radius.pill },
        ]}
      >
        <MaterialCommunityIcons name={icon} size={24} color={tokens.primary} />
      </View>
      <AppText variant="title" style={styles.center}>
        {title}
      </AppText>
      <AppText variant="body" muted style={[styles.center, styles.desc]}>
        {description}
      </AppText>
      {actionLabel && onAction ? (
        <AppButton variant="filled" label={actionLabel} onPress={onAction} style={{ marginTop: space.xs }} />
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  desc: {
    maxWidth: 380,
  },
});
