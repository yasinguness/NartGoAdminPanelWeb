export const MEMBER_STATUS: Record<string, { label: string; color: 'success' | 'warning' | 'error' | 'default' }> = {
  ACTIVE: { label: 'Aktif', color: 'success' },
  PENDING: { label: 'Bekliyor', color: 'warning' },
  EXPIRED: { label: 'Süresi Doldu', color: 'error' },
  INACTIVE: { label: 'Pasif', color: 'default' },
  CANCELLED: { label: 'İptal Edildi', color: 'default' },
};

export const BENEFIT_TYPE: Record<string, string> = {
  DISCOUNT: 'İndirim', COUPON: 'Kupon', FREE_PRODUCT: 'Ücretsiz Ürün', SPECIAL_OFFER: 'Özel Teklif',
};
