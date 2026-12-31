import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { broadcastService, type AudienceQuery, type BroadcastStatus } from '../services/notification/broadcastService';

export const broadcastKeys = {
  all: ['broadcasts'] as const,
  list: (page: number, status: BroadcastStatus[]) => ['broadcasts', 'list', page, status] as const,
  one: (id: string) => ['broadcasts', 'one', id] as const,
};

/** Bütün üyelerin kaçına ulaşılabildiği. */
export function useMemberCoverage() {
  return useQuery({ queryKey: ['broadcast-coverage'], queryFn: () => broadcastService.coverage(), staleTime: 5 * 60_000, retry: 1 });
}

/** Süren gönderim varken sık, yoksa ara sıra yenilenir (planlanan bildirim saati gelince kendiliğinden başlar). */
export function useBroadcastList(page: number, size: number, status: BroadcastStatus[]) {
  return useQuery({
    queryKey: broadcastKeys.list(page, status),
    queryFn: () => broadcastService.list({ page, size, status }),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.items.some((b) => b.status === 'SENDING') ? 3_000 : 30_000),
  });
}

export function useBroadcast(id: string | undefined) {
  return useQuery({
    queryKey: broadcastKeys.one(id ?? ''),
    queryFn: () => broadcastService.get(id!),
    enabled: !!id,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === 'SENDING' ? 1_500 : s === 'SCHEDULED' ? 10_000 : false;
    },
  });
}

export function useBroadcastAudience(query: AudienceQuery, enabled: boolean) {
  const key = JSON.stringify(query);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), 300);
    return () => clearTimeout(timer);
  }, [key]);
  const result = useQuery({
    queryKey: ['broadcast-audience', settled],
    queryFn: () => broadcastService.audience(JSON.parse(settled) as AudienceQuery),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: 1,
  });
  /** Gösterilen sayı şu anki seçime mi ait; onay penceresi ancak o zaman açılır. */
  const current = enabled && settled === key && !result.isPlaceholderData && result.isSuccess;
  return { ...result, current };
}
