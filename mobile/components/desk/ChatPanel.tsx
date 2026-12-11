import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useArchiveMessage, useMessages, useSendChat } from '../../hooks/useChat';
import { useUploadSourceFile } from '../../hooks/useSources';
import { useOutline } from '../../hooks/useStudio';
import {
  transcribeAudioBlob,
  type ChatMessage,
  type ChatMode,
  type Citation,
} from '../../lib/api';
import { pickStudyDocument } from '../../lib/filePicker';
import { useAppStore } from '../../stores/useAppStore';
import { useTokens } from '../../theme/useTokens';
import {
  AppButton,
  AppCard,
  AppChip,
  AppText,
  ErrorState,
  Skeleton,
  useToast,
} from '../ui';
import { CHAT_MODE_LIST, ChatComposer } from './ChatComposer';
import { ChatMessageItem } from './ChatMessageItem';
import { CitationReaderDialog } from './CitationReaderDialog';

export function ChatPanel({ deskId }: { deskId: string }) {
  const { tokens, space, chatWidth, reduceMotion } = useTokens();
  const { showToast } = useToast();
  const defaultChatMode = useAppStore((s) => s.defaultChatMode);
  const { data: messages, isLoading, isError, error, refetch } = useMessages(deskId);
  const { data: outline } = useOutline(deskId);
  const archiveMut = useArchiveMessage(deskId);
  const uploadMut = useUploadSourceFile(deskId);

  const {
    send,
    stop,
    isStreaming,
    pendingUserText,
    streamingText,
    streamingCitations,
    streamError,
    clearStreamError,
  } = useSendChat(deskId);

  const listRef = useRef<ComponentRef<typeof FlatList<ChatMessage>>>(null);
  const nearBottomRef = useRef(true);
  const [showScrollLatest, setShowScrollLatest] = useState(false);

  const [input, setInput] = useState('');
  const [studyMode, setStudyMode] = useState<ChatMode>(defaultChatMode);

  useEffect(() => {
    setStudyMode(defaultChatMode);
  }, [defaultChatMode]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [voiceNote, setVoiceNote] = useState('');
  const [recording, setRecording] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const activeModeCfg = CHAT_MODE_LIST.find((m) => m.id === studyMode) ?? CHAT_MODE_LIST[0];
  const chapters = outline?.tree ?? [];
  const activeChapter = chapters.find((ch) => ch.id === selectedChapterId);
  const maxColWidth = chatWidth === 'wide' ? 960 : 760;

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

  async function handleAttachPress() {
    try {
      const picked = await pickStudyDocument();
      if (!picked) return;
      await uploadMut.mutateAsync(picked);
      showToast(`Uploaded ${picked.name}`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  }

  async function handleSend(text?: string) {
    const q = (text ?? input).trim();
    if (!q || isStreaming) return;
    if (!text) setInput('');
    setVoiceNote('');
    nearBottomRef.current = true;
    const ok = await send(q, selectedChapterId || undefined, undefined, studyMode);
    if (!ok && !text) {
      setInput(q);
    }
  }

  function handleRegenerate(msgIndex: number) {
    if (!messages) return;
    for (let i = msgIndex - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        handleSend(messages[i].content);
        return;
      }
    }
  }

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    const isNear = distanceFromBottom < 80;
    nearBottomRef.current = isNear;
    setShowScrollLatest(!isNear && (messages?.length ?? 0) > 2);
  }

  const listData = useMemo(() => {
    const out: ChatMessage[] = [...(messages ?? [])];
    if (pendingUserText) {
      out.push({
        id: 'pending-user',
        desk_id: deskId,
        user_id: '',
        role: 'user',
        content: pendingUserText,
        citations: [],
        provider_used: '',
        archived: false,
        created_at: '',
      });
    }
    if (isStreaming) {
      out.push({
        id: 'streaming-assistant',
        desk_id: deskId,
        user_id: '',
        role: 'assistant',
        content: streamingText,
        citations: streamingCitations,
        provider_used: '',
        archived: false,
        created_at: '',
      });
    }
    return out;
  }, [deskId, isStreaming, messages, pendingUserText, streamingCitations, streamingText]);

  const scrollToLatest = useCallback(() => {
    nearBottomRef.current = true;
    setShowScrollLatest(false);
    listRef.current?.scrollToEnd({ animated: !reduceMotion });
  }, [reduceMotion]);

  const hasConversation = listData.length > 0;

  return (
    <View style={[styles.panel, { padding: space.md }]}>
      <View
        style={[
          styles.header,
          { maxWidth: maxColWidth, paddingBottom: space.sm, borderBottomColor: tokens.border },
        ]}
      >
        <AppText variant="title">Chat</AppText>
        <AppText
          variant="caption"
          color={activeChapter ? tokens.primary : tokens.textMuted}
          numberOfLines={1}
        >
          {activeChapter ? `Scoped: ${activeChapter.title}` : 'Source-grounded answers'}
        </AppText>
      </View>

      <View style={styles.bodyWrap}>
        {isLoading ? (
          <View style={[styles.centeredCol, { maxWidth: maxColWidth, paddingTop: space.lg }]}>
            <Skeleton rows={4} label="Loading chat..." />
          </View>
        ) : isError ? (
          <View style={[styles.centeredCol, { maxWidth: maxColWidth, paddingTop: space.lg }]}>
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          </View>
        ) : !hasConversation ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={{ paddingVertical: space.lg, gap: space.lg }}
          >
            <View style={[styles.centeredCol, { maxWidth: maxColWidth, gap: space.lg }]}>
              <View style={{ gap: space.lg, paddingVertical: space.lg }}>
                <View style={{ gap: space.xs }}>
                  <AppText variant="display">Ask your sources</AppText>
                  <AppText variant="body" muted>
                    Every reply is strictly grounded in your uploaded textbooks, notes, and links with inline page citations.
                  </AppText>
                </View>

                <AppCard variant="surface2">
                  <View style={{ gap: space.sm }}>
                    <AppText variant="small" weight="600">
                      Try asking
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                      {activeModeCfg.suggestions.map((s) => (
                        <AppChip key={s} label={s} onPress={() => handleSend(s)} />
                      ))}
                    </View>
                  </View>
                </AppCard>
              </View>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            data={listData}
            keyExtractor={(item) => item.id}
            style={styles.scroll}
            contentContainerStyle={{ paddingVertical: space.lg, gap: space.lg }}
            onScroll={handleScroll}
            scrollEventThrottle={100}
            initialNumToRender={16}
            maxToRenderPerBatch={12}
            windowSize={9}
            removeClippedSubviews={Platform.OS !== 'web'}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (nearBottomRef.current) {
                listRef.current?.scrollToEnd({ animated: !reduceMotion });
              }
            }}
            renderItem={({ item, index }) => (
              <View style={[styles.centeredCol, { maxWidth: maxColWidth }]}>
                <ChatMessageItem
                  msg={item}
                  isStreaming={item.id === 'streaming-assistant'}
                  onSelectCitation={setSelectedCitation}
                  onRegenerate={
                    item.role === 'assistant' && item.id !== 'streaming-assistant'
                      ? () => handleRegenerate(index)
                      : undefined
                  }
                  onArchive={
                    item.id !== 'pending-user' && item.id !== 'streaming-assistant'
                      ? (id) => archiveMut.mutate(id)
                      : undefined
                  }
                />
              </View>
            )}
          />
        )}

        {showScrollLatest ? (
          <View style={styles.scrollLatestHost}>
            <AppButton
              variant="tonal"
              compact
              icon="arrow-down"
              label="Scroll to latest"
              onPress={scrollToLatest}
            />
          </View>
        ) : null}
      </View>

      {/* Bottom Composer Column */}
      <View style={[styles.composerCol, { maxWidth: maxColWidth, gap: space.xs }]}>
        {chapters.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.xs, paddingBottom: 2 }}
          >
            <AppChip
              label="All Chapters"
              icon={!selectedChapterId ? 'check' : 'bookshelf'}
              selected={!selectedChapterId}
              onPress={() => setSelectedChapterId('')}
            />
            {chapters.map((ch) => (
              <AppChip
                key={ch.id}
                label={ch.title}
                icon={selectedChapterId === ch.id ? 'check' : 'book-outline'}
                selected={selectedChapterId === ch.id}
                onPress={() => setSelectedChapterId(selectedChapterId === ch.id ? '' : ch.id)}
              />
            ))}
          </ScrollView>
        ) : null}

        {streamError ? (
          <View style={styles.feedbackRow}>
            <AppText variant="caption" color={tokens.danger} style={{ flex: 1 }}>
              {streamError}
            </AppText>
            <AppButton variant="icon" icon="close" iconSize={16} accessibilityLabel="Dismiss error" onPress={clearStreamError} />
          </View>
        ) : null}

        {voiceNote ? (
          <AppText variant="caption" color={tokens.primary}>
            {voiceNote}
          </AppText>
        ) : null}

        <ChatComposer
          value={input}
          onChangeText={setInput}
          mode={studyMode}
          onChangeMode={setStudyMode}
          isStreaming={isStreaming}
          recording={recording}
          onSend={() => handleSend()}
          onStop={stop}
          onMicPress={handleMicPress}
          onAttachPress={handleAttachPress}
          attaching={uploadMut.isPending}
        />
      </View>

      <CitationReaderDialog
        citation={selectedCitation}
        onDismiss={() => setSelectedCitation(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
  },
  header: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  bodyWrap: {
    flex: 1,
    position: 'relative',
  },
  scroll: {
    flex: 1,
  },
  centeredCol: {
    width: '100%',
    alignSelf: 'center',
  },
  scrollLatestHost: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
  },
  composerCol: {
    width: '100%',
    alignSelf: 'center',
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
