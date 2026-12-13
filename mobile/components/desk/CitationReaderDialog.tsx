import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import {
  fetchSourcePage,
  fetchSourcePageImageDataUrl,
  type Citation,
} from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppChip } from '../ui/AppChip';
import { AppDialog } from '../ui/AppDialog';
import { AppText } from '../ui/AppText';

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
      <AppText variant="chatBody" style={{ color: textColor }}>
        {cleanText}
      </AppText>
    );
  }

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
      <View style={styles.fallbackWrap}>
        <View style={[styles.excerptBox, { backgroundColor: highlightBg }]}>
          <AppText variant="caption" weight="600" style={{ color: highlightColor }}>
            Cited Passage
          </AppText>
          <AppText variant="small" style={{ color: highlightColor }}>
            {excerpt}
          </AppText>
        </View>
        <AppText variant="chatBody" style={{ color: textColor }}>
          {fullText}
        </AppText>
      </View>
    );
  }

  const before = fullText.slice(0, matchStart);
  const highlighted = fullText.slice(matchStart, matchStart + matchLen);
  const after = fullText.slice(matchStart + matchLen);

  return (
    <AppText variant="chatBody" style={{ color: textColor }}>
      {before}
      <AppText
        variant="chatBody"
        weight="600"
        style={{ backgroundColor: highlightBg, color: highlightColor }}
      >
        {highlighted}
      </AppText>
      {after}
    </AppText>
  );
}

export function CitationReaderDialog({
  citation,
  onDismiss,
}: {
  citation: Citation | null;
  onDismiss: () => void;
}) {
  const { tokens, radius } = useTokens();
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
  const highlightBg = tokens.primaryContainer;
  const highlightColor = tokens.text;
  const sourceTitle = pageData?.source_name || citation?.source_name || 'Source';

  return (
    <AppDialog
      visible={Boolean(citation)}
      onDismiss={onDismiss}
      title={`${sourceTitle} · Page ${pageNum}`}
      maxWidth={660}
      actions={<AppButton variant="filled" label="Close" testID="citation-reader-close-btn" onPress={onDismiss} />}
    >
      <View style={styles.contentWrap} testID="citation-reader-dialog">
        <View style={styles.pagerRow}>
          <AppButton
            variant="outline"
            compact
            icon="chevron-left"
            label="Prev"
            disabled={pageNum <= 1 || isLoading}
            onPress={() => {
              setShowPreview(false);
              setPageNum((p) => Math.max(1, p - 1));
            }}
          />
          <AppText variant="small" color="muted">
            Page {pageNum} of {totalPages}
          </AppText>
          <AppButton
            variant="outline"
            compact
            icon="chevron-right"
            label="Next"
            disabled={pageNum >= totalPages || isLoading}
            onPress={() => {
              setShowPreview(false);
              setPageNum((p) => Math.min(totalPages, p + 1));
            }}
          />
        </View>

        <View style={styles.metaRow}>
          {pageData?.chapter || citation?.chapter ? (
            <AppChip
              label={String(pageData?.chapter || citation?.chapter)}
              icon="book-open-variant"
              tone="primary"
            />
          ) : null}

          {pageData?.has_preview_image ? (
            <AppButton
              variant="tonal"
              compact
              icon={showPreview ? 'text-box-outline' : 'image-outline'}
              label={showPreview ? 'Hide Original Page' : 'View Original Page'}
              onPress={() => setShowPreview((prev) => !prev)}
            />
          ) : null}
        </View>

        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollBody}>
          {showPreview ? (
            previewLoading ? (
              <ActivityIndicator size="small" color={tokens.primary} />
            ) : previewError || !previewUri ? (
              <AppText variant="small" color="danger">
                Could not load original page image.
              </AppText>
            ) : (
              <Image
                source={{ uri: previewUri }}
                style={[
                  styles.previewImg,
                  { borderRadius: radius.md, borderColor: tokens.border, borderWidth: 1 },
                ]}
                resizeMode="contain"
              />
            )
          ) : null}

          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={tokens.primary} />
              <AppText variant="small" color="muted">
                Loading page text...
              </AppText>
            </View>
          ) : isError ? (
            <View style={styles.fallbackWrap}>
              <AppText variant="small" color="danger">
                {(error as Error).message}
              </AppText>
              {citation?.excerpt ? (
                <AppText variant="chatBody">{citation.excerpt}</AppText>
              ) : null}
            </View>
          ) : (
            <View style={styles.pageContent}>
              <HighlightedPageText
                fullText={pageData?.full_text || ''}
                excerpt={pageNum === citation?.page ? citation?.excerpt || '' : ''}
                highlightBg={highlightBg}
                highlightColor={highlightColor}
                textColor={tokens.text}
              />

              {pageData?.formulas && pageData.formulas.length > 0 ? (
                <View
                  style={[
                    styles.extraBlock,
                    {
                      backgroundColor: tokens.surface2,
                      borderColor: tokens.border,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <AppText variant="caption" weight="600" style={{ color: tokens.accent }}>
                    Formulas on Page {pageNum}
                  </AppText>
                  {pageData.formulas.map((f, idx) => (
                    <AppText key={idx} variant="small">
                      {f}
                    </AppText>
                  ))}
                </View>
              ) : null}

              {pageData?.tables && pageData.tables.length > 0 ? (
                <View
                  style={[
                    styles.extraBlock,
                    {
                      backgroundColor: tokens.surface2,
                      borderColor: tokens.border,
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <AppText variant="caption" weight="600" style={{ color: tokens.accent }}>
                    Tables on Page {pageNum}
                  </AppText>
                  {pageData.tables.map((t, idx) => (
                    <AppText key={idx} variant="small">
                      {t}
                    </AppText>
                  ))}
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>
    </AppDialog>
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
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  scrollArea: {
    maxHeight: 420,
  },
  scrollBody: {
    gap: 12,
    paddingVertical: 4,
  },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  fallbackWrap: {
    gap: 10,
  },
  pageContent: {
    gap: 12,
  },
  excerptBox: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  extraBlock: {
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  previewImg: {
    width: '100%',
    height: 300,
  },
});
