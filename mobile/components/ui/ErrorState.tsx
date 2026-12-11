import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';

export interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const { tokens, radius, space } = useTokens();

  return (
    <AppCard variant="danger" padding={space.xl} contentStyle={[styles.container, { gap: space.md }]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: tokens.surface, borderRadius: radius.pill },
        ]}
      >
        <MaterialCommunityIcons name="alert-circle-outline" size={24} color={tokens.danger} />
      </View>
      <AppText variant="title" color={tokens.danger} style={styles.center}>
        Something went wrong
      </AppText>
      <AppText variant="body" style={[styles.center, styles.msg]}>
        {message}
      </AppText>
      {onRetry ? (
        <AppButton variant="outline" danger label="Retry" onPress={onRetry} />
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
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  msg: {
    maxWidth: 380,
  },
});
