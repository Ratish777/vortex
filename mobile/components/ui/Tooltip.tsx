import { type ReactNode, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export interface TooltipProps {
  label: string;
  children: ReactNode;
}

export function Tooltip({ label, children }: TooltipProps) {
  const { tokens, radius } = useTokens();
  const [visible, setVisible] = useState(false);

  if (Platform.OS !== 'web') {
    return <>{children}</>;
  }

  return (
    <View
      style={styles.wrap}
      {...({
        onMouseEnter: () => setVisible(true),
        onMouseLeave: () => setVisible(false),
      } as object)}
    >
      {children}
      {visible ? (
        <View
          pointerEvents="none"
          style={[
            styles.tip,
            {
              backgroundColor: tokens.surface2,
              borderColor: tokens.border,
              borderRadius: radius.sm,
            },
          ]}
        >
          <AppText variant="caption" color={tokens.text} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  tip: {
    position: 'absolute',
    bottom: '100%',
    alignSelf: 'center',
    marginBottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    zIndex: 40,
  },
});
