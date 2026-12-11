import { StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppCard } from '../ui/AppCard';
import { AppChip } from '../ui/AppChip';
import { AppText } from '../ui/AppText';

export interface InfographicData {
  title: string;
  key_stats: Array<{ label: string; value: string }>;
  steps: Array<{ title: string; text: string }>;
  comparisons: Array<{ item: string; points: string[] }>;
  takeaways: string[];
}

export function Infographic({ data }: { data: InfographicData }) {
  const { tokens } = useTokens();

  return (
    <View style={styles.wrap}>
      <AppText variant="title" weight="600">
        {data.title}
      </AppText>

      {data.key_stats?.length > 0 ? (
        <View style={styles.statsGrid}>
          {data.key_stats.map((st, idx) => (
            <AppCard
              key={idx}
              style={[
                styles.statCard,
                { backgroundColor: tokens.primaryContainer, borderColor: tokens.primary },
              ]}
            >
              <View style={styles.statContent}>
                <AppText variant="title" weight="700" style={{ color: tokens.primary }}>
                  {st.value}
                </AppText>
                <AppText variant="caption" color="muted">
                  {st.label}
                </AppText>
              </View>
            </AppCard>
          ))}
        </View>
      ) : null}

      {data.steps?.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="caption" weight="600" color="muted">
            KEY FLOW / STEPS
          </AppText>
          {data.steps.map((step, idx) => (
            <AppCard key={idx}>
              <View style={styles.stepContent}>
                <AppChip label={`${idx + 1}`} tone="primary" />
                <View style={styles.stepBody}>
                  <AppText variant="body" weight="600">
                    {step.title}
                  </AppText>
                  <AppText variant="small" color="muted">
                    {step.text}
                  </AppText>
                </View>
              </View>
            </AppCard>
          ))}
        </View>
      ) : null}

      {data.comparisons?.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="caption" weight="600" color="muted">
            COMPARISONS
          </AppText>
          {data.comparisons.map((cmp, idx) => (
            <AppCard key={idx}>
              <View style={styles.cmpWrap}>
                <AppText variant="body" weight="600">
                  {cmp.item}
                </AppText>
                {cmp.points.map((pt, j) => (
                  <AppText key={j} variant="small" color="muted">
                    • {pt}
                  </AppText>
                ))}
              </View>
            </AppCard>
          ))}
        </View>
      ) : null}

      {data.takeaways?.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="caption" weight="600" color="muted">
            TAKEAWAYS
          </AppText>
          <AppCard>
            <View style={styles.takeawaysWrap}>
              {data.takeaways.map((t, i) => (
                <AppText key={i} variant="body">
                  ✓ {t}
                </AppText>
              ))}
            </View>
          </AppCard>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { flex: 1, minWidth: 130 },
  statContent: { gap: 4 },
  section: { gap: 8 },
  stepContent: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepBody: { flex: 1, gap: 3 },
  cmpWrap: { gap: 4 },
  takeawaysWrap: { gap: 6 },
});
