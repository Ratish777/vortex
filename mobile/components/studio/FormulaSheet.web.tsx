import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppCard } from '../ui/AppCard';
import { AppText } from '../ui/AppText';
import { useToast } from '../ui/Toast';

export interface FormulaItem {
  name: string;
  latex: string;
  variables?: Array<{ symbol: string; meaning: string }>;
  when_to_use?: string;
  example?: string;
}

export interface FormulaGroup {
  topic: string;
  formulas: FormulaItem[];
}

export interface FormulaSheetData {
  title: string;
  groups: FormulaGroup[];
}

export function FormulaSheet({ data }: { data: FormulaSheetData }) {
  const { tokens, radius } = useTokens();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  async function copyLatex() {
    const lines: string[] = [];
    for (const g of data.groups || []) {
      lines.push(`## ${g.topic}`);
      for (const f of g.formulas || []) {
        lines.push(`${f.name}: $$${f.latex}$$`);
      }
    }
    const text = lines.join('\n');
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    } else {
      await Share.share({ message: text });
    }
    setCopied(true);
    showToast('Formulas copied');
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <AppText variant="title" weight="600" style={{ flex: 1 }}>
          {data.title}
        </AppText>
        <AppButton
          variant="outline"
          compact
          icon={copied ? 'check' : 'content-copy'}
          label={copied ? 'Copied' : 'Copy LaTeX'}
          onPress={copyLatex}
        />
      </View>

      {(data.groups || []).map((g, gi) => (
        <View key={gi} style={styles.group}>
          <AppText variant="caption" weight="600" color="primary">
            {g.topic.toUpperCase()}
          </AppText>
          {(g.formulas || []).map((f, fi) => (
            <AppCard key={fi}>
              <View style={styles.cardContent}>
                <AppText variant="body" weight="600">
                  {f.name}
                </AppText>
                <View
                  style={[
                    styles.latexBox,
                    {
                      backgroundColor: tokens.surface2,
                      borderColor: tokens.border,
                      borderRadius: radius.sm,
                    },
                  ]}
                >
                  <AppText variant="small" style={styles.latexText}>
                    {f.latex}
                  </AppText>
                </View>
                {f.variables?.map((v, vi) => (
                  <AppText key={vi} variant="small" color="muted">
                    • {v.symbol}: {v.meaning}
                  </AppText>
                ))}
                {f.when_to_use ? (
                  <AppText variant="small" color="muted">
                    When to use: {f.when_to_use}
                  </AppText>
                ) : null}
                {f.example ? (
                  <AppText variant="small" color="muted">
                    Example: {f.example}
                  </AppText>
                ) : null}
              </View>
            </AppCard>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  group: { gap: 8 },
  cardContent: { gap: 8 },
  latexBox: { padding: 12, borderWidth: 1 },
  latexText: { fontFamily: 'monospace' },
});
