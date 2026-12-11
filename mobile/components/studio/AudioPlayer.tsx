import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, ProgressBar, Text } from 'react-native-paper';
import { API_URL } from '../../lib/api';
import { getIdToken } from '../../lib/auth';

export interface AudioTurnItem {
  speaker: string;
  text: string;
}

export function AudioPlayer({
  itemId,
  hasAudio,
  turns,
}: {
  itemId: string;
  hasAudio: boolean;
  turns: AudioTurnItem[];
}) {
  const [source, setSource] = useState<AudioSource>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadAudio() {
      if (!hasAudio) return;
      setLoadError('');
      try {
        const token = await getIdToken();
        const audioUrl = `${API_URL}/studio/${itemId}/audio`;
        if (Platform.OS === 'web') {
          const res = await fetch(audioUrl, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          if (!res.ok) throw new Error(`Audio fetch failed (${res.status})`);
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (active) setSource({ uri: objectUrl });
        } else {
          if (active) {
            setSource({
              uri: audioUrl,
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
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
      <Card mode="outlined">
        <Card.Content style={styles.playerBox}>
          <View style={styles.controlsRow}>
            <Button
              mode="contained"
              icon={status.playing ? 'pause' : 'play'}
              disabled={!source}
              onPress={() => {
                if (status.playing) player.pause();
                else player.play();
              }}
            >
              {status.playing ? 'Pause' : 'Play Overview'}
            </Button>
            <Text variant="labelSmall">
              {Math.round(status.currentTime || 0)}s / {Math.round(status.duration || 0)}s
            </Text>
          </View>
          <ProgressBar progress={progress} style={styles.progress} />
          {loadError ? (
            <HelperText type="error" visible>
              {loadError}
            </HelperText>
          ) : null}
        </Card.Content>
      </Card>

      <Text variant="labelMedium" style={styles.transcriptLabel}>
        Transcript
      </Text>
      {turns.map((t, i) => (
        <View key={i} style={styles.turnRow}>
          <Chip compact>{t.speaker}</Chip>
          <Text variant="bodySmall" style={styles.turnText}>
            {t.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  playerBox: { gap: 10 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progress: { height: 6, borderRadius: 4 },
  transcriptLabel: { fontWeight: '700', opacity: 0.8 },
  turnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  turnText: { flex: 1 },
});
