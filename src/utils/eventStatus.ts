import type { ChipProps } from '@mui/material';
import { EventResponseDTO, EventStatus } from '../types/events/eventModel';
import { parseDate } from './dateUtils';

/**
 * Etkinlik durumunun paneldeki tek karşılığı. Liste, etkinlik sayfası ve kenar
 * çubuğu aynı kuralı kullanır; ekranlar durum adını kendisi yazmaz.
 */
export type EventPhase = 'upcoming' | 'ongoing' | 'ended' | 'completed' | 'passive' | 'cancelled';

type EventTimes = Pick<EventResponseDTO, 'status' | 'eventTime' | 'endTime'>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Bitiş saati girilmemiş etkinlik, başlangıcından bir gün sonra bitmiş sayılır. */
export function eventEndMs(event: EventTimes): number | null {
  const end = parseDate(event.endTime);
  if (end) return end.getTime();
  const start = parseDate(event.eventTime);
  return start ? start.getTime() + DAY_MS : null;
}

export function eventPhase(event: EventTimes, now = Date.now()): EventPhase {
  if (event.status === EventStatus.CANCELLED) return 'cancelled';
  if (event.status === EventStatus.PASSIVE) return 'passive';
  if (event.status === EventStatus.COMPLETED) return 'completed';
  const end = eventEndMs(event);
  if (end !== null && end < now) return 'ended';
  const start = parseDate(event.eventTime);
  return start && start.getTime() <= now ? 'ongoing' : 'upcoming';
}

export const EVENT_PHASE: Record<EventPhase, { label: string; color: ChipProps['color'] }> = {
  upcoming: { label: 'Yayında', color: 'success' },
  ongoing: { label: 'Devam Ediyor', color: 'info' },
  ended: { label: 'Sona Erdi', color: 'default' },
  completed: { label: 'Tamamlandı', color: 'default' },
  passive: { label: 'Yayında Değil', color: 'warning' },
  cancelled: { label: 'İptal Edildi', color: 'error' },
};

/** Biletin nereden alındığı. `unknown`: ücretli ama satış yeri bilgisi girilmemiş eski kayıt. */
export type EventSaleKind = 'free' | 'nartgo' | 'external' | 'unknown';

export function eventSaleKind(event: Pick<EventResponseDTO, 'isPaid' | 'ticketsSoldOnNartgo'>): EventSaleKind {
  if (!event.isPaid) return 'free';
  if (event.ticketsSoldOnNartgo === true) return 'nartgo';
  return event.ticketsSoldOnNartgo === false ? 'external' : 'unknown';
}

export const EVENT_SALE_LABEL: Record<EventSaleKind, string> = {
  free: 'Ücretsiz',
  nartgo: "NartGo'da Satılıyor",
  external: 'Satış Dışarıda',
  unknown: 'Ücretli',
};

/** "Kadıköy, İstanbul". Adresi olmayan etkinlikte boş döner; şehir uydurulmaz. */
export function eventPlace(event: Pick<EventResponseDTO, 'address'>): string {
  const { district, city } = event.address ?? {};
  return [district, city].filter((part, i, all) => part && all.indexOf(part) === i).join(', ');
}
