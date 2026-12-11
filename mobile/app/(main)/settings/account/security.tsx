import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Divider, HelperText, Text, useTheme } from 'react-native-paper';
import { StatusChip } from '../../../../components/common/StatusChip';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { fetchSettings } from '../../../../lib/api';
import { refreshAuthUser, resendVerificationEmail } from '../../../../lib/auth';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

const APP_POLICIES = [
  {
    title: '1. AI Provider & Privacy Policy',
    body: 'Study documents and chat prompts are processed by the AI model provider configured in Settings (Gemini by default, with OpenRouter or local Ollama options). We do not expose provider keys in the client app.',
  },
  {
    title: '2. Local-Only Study Mode',
    body: 'Enabling Local-Only mode in History & Data restricts chat and embeddings to offline/local Ollama providers so study content stays inside your self-hosted environment.',
  },
  {
    title: '3. Security, Upload & Link Safety Rules',
    body: 'All requests authenticate via Firebase ID tokens. Link imports block private/loopback network targets (SSRF guard), enforce 50 MB / 500-page upload limits, and isolate uploaded content from system instructions to prevent prompt injection.',
  },
  {
    title: '4. Multi-User Data Isolation & Deletion Rights',
    body: 'Every Desk, source, chat, and Studio item is scoped by user ID on the backend and prefixed by user ID in offline storage. You can export a full JSON archive or permanently erase all your data anytime.',
  },
];

export default function SecurityScreen() {
  const router = useRouter();
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const userId = user?.uid ?? 'anon';
  const [verifyNotice, setVerifyNotice] = useState('');
  const [verifyErr, setVerifyErr] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  async function handleResendVerification() {
    setVerifyErr('');
    setVerifyNotice('');
    setVerifyBusy(true);
    try {
      await resendVerificationEmail();
      setVerifyNotice(`Verification link sent to ${user?.email || 'your email'}.`);
    } catch (err) {
      setVerifyErr((err as Error).message);
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleRefreshVerification() {
    setVerifyErr('');
    setVerifyNotice('');
    setVerifyBusy(true);
    try {
      const { emailVerified } = await refreshAuthUser();
      if (user) {
        setUser({ ...user, emailVerified });
      }
      setVerifyNotice(
        emailVerified
          ? 'Your email address is verified.'
          : 'Still awaiting verification — open the link in your inbox first.',
      );
    } catch (err) {
      setVerifyErr((err as Error).message);
    } finally {
      setVerifyBusy(false);
    }
  }

  const { data: settings } = useQuery({
    queryKey: ['settings', userId],
    queryFn: fetchSettings,
    enabled: userId !== 'anon',
  });

  return (
    <SettingsShell
      title="Security & Policies"
      subtitle="Review Firebase session protection and Vortex App Privacy & Security Policies."
      icon="shield-lock-outline"
    >
      <SettingsGroup title="Session Security" tint="indigo">
        <SettingsRowHeader
          icon="shield-check-outline"
          title="Firebase Auth Protection"
          description={`Signed in as ${user?.email || user?.uid}`}
          right={<StatusChip label="Verified" />}
        />
        <View style={styles.chipsRow}>
          <StatusChip label={user?.emailVerified ? 'Email Verified' : 'Email Unverified'} />
          <StatusChip label={settings?.privacy_accepted ? 'Privacy Accepted' : 'Notice Pending'} />
          <StatusChip label={settings?.local_only ? 'Local-Only Active' : 'Cloud Providers Active'} />
        </View>
        {!user?.emailVerified ? (
          <View style={styles.verifyRow}>
            <Button
              mode="contained"
              compact
              icon="email-fast-outline"
              buttonColor={palette.accentIndigo}
              textColor={palette.onPrimary}
              style={styles.pillBtn}
              loading={verifyBusy}
              disabled={verifyBusy}
              onPress={handleResendVerification}
            >
              Resend Verification Email
            </Button>
            <Button
              mode="outlined"
              compact
              icon="refresh"
              style={styles.pillBtn}
              disabled={verifyBusy}
              onPress={handleRefreshVerification}
            >
              Refresh Status
            </Button>
          </View>
        ) : null}
        {verifyNotice ? (
          <Text variant="labelMedium" style={{ color: palette.accentIndigo, fontWeight: '600' }}>
            {verifyNotice}
          </Text>
        ) : null}
        {verifyErr ? (
          <HelperText type="error" visible>
            {verifyErr}
          </HelperText>
        ) : null}
      </SettingsGroup>

      <SettingsGroup title="Vortex App Policies & Terms">
        <View style={styles.policiesList}>
          {APP_POLICIES.map((pol, idx) => (
            <View key={pol.title} style={styles.policyBlock}>
              <Text variant="titleSmall" style={{ color: palette.textPrimary, fontWeight: '700' }}>
                {pol.title}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary, lineHeight: 19 }}>
                {pol.body}
              </Text>
              {idx < APP_POLICIES.length - 1 ? <Divider style={{ opacity: 0.18, marginTop: 6 }} /> : null}
            </View>
          ))}
        </View>

        <Button
          mode="contained-tonal"
          icon="database-export-outline"
          style={styles.pillBtn}
          onPress={() => router.push('/(main)/settings/app/history')}
        >
          Manage Local-Only Mode, Export & Deletion
        </Button>
      </SettingsGroup>
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  verifyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  policiesList: {
    gap: 12,
  },
  policyBlock: {
    gap: 4,
  },
  pillBtn: {
    borderRadius: 999,
    marginTop: 4,
  },
});
