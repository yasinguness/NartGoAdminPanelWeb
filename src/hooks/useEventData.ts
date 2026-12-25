import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useCallback } from 'react';
import { adminOperationsService } from '../services/admin/adminOperationsService';
import { eventService } from '../services/event/eventService';
import { ticketService } from '../services/ticket/ticketService';
import { EventResponseDTO } from '../types/events/eventModel';
import { TicketTypeResponse } from '../types/tickets/ticketTypes';

/**
 * Etkinlik verisinin tek kaynağı. Liste, kenar çubuğu ve etkinlik sayfası aynı
 * önbelleği okur; bir yerde yapılan değişiklik `useEventCache` ile hepsine yansır.
 */
export const eventKeys = {
  list: ['my-events'] as const,
  detail: (id: string) => ['event', id] as const,
  ticketTypes: (id: string) => ['event', id, 'ticket-types'] as const,
  orders: (id: string) => ['event', id, 'orders'] as const,
  checkInStats: (id: string) => ['event', id, 'checkin-stats'] as const,
  checkInLogs: (id: string) => ['event', id, 'checkin-logs'] as const,
  audit: (id: string) => ['event', id, 'audit'] as const,
};

/** Sunucunun yönetici listesi için üst sınırı (EventService.getAllEventsForAdmin). */
export const EVENT_LIST_LIMIT = 1000;

export function useOwnedEvents(enabled: boolean) {
  const account = useAuthStore(s => s.user?.id);
  return useQuery({
    queryKey: ['owned-events', account],
    queryFn: async () => (await eventService.getOwnedEvents()).data ?? [],
    enabled: enabled && !!account,
    staleTime: 30_000,
  });
}

export function useMyEvents(enabled = true) {
  return useQuery<EventResponseDTO[]>({
    queryKey: eventKeys.list,
    queryFn: async () => {
      const res = await adminOperationsService.getMyEvents();
      const list = (res as { data?: unknown }).data;
      return Array.isArray(list) ? (list as EventResponseDTO[]) : [];
    },
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
  });
}

export function useEventDetail(id: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery<EventResponseDTO>({
    queryKey: eventKeys.detail(id ?? ''),
    queryFn: async () => {
      const res = await eventService.getEventById(id!);
      if (!res.data) throw new Error('Etkinlik bulunamadı');
      return res.data;
    },
    enabled: !!id,
    staleTime: 30 * 1000,
    // Olmayan ya da yetkisiz kayıt için yeniden denemek yalnız ekranı bekletir.
    retry: (count, error) => {
      const status = (error as { response?: { status?: number } }).response?.status;
      return status !== 403 && status !== 404 && count < 1;
    },
    // Listeden gelindiyse başlık hemen dolar, ayrıntı arkadan yüklenir.
    placeholderData: () =>
      queryClient.getQueryData<EventResponseDTO[]>(eventKeys.list)?.find(e => e.id === id),
  });
}

export function useEventTicketTypes(id: string, enabled = true) {
  return useQuery<TicketTypeResponse[]>({
    queryKey: eventKeys.ticketTypes(id),
    enabled,
    queryFn: async () => (await ticketService.getEventTicketTypes(id)).data ?? [],
    staleTime: 30 * 1000,
  });
}

/** Sipariş kaydının panelde kullanılan alanları (ticket-service OrderResponse). */
export interface EventOrder {
  id: string;
  orderReference?: string;
  userId?: string;
  customerName?: string;
  userEmail?: string;
  totalAmount?: number;
  currency?: string;
  status: string;
  paymentMethod?: string;
  paidAt?: string;
  cancelledAt?: string;
  createdAt?: string;
  items?: { ticketTypeId?: string; ticketTypeName?: string; quantity?: number; unitPrice?: number }[];
  tickets?: { ticketTypeId?: string; ticketTypeName?: string; seatRow?: string; seatNumber?: number }[];
}

export function useEventOrders(id: string) {
  return useQuery<EventOrder[]>({
    queryKey: eventKeys.orders(id),
    queryFn: async () => ((await ticketService.getEventOrders(id)).data ?? []) as unknown as EventOrder[],
    staleTime: 30 * 1000,
  });
}

export function useCheckInStats(id: string) {
  return useQuery({
    queryKey: eventKeys.checkInStats(id),
    queryFn: async () => (await ticketService.getCheckInStats(id)).data,
    staleTime: 15 * 1000,
  });
}

function patchEvent(queryClient: QueryClient, id: string, change: Partial<EventResponseDTO>) {
  queryClient.setQueryData<EventResponseDTO>(eventKeys.detail(id), prev => (prev ? { ...prev, ...change } : prev));
  queryClient.setQueryData<EventResponseDTO[]>(eventKeys.list, prev =>
    prev?.map(e => (e.id === id ? { ...e, ...change } : e)));
}

/** Kayıttan sonra liste ve sayfayı birlikte günceller. */
export function useEventCache(id: string) {
  const queryClient = useQueryClient();

  /** Değişikliği hemen gösterir, ardından sunucudaki halini okur. */
  const apply = useCallback((change: Partial<EventResponseDTO>) => {
    patchEvent(queryClient, id, change);
    void queryClient.invalidateQueries({ queryKey: eventKeys.detail(id) });
    void queryClient.invalidateQueries({ queryKey: eventKeys.list });
  }, [queryClient, id]);

  const remove = useCallback(() => {
    queryClient.setQueryData<EventResponseDTO[]>(eventKeys.list, prev => prev?.filter(e => e.id !== id));
    void queryClient.invalidateQueries({ queryKey: eventKeys.list });
  }, [queryClient, id]);

  return { apply, remove };
}

/** Etkinlik listesindeki satış sütunları (ticket-service EventSalesSummaryResponse). */
export interface EventSales {
  eventId: string;
  sold: number;
  capacity: number;
  revenue: number;
  currency?: string | null;
  awaitingTransfers: number;
}

/** Yalnız ekrandaki etkinlikler için sorulur. */
export function useEventSales(ids: string[]) {
  return useQuery({
    queryKey: ['event-sales', ids],
    queryFn: async () => new Map((await ticketService.getEventSales(ids)).map(s => [s.eventId, s])),
    enabled: ids.length > 0,
    staleTime: 60_000,
    retry: 1,
  });
}
