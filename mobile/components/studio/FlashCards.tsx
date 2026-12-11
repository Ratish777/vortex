import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Text, useTheme } from 'react-native-paper';
import type { FlashCardItem } from '../../lib/api';

/** SM-2 spaced repetition step (quality 0..5). */
function applySm2(card: FlashCardItem, quality: number): FlashCardItem {
  let { repetitions, interval, ease } = card;
  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * ease);
    repetitions += 1;
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  return { ...card, repetitions, interval, ease: Number(ease.toFixed(2)) };
}

export function FlashCards({
  cards,
  onSaveCards,
}: {
  cards: FlashCardItem[];
  onSaveCards: (updated: FlashCardItem[]) => void;
}) {
  const theme = useTheme();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (!cards || cards.length === 0) {
    return <Text variant="bodyMedium">No flash cards generated.</Text>;
  }

  const safeIndex = Math.min(index, cards.length - 1);
  const current = cards[safeIndex];
  const knownCount = cards.filter((c) => c.repetitions >= 1).length;

  function grade(quality: number) {
    const nextCards = cards.map((c, i) => (i === safeIndex ? applySm2(c, quality) : c));
    onSaveCards(nextCards);
    setFlipped(false);
    setIndex((safeIndex + 1) % cards.length);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Chip compact>
          Card {safeIndex + 1} / {cards.length}
        </Chip>
        <Chip compact>
          Known: {knownCount} · Page {current.source_page}
        </Chip>
      </View>

      <Card
        mode="elevated"
        style={[styles.card, { backgroundColor: theme.colors.surfaceVariant }]}
        onPress={() => setFlipped((f) => !f)}
      >
        <Card.Content style={styles.cardBody}>
          <Text variant="labelSmall" style={styles.sideLabel}>
            {flipped ? 'ANSWER (tap to flip)' : 'QUESTION (tap to flip)'}
          </Text>
          <Text variant="titleMedium" style={styles.cardText}>
            {flipped ? current.back : current.front}
          </Text>
          <Text variant="labelSmall" style={styles.sm2Meta}>
            Interval: {current.interval}d · Ease: {current.ease} · Reps: {current.repetitions}
          </Text>
        </Card.Content>
      </Card>

      <View style={styles.actionsRow}>
        <Button mode="outlined" compact onPress={() => grade(1)}>
          Review Again
        </Button>
        <Button mode="contained-tonal" compact onPress={() => grade(4)}>
          Known (Good)
        </Button>
        <Button mode="contained" compact onPress={() => grade(5)}>
          Easy
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  card: { minHeight: 160, justifyContent: 'center' },
  cardBody: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 20 },
  sideLabel: { opacity: 0.6 },
  cardText: { textAlign: 'center', fontWeight: '600' },
  sm2Meta: { opacity: 0.6, marginTop: 4 },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
});
