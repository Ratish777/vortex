import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, List, Text, useTheme } from 'react-native-paper';
import type { QuizQuestionItem } from '../../lib/api';

export function Quiz({
  questions,
  attempts,
  onSaveAttempt,
}: {
  questions: QuizQuestionItem[];
  attempts: Array<{ score: number; total: number; weak_topics: string[]; saved_at?: string }>;
  onSaveAttempt: (attempt: { score: number; total: number; weak_topics: string[] }) => void;
}) {
  const theme = useTheme();
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missedTopics, setMissedTopics] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  if (!questions || questions.length === 0) {
    return <Text variant="bodyMedium">No quiz questions generated.</Text>;
  }

  const q = questions[idx];

  function selectOption(optIdx: number) {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === q.answer_index) {
      setScore((s) => s + 1);
    } else if (q.topic) {
      setMissedTopics((prev) => (prev.includes(q.topic) ? prev : [...prev, q.topic]));
    }
  }

  function handleNext() {
    if (idx + 1 < questions.length) {
      setIdx(idx + 1);
      setPicked(null);
    } else {
      setFinished(true);
      onSaveAttempt({
        score,
        total: questions.length,
        weak_topics: missedTopics,
      });
    }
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
        <Card mode="outlined">
          <Card.Content style={styles.summary}>
            <Text variant="titleMedium">
              Score: {score} / {questions.length}
            </Text>
            <Text variant="bodyMedium">
              Weak topics:{' '}
              {missedTopics.length > 0 ? missedTopics.join(', ') : 'None — great job!'}
            </Text>
            <Button mode="contained" onPress={restart} style={styles.retakeBtn}>
              Retake Quiz
            </Button>
          </Card.Content>
        </Card>

        {attempts.length > 0 ? (
          <List.Section>
            <List.Subheader>Saved attempts</List.Subheader>
            {attempts.slice(-5).reverse().map((a, i) => (
              <List.Item
                key={i}
                title={`${a.score} / ${a.total}`}
                description={
                  a.weak_topics.length > 0 ? `Review: ${a.weak_topics.join(', ')}` : 'All topics strong'
                }
              />
            ))}
          </List.Section>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Chip compact>
          Question {idx + 1} / {questions.length}
        </Chip>
        <Chip compact>
          {q.difficulty} · p.{q.source_page}
        </Chip>
      </View>

      <Text variant="titleMedium" style={styles.qText}>
        {q.question}
      </Text>

      <View style={styles.options}>
        {q.options.map((opt, optIdx) => {
          const isChosen = picked === optIdx;
          const isCorrect = optIdx === q.answer_index;
          const showResult = picked !== null;
          let bg: string | undefined;
          if (showResult && isCorrect) bg = theme.colors.secondaryContainer;
          else if (showResult && isChosen && !isCorrect) bg = theme.colors.errorContainer;

          return (
            <Button
              key={optIdx}
              mode={isChosen ? 'contained-tonal' : 'outlined'}
              onPress={() => selectOption(optIdx)}
              style={[styles.optBtn, bg ? { backgroundColor: bg } : undefined]}
              contentStyle={styles.optContent}
            >
              {opt}
            </Button>
          );
        })}
      </View>

      {picked !== null ? (
        <View style={styles.feedback}>
          <HelperText type={picked === q.answer_index ? 'info' : 'error'} visible>
            {picked === q.answer_index ? 'Correct! ' : 'Incorrect. '}
            {q.explanation} (p.{q.source_page})
          </HelperText>
          <Button mode="contained" onPress={handleNext}>
            {idx + 1 < questions.length ? 'Next Question' : 'Finish Quiz'}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  qText: { fontWeight: '600' },
  options: { gap: 8 },
  optBtn: { justifyContent: 'flex-start' },
  optContent: { justifyContent: 'flex-start', paddingVertical: 4 },
  feedback: { gap: 8 },
  summary: { gap: 8 },
  retakeBtn: { alignSelf: 'flex-start', marginTop: 4 },
});
