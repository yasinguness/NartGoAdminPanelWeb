import { api } from '../api';

/** Paranın nasıl tahsil edildiği. Yalnız IYZICO satışının parasını düzenleyene NartGo öder. */
export type SalesChannel = 'IYZICO' | 'MARKETPLACE' | 'ORGANIZER_POS' | 'BANK_TRANSFER';

export interface SalesReportTicketRow {
  name: string;
  sold: number;
  refunded: number;
  free: number;
  gross: number;
  refund: number;
  sales: number;
}

export interface SalesReportChannelRow {
  channel: SalesChannel | null;
  orders: number;
  refundedOrders: number;
  gross: number;
  refund: number;
  sales: number;
  commission: number;
  afterCommission: number;
  vat: number;
  net: number;
}

export interface SalesReportStatement {
  currency: string;
  ticketTypes: SalesReportTicketRow[];
  ticketTotal: SalesReportTicketRow;
  channels: SalesReportChannelRow[];
  total: SalesReportChannelRow;
  payable: number;
  receivedDirectly: number;
  cardFee: number;
  incompleteRefunds: number;
}

export interface SalesReport {
  eventEnded: boolean;
  commissionPercent: number;
  vatPercent: number;
  statements: SalesReportStatement[];
}

const path = (eventId: string) => `/tickets/admin/events/${eventId}/sales-report`;

/** Satış ve ödeme raporu. Bütün hesap ve oranlar sunucudadır (ticket-service, salesreport). */
export const salesReportService = {
  get: async (eventId: string) => (await api.get<{ data: SalesReport }>(path(eventId))).data.data,
  pdf: async (eventId: string) => (await api.get<Blob>(`${path(eventId)}/pdf`, { responseType: 'blob' })).data,
};
