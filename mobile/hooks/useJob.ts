import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { fetchDeskJobs, retryJob } from '../lib/api';
import { useAppStore } from '../stores/useAppStore';

/**
 * Poll Desk-level jobs every 2 seconds while active jobs exist and app is foregrounded.
 */
export function useJob(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  const [isActiveApp, setIsActiveApp] = useState(AppState.currentState === 'active');
  const prevActiveCountRef = useRef(0);
  const prevCompletedCountRef = useRef(-1);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setIsActiveApp(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const query = useQuery({
    queryKey: ['desk-jobs', userId, deskId],
    queryFn: () => fetchDeskJobs(deskId, false),
    enabled: Boolean(deskId) && userId !== 'anon',
    refetchInterval: (q) => {
      if (!isActiveApp) return false;
      const jobs = q.state.data ?? [];
      const hasActive = jobs.some((j) => j.status === 'queued' || j.status === 'running');
      return hasActive ? 2000 : false;
    },
  });

  useEffect(() => {
    const jobs = query.data ?? [];
    const activeCount = jobs.filter((j) => j.status === 'queued' || j.status === 'running').length;
    const completedCount = jobs.filter((j) => j.status === 'completed').length;
    const finishedTransition =
      (prevActiveCountRef.current > 0 && activeCount < prevActiveCountRef.current) ||
      (prevCompletedCountRef.current >= 0 && completedCount > prevCompletedCountRef.current);

    if (finishedTransition) {
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['desk', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['outline', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['studio', userId, deskId] });
    }
    prevActiveCountRef.current = activeCount;
    prevCompletedCountRef.current = completedCount;
  }, [deskId, qc, query.data, userId]);

  return query;
}

export function useRetryJob(deskId: string) {
  const qc = useQueryClient();
  const userId = useAppStore((s) => s.user?.uid ?? 'anon');
  return useMutation({
    mutationFn: retryJob,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['desk-jobs', userId, deskId] });
      qc.invalidateQueries({ queryKey: ['sources', userId, deskId] });
    },
  });
}
