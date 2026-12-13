import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { VortexLogo } from '../../components/common/VortexLogo';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppText } from '../../components/ui/AppText';
import { signUpWithEmail } from '../../lib/auth';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';

export default function SignUpScreen() {
  const { tokens, isDark } = useTokens();
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSignUp() {
    setError('');
    setLoading(true);
    try {
      await signUpWithEmail(name.trim(), email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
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
              <VortexLogo size={44} subtitle="Build isolated AI study Desks" />
              <AppText variant="display" style={styles.title}>
                Create Account
              </AppText>

              <TextInput
                label="Name"
                mode="outlined"
                value={name}
                onChangeText={setName}
                testID="signup-name-input"
                accessibilityLabel="Name"
              />
              <TextInput
                label="Email"
                mode="outlined"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                testID="signup-email-input"
                accessibilityLabel="Email"
              />
              <TextInput
                label="Password (6+ characters)"
                mode="outlined"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                testID="signup-password-input"
                accessibilityLabel="Password"
              />

              <AppText variant="caption" color="muted">
                We&apos;ll send an email verification link to your inbox after sign-up.
              </AppText>

              {error ? (
                <AppText variant="small" color="danger" testID="signup-error-text">
                  {error}
                </AppText>
              ) : null}

              <AppButton
                variant="filled"
                label="Sign Up"
                testID="signup-submit-button"
                loading={loading}
                disabled={loading || !email || password.length < 6}
                onPress={handleSignUp}
              />

              <View style={styles.signinRow}>
                <AppText variant="small" color="muted">
                  Already have an account?
                </AppText>
                <Link href="/(auth)/login" asChild>
                  <AppButton variant="text" compact label="Sign in" />
                </Link>
              </View>
            </View>
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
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
  signinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 4,
  },
});
