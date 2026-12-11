import { Platform, Share, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

export function Report({ markdown, title }: { markdown: string; title: string }) {
  async function handleExportPdf() {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const win = window.open('', '_blank', 'width=800,height=900');
      if (win) {
        const escaped = markdown
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        win.document.write(
          `<!doctype html><html><head><title>${title}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:40px auto;line-height:1.6;white-space:pre-wrap;}</style></head><body>${escaped}</body></html>`,
        );
        win.document.close();
        win.print();
        return;
      }
    }
    await Share.share({ title, message: markdown });
  }

  const lines = (markdown || '').split('\n');

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="titleSmall" style={styles.title}>
          {title}
        </Text>
        <Button mode="outlined" compact icon="file-pdf-box" onPress={handleExportPdf}>
          Export PDF
        </Button>
      </View>

      <View style={styles.body}>
        {lines.map((line, i) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('## ')) {
            return (
              <Text key={i} variant="titleSmall" style={styles.h2}>
                {trimmed.slice(3)}
              </Text>
            );
          }
          if (trimmed.startsWith('# ')) {
            return (
              <Text key={i} variant="titleMedium" style={styles.h1}>
                {trimmed.slice(2)}
              </Text>
            );
          }
          return (
            <Text key={i} variant="bodyMedium">
              {line}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontWeight: '700', flex: 1 },
  body: { gap: 4 },
  h1: { fontWeight: '700', marginTop: 6 },
  h2: { fontWeight: '700', marginTop: 6 },
});
