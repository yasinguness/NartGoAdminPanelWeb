import type { ChipProps } from '@mui/material';

/** Bilet ve sipariş durumlarının paneldeki tek karşılığı. */
export const TICKET_STATUS: Record<string, { label: string; color: ChipProps['color'] }> = {
  CREATED: { label: 'Oluşturuldu', color: 'default' },
  RESERVED: { label: 'Ayrıldı', color: 'warning' },
  ACTIVE: { label: 'Geçerli', color: 'success' },
  USED: { label: 'Kullanıldı', color: 'info' },
  CHECKED_IN: { label: 'Giriş Yaptı', color: 'info' },
  CANCELLED: { label: 'İptal Edildi', color: 'error' },
  REFUNDED: { label: 'İade Edildi', color: 'warning' },
};

export const ORDER_STATUS: Record<string, { label: string; color: ChipProps['color'] }> = {
  PENDING: { label: 'Ödeme Bekliyor', color: 'default' },
  CHECKOUT_CREATED: { label: 'Ödeme Sayfasında', color: 'default' },
  AWAITING_TRANSFER: { label: 'Havale Bekliyor', color: 'warning' },
  PAYMENT_FAILED: { label: 'Ödeme Başarısız', color: 'error' },
  PAID: { label: 'Ödendi', color: 'success' },
  COMPLETED: { label: 'Tamamlandı', color: 'success' },
  REFUNDED: { label: 'İade Edildi', color: 'warning' },
  CANCELLED: { label: 'İptal Edildi', color: 'error' },
  EXPIRED: { label: 'Süresi Doldu', color: 'default' },
};

export const money = (amount?: number | null, currency?: string | null) =>
  Number(amount ?? 0).toLocaleString('tr-TR', { style: 'currency', currency: currency || 'TRY' });
