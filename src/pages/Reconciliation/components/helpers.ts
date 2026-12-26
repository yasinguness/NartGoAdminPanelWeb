export const toNumber = (v: number | string | undefined | null): number => {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const formatMoney = (v: number | string | undefined | null, currency = 'TRY'): string => {
  const n = toNumber(v);
  const sym = currency === 'TRY' ? '₺' : currency;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M ${sym}`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}K ${sym}`;
  return `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${sym}`;
};

export const formatAge = (minutes?: number): string => {
  if (minutes === undefined || minutes === null) return '—';
  if (minutes < 60) return `${Math.round(minutes)} dk`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} saat`;
  return `${Math.round(minutes / 1440)} gün`;
};

export const safeDate = (iso?: string | null): string => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('tr-TR', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const TYPE_LABEL: Record<string, string> = {
  PAID_NOT_RECORDED: 'Ödenmiş, Bileti Yok',
  PROVIDER_DB_DRIFT: 'Bizde Ödenmiş, iyzico’da Değil',
  DUPLICATE_TRANSACTION: 'İki Kez Ödenmiş',
  STALE_PENDING: 'Sonucu Gelmemiş',
};

export const TYPE_COLOR: Record<string, string> = {
  PAID_NOT_RECORDED: '#ef4444',
  PROVIDER_DB_DRIFT: '#ef4444',
  DUPLICATE_TRANSACTION: '#ef4444',
  STALE_PENDING: '#b45309',
};

/** Bizdeki kayıt. */
export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Bekliyor', PROCESSING: 'İşleniyor', SUCCESS: 'Başarılı',
  FAILED: 'Başarısız', CANCELLED: 'İptal', REFUNDED: 'İade Edildi',
};

/** iyzico'nun son cevabı; küçük harfli "success" yalnız ödeme sayfasının açıldığını söyler. */
export const PROVIDER_LABEL: Record<string, string> = {
  SUCCESS: 'Ödeme alındı', FAILURE: 'Ödeme başarısız', success: 'Ödeme sayfası açıldı',
};

export const SEVERITY_COLOR: Record<string, string> = {
  low: '#64748b',
  medium: '#f59e0b',
  high: '#ef4444',
};

export const SEVERITY_LABEL: Record<string, string> = {
  low: 'Düşük',
  medium: 'Kontrol Edin',
  high: 'Kritik',
};
