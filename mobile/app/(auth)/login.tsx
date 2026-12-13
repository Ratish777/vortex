import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { VortexLogo } from '../../components/common/VortexLogo';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppDialog } from '../../components/ui/AppDialog';
import { AppText } from '../../components/ui/AppText';
import {
  isFirebaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../../lib/auth';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';

export default function LoginScreen() {
  const { tokens, isDark } = useTokens();
  const setThemeMode = useAppStore((s) => s.setThemeMode);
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
    <View style={[styles.flex, { backgroundColor: tokens.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.themeBar}>
            <AppButton
              variant="icon"
              icon={isDark ? 'white-balance-sunny' : 'moon-waning-crescent'}
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              onPress={() => setThemeMode(isDark ? 'light' : 'dark')}
            />
          </View>

          <AppCard style={styles.card}>
            <View style={styles.content}>
              <VortexLogo
                size={44}
                subtitle="Sources, grounded chat & interactive studio"
              />
              <AppText variant="display" style={styles.title}>
                Sign in to Vortex
              </AppText>

              {prefillEmail ? (
                <AppText variant="small" color="primary">
                  Switching account: enter password for {prefillEmail}
                </AppText>
              ) : null}
              {!configured ? (
                <AppText variant="caption" color="muted">
                  Add EXPO_PUBLIC_FIREBASE_* keys in .env to enable Firebase sign-in.
                </AppText>
              ) : null}

              <TextInput
                label="Email"
                mode="outlined"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                testID="login-email-input"
                accessibilityLabel="Email"
              />
              <TextInput
                label="Password"
                mode="outlined"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={handleLogin}
                testID="login-password-input"
                accessibilityLabel="Password"
              />

              <View style={styles.forgotRow}>
                <AppButton
                  variant="text"
                  compact
                  label="Forgot password?"
                  onPress={openResetDialog}
                />
              </View>

              {error ? (
                <AppText variant="small" color="danger" testID="login-error-text">
                  {error}
                </AppText>
              ) : null}
              {resetNotice ? (
                <AppText variant="small" color="primary" testID="login-reset-notice">
                  {resetNotice}
                </AppText>
              ) : null}

              <AppButton
                variant="filled"
                label="Sign In"
                testID="login-submit-button"
                loading={loading}
                disabled={loading || !email || !password}
                onPress={handleLogin}
              />
              <AppButton
                variant="outline"
                icon="google"
                label="Continue with Google"
                disabled={loading}
                onPress={handleGoogleLogin}
              />

              <View style={styles.signupRow}>
                <AppText variant="small" color="muted">
                  New to Vortex?
                </AppText>
                <Link href="/(auth)/signup" asChild>
                  <AppButton variant="text" compact label="Create a new account" />
                </Link>
              </View>
            </View>
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppDialog
        visible={resetOpen}
        onDismiss={() => setResetOpen(false)}
        title="Reset Password"
        maxWidth={420}
        actions={
          <View style={styles.dialogActions}>
            <AppButton variant="text" label="Cancel" onPress={() => setResetOpen(false)} />
            <AppButton
              variant="filled"
              label="Send Reset Link"
              loading={resetBusy}
              disabled={resetBusy || !resetEmail.trim()}
              onPress={handleSendReset}
            />
          </View>
        }
      >
        <View style={styles.dialogBody}>
          <AppText variant="small" color="muted">
            Enter your account email and Firebase will send you a password reset link.
          </AppText>
          <TextInput
            label="Account Email"
            mode="outlined"
            autoCapitalize="none"
            keyboardType="email-address"
            value={resetEmail}
            onChangeText={setResetEmail}
          />
          {resetErr ? (
            <AppText variant="small" color="danger">
              {resetErr}
            </AppText>
          ) : null}
        </View>
      </AppDialog>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  themeBar: {
    width: '100%',
    maxWidth: 440,
    alignItems: 'flex-end',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    padding: 24,
  },
  content: {
    gap: 12,
  },
  title: {
    marginTop: 4,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -4,
  },
  signupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 4,
  },
  dialogBody: { gap: 10 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
