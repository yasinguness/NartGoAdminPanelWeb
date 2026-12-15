import type { ChipProps } from '@mui/material';
import type { EventOrder } from '../../hooks/useEventData';
import { parseDate } from '../../utils/dateUtils';

/** Sipariş durumunun etiketi, rengi ve özetlerde sayıldığı küme. */
export type OrderGroup = 'paid' | 'pending' | 'refunded' | 'cancelled';

export const ORDER_STATUS: Record<string, { label: string; color: ChipProps['color']; group: OrderGroup }> = {
  PAID: { label: 'Ödendi', color: 'success', group: 'paid' },
  COMPLETED: { label: 'Tamamlandı', color: 'success', group: 'paid' },
  PENDING: { label: 'Beklemede', color: 'warning', group: 'pending' },
  CHECKOUT_CREATED: { label: 'Ödeme Ekranında', color: 'warning', group: 'pending' },
  AWAITING_TRANSFER: { label: 'Havale Bekleniyor', color: 'warning', group: 'pending' },
  REFUNDED: { label: 'İade Edildi', color: 'error', group: 'refunded' },
  CANCELLED: { label: 'İptal Edildi', color: 'default', group: 'cancelled' },
  PAYMENT_FAILED: { label: 'Ödeme Başarısız', color: 'error', group: 'cancelled' },
  EXPIRED: { label: 'Süresi Doldu', color: 'default', group: 'cancelled' },
};

export const orderStatus = (status: string) =>
  ORDER_STATUS[status] ?? { label: status, color: 'default' as const, group: 'cancelled' as const };

export const orderTicketCount = (order: EventOrder) =>
  (order.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

export interface OrderSummary {
  total: number;
  byGroup: Record<OrderGroup, number>;
  awaitingTransfer: number;
  /** Ödenmiş siparişlerdeki bilet. İade edilen sayılmaz. */
  ticketsSold: number;
  /** Ödenmiş siparişlerin tutarı. İade edilen sayılmaz. */
  revenue: number;
  refunded: number;
  currency: string;
  /** Ödeme gününe göre, eskiden yeniye. */
  byDay: { day: string; revenue: number; orders: number }[];
}

const localDay = (iso?: string) => {
  const date = parseDate(iso);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export function summarizeOrders(orders: EventOrder[]): OrderSummary {
  const summary: OrderSummary = {
    total: orders.length,
    byGroup: { paid: 0, pending: 0, refunded: 0, cancelled: 0 },
    awaitingTransfer: 0, ticketsSold: 0, revenue: 0, refunded: 0,
    currency: orders.find(o => o.currency)?.currency ?? 'TRY',
    byDay: [],
  };
  const days = new Map<string, { revenue: number; orders: number }>();
  for (const order of orders) {
    const { group } = orderStatus(order.status);
    const amount = Number(order.totalAmount) || 0;
    summary.byGroup[group] += 1;
    if (order.status === 'AWAITING_TRANSFER') summary.awaitingTransfer += 1;
    if (group === 'refunded') summary.refunded += amount;
    if (group === 'paid') {
      summary.revenue += amount;
      summary.ticketsSold += orderTicketCount(order);
      const day = localDay(order.paidAt ?? order.createdAt);
      if (day) {
        const prev = days.get(day) ?? { revenue: 0, orders: 0 };
        days.set(day, { revenue: prev.revenue + amount, orders: prev.orders + 1 });
      }
    }
  }
  summary.byDay = [...days].map(([day, value]) => ({ day, ...value })).sort((a, b) => a.day.localeCompare(b.day));
  return summary;
}
