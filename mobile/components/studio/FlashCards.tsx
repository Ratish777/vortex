import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { FlashCardItem } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppText } from '../ui/AppText';

/** Client-side SM-2 spaced repetition helper matching backend logic. */
function applySm2Local(card: FlashCardItem, quality: number): FlashCardItem {
  let reps = card.repetitions || 0;
  let interval = card.interval || 1;
  let ease = card.ease || 2.5;
  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.max(1, Math.round(interval * ease));
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  return { ...card, repetitions: reps, interval, ease: Number(ease.toFixed(2)) };
}

export function FlashCards({
  initialCards,
  onSaveProgress,
}: {
  initialCards: FlashCardItem[];
  onSaveProgress?: (cards: FlashCardItem[]) => void;
}) {
  const { tokens, radius } = useTokens();
  const [cards, setCards] = useState<FlashCardItem[]>(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setCards(initialCards);
    setIndex(0);
    setFlipped(false);
  }, [initialCards]);

  if (!cards || cards.length === 0) {
    return (
      <AppText variant="body" color="muted">
        No flash cards generated yet.
      </AppText>
    );
  }

  const safeIndex = Math.min(index, cards.length - 1);
  const current = cards[safeIndex];
  const knownCount = cards.filter((c) => (c.repetitions || 0) >= 1).length;

  function grade(quality: number) {
    const updated = cards.map((c, idx) => (idx === safeIndex ? applySm2Local(c, quality) : c));
    setCards(updated);
    onSaveProgress?.(updated);
    setFlipped(false);
    setIndex((i) => (i + 1) % updated.length);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <AppChip label={`Card ${safeIndex + 1} / ${cards.length}`} tone="primary" />
        <AppChip label={`Known: ${knownCount} · p.${current.source_page}`} tone="neutral" />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={flipped ? 'Show question' : 'Flip flash card to reveal answer'}
        onPress={() => setFlipped((f) => !f)}
      >
        <AppCard
          style={[
            styles.card,
            {
              backgroundColor: flipped ? tokens.primaryContainer : tokens.surface2,
              borderColor: flipped ? tokens.primary : tokens.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          <View style={styles.cardBody}>
            <View style={styles.flipTag}>
              <MaterialCommunityIcons
                name="rotate-3d-variant"
                size={16}
                color={flipped ? tokens.primary : tokens.textMuted}
              />
              <AppText variant="caption" color={flipped ? 'primary' : 'muted'} weight="600">
                {flipped ? 'ANSWER · TAP TO FLIP' : 'QUESTION · TAP TO FLIP'}
              </AppText>
            </View>
            <AppText variant="title" weight="600" style={styles.cardText}>
              {flipped ? current.back : current.front}
            </AppText>
            <AppText variant="caption" color="muted">
              Interval: {current.interval}d · Ease: {current.ease} · Reps: {current.repetitions}
            </AppText>
          </View>
        </AppCard>
      </Pressable>

      <View style={styles.actionsRow}>
        <AppButton variant="outline" compact label="Review Again" onPress={() => grade(1)} />
        <AppButton variant="tonal" compact label="Known" onPress={() => grade(4)} />
        <AppButton variant="filled" compact label="Easy" onPress={() => grade(5)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  card: { minHeight: 190, justifyContent: 'center' },
  cardBody: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 20 },
  flipTag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardText: { textAlign: 'center' },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
});
