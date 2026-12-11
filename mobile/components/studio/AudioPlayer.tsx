import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { API_URL } from '../../lib/api';
import { getIdToken } from '../../lib/auth';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppText } from '../ui/AppText';

export interface DialogueTurn {
  speaker: string;
  text: string;
}

export type AudioTurnItem = DialogueTurn;

export function AudioPlayer({
  itemId,
  hasAudio,
  turns,
}: {
  itemId: string;
  hasAudio: boolean;
  turns: DialogueTurn[];
}) {
  const { tokens, radius } = useTokens();
  const [source, setSource] = useState<string | { uri: string; headers?: Record<string, string> } | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';

    async function loadAudio() {
      if (!hasAudio) return;
      setLoadError('');
      try {
        if (Platform.OS === 'web') {
          const token = await getIdToken();
          const res = await fetch(`${API_URL}/studio/${itemId}/audio`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          if (!res.ok) throw new Error(`Audio download failed (${res.status})`);
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (active) setSource(objectUrl);
        } else {
          const token = await getIdToken();
          const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
          if (active) {
            setSource({ uri: `${API_URL}/studio/${itemId}/audio`, headers });
          }
        }
      } catch (err) {
        if (active) setLoadError((err as Error).message);
      }
    }

    loadAudio();
    return () => {
      active = false;
      if (objectUrl && typeof URL !== 'undefined') {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [hasAudio, itemId]);

  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const duration = status.duration || 1;
  const progress = Math.min(1, Math.max(0, (status.currentTime || 0) / duration));

  return (
    <View style={styles.wrap}>
      <AppCard>
        <View style={styles.playerBox}>
          <View style={styles.controlsRow}>
            <AppButton
              variant="filled"
              icon={status.playing ? 'pause' : 'play'}
              label={status.playing ? 'Pause' : 'Play Overview'}
              disabled={!source}
              onPress={() => {
                if (status.playing) player.pause();
                else player.play();
              }}
            />
            <AppText variant="caption" color="muted">
              {Math.round(status.currentTime || 0)}s / {Math.round(status.duration || 0)}s
            </AppText>
          </View>

          <View
            style={[
              styles.progressTrack,
              { backgroundColor: tokens.surface2, borderRadius: radius.pill },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(progress * 100)}%`,
                  backgroundColor: tokens.primary,
                  borderRadius: radius.pill,
                },
              ]}
            />
          </View>

          {loadError ? (
            <AppText variant="small" color="danger">
              {loadError}
            </AppText>
          ) : null}
        </View>
      </AppCard>

      <AppText variant="caption" weight="600" color="muted">
        TRANSCRIPT
      </AppText>
      {turns.map((t, i) => (
        <View key={i} style={styles.turnRow}>
          <AppChip
            label={t.speaker}
            tone={i % 2 === 0 ? 'primary' : 'accent'}
          />
          <AppText variant="small" style={styles.turnText}>
            {t.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  playerBox: { gap: 12 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden' },
  progressFill: { height: '100%' },
  turnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  turnText: { flex: 1, lineHeight: 21 },
});
