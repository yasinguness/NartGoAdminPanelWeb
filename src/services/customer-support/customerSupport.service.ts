import { api } from '../api';

/** ticket-service CustomerSearchResult */
export interface TicketHolder {
  /** Sunucuda kişinin anahtarı e-posta adresidir. */
  customerId: string;
  email: string;
  fullName?: string;
  phone?: string;
  latestOrderReference?: string;
  latestTicketCode?: string;
  fraudFlagged?: boolean;
  lastActivityAt?: string;
}

/** ticket-service CustomerProfileResponse */
export interface TicketHolderProfile extends TicketHolder {
  fraudReason?: string;
  totalOrders: number;
  totalTickets: number;
  checkedInTickets: number;
  totalSpent?: number;
  recentOrders: HolderOrder[];
  recentTickets: HolderTicket[];
}

export interface HolderOrder {
  id: string;
  orderReference?: string;
  eventId: string;
  eventName?: string;
  status: string;
  totalAmount?: number;
  currency?: string;
  createdAt?: string;
}

export interface HolderTicket {
  id: string;
  orderId: string;
  eventId: string;
  ticketCode?: string;
  serialNo?: string;
  ticketTypeName?: string;
  seat?: string;
  status: string;
  checkInTime?: string;
}

const ROOT = '/tickets/customer-support';
const person = (id: string) => `${ROOT}/${encodeURIComponent(id)}`;

export const customerSupportService = {
  search: async (q: string): Promise<TicketHolder[]> => (await api.get(`${ROOT}/search`, { params: { q } })).data?.data ?? [],
  profile: async (id: string): Promise<TicketHolderProfile> => (await api.get(`${person(id)}/profile`)).data.data,
  resendTickets: (id: string, orderId: string) => api.post(`${person(id)}/resend-ticket`, { orderId }),
  refundOrder: (id: string, orderId: string, note?: string) => api.post(`${person(id)}/refund`, { orderId, note }),
};
