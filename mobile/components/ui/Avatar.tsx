import { Image, StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export interface AvatarProps {
  name?: string;
  uri?: string | null;
  size?: number;
  backgroundColor?: string;
}

export function Avatar({ name = 'V', uri, size = 36, backgroundColor }: AvatarProps) {
  const { tokens, radius } = useTokens();
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'V';

  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={`${name} avatar`}
        style={{
          width: size,
          height: size,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: tokens.border,
        }}
      />
    );
  }

  return (
    <View
      accessibilityLabel={`${name} avatar`}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          backgroundColor: backgroundColor ?? tokens.primary,
        },
      ]}
    >
      <AppText
        variant={size >= 48 ? 'title' : size >= 32 ? 'small' : 'caption'}
        weight="600"
        color={tokens.onPrimary}
      >
        {initials}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
