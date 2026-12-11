import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppText } from './AppText';

export type ToastTone = 'info' | 'success' | 'error';

interface ToastState {
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const { tokens, radius, space } = useTokens();
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ message, tone });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const iconName =
    toast?.tone === 'error'
      ? 'alert-circle-outline'
      : toast?.tone === 'success'
        ? 'check-circle-outline'
        : 'information-outline';
  const accentColor =
    toast?.tone === 'error'
      ? tokens.danger
      : toast?.tone === 'success'
        ? tokens.success
        : tokens.primary;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={[styles.host, { bottom: space.xl }]}>
          <View
            style={[
              styles.pill,
              {
                backgroundColor: tokens.surface,
                borderColor: accentColor,
                borderRadius: radius.pill,
                paddingHorizontal: space.lg,
                paddingVertical: space.sm,
                gap: space.sm,
                shadowColor: tokens.shadow,
              },
            ]}
          >
            <MaterialCommunityIcons name={iconName} size={18} color={accentColor} />
            <AppText variant="small" weight="500" color={tokens.text}>
              {toast.message}
            </AppText>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
