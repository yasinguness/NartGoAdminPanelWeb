/** Havale/EFT ile bilet satışı (docs/plan/nartgo-etkinlik-havale-satisi.md). */
export type EventPaymentMethod = 'IYZICO' | 'BANK_TRANSFER';

export interface EventPaymentSettings {
  paymentMethod: EventPaymentMethod;
  iban?: string | null;
  accountHolder?: string | null;
  bankName?: string | null;
  note?: string | null;
  holdHours: number;
  canEdit: boolean;
}

export interface TransferOrder {
  orderId: string;
  orderReference?: string;
  eventId?: string;
  eventName?: string;
  customerName?: string;
  ticketSummary?: string;
  quantity: number;
  amount?: number;
  currency?: string;
  transferCode?: string;
  iban?: string;
  accountHolder?: string;
  bankName?: string;
  note?: string;
  createdAt?: string;
  expiresAt?: string;
  status?: string;
  /** Yalnız yönetici listesinde dolu; düzenleyene gitmez. */
  customerEmail?: string;
}

export interface BankTransferAdminSummary {
  awaiting: number;
  /** 12 saat içinde süresi dolacak olanlar. */
  expiringSoon: number;
  events: number;
  firstEventId?: string | null;
  firstEventName?: string | null;
  firstExpiresAt?: string | null;
}

/** "TR330006100519786457841326" → "TR33 0006 1005 1978 6457 8413 26" */
export const formatIban = (iban?: string | null) =>
  (iban ?? '').replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();
