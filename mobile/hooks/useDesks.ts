import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createDesk, deleteDesk, fetchDesks, getDesk, updateDesk, type Desk } from '../lib/api';
import { cache } from '../lib/cache';
import { useAppStore } from '../stores/useAppStore';

export function useDesks(q = '', archived = false, category = '') {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['desks', userId, q, archived, category],
    queryFn: async () => {
      const key = `${userId}:desks:${archived}`;
      try {
        const list = await fetchDesks(q, archived, category);
        if (!q.trim() && !category.trim()) {
          await cache.set(key, list);
        }
        return list;
      } catch (err) {
        const cached = await cache.get<Desk[]>(key);
        if (cached) {
          const ql = q.trim().toLowerCase();
          const cl = category.trim().toLowerCase();
          return cached.filter((d) => {
            const matchQ = !ql || d.title.toLowerCase().includes(ql);
            const matchC = !cl || (d.category || '').toLowerCase() === cl;
            return matchQ && matchC;
          });
        }
        throw err;
      }
    },
    enabled: userId !== 'anon',
  });
}

export function useDesk(deskId: string) {
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useQuery({
    queryKey: ['desk', userId, deskId],
    queryFn: () => getDesk(deskId),
    enabled: Boolean(deskId) && userId !== 'anon',
  });
}

export function useCreateDesk() {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: createDesk,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['desks', userId] });
    },
  });
}

export function useUpdateDesk() {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      title?: string;
      description?: string;
      emoji?: string;
      category?: string;
      archived?: boolean;
    }) => updateDesk(id, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['desks', userId] });
      qc.invalidateQueries({ queryKey: ['desk', userId, vars.id] });
    },
  });
}

export function useDeleteDesk() {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: deleteDesk,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['desks', userId] });
    },
  });
}
