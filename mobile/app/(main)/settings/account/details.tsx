import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, TextInput, useTheme } from 'react-native-paper';
import { ErrorState } from '../../../../components/common/ErrorState';
import { Skeleton } from '../../../../components/common/Skeleton';
import {
  SettingsGroup,
  SettingsRowHeader,
  SettingsShell,
} from '../../../../components/settings/SettingsShell';
import { fetchMe, updateMe } from '../../../../lib/api';
import { getVortexPalette } from '../../../../lib/theme';
import { useAppStore } from '../../../../stores/useAppStore';

export default function AccountDetailsScreen() {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['me', userId],
    queryFn: fetchMe,
    enabled: userId !== 'anon',
  });

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [college, setCollege] = useState('');
  const [course, setCourse] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (data) {
      setName(data.name || '');
      setAge(data.age != null ? String(data.age) : '');
      setCollege(data.college || '');
      setCourse(data.course || '');
    }
  }, [data]);

  const mut = useMutation({
    mutationFn: () => {
      const parsedAge = age.trim() ? Number(age.trim()) : null;
      return updateMe({
        name: name.trim(),
        age: Number.isFinite(parsedAge) && (parsedAge ?? 0) > 0 ? parsedAge : null,
        college: college.trim(),
        course: course.trim(),
      });
    },
    onSuccess: (updated) => {
      qc.setQueryData(['me', userId], updated);
      setSavedNotice('Profile details updated.');
    },
  });

  return (
    <SettingsShell
      title="Account Details"
      subtitle="Keep your student name and academic info up to date across your workspace."
      icon="card-account-details-outline"
    >
      {isLoading ? (
        <Skeleton label="Loading account details..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <>
          <SettingsGroup title="Student Profile">
            <SettingsRowHeader
              icon="account-edit-outline"
              title="Identity & Academic Info"
              description="Shown in your profile card and exported study archives."
            />

            <View style={styles.fields}>
              <TextInput
                mode="outlined"
                label="Full Name"
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setSavedNotice('');
                }}
                outlineStyle={{ borderRadius: 14 }}
                left={<TextInput.Icon icon="account-outline" />}
              />
              <TextInput
                mode="outlined"
                label="Age (optional)"
                keyboardType="number-pad"
                value={age}
                onChangeText={(v) => {
                  setAge(v.replace(/[^0-9]/g, ''));
                  setSavedNotice('');
                }}
                outlineStyle={{ borderRadius: 14 }}
                left={<TextInput.Icon icon="calendar-outline" />}
              />
              <TextInput
                mode="outlined"
                label="College / University"
                value={college}
                onChangeText={(v) => {
                  setCollege(v);
                  setSavedNotice('');
                }}
                outlineStyle={{ borderRadius: 14 }}
                left={<TextInput.Icon icon="school-outline" />}
              />
              <TextInput
                mode="outlined"
                label="Course / Major"
                value={course}
                onChangeText={(v) => {
                  setCourse(v);
                  setSavedNotice('');
                }}
                outlineStyle={{ borderRadius: 14 }}
                left={<TextInput.Icon icon="book-education-outline" />}
              />
            </View>

            {mut.isError ? (
              <HelperText type="error" visible>
                {(mut.error as Error).message}
              </HelperText>
            ) : null}
            {savedNotice ? (
              <Text variant="labelMedium" style={{ color: palette.accentIndigo, fontWeight: '600' }}>
                {savedNotice}
              </Text>
            ) : null}

            <Button
              mode="contained"
              icon="content-save-check-outline"
              loading={mut.isPending}
              disabled={mut.isPending || !name.trim()}
              buttonColor={palette.accentIndigo}
              textColor={palette.onPrimary}
              style={styles.saveBtn}
              contentStyle={styles.saveBtnInner}
              onPress={() => mut.mutate()}
            >
              Save Changes
            </Button>
          </SettingsGroup>
        </>
      )}
    </SettingsShell>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: 12,
  },
  saveBtn: {
    borderRadius: 999,
    marginTop: 4,
  },
  saveBtnInner: {
    height: 44,
  },
});
