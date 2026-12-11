import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addSourceLink,
  deleteSource,
  fetchSources,
  updateSource,
  uploadSourceFile,
  type Source,
} from '../lib/api';
import { cache } from '../lib/cache';
import type { PickedDocument } from '../lib/filePicker';
import { enqueueOutbox } from '../lib/outbox';
import { useAppStore } from '../stores/useAppStore';

function isNetworkFailure(err: unknown): boolean {
  const msg = String((err as Error)?.message || '').toLowerCase();
  return err instanceof TypeError || msg.includes('network') || msg.includes('failed to fetch');
}

export function useSources(deskId: string) {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['sources', userId, deskId],
    queryFn: async () => {
      const key = `${userId}:sources:${deskId}`;
      try {
        const list = await fetchSources(deskId);
        await cache.set(key, list);
        return list;
      } catch (err) {
        const cached = await cache.get<Source[]>(key);
        if (cached) return cached;
        throw err;
      }
    },
    enabled: Boolean(deskId) && userId !== 'anon',
  });
}

export function useUploadSourceFile(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: (file: PickedDocument) => uploadSourceFile(deskId, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}

export function useAddSourceLink(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: async ({ url, name }: { url: string; name?: string }) => {
      try {
        return await addSourceLink(deskId, url, name);
      } catch (err) {
        if (userId !== 'anon' && isNetworkFailure(err)) {
          await enqueueOutbox(userId, {
            id: `link-${Date.now()}`,
            kind: 'add_link',
            deskId,
            url,
            name,
          });
          throw new Error('Offline — link queued in outbox and will sync automatically.');
        }
        throw err;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}

export function useUpdateSource(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: ({ sourceId, payload }: { sourceId: string; payload: { name?: string; included?: boolean } }) =>
      updateSource(sourceId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk', userId, deskId] });
    },
  });
}

export function useDeleteSource(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: deleteSource,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
    },
  });
}
