import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useSettingsSync } from '../../../hooks/useSettingsSync';
import { ACCENT_PRESETS, type AccentPresetId } from '../../../theme/tokens';
import { useTokens } from '../../../theme/useTokens';
import { AppButton } from '../../ui/AppButton';
import { AppCard } from '../../ui/AppCard';
import { AppChip } from '../../ui/AppChip';
import { AppText } from '../../ui/AppText';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Select } from '../../ui/Select';
import { SliderRow } from '../../ui/SliderRow';
import { SwitchRow } from '../../ui/SwitchRow';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function AppearanceSection() {
  const { settings, updateField, saveError } = useSettingsSync();
  const { tokens, isDark, radius } = useTokens();

  return (
    <View style={styles.section}>
      {saveError ? <AppText variant="small" color="danger">{saveError}</AppText> : null}

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Theme</AppText>
          <SegmentedControl
            testID="settings-theme-control"
            value={settings.appearance}
            onChange={(v) => updateField({ appearance: v as 'system' | 'light' | 'dark' })}
            options={[
              { value: 'system', label: 'System', icon: 'laptop' },
              { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
              { value: 'dark', label: 'Dark', icon: 'moon-waning-crescent' },
            ]}
          />
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Accent Colour</AppText>
          <View style={styles.swatchRow}>
            {ACCENT_PRESETS.map((preset) => {
              const selected = (settings.accent_preset || 'indigo') === preset.id;
              const color = isDark ? preset.darkPrimary : preset.lightPrimary;
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset.label} accent`}
                  accessibilityState={{ selected }}
                  onPress={() => updateField({ accent_preset: preset.id as AccentPresetId })}
                  style={[
                    styles.swatchBtn,
                    {
                      borderColor: selected ? tokens.text : tokens.border,
                      backgroundColor: tokens.surface2,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <View style={[styles.swatchDot, { backgroundColor: color }]} />
                  <AppText variant="caption" weight={selected ? '600' : '400'}>
                    {preset.label.split(' ').pop()}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <Select
            testID="settings-font-size-select"
            label="Font Size"
            value={settings.font_size || 'medium'}
            onChange={(v) => updateField({ font_size: v as 'small' | 'medium' | 'large' | 'xlarge' })}
            options={[
              { value: 'small', label: 'Small (92%)' },
              { value: 'medium', label: 'Medium (100%)' },
              { value: 'large', label: 'Large (112%)' },
              { value: 'xlarge', label: 'Extra large (125%)' },
            ]}
          />
          <View
            style={[
              styles.previewBox,
              {
                backgroundColor: tokens.surface2,
                borderColor: tokens.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <AppText variant="caption" color="muted">Live preview</AppText>
            <AppText variant="chatBody">
              Singular Value Decomposition expresses A = U Σ Vᵀ with orthogonal factors [1].
            </AppText>
          </View>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Layout & Density</AppText>
          <SegmentedControl
            value={settings.density || 'comfortable'}
            onChange={(v) => updateField({ density: v as 'comfortable' | 'compact' })}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
          <SegmentedControl
            testID="settings-default-view-control"
            value={settings.default_view || 'tile'}
            onChange={(v) => updateField({ default_view: v as 'tile' | 'list' })}
            options={[
              { value: 'tile', label: 'Tiles', icon: 'view-grid-outline' },
              { value: 'list', label: 'List', icon: 'view-list-outline' },
            ]}
          />
          <SegmentedControl
            value={settings.chat_width || 'standard'}
            onChange={(v) => updateField({ chat_width: v as 'standard' | 'wide' })}
            options={[
              { value: 'standard', label: 'Standard Width (760px)' },
              { value: 'wide', label: 'Wide (960px)' },
            ]}
          />
          <SwitchRow
            label="Reduce motion"
            description="Disable UI hover and panel transitions"
            value={Boolean(settings.reduce_motion)}
            onValueChange={(v) => updateField({ reduce_motion: v })}
          />
        </View>
      </AppCard>
    </View>
  );
}

export function NotificationsSection() {
  const { settings, updateField } = useSettingsSync();
  const perm =
    Platform.OS === 'web' && typeof Notification !== 'undefined'
      ? Notification.permission
      : 'device';
  const days = settings.reminder_days ?? ['Mon', 'Wed', 'Fri'];

  function toggleDay(day: string) {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    updateField({ reminder_days: next });
  }

  async function requestOrOpenSettings() {
    if (Platform.OS === 'web' && typeof Notification !== 'undefined') {
      await Notification.requestPermission().catch(() => {});
      return;
    }
    Linking.openSettings().catch(() => {});
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <SwitchRow
            label="Enable Notifications"
            description={`Permission status: ${perm}`}
            value={settings.notifications}
            onValueChange={(v) => updateField({ notifications: v })}
          />
          <AppButton
            variant="outline"
            compact
            icon="cog-outline"
            label={Platform.OS === 'web' ? 'Request Browser Permission' : 'Open System Settings'}
            onPress={requestOrOpenSettings}
          />
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Study Reminder Schedule</AppText>
          <TextInput
            label="Reminder time (HH:MM)"
            mode="outlined"
            dense
            value={settings.reminder_time || '19:00'}
            onChangeText={(v) => updateField({ reminder_time: v })}
          />
          <View style={styles.chipsRow}>
            {WEEKDAYS.map((day) => (
              <AppChip
                key={day}
                label={day}
                selected={days.includes(day)}
                onPress={() => toggleDay(day)}
              />
            ))}
          </View>
          <SwitchRow
            label="Flash cards due reminder"
            value={settings.cards_due_alerts !== false}
            onValueChange={(v) => updateField({ cards_due_alerts: v })}
          />
          <SwitchRow
            label="Studio or ingestion finished alerts"
            value={settings.job_finished_alerts !== false}
            onValueChange={(v) => updateField({ job_finished_alerts: v })}
          />
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <AppText variant="small" weight="600">Quiet Hours</AppText>
          <View style={styles.splitRow}>
            <TextInput
              label="From"
              mode="outlined"
              dense
              value={settings.quiet_hours_start || '22:00'}
              onChangeText={(v) => updateField({ quiet_hours_start: v })}
              style={styles.flex1}
            />
            <TextInput
              label="To"
              mode="outlined"
              dense
              value={settings.quiet_hours_end || '07:00'}
              onChangeText={(v) => updateField({ quiet_hours_end: v })}
              style={styles.flex1}
            />
          </View>
          <AppText variant="caption" color="muted">
            Background OS push scheduling is Coming soon; preferences are synced for desktop/web alerts.
          </AppText>
        </View>
      </AppCard>
    </View>
  );
}

export function VoiceSection() {
  const { settings, updateField } = useSettingsSync();
  const speed = settings.voice_speed ?? 1.0;

  function previewVoice() {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(
        `Hello, this is the ${settings.voice} study voice at ${speed.toFixed(2)}x speed.`,
      );
      u.rate = speed;
      u.pitch = settings.voice === 'calm' ? 0.9 : settings.voice === 'energetic' ? 1.15 : 1.0;
      window.speechSynthesis.speak(u);
    }
  }

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <View style={styles.rowBetween}>
            <AppText variant="small" weight="600">Voice Profile</AppText>
            <AppButton
              variant="tonal"
              compact
              icon="volume-high"
              label={Platform.OS === 'web' ? 'Preview' : 'Preview (Web)'}
              disabled={Platform.OS !== 'web'}
              onPress={previewVoice}
            />
          </View>
          <SegmentedControl
            value={settings.voice}
            onChange={(v) => updateField({ voice: v })}
            options={[
              { value: 'default', label: 'Balanced' },
              { value: 'calm', label: 'Calm' },
              { value: 'energetic', label: 'Energetic' },
            ]}
          />
          <SliderRow
            label="Speaking Speed"
            value={speed}
            min={0.75}
            max={1.75}
            step={0.05}
            formatValue={(v) => `${v.toFixed(2)}x`}
            onChange={(v) => updateField({ voice_speed: Number(v.toFixed(2)) })}
          />
          <SwitchRow
            label="Auto-read assistant answers"
            description="Automatically speak answers aloud on desktop web"
            value={Boolean(settings.auto_read)}
            onValueChange={(v) => updateField({ auto_read: v })}
          />
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <Select
            label="Mic Recognition Language"
            value={settings.mic_language || 'en-US'}
            onChange={(v) => updateField({ mic_language: v })}
            options={[
              { value: 'en-US', label: 'English (US)' },
              { value: 'en-IN', label: 'English (India)' },
              { value: 'en-GB', label: 'English (UK)' },
              { value: 'hi-IN', label: 'Hindi' },
              { value: 'ta-IN', label: 'Tamil' },
              { value: 'es-ES', label: 'Spanish' },
            ]}
          />
          <SegmentedControl
            value={settings.talk_mode || 'tap'}
            onChange={(v) => updateField({ talk_mode: v as 'tap' | 'hold' })}
            options={[
              { value: 'tap', label: 'Tap to Talk' },
              { value: 'hold', label: 'Hold to Talk' },
            ]}
          />
          <Select
            label="Speech-to-Text Engine"
            value={settings.stt_engine || 'whisper'}
            onChange={(v) => updateField({ stt_engine: v as 'whisper' | 'device' })}
            options={[
              { value: 'whisper', label: 'Server Whisper / Gemini Audio' },
              { value: 'device', label: 'Device Speech (Coming soon on Android)' },
            ]}
          />
        </View>
      </AppCard>
    </View>
  );
}

export function StudyPrefsSection() {
  const { settings, updateField } = useSettingsSync();
  const customText = settings.custom_instructions ?? '';

  return (
    <View style={styles.section}>
      <AppCard>
        <View style={styles.group}>
          <Select
            testID="settings-default-chat-mode-select"
            label="Default Chat Mode"
            value={settings.default_chat_mode || 'normal'}
            onChange={(v) =>
              updateField({
                default_chat_mode: v as 'normal' | 'step_by_step' | 'quiz_me' | 'feynman',
              })
            }
            options={[
              { value: 'normal', label: 'Ask (Direct citations)' },
              { value: 'step_by_step', label: 'Step-by-Step Solver' },
              { value: 'quiz_me', label: 'Live Quiz Me' },
              { value: 'feynman', label: 'Feynman Check' },
            ]}
          />
          <SegmentedControl
            value={settings.answer_style || 'detailed'}
            onChange={(v) => updateField({ answer_style: v as 'concise' | 'detailed' })}
            options={[
              { value: 'concise', label: 'Concise' },
              { value: 'detailed', label: 'Detailed' },
            ]}
          />
          <SegmentedControl
            value={settings.explanation_level || 'college'}
            onChange={(v) =>
              updateField({ explanation_level: v as 'school' | 'college' | 'expert' })
            }
            options={[
              { value: 'school', label: 'School' },
              { value: 'college', label: 'College' },
              { value: 'expert', label: 'Expert' },
            ]}
          />
          <SegmentedControl
            value={String(settings.exam_marks || 5)}
            onChange={(v) => updateField({ exam_marks: Number(v) as 2 | 5 | 10 })}
            options={[
              { value: '2', label: '2 Marks' },
              { value: '5', label: '5 Marks' },
              { value: '10', label: '10 Marks' },
            ]}
          />
          <Select
            label="Response Language"
            value={settings.response_language || 'English'}
            onChange={(v) => updateField({ response_language: v })}
            options={[
              { value: 'English', label: 'English' },
              { value: 'Hindi', label: 'Hindi' },
              { value: 'Tamil', label: 'Tamil' },
              { value: 'Spanish', label: 'Spanish' },
            ]}
          />
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <View style={styles.rowBetween}>
            <AppText variant="small" weight="600">Custom Study Instructions</AppText>
            <AppText variant="caption" color="muted">
              {customText.length} / 1500
            </AppText>
          </View>
          <TextInput
            mode="outlined"
            multiline
            numberOfLines={4}
            maxLength={1500}
            placeholder="e.g. Always include intuition first, then formulas."
            value={customText}
            onChangeText={(t) => updateField({ custom_instructions: t.slice(0, 1500) })}
          />
          <AppText variant="caption" color="muted">
            Saved as preference data only; Vortex always requires Desk citations.
          </AppText>
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.group}>
          <SliderRow
            label="Flash Card Daily Limit"
            value={settings.flashcard_daily_limit ?? 20}
            min={5}
            max={60}
            step={5}
            formatValue={(v) => `${Math.round(v)} cards`}
            onChange={(v) => updateField({ flashcard_daily_limit: Math.round(v) })}
          />
          <SliderRow
            label="Default Quiz Length"
            value={settings.default_quiz_length ?? 5}
            min={3}
            max={20}
            step={1}
            formatValue={(v) => `${Math.round(v)} Qs`}
            onChange={(v) => updateField({ default_quiz_length: Math.round(v) })}
          />
          <SegmentedControl
            value={settings.default_quiz_difficulty || 'medium'}
            onChange={(v) =>
              updateField({ default_quiz_difficulty: v as 'easy' | 'medium' | 'hard' })
            }
            options={[
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ]}
          />
        </View>
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  group: { gap: 10 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  swatchDot: { width: 16, height: 16, borderRadius: 8 },
  previewBox: { borderWidth: 1, padding: 12, gap: 4 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  splitRow: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
