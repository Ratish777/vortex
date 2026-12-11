import { StyleSheet, View } from 'react-native';
import { Card, Chip, Text, useTheme } from 'react-native-paper';

export interface InfographicData {
  title: string;
  key_stats: Array<{ label: string; value: string }>;
  steps: Array<{ title: string; text: string }>;
  comparisons: Array<{ item: string; points: string[] }>;
  takeaways: string[];
}

export function Infographic({ data }: { data: InfographicData }) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <Text variant="titleMedium" style={styles.title}>
        {data.title}
      </Text>

      {data.key_stats?.length > 0 ? (
        <View style={styles.statsGrid}>
          {data.key_stats.map((st, idx) => (
            <Card
              key={idx}
              mode="contained"
              style={[styles.statCard, { backgroundColor: theme.colors.primaryContainer }]}
            >
              <Card.Content style={styles.statContent}>
                <Text variant="titleLarge" style={styles.statVal}>
                  {st.value}
                </Text>
                <Text variant="labelSmall">{st.label}</Text>
              </Card.Content>
            </Card>
          ))}
        </View>
      ) : null}

      {data.steps?.length > 0 ? (
        <View style={styles.section}>
          <Text variant="labelMedium" style={styles.subhead}>
            Key Flow / Steps
          </Text>
          {data.steps.map((step, idx) => (
            <Card key={idx} mode="outlined">
              <Card.Content style={styles.stepContent}>
                <Chip compact>{idx + 1}</Chip>
                <View style={styles.stepBody}>
                  <Text variant="titleSmall">{step.title}</Text>
                  <Text variant="bodySmall">{step.text}</Text>
                </View>
              </Card.Content>
            </Card>
          ))}
        </View>
      ) : null}

      {data.comparisons?.length > 0 ? (
        <View style={styles.section}>
          <Text variant="labelMedium" style={styles.subhead}>
            Comparisons
          </Text>
          {data.comparisons.map((cmp, idx) => (
            <Card key={idx} mode="outlined">
              <Card.Content style={{ gap: 4 }}>
                <Text variant="titleSmall">{cmp.item}</Text>
                {cmp.points.map((pt, j) => (
                  <Text key={j} variant="bodySmall">
                    • {pt}
                  </Text>
                ))}
              </Card.Content>
            </Card>
          ))}
        </View>
      ) : null}

      {data.takeaways?.length > 0 ? (
        <View style={styles.section}>
          <Text variant="labelMedium" style={styles.subhead}>
            Takeaways
          </Text>
          {data.takeaways.map((t, i) => (
            <Text key={i} variant="bodyMedium">
              ✓ {t}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  title: { fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: { flex: 1, minWidth: 120 },
  statContent: { gap: 2 },
  statVal: { fontWeight: '700' },
  section: { gap: 6 },
  subhead: { opacity: 0.75, fontWeight: '600' },
  stepContent: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepBody: { flex: 1, gap: 2 },
});
