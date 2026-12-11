import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import {
  fetchSourcePage,
  fetchSourcePageImageDataUrl,
  type Citation,
} from '../../lib/api';
import { getVortexPalette, glassDialogStyle } from '../../lib/theme';

function HighlightedPageText({
  fullText,
  excerpt,
  highlightBg,
  highlightColor,
  textColor,
}: {
  fullText: string;
  excerpt: string;
  highlightBg: string;
  highlightColor: string;
  textColor: string;
}) {
  const cleanText = fullText || excerpt;
  if (!excerpt || !fullText) {
    return (
      <Text variant="bodyMedium" style={[styles.pageBody, { color: textColor }]}>
        {cleanText}
      </Text>
    );
  }

  // Try matching a meaningful snippet of the cited excerpt inside the full page text.
  const candidates = [
    excerpt.trim().slice(0, 90).trim(),
    excerpt.trim().slice(0, 48).trim(),
    excerpt.trim().split(/\s+/).slice(0, 7).join(' ').trim(),
  ].filter((c) => c.length >= 12);

  const lowFull = fullText.toLowerCase();
  let matchStart = -1;
  let matchLen = 0;
  for (const cand of candidates) {
    const idx = lowFull.indexOf(cand.toLowerCase());
    if (idx >= 0) {
      matchStart = idx;
      matchLen = Math.min(fullText.length - idx, excerpt.trim().length);
      break;
    }
  }

  if (matchStart < 0) {
    return (
      <View style={{ gap: 10 }}>
        <View style={[styles.excerptBox, { backgroundColor: highlightBg }]}>
          <Text variant="labelSmall" style={{ color: highlightColor, fontWeight: '700' }}>
            Cited Passage
          </Text>
          <Text variant="bodyMedium" style={{ color: highlightColor }}>
            {excerpt}
          </Text>
        </View>
        <Text variant="bodyMedium" style={[styles.pageBody, { color: textColor }]}>
          {fullText}
        </Text>
      </View>
    );
  }

  const before = fullText.slice(0, matchStart);
  const highlighted = fullText.slice(matchStart, matchStart + matchLen);
  const after = fullText.slice(matchStart + matchLen);

  return (
    <Text variant="bodyMedium" style={[styles.pageBody, { color: textColor }]}>
      {before}
      <Text style={{ backgroundColor: highlightBg, color: highlightColor, fontWeight: '600' }}>
        {highlighted}
      </Text>
      {after}
    </Text>
  );
}

export function CitationReaderDialog({
  citation,
  onDismiss,
}: {
  citation: Citation | null;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const [pageNum, setPageNum] = useState(1);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (citation) {
      setPageNum(Math.max(1, citation.page || 1));
      setShowPreview(false);
    }
  }, [citation]);

  const { data: pageData, isLoading, isError, error } = useQuery({
    queryKey: ['source-page', citation?.source_id, pageNum],
    queryFn: () => fetchSourcePage(citation!.source_id, pageNum),
    enabled: Boolean(citation?.source_id),
  });

  const {
    data: previewUri,
    isLoading: previewLoading,
    isError: previewError,
  } = useQuery({
    queryKey: ['source-page-image', citation?.source_id, pageNum],
    queryFn: () => fetchSourcePageImageDataUrl(citation!.source_id, pageNum),
    enabled: Boolean(citation?.source_id && showPreview && pageData?.has_preview_image),
  });

  const totalPages = pageData?.total_pages ?? Math.max(1, pageNum);
  const highlightBg = palette.isDark ? 'rgba(138, 180, 248, 0.24)' : '#D3E3FD';
  const highlightColor = palette.isDark ? '#E8F0FE' : '#062E6F';

  return (
    <Portal>
      <Dialog
        visible={Boolean(citation)}
        onDismiss={onDismiss}
        style={glassDialogStyle(palette, 640)}
      >
        <Dialog.Title numberOfLines={1}>
          {pageData?.source_name || citation?.source_name || 'Source'} · Page {pageNum}
        </Dialog.Title>

        <Dialog.Content style={styles.contentWrap}>
          <View style={styles.pagerRow}>
            <Button
              compact
              mode="outlined"
              disabled={pageNum <= 1 || isLoading}
              onPress={() => {
                setShowPreview(false);
                setPageNum((p) => Math.max(1, p - 1));
              }}
              style={{ borderRadius: 999 }}
            >
              Prev Page
            </Button>
            <Text variant="labelMedium" style={{ color: palette.textSecondary }}>
              Page {pageNum} of {totalPages}
            </Text>
            <Button
              compact
              mode="outlined"
              disabled={pageNum >= totalPages || isLoading}
              onPress={() => {
                setShowPreview(false);
                setPageNum((p) => Math.min(totalPages, p + 1));
              }}
              style={{ borderRadius: 999 }}
            >
              Next Page
            </Button>
          </View>

          {pageData?.chapter || citation?.chapter ? (
            <Text variant="labelMedium" style={{ color: palette.accentTeal }}>
              {pageData?.chapter || citation?.chapter}
            </Text>
          ) : null}

          {pageData?.has_preview_image ? (
            <Button
              compact
              mode="contained-tonal"
              icon={showPreview ? 'text-box-outline' : 'image-outline'}
              onPress={() => setShowPreview((prev) => !prev)}
              style={{ alignSelf: 'flex-start', borderRadius: 999 }}
            >
              {showPreview ? 'Hide Original Page' : 'View Original Page'}
            </Button>
          ) : null}

          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollBody}>
            {showPreview ? (
              previewLoading ? (
                <ActivityIndicator size="small" />
              ) : previewError || !previewUri ? (
                <Text variant="bodySmall" style={{ color: palette.danger }}>
                  Could not load original page image.
                </Text>
              ) : (
                <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="contain" />
              )
            ) : null}

            {isLoading ? (
              <ActivityIndicator size="small" />
            ) : isError ? (
              <View style={{ gap: 8 }}>
                <Text variant="bodySmall" style={{ color: palette.danger }}>
                  {(error as Error).message}
                </Text>
                {citation?.excerpt ? (
                  <Text variant="bodyMedium" style={{ color: palette.textPrimary }}>
                    {citation.excerpt}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                <HighlightedPageText
                  fullText={pageData?.full_text || ''}
                  excerpt={pageNum === citation?.page ? citation?.excerpt || '' : ''}
                  highlightBg={highlightBg}
                  highlightColor={highlightColor}
                  textColor={palette.textPrimary}
                />

                {pageData?.formulas && pageData.formulas.length > 0 ? (
                  <View
                    style={[
                      styles.extraBlock,
                      { backgroundColor: palette.pillBg, borderColor: palette.glassBorder },
                    ]}
                  >
                    <Text variant="labelMedium" style={{ color: palette.accentTeal, fontWeight: '700' }}>
                      Formulas on Page {pageNum}
                    </Text>
                    {pageData.formulas.map((f, idx) => (
                      <Text key={idx} variant="bodySmall" style={{ color: palette.textPrimary }}>
                        {f}
                      </Text>
                    ))}
                  </View>
                ) : null}

                {pageData?.tables && pageData.tables.length > 0 ? (
                  <View
                    style={[
                      styles.extraBlock,
                      { backgroundColor: palette.pillBg, borderColor: palette.glassBorder },
                    ]}
                  >
                    <Text variant="labelMedium" style={{ color: palette.accentTeal, fontWeight: '700' }}>
                      Tables on Page {pageNum}
                    </Text>
                    {pageData.tables.map((t, idx) => (
                      <Text key={idx} variant="bodySmall" style={{ color: palette.textPrimary }}>
                        {t}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
        </Dialog.Content>

        <Dialog.Actions>
          <Button onPress={onDismiss}>Close</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  contentWrap: { gap: 10 },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scrollArea: {
    maxHeight: 420,
  },
  scrollBody: {
    gap: 12,
    paddingVertical: 4,
  },
  pageBody: {
    lineHeight: 22,
  },
  excerptBox: {
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  extraBlock: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  previewImg: {
    width: '100%',
    height: 300,
    borderRadius: 10,
  },
});
