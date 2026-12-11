import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';
import { useToast } from '../ui/Toast';

export interface ReportData {
  title: string;
  markdown: string;
}

export function Report({ data }: { data: ReportData }) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  async function copyMarkdown() {
    const text = data.markdown || '';
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    } else {
      await Share.share({ message: text });
    }
    setCopied(true);
    showToast('Report copied');
    setTimeout(() => setCopied(false), 1500);
  }

  const lines = (data.markdown || '').split('\n');

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <AppText variant="title" weight="600" style={styles.title}>
          {data.title}
        </AppText>
        <AppButton
          variant="outline"
          compact
          icon={copied ? 'check' : 'content-copy'}
          label={copied ? 'Copied' : 'Copy MD'}
          onPress={copyMarkdown}
        />
      </View>

      <View style={styles.body}>
        {lines.map((line, i) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('# ')) {
            return (
              <AppText key={i} variant="title" weight="600" style={styles.h1}>
                {trimmed.slice(2)}
              </AppText>
            );
          }
          if (trimmed.startsWith('## ')) {
            return (
              <AppText key={i} variant="body" weight="600" style={styles.h2}>
                {trimmed.slice(3)}
              </AppText>
            );
          }
          if (!trimmed) {
            return <View key={i} style={styles.spacer} />;
          }
          return (
            <AppText key={i} variant="chatBody">
              {line}
            </AppText>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flex: 1 },
  body: { gap: 6 },
  h1: { marginTop: 8 },
  h2: { marginTop: 6 },
  spacer: { height: 6 },
});
