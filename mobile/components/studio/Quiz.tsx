import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { QuizQuestionItem } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppText } from '../ui/AppText';

export interface QuizAttemptSummary {
  score: number;
  total: number;
  weak_topics: string[];
  created_at?: string;
}

export function Quiz({
  questions,
  attempts = [],
  onSaveAttempt,
}: {
  questions: QuizQuestionItem[];
  attempts?: QuizAttemptSummary[];
  onSaveAttempt?: (attempt: QuizAttemptSummary) => void;
}) {
  const { tokens, radius } = useTokens();
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missedTopics, setMissedTopics] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  if (!questions || questions.length === 0) {
    return (
      <AppText variant="body" color="muted">
        No quiz questions available.
      </AppText>
    );
  }

  const q = questions[Math.min(idx, questions.length - 1)];

  function selectOption(optIdx: number) {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === q.answer_index) {
      setScore((s) => s + 1);
    } else if (q.topic && !missedTopics.includes(q.topic)) {
      setMissedTopics((prev) => [...prev, q.topic]);
    }
  }

  function handleNext() {
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1);
      setPicked(null);
      return;
    }
    setFinished(true);
    onSaveAttempt?.({
      score,
      total: questions.length,
      weak_topics: missedTopics,
      created_at: new Date().toISOString(),
    });
  }

  function restart() {
    setIdx(0);
    setPicked(null);
    setScore(0);
    setMissedTopics([]);
    setFinished(false);
  }

  if (finished) {
    return (
      <View style={styles.wrap}>
        <AppCard>
          <View style={styles.summary}>
            <AppText variant="title" weight="600">
              Score: {score} / {questions.length}
            </AppText>
            <AppText variant="body" color="muted">
              Weak topics:{' '}
              {missedTopics.length > 0 ? missedTopics.join(', ') : 'None — great job!'}
            </AppText>
            <AppButton variant="filled" label="Retake Quiz" onPress={restart} style={styles.retakeBtn} />
          </View>
        </AppCard>

        {attempts.length > 0 ? (
          <View style={styles.attemptsWrap}>
            <AppText variant="caption" color="muted" weight="600">
              SAVED ATTEMPTS
            </AppText>
            {attempts
              .slice(-5)
              .reverse()
              .map((a, i) => (
                <AppCard key={i} style={{ paddingVertical: 10 }}>
                  <AppText variant="small" weight="600">
                    {a.score} / {a.total}
                  </AppText>
                  <AppText variant="caption" color="muted">
                    {a.weak_topics.length > 0
                      ? `Review: ${a.weak_topics.join(', ')}`
                      : 'All topics strong'}
                  </AppText>
                </AppCard>
              ))}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <AppChip label={`Question ${idx + 1} / ${questions.length}`} tone="primary" />
        <AppChip label={`${q.difficulty} · p.${q.source_page}`} tone="neutral" />
      </View>

      <AppText variant="title" weight="600">
        {q.question}
      </AppText>

      <View style={styles.options}>
        {q.options.map((opt, optIdx) => {
          const isChosen = picked === optIdx;
          const isCorrect = optIdx === q.answer_index;
          const showResult = picked !== null;

          let bg = tokens.surface;
          let border = tokens.border;
          let fg = tokens.text;
          if (showResult && isCorrect) {
            bg = tokens.successContainer;
            border = tokens.success;
          } else if (showResult && isChosen && !isCorrect) {
            bg = tokens.dangerContainer;
            border = tokens.danger;
          } else if (isChosen) {
            bg = tokens.primaryContainer;
            border = tokens.primary;
          }

          return (
            <AppCard
              key={optIdx}
              onPress={() => selectOption(optIdx)}
              style={{
                backgroundColor: bg,
                borderColor: border,
                borderRadius: radius.md,
              }}
            >
              <View style={styles.optRow}>
                <AppText variant="body" style={{ color: fg, flex: 1 }}>
                  {opt}
                </AppText>
                {showResult && isCorrect ? (
                  <MaterialCommunityIcons name="check-circle-outline" size={20} color={tokens.success} />
                ) : showResult && isChosen && !isCorrect ? (
                  <MaterialCommunityIcons name="close-circle-outline" size={20} color={tokens.danger} />
                ) : null}
              </View>
            </AppCard>
          );
        })}
      </View>

      {picked !== null ? (
        <View style={styles.feedback}>
          <View
            style={[
              styles.explainBox,
              {
                backgroundColor:
                  picked === q.answer_index ? tokens.successContainer : tokens.dangerContainer,
                borderColor: picked === q.answer_index ? tokens.success : tokens.danger,
                borderRadius: radius.md,
              },
            ]}
          >
            <AppText
              variant="small"
              style={{ color: picked === q.answer_index ? tokens.success : tokens.danger }}
              weight="600"
            >
              {picked === q.answer_index ? 'Correct' : 'Incorrect'} · p.{q.source_page}
            </AppText>
            <AppText variant="small">{q.explanation}</AppText>
          </View>
          <AppButton
            variant="filled"
            label={idx + 1 < questions.length ? 'Next Question' : 'Finish Quiz'}
            onPress={handleNext}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  options: { gap: 8 },
  optRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  feedback: { gap: 10, marginTop: 4 },
  explainBox: { borderWidth: 1, padding: 12, gap: 4 },
  summary: { gap: 10 },
  retakeBtn: { alignSelf: 'flex-start' },
  attemptsWrap: { gap: 8, marginTop: 8 },
});
