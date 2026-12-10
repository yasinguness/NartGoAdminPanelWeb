/** Havale/EFT ile bilet satışı (docs/plan/nartgo-etkinlik-havale-satisi.md). */
export type EventPaymentMethod = 'IYZICO' | 'BANK_TRANSFER';

/** Kart ve havale birlikte açıkken kartla ödemeye eklenen bedel (docs/plan/nartgo-bilet-pazar-yeri-ve-cift-fiyat.md). */
export type CardFeeType = 'NONE' | 'FIXED' | 'PERCENT';

export interface EventPaymentSettings {
  paymentMethod: EventPaymentMethod;
  cardAlsoEnabled?: boolean;
  cardFeeType?: CardFeeType | null;
  cardFeeValue?: number | null;
  /** Etkinlik pazar yeri ile tahsil ediliyor. */
  marketplace?: boolean;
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

/** Alıcının gördüğü: yöntemler ve bilet türü başına sunucuda hesaplanmış havale ve kart fiyatı. */
export interface TicketPriceView {
  ticketTypeId: string;
  name: string;
  currency: string;
  transferPrice: number;
  cardPrice: number;
  cardFee: number;
}

export interface EventPaymentMethodView {
  paymentMethod: EventPaymentMethod;
  holdHours: number;
  cardEnabled: boolean;
  transferEnabled: boolean;
  cardFeeType?: CardFeeType | null;
  cardFeeValue?: number | null;
  prices: TicketPriceView[];
}

/** Pazar yeri tahsilatı (yalnız yönetici). commissionRate yüzde: 8 = %8. */
export interface MarketplaceSettings {
  eventId: string;
  enabled: boolean;
  subMerchantId?: string | null;
  commissionRate?: number | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
  marketplaceOrderCount: number;
}

export interface MarketplaceSummary {
  orderCount: number;
  grossAmount: number;
  subMerchantAmount: number;
  platformAmount: number;
  refundedAmount: number;
  pendingItems: number;
  pendingSubMerchantAmount: number;
  approvedItems: number;
  approvedSubMerchantAmount: number;
  refundedItems: number;
  failingItems: number;
  nextApprovalAt?: string | null;
}
