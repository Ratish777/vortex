import { useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { WebView } from 'react-native-webview';

export interface FormulaSheetData {
  groups: Array<{
    topic: string;
    formulas: Array<{
      name: string;
      latex: string;
      variables: Array<{ symbol: string; meaning: string }>;
      when_to_use: string;
      example: string;
    }>;
  }>;
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildKatexHtml(data: FormulaSheetData): string {
  const sections = (data.groups || [])
    .map((g) => {
      const cards = (g.formulas || [])
        .map((f) => {
          const vars = (f.variables || [])
            .map((v) => `<li><code>${escapeHtml(v.symbol)}</code>: ${escapeHtml(v.meaning)}</li>`)
            .join('');
          return `
            <div class="card">
              <div class="name">${escapeHtml(f.name)}</div>
              <div class="math" data-latex="${escapeHtml(f.latex)}">${escapeHtml(f.latex)}</div>
              ${vars ? `<ul>${vars}</ul>` : ''}
              ${f.when_to_use ? `<p><b>When:</b> ${escapeHtml(f.when_to_use)}</p>` : ''}
              ${f.example ? `<p><b>Example:</b> ${escapeHtml(f.example)}</p>` : ''}
            </div>
          `;
        })
        .join('');
      return `<h3>${escapeHtml(g.topic)}</h3>${cards}`;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 8px; color: #111; }
    .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px; margin-bottom: 10px; }
    .name { font-weight: 700; margin-bottom: 6px; }
    .math { background: #f6f6f9; padding: 8px; border-radius: 6px; overflow-x: auto; }
    ul { padding-left: 18px; margin: 6px 0; }
    p { margin: 4px 0; font-size: 13px; }
  </style>
</head>
<body>
  ${sections}
  <script>
    if (window.katex) {
      document.querySelectorAll('.math').forEach(function(el) {
        try { window.katex.render(el.getAttribute('data-latex') || '', el, { displayMode: true, throwOnError: false }); } catch (e) {}
      });
    }
    setTimeout(function() {
      var h = document.body.scrollHeight;
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(h));
    }, 150);
  </script>
</body>
</html>`;
}

/**
 * Native FormulaSheet renderer: mounts ONE single WebView for the entire sheet
 * with KaTeX + auto-height postMessage (section 11 guardrail).
 */
export function FormulaSheet({ data }: { data: FormulaSheetData }) {
  const [height, setHeight] = useState(280);
  const html = useMemo(() => buildKatexHtml(data), [data]);

  async function handleExport() {
    const text = data.groups
      .map(
        (g) =>
          `${g.topic}\n` +
          g.formulas.map((f) => `- ${f.name}: ${f.latex}`).join('\n'),
      )
      .join('\n\n');
    await Share.share({ title: 'Formula Sheet', message: text });
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="titleSmall" style={styles.title}>
          Formula Sheet
        </Text>
        <Button compact mode="outlined" icon="file-pdf-box" onPress={handleExport}>
          Export PDF
        </Button>
      </View>

      <View style={[styles.webWrap, { height }]}>
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          scrollEnabled={false}
          onMessage={(e) => {
            const parsed = Number(e.nativeEvent.data);
            if (!Number.isNaN(parsed) && parsed > 100) {
              setHeight(parsed + 20);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontWeight: '700' },
  webWrap: { width: '100%', overflow: 'hidden', borderRadius: 8 },
});
