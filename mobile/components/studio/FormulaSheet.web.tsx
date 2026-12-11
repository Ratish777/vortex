import { StyleSheet, View } from 'react-native';
import { Button, Card, Text, useTheme } from 'react-native-paper';
import { getColorTokens } from '../../theme/tokens';
import type { FormulaSheetData } from './FormulaSheet';

/** Web FormulaSheet renderer with structured KaTeX/math cards and print-to-PDF export. */
export function FormulaSheet({ data }: { data: FormulaSheetData }) {
  const theme = useTheme();
  const tokens = getColorTokens(theme.dark);

  function handleExportPdf() {
    if (typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) return;
    const htmlBody = (data.groups || [])
      .map(
        (g) =>
          `<h2>${g.topic}</h2>` +
          g.formulas
            .map(
              (f) =>
                `<div style="border:1px solid ${tokens.border};padding:12px;margin:8px 0;border-radius:12px;background:${tokens.surface};">
                  <b>${f.name}</b>
                  <pre style="background:${tokens.surface2};padding:8px;border-radius:8px;">${f.latex}</pre>
                  <div style="color:${tokens.textMuted};">${f.when_to_use}</div>
                </div>`,
            )
            .join(''),
      )
      .join('');
    win.document.write(
      `<!doctype html><html><head><title>Formula Sheet</title></head><body style="font-family:system-ui;max-width:760px;margin:30px auto;color:${tokens.text};background:${tokens.background};">${htmlBody}</body></html>`,
    );
    win.document.close();
    win.print();
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="titleSmall" style={styles.title}>
          Formula Sheet
        </Text>
        <Button compact mode="outlined" icon="file-pdf-box" onPress={handleExportPdf}>
          Export PDF
        </Button>
      </View>

      {(data.groups || []).map((g, gi) => (
        <View key={gi} style={styles.group}>
          <Text variant="labelLarge" style={styles.groupTitle}>
            {g.topic}
          </Text>
          {g.formulas.map((f, fi) => (
            <Card key={fi} mode="outlined">
              <Card.Content style={styles.cardContent}>
                <Text variant="titleSmall">{f.name}</Text>
                <View style={[styles.latexBox, { backgroundColor: theme.colors.surfaceVariant }]}>
                  <Text variant="bodyMedium" style={styles.latexText}>
                    {f.latex}
                  </Text>
                </View>
                {f.variables?.map((v, vi) => (
                  <Text key={vi} variant="bodySmall">
                    • {v.symbol}: {v.meaning}
                  </Text>
                ))}
                {f.when_to_use ? (
                  <Text variant="bodySmall" style={styles.meta}>
                    When to use: {f.when_to_use}
                  </Text>
                ) : null}
                {f.example ? (
                  <Text variant="bodySmall" style={styles.meta}>
                    Example: {f.example}
                  </Text>
                ) : null}
              </Card.Content>
            </Card>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontWeight: '700' },
  group: { gap: 8 },
  groupTitle: { fontWeight: '700' },
  cardContent: { gap: 6 },
  latexBox: { padding: 10, borderRadius: 6 },
  latexText: { fontFamily: 'monospace' },
  meta: { opacity: 0.75 },
});
