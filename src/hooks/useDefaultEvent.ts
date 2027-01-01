import { useMemo } from 'react';
import { useRole } from './useRole';
import { useMyEvents } from './useEventData';
import { parseDate } from '../utils/dateUtils';
import { eventEndMs } from '../utils/eventStatus';
import { EventResponseDTO } from '../types/events/eventModel';

export interface UseDefaultEventResult {
  events: EventResponseDTO[];
  defaultEventId: string | null;
  mustSelect: boolean;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Organizatör veya adminin etkinliklerini çeker ve varsayılan seçilecek etkinliği döndürür.
 *
 * Veri `useMyEvents` önbelleğinden gelir; etkinlik listesiyle aynı kayıttır.
 *
 * Mantık:
 * - Sadece 1 aktif etkinlik varsa → onu default seç (mustSelect = false)
 * - Birden fazla aktif etkinlik varsa → null döndür (kullanıcı seçmeli)
 * - Hiç etkinlik yoksa → null
 */
export function useDefaultEvent(options?: { enabled?: boolean }): UseDefaultEventResult {
  const { isOrganizer, can } = useRole();
  // Rol yetiyor olsa bile çağıran bağlam kapatabilir: NartBusiness
  // workspace'inde etkinlik verisi hiç kullanılmıyor, boşuna admin
  // etkinlik endpoint'ine gidilmesin.
  const enabled = (isOrganizer || can('events.view')) && options?.enabled !== false;

  const { data, isLoading, error, refetch } = useMyEvents(enabled);

  // Tarihe göre sırala (yakın olan önde)
  const events = useMemo(
    () => [...(data ?? [])].sort((a, b) =>
      (parseDate(a.eventTime)?.getTime() ?? 0) - (parseDate(b.eventTime)?.getTime() ?? 0)),
    [data],
  );
  const activeEvents = events.filter(e => {
    if (e.status === 'CANCELLED' || e.status === 'COMPLETED') return false;
    const end = eventEndMs(e);
    return end === null || end >= Date.now();
  });

  const defaultEventId = activeEvents.length === 1 ? activeEvents[0].id : null;
  const mustSelect = activeEvents.length > 1;

  return {
    events,
    defaultEventId,
    mustSelect,
    loading: isLoading,
    error: error ? (error as Error).message : null,
    refetch,
  };
}
