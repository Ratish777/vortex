import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import {
  deleteMyData,
  fetchMe,
  revokeAllSessions,
  updateMe,
  type UserProfile,
} from '../../../lib/api';
import {
  changeUserPassword,
  deleteCurrentAuthUser,
  getLinkedProviderIds,
  linkGoogleAccount,
  refreshAuthUser,
  resendVerificationEmail,
  signOutUser,
  unlinkProvider,
} from '../../../lib/auth';
import { cache } from '../../../lib/cache';
import { pickStudyImage } from '../../../lib/filePicker';
import {
  getRecentAccounts,
  type RecentAccount,
  removeRecentAccount,
} from '../../../lib/recentAccounts';
import { useAppStore } from '../../../stores/useAppStore';
import { useTokens } from '../../../theme/useTokens';
import { AppButton } from '../../ui/AppButton';
import { AppCard } from '../../ui/AppCard';
import { AppChip } from '../../ui/AppChip';
import { ConfirmDialog } from '../../ui/AppDialog';
import { AppText } from '../../ui/AppText';
import { Avatar } from '../../ui/Avatar';
import { Skeleton } from '../../ui/Skeleton';
import { useToast } from '../../ui/Toast';

async function fileToCompactDataUrl(file: File): Promise<string> {
  if (typeof FileReader === 'undefined') return '';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      if (res.length > 140000) {
        reject(new Error('Image is larger than 100 KB; choose a smaller photo.'));
      } else {
        resolve(res);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.readAsDataURL(file);
  });
}

export function ProfileSection() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { tokens, radius } = useTokens();
  const sessionUser = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const userId = sessionUser?.uid ?? 'anon';

  const { data: profile, isLoading } = useQuery({
    queryKey: ['me', userId],
    queryFn: fetchMe,
    enabled: userId !== 'anon',
  });

  const [name, setName] = useState(sessionUser?.name ?? 'Student');
  const [age, setAge] = useState('');
  const [college, setCollege] = useState('');
  const [course, setCourse] = useState('');
  const [yearSem, setYearSem] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || sessionUser?.name || '');
    setAge(profile.age ? String(profile.age) : '');
    setCollege(profile.college || '');
    setCourse(profile.course || '');
    setYearSem(profile.year_semester || '');
    setAvatarUrl(profile.avatar_data_url || '');
  }, [profile, sessionUser?.name]);

  const saveMut = useMutation({
    mutationFn: () => {
      const cleanName = name.trim();
      if (!cleanName) throw new Error('Display name cannot be empty.');
      let parsedAge: number | null = null;
      if (age.trim()) {
        const n = Number(age.trim());
        if (!Number.isInteger(n) || n < 10 || n > 120) {
          throw new Error('Age must be a whole number between 10 and 120.');
        }
        parsedAge = n;
      }
      return updateMe({
        name: cleanName,
        age: parsedAge,
        college: college.trim(),
        course: course.trim(),
        year_semester: yearSem.trim(),
        avatar_data_url: avatarUrl,
      });
    },
    onSuccess: (updated) => {
      qc.setQueryData(['me', userId], updated);
      if (sessionUser) {
        setUser({ ...sessionUser, name: updated.name });
      }
      setErrMsg('');
      showToast('Profile saved');
    },
    onError: (err) => setErrMsg((err as Error).message),
  });

  function resetDraft() {
    if (!profile) return;
    setName(profile.name || '');
    setAge(profile.age ? String(profile.age) : '');
    setCollege(profile.college || '');
    setCourse(profile.course || '');
    setYearSem(profile.year_semester || '');
    setAvatarUrl(profile.avatar_data_url || '');
    setErrMsg('');
  }

  async function pickAvatar() {
    setErrMsg('');
    try {
      const picked = await pickStudyImage();
      if (!picked) return;
      if (Platform.OS === 'web' && picked.webFile) {
        const dataUrl = await fileToCompactDataUrl(picked.webFile);
        setAvatarUrl(dataUrl);
        return;
      }
      setErrMsg('Use Web to upload an avatar image under 100 KB, or keep your initial badge.');
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  }

  if (isLoading && userId !== 'anon') {
    return <Skeleton label="Loading profile..." />;
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.avatarRow}>
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={[styles.avatarImg, { borderColor: tokens.border }]}
            />
          ) : (
            <Avatar name={name || sessionUser?.email || 'S'} size={56} />
          )}
          <View style={styles.flex1}>
            <AppText variant="body" weight="600">
              {name || 'Student'}
            </AppText>
            <AppText variant="small" color="muted">
              {profile?.email || sessionUser?.email || 'student@vortex.study'}
            </AppText>
          </View>
          <View style={styles.rowBtns}>
            <AppButton variant="tonal" compact icon="camera-outline" label="Photo" onPress={pickAvatar} />
            {avatarUrl ? (
              <AppButton variant="text" compact label="Clear" onPress={() => setAvatarUrl('')} />
            ) : null}
          </View>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.formGap}>
          <TextInput label="Display name" mode="outlined" value={name} onChangeText={setName} />
          <TextInput
            label="Email (read only)"
            mode="outlined"
            disabled
            value={profile?.email || sessionUser?.email || 'student@vortex.study'}
          />
          <View style={styles.splitRow}>
            <TextInput
              label="Age"
              mode="outlined"
              keyboardType="numeric"
              value={age}
              onChangeText={setAge}
              style={styles.flex1}
            />
            <TextInput
              label="Year / Semester"
              mode="outlined"
              placeholder="e.g. Year 3 · Sem 5"
              value={yearSem}
              onChangeText={setYearSem}
              style={styles.flex1}
            />
          </View>
          <TextInput label="College / University" mode="outlined" value={college} onChangeText={setCollege} />
          <TextInput label="Course / Major" mode="outlined" value={course} onChangeText={setCourse} />

          {errMsg ? (
            <AppText variant="small" color="danger">
              {errMsg}
            </AppText>
          ) : null}

          <View style={styles.footerBtns}>
            <AppButton variant="outline" label="Cancel" onPress={resetDraft} />
            <AppButton
              variant="filled"
              label="Save Profile"
              loading={saveMut.isPending}
              disabled={userId === 'anon' || saveMut.isPending}
              onPress={() => saveMut.mutate()}
            />
          </View>
        </View>
      </AppCard>
    </View>
  );
}

export function AccountsSection({ onDismissModal }: { onDismissModal?: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const user = useAppStore((s) => s.user);
  const setPrefillEmail = useAppStore((s) => s.setPrefillEmail);
  const [accounts, setAccounts] = useState<RecentAccount[]>([]);

  useEffect(() => {
    getRecentAccounts().then(setAccounts).catch(() => {});
  }, [user?.uid]);

  async function switchAccount(email: string) {
    setPrefillEmail(email);
    if (user?.uid) {
      await cache.deleteByPrefix(`${user.uid}:`);
    }
    qc.clear();
    onDismissModal?.();
    await signOutUser();
    router.replace('/(auth)/login');
  }

  async function addAnother() {
    setPrefillEmail('');
    onDismissModal?.();
    await signOutUser();
    router.replace('/(auth)/login');
  }

  async function removeAccount(uid: string) {
    const next = await removeRecentAccount(uid);
    setAccounts(next);
    showToast('Removed from this device');
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.flex1}>
            <AppText variant="body" weight="600">
              Current Session
            </AppText>
            <AppText variant="small" color="muted">
              {user?.name || 'Student'} · {user?.email || 'Preview Mode'}
            </AppText>
          </View>
          <AppChip label="Current" tone="success" />
        </View>
      </AppCard>

      {accounts.length > 0 ? (
        <View style={styles.listGap}>
          <AppText variant="caption" weight="600" color="muted">
            ACCOUNTS ON THIS DEVICE
          </AppText>
          {accounts.map((acc) => {
            const isCurrent = acc.uid === user?.uid;
            return (
              <AppCard key={acc.uid}>
                <View style={styles.rowBetween}>
                  <Avatar name={acc.name || acc.email} size={36} />
                  <View style={styles.flex1}>
                    <AppText variant="small" weight="600" numberOfLines={1}>
                      {acc.name || 'Student'}
                    </AppText>
                    <AppText variant="caption" color="muted" numberOfLines={1}>
                      {acc.email}
                    </AppText>
                  </View>
                  {isCurrent ? (
                    <AppChip label="Current" tone="primary" />
                  ) : (
                    <View style={styles.rowBtns}>
                      <AppButton
                        variant="tonal"
                        compact
                        label="Switch"
                        onPress={() => switchAccount(acc.email)}
                      />
                      <AppButton
                        variant="icon"
                        icon="close"
                        accessibilityLabel={`Remove ${acc.email} from device`}
                        onPress={() => removeAccount(acc.uid)}
                      />
                    </View>
                  )}
                </View>
              </AppCard>
            );
          })}
        </View>
      ) : null}

      <AppButton variant="outline" icon="account-plus-outline" label="Add Another Account" onPress={addAnother} />
    </View>
  );
}

export function SecuritySection({ onDismissModal }: { onDismissModal?: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const providers = getLinkedProviderIds();
  const hasPassword = providers.includes('password');
  const hasGoogle = providers.includes('google.com');

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [revoking, setRevoking] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handlePasswordChange() {
    setPwMsg('');
    setPwErr('');
    if (newPw.length < 6) {
      setPwErr('New password must be at least 6 characters.');
      return;
    }
    setChangingPw(true);
    try {
      await changeUserPassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setPwMsg('Password updated cleanly.');
      showToast('Password updated');
    } catch (err) {
      setPwErr((err as Error).message);
    } finally {
      setChangingPw(false);
    }
  }

  async function handleLinkGoogle() {
    setStatusMsg('');
    try {
      if (hasGoogle) {
        await unlinkProvider('google.com');
        showToast('Google unlinked');
        setStatusMsg('Google account unlinked.');
      } else {
        await linkGoogleAccount();
        showToast('Google linked');
        setStatusMsg('Google account linked.');
      }
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  async function handleRevokeSessions() {
    setRevoking(true);
    setStatusMsg('');
    try {
      const res = await revokeAllSessions();
      setStatusMsg(res.detail);
      if (res.revoked) {
        showToast('All devices signed out');
      }
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setRevoking(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await deleteMyData();
      if (user?.uid) await cache.deleteByPrefix(`${user.uid}:`);
      await deleteCurrentAuthUser().catch(() => {});
      qc.clear();
      onDismissModal?.();
      await signOutUser();
      router.replace('/(auth)/login');
    } catch (err) {
      setStatusMsg((err as Error).message);
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.formGap}>
          <View style={styles.rowBetween}>
            <AppText variant="body" weight="600">
              Email Verification
            </AppText>
            <AppChip
              label={user?.emailVerified ? 'Verified' : 'Unverified'}
              tone={user?.emailVerified ? 'success' : 'warning'}
            />
          </View>
          {!user?.emailVerified ? (
            <View style={styles.rowBtns}>
              <AppButton
                variant="outline"
                compact
                label="Resend Verification"
                onPress={async () => {
                  await resendVerificationEmail().catch((e) => setStatusMsg(String(e.message)));
                  showToast('Verification sent');
                }}
              />
              <AppButton
                variant="tonal"
                compact
                label="Refresh Status"
                onPress={async () => {
                  const res = await refreshAuthUser().catch(() => null);
                  if (res && user) setUser({ ...user, emailVerified: res.emailVerified });
                }}
              />
            </View>
          ) : null}
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.formGap}>
          <AppText variant="body" weight="600">
            Change Password
          </AppText>
          {hasPassword ? (
            <>
              <TextInput
                label="Current password"
                mode="outlined"
                secureTextEntry
                value={curPw}
                onChangeText={setCurPw}
              />
              <TextInput
                label="New password (min 6 chars)"
                mode="outlined"
                secureTextEntry
                value={newPw}
                onChangeText={setNewPw}
              />
              {pwErr ? (
                <AppText variant="small" color="danger">
                  {pwErr}
                </AppText>
              ) : null}
              {pwMsg ? (
                <AppText variant="small" color="success">
                  {pwMsg}
                </AppText>
              ) : null}
              <AppButton
                variant="tonal"
                label="Update Password"
                loading={changingPw}
                disabled={!curPw || !newPw || changingPw}
                onPress={handlePasswordChange}
              />
            </>
          ) : (
            <AppText variant="small" color="muted">
              Only available for email-and-password accounts.
            </AppText>
          )}
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.formGap}>
          <AppText variant="body" weight="600">
            Linked Sign-In Methods
          </AppText>
          <View style={styles.rowBetween}>
            <AppText variant="small">Google Sign-In</AppText>
            {Platform.OS === 'web' ? (
              <AppButton
                variant="outline"
                compact
                label={hasGoogle ? 'Unlink Google' : 'Link Google'}
                disabled={hasGoogle && providers.length <= 1}
                onPress={handleLinkGoogle}
              />
            ) : (
              <AppChip label="Coming soon (OAuth setup)" tone="neutral" />
            )}
          </View>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.formGap}>
          <AppText variant="body" weight="600">
            Sessions & Danger Zone
          </AppText>
          <View style={styles.rowBtns}>
            <AppButton
              variant="outline"
              icon="logout-variant"
              label="Sign out of all devices"
              loading={revoking}
              onPress={handleRevokeSessions}
            />
            <AppButton
              variant="outline"
              danger
              icon="account-remove-outline"
              label="Delete Account"
              onPress={() => setDeleteOpen(true)}
            />
          </View>
          {statusMsg ? (
            <AppText variant="caption" color="muted">
              {statusMsg}
            </AppText>
          ) : null}
        </View>
      </AppCard>

      <ConfirmDialog
        visible={deleteOpen}
        onDismiss={() => setDeleteOpen(false)}
        title="Delete account permanently?"
        message="Type DELETE to erase all Desks, uploaded sources, Studio items, and delete your login account."
        confirmLabel="Delete Account"
        confirmWord="DELETE"
        danger
        loading={deleting}
        onConfirm={handleDeleteAccount}
      />
    </View>
  );
}

export function DetailsSection() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data: profile, isLoading } = useQuery<UserProfile>({
    queryKey: ['me', userId],
    queryFn: fetchMe,
    enabled: userId !== 'anon',
  });
  const [lang, setLang] = useState(profile?.language || 'English');
  useEffect(() => {
    if (profile?.language) setLang(profile.language);
  }, [profile?.language]);

  const langMut = useMutation({
    mutationFn: (nextLang: string) => updateMe({ language: nextLang }),
    onSuccess: (updated) => {
      qc.setQueryData(['me', userId], updated);
      showToast('Language updated');
    },
  });

  if (isLoading && userId !== 'anon') return <Skeleton label="Loading account details..." />;

  const rows = [
    { label: 'Name', value: profile?.name || 'Student' },
    { label: 'Email', value: profile?.email || 'student@vortex.study' },
    { label: 'Age', value: profile?.age ? String(profile.age) : 'Not set' },
    { label: 'College', value: profile?.college || 'Not set' },
    { label: 'Course', value: profile?.course || 'Not set' },
    { label: 'Year / Semester', value: profile?.year_semester || 'Not set' },
    {
      label: 'Created',
      value: profile?.created_at
        ? new Date(profile.created_at).toLocaleDateString()
        : new Date().toLocaleDateString(),
    },
  ];

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.formGap}>
          {rows.map((r) => (
            <View key={r.label} style={styles.rowBetween}>
              <AppText variant="small" color="muted">
                {r.label}
              </AppText>
              <AppText variant="small" weight="600">
                {r.value}
              </AppText>
            </View>
          ))}
        </View>
      </AppCard>
      <AppCard>
        <View style={styles.formGap}>
          <AppText variant="small" weight="600">
            Account Language
          </AppText>
          <View style={styles.rowBtns}>
            {['English', 'Hindi', 'Tamil', 'Spanish'].map((item) => (
              <AppChip
                key={item}
                label={item}
                selected={lang === item}
                onPress={() => {
                  setLang(item);
                  if (userId !== 'anon') langMut.mutate(item);
                }}
              />
            ))}
          </View>
        </View>
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  formGap: { gap: 10 },
  listGap: { gap: 8 },
  flex1: { flex: 1, minWidth: 0 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  avatarImg: { width: 56, height: 56, borderRadius: 28, borderWidth: 1 },
  splitRow: { flexDirection: 'row', gap: 10 },
  rowBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  footerBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
