import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import { AmbientBackdrop, GlassCard } from '../../components/common/GlassCard';
import { VortexLogo } from '../../components/common/VortexLogo';
import {
  isFirebaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../../lib/auth';
import { getVortexPalette, glassDialogStyle } from '../../lib/theme';
import { useAppStore } from '../../stores/useAppStore';

export default function LoginScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const prefillEmail = useAppStore((s) => s.prefillEmail);
  const setPrefillEmail = useAppStore((s) => s.setPrefillEmail);

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetErr, setResetErr] = useState('');

  const configured = isFirebaseConfigured();

  useEffect(() => {
    if (prefillEmail) {
      setEmail(prefillEmail);
    }
  }, [prefillEmail]);

  async function handleLogin() {
    setError('');
    setLoading(true);
    try {
      await signInWithEmail(email.trim(), password);
      setPrefillEmail('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setResetNotice('');
    setLoading(true);
    try {
      await signInWithGoogle();
      setPrefillEmail('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function openResetDialog() {
    setResetEmail(email.trim());
    setResetErr('');
    setResetOpen(true);
  }

  async function handleSendReset() {
    setResetErr('');
    setResetBusy(true);
    try {
      await sendPasswordReset(resetEmail);
      setResetOpen(false);
      setResetNotice(`Password reset link sent to ${resetEmail.trim()}. Check your inbox/spam.`);
    } catch (err) {
      setResetErr((err as Error).message);
    } finally {
      setResetBusy(false);
    }
  }

  return (
    <AmbientBackdrop>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <GlassCard elevated borderRadius={30} padding={26} style={styles.card}>
            <View style={styles.content}>
              <VortexLogo
                size={48}
                subtitle="Sources, grounded chat & interactive studio"
              />
              <Text variant="headlineSmall" style={[styles.title, { color: palette.textPrimary }]}>
                Sign in to Vortex
              </Text>
              {prefillEmail ? (
                <HelperText type="info" visible style={{ marginTop: -6 }}>
                  Switching account: enter password for {prefillEmail}
                </HelperText>
              ) : null}
              {!configured ? (
                <HelperText type="info" visible>
                  Add EXPO_PUBLIC_FIREBASE_* keys in .env to enable Firebase sign-in.
                </HelperText>
              ) : null}

              <TextInput
                label="Email"
                mode="outlined"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                outlineStyle={styles.inputOutline}
              />
              <TextInput
                label="Password"
                mode="outlined"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={handleLogin}
                outlineStyle={styles.inputOutline}
              />

              <Button
                mode="text"
                compact
                textColor={palette.accentIndigo}
                onPress={openResetDialog}
                style={styles.forgotBtn}
              >
                Forgot password?
              </Button>

              {error ? (
                <HelperText type="error" visible>
                  {error}
                </HelperText>
              ) : null}
              {resetNotice ? (
                <HelperText type="info" visible style={{ color: palette.accentIndigo }}>
                  {resetNotice}
                </HelperText>
              ) : null}

              <Button
                mode="contained"
                onPress={handleLogin}
                loading={loading}
                disabled={loading || !email || !password}
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={styles.pillBtn}
                contentStyle={styles.btnHeight}
              >
                Sign In
              </Button>
              <Button
                mode="outlined"
                icon="google"
                onPress={handleGoogleLogin}
                disabled={loading}
                style={[styles.pillBtn, { borderColor: palette.glassBorder }]}
                contentStyle={styles.btnHeight}
              >
                Continue with Google
              </Button>

              <Link href="/(auth)/signup" asChild>
                <Button mode="text" textColor={palette.accentTeal}>
                  Create a new account
                </Button>
              </Link>
            </View>
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>

      <Portal>
        <Dialog
          visible={resetOpen}
          onDismiss={() => setResetOpen(false)}
          style={glassDialogStyle(palette, 420)}
        >
          <Dialog.Title>Reset Password</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall" style={{ color: palette.textSecondary, lineHeight: 18 }}>
              Enter your account email and Firebase will send you a password reset link.
            </Text>
            <TextInput
              label="Account Email"
              mode="outlined"
              autoCapitalize="none"
              keyboardType="email-address"
              value={resetEmail}
              onChangeText={setResetEmail}
              outlineStyle={styles.inputOutline}
            />
            {resetErr ? (
              <HelperText type="error" visible>
                {resetErr}
              </HelperText>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setResetOpen(false)}>Cancel</Button>
            <Button
              mode="contained"
              buttonColor={palette.accentIndigo}
              textColor={palette.onPrimary}
              loading={resetBusy}
              disabled={resetBusy || !resetEmail.trim()}
              onPress={handleSendReset}
            >
              Send Reset Link
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </AmbientBackdrop>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 430,
  },
  content: {
    gap: 12,
  },
  title: {
    fontWeight: '700',
    marginTop: 6,
  },
  inputOutline: {
    borderRadius: 16,
  },
  pillBtn: {
    borderRadius: 999,
  },
  btnHeight: {
    height: 46,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: -4,
  },
});
