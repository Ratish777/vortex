import { MaterialCommunityIcons } from '@expo/vector-icons';
import { memo, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import type { ChatMessage, Citation } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { VortexLogo } from '../common/VortexLogo';
import { AppButton, AppChip, AppText, Tooltip, useToast } from '../ui';

const FALLBACK_PROVIDERS = new Set(['openrouter', 'ollama']);

interface ChatMessageItemProps {
  msg: ChatMessage;
  isStreaming?: boolean;
  onSelectCitation: (c: Citation) => void;
  onRegenerate?: () => void;
  onArchive?: (id: string) => void;
}

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'math'; latex: string }
  | { type: 'h2' | 'h3' | 'bullet' | 'p'; text: string };

function parseMarkdownBlocks(content: string): Block[] {
  const lines = content.split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
      blocks.push({ type: 'math', latex: trimmed.slice(2, -2).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
      const tableRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rawRow = lines[i].trim();
        const isSep = /^\|[\s:-]+\|/.test(rawRow) && !/[a-zA-Z0-9]/.test(rawRow);
        if (!isSep) {
          const cells = rawRow
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim());
          if (cells.length > 0) tableRows.push(cells);
        }
        i += 1;
      }
      if (tableRows.length > 0) {
        blocks.push({ type: 'table', rows: tableRows });
        continue;
      }
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'h3', text: trimmed.slice(4) });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'h2', text: trimmed.slice(3) });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h2', text: trimmed.slice(2) });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      blocks.push({ type: 'bullet', text: trimmed.slice(2) });
    } else if (trimmed.length > 0) {
      blocks.push({ type: 'p', text: line });
    }
    i += 1;
  }
  return blocks;
}

function InlineFormattedText({
  text,
  variant = 'chatBody',
  style,
}: {
  text: string;
  variant?: 'chatBody' | 'body' | 'small';
  style?: object;
}) {
  const { tokens, fonts } = useTokens();
  // Split inline **bold** and `code` spans safely without raw HTML.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  if (parts.length <= 1 && !text.includes('**') && !text.includes('`')) {
    return (
      <AppText variant={variant} style={style}>
        {text}
      </AppText>
    );
  }
  return (
    <AppText variant={variant} style={style}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <AppText key={idx} variant={variant} weight="700">
              {part.slice(2, -2)}
            </AppText>
          );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <AppText
              key={idx}
              variant={variant}
              color={tokens.primary}
              style={{ fontFamily: Platform.OS === 'web' ? 'monospace' : fonts.medium }}
            >
              {part.slice(1, -1)}
            </AppText>
          );
        }
        return part;
      })}
    </AppText>
  );
}

function SafeMarkdownContent({
  content,
  streamingCaret = false,
}: {
  content: string;
  streamingCaret?: boolean;
}) {
  const { tokens, radius, space, fonts } = useTokens();
  const [caretOn, setCaretOn] = useState(true);
  const { reduceMotion } = useTokens();

  useEffect(() => {
    if (!streamingCaret || reduceMotion) return;
    const t = setInterval(() => setCaretOn((v) => !v), 500);
    return () => clearInterval(t);
  }, [reduceMotion, streamingCaret]);

  const blocks = parseMarkdownBlocks(content);

  return (
    <View style={{ gap: space.sm }}>
      {blocks.map((b, idx) => {
        const isLast = idx === blocks.length - 1;
        const suffix = isLast && streamingCaret && caretOn ? ' ▍' : '';

        if (b.type === 'code') {
          return (
            <ScrollView
              key={idx}
              horizontal
              showsHorizontalScrollIndicator
              style={[
                styles.codeBox,
                {
                  backgroundColor: tokens.surface2,
                  borderColor: tokens.border,
                  borderRadius: radius.md,
                  padding: space.md,
                },
              ]}
            >
              <View style={{ gap: 4 }}>
                {b.lang ? (
                  <AppText variant="caption" muted>
                    {b.lang}
                  </AppText>
                ) : null}
                <AppText variant="small" style={{ fontFamily: Platform.OS === 'web' ? 'monospace' : fonts.regular }}>
                  {b.code}
                </AppText>
              </View>
            </ScrollView>
          );
        }

        if (b.type === 'math') {
          return (
            <View
              key={idx}
              style={[
                styles.mathBox,
                {
                  backgroundColor: tokens.surface2,
                  borderColor: tokens.border,
                  borderRadius: radius.md,
                  padding: space.md,
                },
              ]}
            >
              <AppText variant="body" weight="500" color={tokens.primary}>
                {b.latex}
              </AppText>
            </View>
          );
        }

        if (b.type === 'table') {
          return (
            <ScrollView
              key={idx}
              horizontal
              showsHorizontalScrollIndicator
              style={[
                styles.tableWrap,
                { borderColor: tokens.border, borderRadius: radius.md, backgroundColor: tokens.surface },
              ]}
            >
              <View>
                {b.rows.map((row, ri) => (
                  <View
                    key={ri}
                    style={[
                      styles.tableRow,
                      {
                        borderBottomColor: tokens.border,
                        borderBottomWidth: ri < b.rows.length - 1 ? 1 : 0,
                        backgroundColor: ri === 0 ? tokens.surface2 : 'transparent',
                      },
                    ]}
                  >
                    {row.map((cell, ci) => (
                      <View key={ci} style={[styles.tableCell, { padding: space.sm }]}>
                        <AppText variant="small" weight={ri === 0 ? '600' : '400'}>
                          {cell}
                        </AppText>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }

        if (b.type === 'h2') {
          return (
            <AppText key={idx} variant="title" style={{ marginTop: space.xs }}>
              {b.text + suffix}
            </AppText>
          );
        }
        if (b.type === 'h3') {
          return (
            <AppText key={idx} variant="body" weight="600" style={{ marginTop: space.xs }}>
              {b.text + suffix}
            </AppText>
          );
        }
        if (b.type === 'bullet') {
          return (
            <View key={idx} style={[styles.bulletRow, { gap: space.sm }]}>
              <AppText variant="chatBody" color={tokens.primary}>
                •
              </AppText>
              <InlineFormattedText text={b.text + suffix} style={{ flex: 1 }} />
            </View>
          );
        }
        return <InlineFormattedText key={idx} text={b.text + suffix} />;
      })}
      {blocks.length === 0 && streamingCaret ? (
        <AppText variant="chatBody" muted>
          {caretOn ? 'Thinking ▍' : 'Thinking'}
        </AppText>
      ) : null}
    </View>
  );
}

export const ChatMessageItem = memo(function ChatMessageItem({
  msg,
  isStreaming = false,
  onSelectCitation,
  onRegenerate,
  onArchive,
}: ChatMessageItemProps) {
  const { tokens, radius, space } = useTokens();
  const { showToast } = useToast();
  const [hovered, setHovered] = useState(false);
  const [feedback, setFeedback] = useState<'good' | 'bad' | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const isUser = msg.role === 'user';

  const providerLow = (msg.provider_used || '').toLowerCase();
  const isFallback =
    Boolean(providerLow) &&
    (providerLow.includes('fallback') ||
      FALLBACK_PROVIDERS.has(providerLow) ||
      providerLow.includes('ollama') ||
      providerLow.includes('openrouter'));

  async function handleCopy() {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(msg.content);
        showToast('Copied to clipboard', 'success');
      } else {
        await Share.share({ message: msg.content });
      }
    } catch {
      showToast('Could not copy message', 'error');
    }
  }

  function handleReadAloud() {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (speaking) {
        window.speechSynthesis.cancel();
        setSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(msg.content);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
      return;
    }
    showToast('Read aloud on native uses Studio Audio Overview');
  }

  if (isUser) {
    return (
      <View style={styles.userRow}>
        <View
          style={[
            styles.userBubble,
            {
              backgroundColor: tokens.primaryContainer,
              borderRadius: radius.xl,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            },
          ]}
        >
          <AppText variant="chatBody" color={tokens.text}>
            {msg.content}
          </AppText>
        </View>
      </View>
    );
  }

  const showActions = Platform.OS !== 'web' || hovered;

  return (
    <View
      testID={isStreaming ? 'chat-assistant-streaming' : `chat-assistant-msg-${msg.id}`}
      style={[styles.assistantRow, { gap: space.md }]}
      {...(Platform.OS === 'web'
        ? ({
            onMouseEnter: () => setHovered(true),
            onMouseLeave: () => setHovered(false),
          } as object)
        : {})}
    >
      <View style={styles.avatarCol}>
        <VortexLogo size={26} showWordmark={false} />
      </View>

      <View style={[styles.assistantBody, { gap: space.sm }]}>
        <View style={[styles.metaRow, { gap: space.sm }]}>
          <AppText variant="caption" weight="600" muted>
            Vortex
          </AppText>
          {isFallback ? (
            <AppChip label={`Fallback: ${msg.provider_used}`} tone="warning" />
          ) : null}
        </View>

        <SafeMarkdownContent content={msg.content} streamingCaret={isStreaming} />

        {msg.citations && msg.citations.length > 0 ? (
          <View style={[styles.citationsRow, { gap: space.xs }]}>
            {msg.citations.map((cit) => (
              <Tooltip
                key={`${msg.id}-${cit.index}-${cit.chunk_id}`}
                label={`${cit.source_name || 'Source'} · p.${cit.page}${cit.chapter ? ` · ${cit.chapter}` : ''}`}
              >
                <AppChip
                  icon="book-open-page-variant-outline"
                  label={`[${cit.index}] ${cit.source_name || 'Source'} · p.${cit.page}`}
                  tone="primary"
                  testID={`chat-citation-chip-${cit.index}`}
                  onPress={() => onSelectCitation(cit)}
                />
              </Tooltip>
            ))}
          </View>
        ) : null}

        {!isStreaming ? (
          <View style={[styles.actionRow, { gap: space.xs, opacity: showActions ? 1 : 0 }]}>
            <Tooltip label="Copy">
              <AppButton variant="icon" icon="content-copy" iconSize={18} accessibilityLabel="Copy answer" onPress={handleCopy} />
            </Tooltip>
            {onRegenerate ? (
              <Tooltip label="Regenerate">
                <AppButton variant="icon" icon="refresh" iconSize={18} accessibilityLabel="Regenerate answer" onPress={onRegenerate} />
              </Tooltip>
            ) : null}
            <Tooltip label="Good response">
              <AppButton
                variant="icon"
                icon={feedback === 'good' ? 'thumb-up' : 'thumb-up-outline'}
                iconSize={18}
                accessibilityLabel="Good response"
                onPress={() => {
                  setFeedback('good');
                  showToast('Feedback recorded', 'success');
                }}
              />
            </Tooltip>
            <Tooltip label="Needs improvement">
              <AppButton
                variant="icon"
                icon={feedback === 'bad' ? 'thumb-down' : 'thumb-down-outline'}
                iconSize={18}
                accessibilityLabel="Bad response"
                onPress={() => {
                  setFeedback('bad');
                  showToast('Feedback recorded');
                }}
              />
            </Tooltip>
            <Tooltip label={speaking ? 'Stop reading' : 'Read aloud'}>
              <AppButton
                variant="icon"
                icon={speaking ? 'stop-circle-outline' : 'volume-high'}
                iconSize={18}
                accessibilityLabel={speaking ? 'Stop reading aloud' : 'Read aloud'}
                onPress={handleReadAloud}
              />
            </Tooltip>
            {onArchive ? (
              <Tooltip label="Archive message">
                <AppButton
                  variant="icon"
                  icon="archive-arrow-down-outline"
                  iconSize={18}
                  accessibilityLabel="Archive message"
                  onPress={() => onArchive(msg.id)}
                />
              </Tooltip>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '82%',
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatarCol: {
    paddingTop: 2,
  },
  assistantBody: {
    flex: 1,
    minWidth: 0,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  codeBox: {
    borderWidth: 1,
  },
  mathBox: {
    borderWidth: 1,
  },
  tableWrap: {
    borderWidth: 1,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    minWidth: 110,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  citationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginLeft: -8,
  },
});
