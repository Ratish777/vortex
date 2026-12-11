import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, TextInput, useTheme } from 'react-native-paper';
import { AmbientBackdrop, GlassCard } from '../../components/common/GlassCard';
import { VortexLogo } from '../../components/common/VortexLogo';
import { signUpWithEmail } from '../../lib/auth';
import { getVortexPalette } from '../../lib/theme';

export default function SignUpScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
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
    <AmbientBackdrop>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <GlassCard elevated borderRadius={30} padding={26} style={styles.card}>
            <View style={styles.content}>
              <VortexLogo size={46} subtitle="Build isolated AI study Desks" />
              <Text variant="headlineSmall" style={[styles.title, { color: palette.textPrimary }]}>
                Create Vortex Account
              </Text>
              <TextInput
                label="Name"
                mode="outlined"
                value={name}
                onChangeText={setName}
                outlineStyle={styles.inputOutline}
              />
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
                label="Password (6+ characters)"
                mode="outlined"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                outlineStyle={styles.inputOutline}
              />
              <Text variant="bodySmall" style={{ color: palette.textSecondary, paddingHorizontal: 2 }}>
                We'll send an email verification link to your inbox after sign-up.
              </Text>
              {error ? (
                <HelperText type="error" visible>
                  {error}
                </HelperText>
              ) : null}
              <Button
                mode="contained"
                onPress={handleSignUp}
                loading={loading}
                disabled={loading || !email || password.length < 6}
                buttonColor={palette.accentIndigo}
                textColor={palette.onPrimary}
                style={styles.pillBtn}
                contentStyle={styles.btnHeight}
              >
                Sign Up
              </Button>
              <Link href="/(auth)/login" asChild>
                <Button mode="text" textColor={palette.accentTeal}>
                  Already have an account? Sign in
                </Button>
              </Link>
            </View>
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>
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
  content: { gap: 12 },
  title: { fontWeight: '700', marginTop: 6 },
  inputOutline: { borderRadius: 16 },
  pillBtn: { borderRadius: 999 },
  btnHeight: { height: 46 },
});
