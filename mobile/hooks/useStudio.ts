import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteStudioItem,
  fetchOutline,
  fetchStudioItems,
  generateStudioTool,
  regenerateStudioItem,
  saveStudioProgress,
  updateOutline,
  type FlashCardItem,
  type OutlineChapter,
  type OutlineResponse,
  type StudioItem,
} from '../lib/api';
import { cache } from '../lib/cache';
import { useAppStore } from '../stores/useAppStore';

export function useOutline(deskId: string) {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['outline', userId, deskId],
    queryFn: async () => {
      const key = `${userId}:outline:${deskId}`;
      try {
        const data = await fetchOutline(deskId);
        await cache.set(key, data);
        return data;
      } catch (err) {
        const cached = await cache.get<OutlineResponse>(key);
        if (cached) return cached;
        throw err;
      }
    },
    enabled: Boolean(deskId) && userId !== 'anon',
  });
}

export function useUpdateOutline(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: (tree: OutlineChapter[]) => updateOutline(deskId, tree),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['outline', userId, deskId] });
    },
  });
}

export function useStudioItems(deskId: string) {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['studio', userId, deskId],
    queryFn: async () => {
      const key = `${userId}:studio:${deskId}`;
      try {
        const items = await fetchStudioItems(deskId);
        await cache.set(key, items);
        return items;
      } catch (err) {
        const cached = await cache.get<StudioItem[]>(key);
        if (cached) return cached;
        throw err;
      }
    },
    enabled: Boolean(deskId) && userId !== 'anon',
    refetchInterval: (query) => {
      const items = query.state.data;
      return Array.isArray(items) && items.some((it) => it.status === 'generating') ? 1500 : false;
    },
  });
}

export function useGenerateStudio(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: ({
      tool,
      chapter_id,
      topic_id,
      label,
      count,
    }: {
      tool: string;
      chapter_id?: string;
      topic_id?: string;
      label?: string;
      count?: number;
    }) => generateStudioTool(deskId, tool, { chapter_id, topic_id, label, count }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['studio', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}

export function useRegenerateStudio(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: regenerateStudioItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['studio', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}

export function useDeleteStudio(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: deleteStudioItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['studio', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}

export function useSaveStudioProgress(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: ({
      itemId,
      cards,
      quiz_attempt,
    }: {
      itemId: string;
      cards?: FlashCardItem[];
      quiz_attempt?: { score: number; total: number; weak_topics: string[] };
    }) => saveStudioProgress(itemId, { cards, quiz_attempt }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['studio', userId, deskId] });
    },
  });
}
