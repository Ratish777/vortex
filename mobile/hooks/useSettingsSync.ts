import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { fetchSettings, updateSettings, type UserSettings } from '../lib/api';
import { cache } from '../lib/cache';
import { THEME_CACHE_KEY } from '../lib/recentAccounts';
import { useAppStore } from '../stores/useAppStore';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  schema_version: 2,
  appearance: 'system',
  accent_preset: 'indigo',
  font_size: 'medium',
  density: 'comfortable',
  default_view: 'tile',
  chat_width: 'standard',
  reduce_motion: false,
  notifications: true,
  reminder_time: '19:00',
  reminder_days: ['Mon', 'Wed', 'Fri'],
  cards_due_alerts: true,
  job_finished_alerts: true,
  quiet_hours_start: '22:00',
  quiet_hours_end: '07:00',
  voice: 'default',
  voice_speed: 1.0,
  auto_read: false,
  mic_language: 'en-US',
  talk_mode: 'tap',
  stt_engine: 'whisper',
  default_chat_mode: 'normal',
  answer_style: 'detailed',
  explanation_level: 'college',
  exam_marks: 5,
  response_language: 'English',
  custom_instructions: '',
  flashcard_daily_limit: 20,
  default_quiz_length: 5,
  default_quiz_difficulty: 'medium',
  local_only: false,
  privacy_accepted: false,
  tools: {},
  failover_order: ['gemini', 'openrouter', 'ollama'],
};

export function useSettingsSync() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const applyUserSettings = useAppStore((s) => s.applyUserSettings);
  const [saveError, setSaveError] = useState('');

  const query = useQuery({
    queryKey: ['settings', userId],
    queryFn: async () => {
      const key = `${userId}:settings_cache`;
      try {
        const remote = await fetchSettings();
        const merged = { ...DEFAULT_USER_SETTINGS, ...remote };
        await cache.set(key, merged);
        applyUserSettings(merged);
        return merged;
      } catch (err) {
        const cached = await cache.get<UserSettings>(key);
        if (cached) {
          const merged = { ...DEFAULT_USER_SETTINGS, ...cached };
          applyUserSettings(merged);
          return merged;
        }
        throw err;
      }
    },
    enabled: userId !== 'anon',
  });

  const patchMut = useMutation({
    mutationFn: (payload: Partial<UserSettings>) => updateSettings(payload),
    onMutate: async (payload) => {
      setSaveError('');
      await qc.cancelQueries({ queryKey: ['settings', userId] });
      const prev =
        qc.getQueryData<UserSettings>(['settings', userId]) ?? DEFAULT_USER_SETTINGS;
      const optimistic = { ...prev, ...payload };
      qc.setQueryData(['settings', userId], optimistic);
      applyUserSettings(optimistic);
      if (optimistic.appearance) {
        cache.set(THEME_CACHE_KEY, optimistic.appearance).catch(() => {});
      }
      if (userId !== 'anon') {
        cache.set(`${userId}:settings_cache`, optimistic).catch(() => {});
      }
      return { prev };
    },
    onSuccess: (updated) => {
      const merged = { ...DEFAULT_USER_SETTINGS, ...updated };
      qc.setQueryData(['settings', userId], merged);
      applyUserSettings(merged);
      if (userId !== 'anon') {
        cache.set(`${userId}:settings_cache`, merged).catch(() => {});
      }
      qc.invalidateQueries({ queryKey: ['tools-catalog', userId] });
      showToast('Saved');
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        qc.setQueryData(['settings', userId], ctx.prev);
        applyUserSettings(ctx.prev);
        if (ctx.prev.appearance) {
          cache.set(THEME_CACHE_KEY, ctx.prev.appearance).catch(() => {});
        }
        if (userId !== 'anon') {
          cache.set(`${userId}:settings_cache`, ctx.prev).catch(() => {});
        }
      }
      setSaveError((err as Error).message || 'Could not save setting');
    },
  });

  const currentSettings: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    ...(query.data ?? {}),
  };

  function updateField(patch: Partial<UserSettings>) {
    if (userId === 'anon') {
      qc.setQueryData<UserSettings>(['settings', 'anon'], (prev) => ({
        ...DEFAULT_USER_SETTINGS,
        ...(prev ?? {}),
        ...patch,
      }));
      applyUserSettings(patch);
      if (patch.appearance) {
        cache.set(THEME_CACHE_KEY, patch.appearance).catch(() => {});
      }
      showToast('Saved (preview)');
      return;
    }
    patchMut.mutate(patch);
  }

  return {
    settings: currentSettings,
    isLoading: query.isLoading,
    saveError,
    clearSaveError: () => setSaveError(''),
    saving: patchMut.isPending,
    updateField,
  };
}
