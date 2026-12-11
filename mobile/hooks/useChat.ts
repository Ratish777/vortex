import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  archiveMessage,
  fetchArchivedMessages,
  fetchMessages,
  type ChatMessage,
  type ChatMode,
  type Citation,
} from '../lib/api';
import { cache } from '../lib/cache';
import { enqueueOutbox } from '../lib/outbox';
import { streamDeskChat } from '../lib/stream';
import { useAppStore } from '../stores/useAppStore';

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = String((err as Error)?.message || '').toLowerCase();
  return (
    err instanceof TypeError ||
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed')
  );
}

export function useMessages(deskId: string) {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['messages', userId, deskId],
    queryFn: async () => {
      const key = `${userId}:messages:${deskId}`;
      try {
        const list = await fetchMessages(deskId, false);
        await cache.set(key, list);
        return list;
      } catch (err) {
        const cached = await cache.get<ChatMessage[]>(key);
        if (cached) return cached;
        throw err;
      }
    },
    enabled: Boolean(deskId) && userId !== 'anon',
  });
}

export function useArchivedChats() {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['archived-messages', userId],
    queryFn: fetchArchivedMessages,
    enabled: userId !== 'anon',
  });
}

export function useArchiveMessage(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: archiveMessage,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['archived-messages', userId] });
    },
  });
}

export function useSendChat(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingUserText, setPendingUserText] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);
  const [streamError, setStreamError] = useState('');

  async function send(
    message: string,
    chapterId?: string,
    topicId?: string,
    mode: ChatMode = 'normal',
  ): Promise<boolean> {
    const clean = message.trim();
    if (!clean || isStreaming) return false;

    setStreamError('');
    setPendingUserText(clean);
    setStreamingText('');
    setStreamingCitations([]);
    setIsStreaming(true);

    try {
      await streamDeskChat(
        deskId,
        { message: clean, chapter_id: chapterId, topic_id: topicId, mode },
        {
          onToken: (piece) => setStreamingText((prev) => prev + piece),
          onCitations: (cits) => setStreamingCitations(cits),
          onDone: () => {},
        },
      );
      await qc.invalidateQueries({ queryKey: ['messages', userId, deskId] });
      return true;
    } catch (err) {
      if (userId !== 'anon' && isNetworkFailure(err)) {
        await enqueueOutbox(userId, {
          id: `chat-${Date.now()}`,
          kind: 'chat',
          deskId,
          message: clean,
        });
        setStreamError('Offline — saved to outbox and will send automatically once reconnected.');
      } else {
        setStreamError((err as Error).message || 'Could not generate a reply. Please try again.');
      }
      await qc.invalidateQueries({ queryKey: ['messages', userId, deskId] });
      return false;
    } finally {
      setIsStreaming(false);
      setPendingUserText('');
      setStreamingText('');
      setStreamingCitations([]);
    }
  }

  return {
    send,
    isStreaming,
    pendingUserText,
    streamingText,
    streamingCitations,
    streamError,
    clearStreamError: () => setStreamError(''),
  };
}
