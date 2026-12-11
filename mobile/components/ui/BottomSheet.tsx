import { type ReactNode, useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from './AppButton';
import { AppText } from './AppText';

export interface BottomSheetProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  children: ReactNode;
}

export function BottomSheet({ visible, onDismiss, title, children }: BottomSheetProps) {
  const { tokens, radius, space, motionMs, reduceMotion } = useTokens();
  const translateY = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      translateY.setValue(0);
      return;
    }
    translateY.setValue(40);
    Animated.timing(translateY, {
      toValue: 0,
      duration: motionMs(300),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [motionMs, reduceMotion, translateY, visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onDismiss}
    >
      <View style={[styles.backdrop, { backgroundColor: tokens.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              padding: space.lg,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          </View>
          {title ? (
            <View style={[styles.header, { marginBottom: space.md }]}>
              <AppText variant="title" style={{ flex: 1 }}>
                {title}
              </AppText>
              <AppButton variant="icon" icon="close" accessibilityLabel="Close sheet" onPress={onDismiss} />
            </View>
          ) : null}
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    maxHeight: '82%',
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  handleWrap: {
    alignItems: 'center',
    paddingBottom: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scroll: {
    maxHeight: 520,
  },
});
