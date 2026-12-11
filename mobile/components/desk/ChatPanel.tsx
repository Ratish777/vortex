import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { type ComponentRef, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  HelperText,
  IconButton,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { useArchiveMessage, useMessages, useSendChat } from '../../hooks/useChat';
import { useOutline } from '../../hooks/useStudio';
import {
  transcribeAudioBlob,
  type ChatMessage,
  type ChatMode,
  type Citation,
} from '../../lib/api';
import { getVortexPalette } from '../../lib/theme';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { Skeleton } from '../common/Skeleton';
import { CitationReaderDialog } from './CitationReaderDialog';

const STUDY_MODES: Array<{
  id: ChatMode;
  label: string;
  icon: string;
  placeholder: string;
  suggestions: string[];
}> = [
  {
    id: 'normal',
    label: 'Ask',
    icon: 'chat-outline',
    placeholder: 'Ask from your Desk sources...',
    suggestions: [
      'Summarize the main concepts across my sources.',
      'List key definitions and formulas with page citations.',
    ],
  },
  {
    id: 'step_by_step',
    label: 'Step-by-Step',
    icon: 'stairs',
    placeholder: "Paste a problem or type 'next step'...",
    suggestions: [
      'Walk me through the main derivation one step at a time.',
      'Guide me step by step on how to solve a problem from these notes.',
    ],
  },
  {
    id: 'quiz_me',
    label: 'Quiz Me',
    icon: 'help-circle-outline',
    placeholder: 'Pick a topic or type your answer...',
    suggestions: [
      'Quiz me with 1 question from my sources.',
      'Test my understanding of key formulas.',
    ],
  },
  {
    id: 'feynman',
    label: 'Feynman Check',
    icon: 'lightbulb-on-outline',
    placeholder: 'Explain a concept in your own words...',
    suggestions: [
      'Check my plain-English summary against the textbook.',
    ],
  },
];

/** Safe markdown-lite renderer (never executes raw HTML, F7). */
function SafeMarkdownText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <View style={styles.mdWrap}>
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('### ')) {
          return (
            <Text key={i} variant="titleSmall" style={styles.mdHeading}>
              {trimmed.slice(4)}
            </Text>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <Text key={i} variant="titleMedium" style={styles.mdHeading}>
              {trimmed.slice(3)}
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
  );
}

function MessageBubble({
  msg,
  onSelectCitation,
  onArchive,
}: {
  msg: ChatMessage;
  onSelectCitation: (c: Citation) => void;
  onArchive?: (id: string) => void;
}) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const isUser = msg.role === 'user';

  return (
    <Card
      mode={isUser ? 'contained' : 'outlined'}
      style={[
        styles.bubble,
        isUser ? styles.userBubble : styles.assistantBubble,
        {
          backgroundColor: isUser ? palette.glassIndigo : palette.glassElevated,
          borderColor: isUser ? palette.glassBorderIndigo : palette.glassBorder,
        },
      ]}
    >
      <Card.Content style={styles.bubbleContent}>
        <View style={styles.bubbleHeader}>
          <Text variant="labelSmall" style={styles.roleLabel}>
            {isUser ? 'You' : `Vortex${msg.provider_used ? ` · ${msg.provider_used}` : ''}`}
          </Text>
          {onArchive ? (
            <IconButton
              icon="archive-arrow-down-outline"
              size={16}
              onPress={() => onArchive(msg.id)}
              style={styles.archiveBtn}
            />
          ) : null}
        </View>

        <SafeMarkdownText content={msg.content} />

        {msg.citations && msg.citations.length > 0 ? (
          <View style={styles.citationsRow}>
            {msg.citations.map((cit) => (
              <Chip
                key={`${msg.id}-${cit.index}-${cit.chunk_id}`}
                compact
                icon="book-open-page-variant-outline"
                onPress={() => onSelectCitation(cit)}
              >
                [{cit.index}] {cit.source_name || 'Source'} · p.{cit.page}
              </Chip>
            ))}
          </View>
        ) : null}
      </Card.Content>
    </Card>
  );
}

export function ChatPanel({ deskId }: { deskId: string }) {
  const theme = useTheme();
  const palette = getVortexPalette(theme.dark);
  const { data: messages, isLoading, isError, error, refetch } = useMessages(deskId);
  const { data: outline } = useOutline(deskId);
  const archiveMut = useArchiveMessage(deskId);
  const {
    send,
    isStreaming,
    pendingUserText,
    streamingText,
    streamingCitations,
    streamError,
    clearStreamError,
  } = useSendChat(deskId);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [input, setInput] = useState('');
  const [studyMode, setStudyMode] = useState<ChatMode>('normal');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [voiceNote, setVoiceNote] = useState('');
  const [recording, setRecording] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const activeModeCfg = STUDY_MODES.find((m) => m.id === studyMode) ?? STUDY_MODES[0];
  const chapters = outline?.tree ?? [];
  const activeChapter = chapters.find((ch) => ch.id === selectedChapterId);

  async function handleMicPress() {
    setVoiceNote('');
    try {
      if (!recording) {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setVoiceNote('Microphone permission denied.');
          return;
        }
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecording(true);
        setVoiceNote('Recording... tap mic again to transcribe.');
      } else {
        await recorder.stop();
        setRecording(false);
        const uri = recorder.uri;
        if (!uri) {
          setVoiceNote('No audio captured.');
          return;
        }
        setVoiceNote('Transcribing...');
        const blob = await (await fetch(uri)).blob();
        const text = await transcribeAudioBlob(blob, blob.type || 'audio/mp4');
        if (text) {
          setInput((prev) => (prev ? `${prev} ${text}` : text));
          setVoiceNote('');
        } else {
          setVoiceNote('No speech detected (check GEMINI_API_KEY).');
        }
      }
    } catch (err) {
      setRecording(false);
      setVoiceNote((err as Error).message);
    }
  }

  async function handleSend(text?: string) {
    const q = (text ?? input).trim();
    if (!q || isStreaming) return;
    if (!text) setInput('');
    setVoiceNote('');
    const ok = await send(q, selectedChapterId || undefined, undefined, studyMode);
    if (!ok && !text) {
      setInput(q);
    }
  }

  return (
    <View style={styles.panel}>
      <View style={styles.panelHeader}>
        <Text variant="titleMedium" style={styles.heading}>
          Chat
        </Text>
        <Text variant="labelSmall" style={{ color: activeChapter ? palette.accentIndigo : palette.textSecondary }} numberOfLines={1}>
          {activeChapter ? `Scoped: ${activeChapter.title}` : 'Source-grounded answers'}
        </Text>
      </View>

      {chapters.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chapterScopeScroll}
          contentContainerStyle={styles.modesRow}
        >
          <Chip
            compact
            icon={!selectedChapterId ? 'check' : 'bookshelf'}
            selected={!selectedChapterId}
            onPress={() => setSelectedChapterId('')}
          >
            All Chapters
          </Chip>
          {chapters.map((ch) => (
            <Chip
              key={ch.id}
              compact
              icon={selectedChapterId === ch.id ? 'check' : 'book-outline'}
              selected={selectedChapterId === ch.id}
              onPress={() => setSelectedChapterId(selectedChapterId === ch.id ? '' : ch.id)}
            >
              {ch.title}
            </Chip>
          ))}
        </ScrollView>
      ) : null}

      {isLoading ? (
        <Skeleton label="Loading chat..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {(!messages || messages.length === 0) && !pendingUserText ? (
            <EmptyState
              title="Ask anything from your sources"
              description="Upload a file or link on the left, then ask questions grounded strictly in your Desk."
            />
          ) : (
            messages?.map((m) => (
              <MessageBubble
                key={m.id}
                msg={m}
                onSelectCitation={setSelectedCitation}
                onArchive={(id) => archiveMut.mutate(id)}
              />
            ))
          )}

          {pendingUserText ? (
            <MessageBubble
              msg={{
                id: 'pending-user',
                desk_id: deskId,
                user_id: '',
                role: 'user',
                content: pendingUserText,
                citations: [],
                provider_used: '',
                archived: false,
                created_at: '',
              }}
              onSelectCitation={setSelectedCitation}
            />
          ) : null}

          {isStreaming ? (
            <MessageBubble
              msg={{
                id: 'streaming-assistant',
                desk_id: deskId,
                user_id: '',
                role: 'assistant',
                content: streamingText || 'Thinking...',
                citations: streamingCitations,
                provider_used: 'streaming',
                archived: false,
                created_at: '',
              }}
              onSelectCitation={setSelectedCitation}
            />
          ) : null}
        </ScrollView>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.modesScroll}
        contentContainerStyle={styles.modesRow}
      >
        {STUDY_MODES.map((m) => (
          <Chip
            key={m.id}
            compact
            icon={m.icon}
            selected={studyMode === m.id}
            onPress={() => setStudyMode(m.id)}
          >
            {m.label}
          </Chip>
        ))}
      </ScrollView>

      <View style={styles.suggestionsRow}>
        {activeModeCfg.suggestions.map((s) => (
          <Chip key={s} compact onPress={() => handleSend(s)} disabled={isStreaming}>
            {s}
          </Chip>
        ))}
      </View>

      {streamError ? (
        <View style={styles.errRow}>
          <HelperText type="error" visible style={{ flex: 1 }}>
            {streamError}
          </HelperText>
          <IconButton icon="close" size={16} onPress={clearStreamError} style={{ margin: 0 }} />
        </View>
      ) : null}
      {voiceNote ? (
        <HelperText type="info" visible>
          {voiceNote}
        </HelperText>
      ) : null}

      <View style={[styles.composer, { borderTopColor: theme.colors.outlineVariant }]}>
        <IconButton
          icon={recording ? 'stop-circle-outline' : 'microphone-outline'}
          iconColor={recording ? theme.colors.error : theme.colors.secondary}
          onPress={handleMicPress}
        />
        <TextInput
          mode="outlined"
          placeholder={activeModeCfg.placeholder}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => handleSend()}
          style={styles.input}
          outlineStyle={{ borderRadius: 20 }}
          dense
        />
        <Button
          mode="contained"
          onPress={() => handleSend()}
          loading={isStreaming}
          disabled={isStreaming || !input.trim()}
          buttonColor={palette.accentIndigo}
          textColor={palette.onPrimary}
          style={styles.askBtn}
          contentStyle={styles.askBtnInner}
        >
          Ask
        </Button>
      </View>

      <CitationReaderDialog
        citation={selectedCitation}
        onDismiss={() => setSelectedCitation(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, padding: 12 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  heading: { fontWeight: '700' },
  errRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  list: { flex: 1 },
  listContent: { gap: 10, paddingBottom: 12 },
  bubble: { maxWidth: '92%', borderRadius: 18, borderWidth: 1 },
  userBubble: { alignSelf: 'flex-end' },
  assistantBubble: { alignSelf: 'flex-start' },
  bubbleContent: { gap: 6 },
  bubbleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roleLabel: { opacity: 0.7 },
  archiveBtn: { margin: 0, height: 24, width: 24 },
  mdWrap: { gap: 4 },
  mdHeading: { fontWeight: '700', marginTop: 4 },
  citationsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  modesScroll: { maxHeight: 40, flexGrow: 0, marginTop: 4 },
  chapterScopeScroll: { maxHeight: 40, flexGrow: 0, marginBottom: 8 },
  modesRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  suggestionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  input: { flex: 1 },
  askBtn: { borderRadius: 999, justifyContent: 'center' },
  askBtnInner: { height: 40 },
  dialogContent: { gap: 8 },
  chapterMeta: { opacity: 0.7 },
});
