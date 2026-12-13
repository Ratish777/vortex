import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Dialog, Portal, TextInput } from 'react-native-paper';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from './AppButton';
import { AppText } from './AppText';

export interface AppDialogProps {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  maxWidth?: number;
}

export function AppDialog({
  visible,
  onDismiss,
  title,
  children,
  actions,
  maxWidth = 460,
}: AppDialogProps) {
  const { tokens, radius } = useTokens();

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onDismiss}
        style={{
          width: '92%',
          maxWidth,
          alignSelf: 'center',
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: tokens.border,
          backgroundColor: tokens.surface,
        }}
      >
        <Dialog.Title>
          <AppText variant="title">{title}</AppText>
        </Dialog.Title>
        <Dialog.Content>{children}</Dialog.Content>
        {actions ? <Dialog.Actions>{actions}</Dialog.Actions> : null}
      </Dialog>
    </Portal>
  );
}

export interface ConfirmDialogProps {
  visible: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmWord?: string;
  danger?: boolean;
  loading?: boolean;
  testIDPrefix?: string;
}

export function ConfirmDialog({
  visible,
  onDismiss,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmWord,
  danger = false,
  loading = false,
  testIDPrefix,
}: ConfirmDialogProps) {
  const { tokens, radius, space } = useTokens();
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!visible) setTyped('');
  }, [visible]);

  const wordMatch = !confirmWord || typed.trim() === confirmWord;

  return (
    <AppDialog
      visible={visible}
      onDismiss={onDismiss}
      title={title}
      actions={
        <View style={[styles.actions, { gap: space.sm }]}>
          <AppButton
            variant="text"
            label={cancelLabel}
            testID={testIDPrefix ? `${testIDPrefix}-cancel` : undefined}
            onPress={onDismiss}
            disabled={loading}
          />
          <AppButton
            variant="filled"
            label={confirmLabel}
            testID={testIDPrefix ? `${testIDPrefix}-confirm` : undefined}
            danger={danger}
            loading={loading}
            disabled={loading || !wordMatch}
            onPress={onConfirm}
          />
        </View>
      }
    >
      <View style={{ gap: space.md }}>
        <AppText variant="body" muted>
          {message}
        </AppText>
        {confirmWord ? (
          <View style={{ gap: space.xs }}>
            <AppText variant="small" weight="600">
              Type {confirmWord} to confirm
            </AppText>
            <TextInput
              mode="outlined"
              value={typed}
              onChangeText={setTyped}
              placeholder={confirmWord}
              accessibilityLabel={`Type ${confirmWord} to confirm`}
              testID={testIDPrefix ? `${testIDPrefix}-input` : undefined}
              autoCapitalize="characters"
              outlineStyle={{ borderRadius: radius.md }}
            />
          </View>
        ) : null}
      </View>
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
