import { EventResponseDTO } from '../../types/events/eventModel';

/**
 * Etkinlik sayfasının bölümleri. Adresteki `?section=` anahtarları eski konsoldaki
 * adlarla aynıdır; e-posta, Telegram ve yer imi bağlantıları çalışmaya devam eder.
 */
export type SectionKey =
  | 'overview' | 'edit'
  | 'tickets' | 'seat-map' | 'bank-transfer' | 'marketplace'
  | 'orders' | 'sales' | 'export'
  | 'check-in' | 'staff'
  | 'notifications'
  | 'settings' | 'history';

export interface SectionItem {
  key: SectionKey;
  label: string;
  /** Yalnız yöneticiye görünür (sunucu da yöneticiyle sınırlar). */
  adminOnly?: boolean;
}

export const SECTION_GROUPS: { label: string; items: SectionItem[] }[] = [
  { label: 'Genel Bakış', items: [{ key: 'overview', label: 'Genel Bakış' }] },
  { label: 'Bilgiler', items: [{ key: 'edit', label: 'Bilgiler' }] },
  {
    label: 'Biletler',
    items: [
      { key: 'tickets', label: 'Bilet Tipleri' },
      { key: 'seat-map', label: 'Koltuk Planı' },
      { key: 'bank-transfer', label: 'Ödeme Yöntemi' },
      { key: 'marketplace', label: 'Pazar Yeri', adminOnly: true },
    ],
  },
  {
    label: 'Satışlar',
    items: [
      { key: 'orders', label: 'Siparişler' },
      { key: 'sales', label: 'Satış Raporu' },
      { key: 'export', label: 'Dışa Aktar' },
    ],
  },
  {
    label: 'Kapı',
    items: [
      { key: 'check-in', label: 'Giriş Kayıtları' },
      { key: 'staff', label: 'Kapı Görevlileri' },
    ],
  },
  { label: 'Bildirim', items: [{ key: 'notifications', label: 'Bildirim' }] },
  {
    label: 'Yönetim',
    items: [
      { key: 'settings', label: 'Yayın ve Satış' },
      { key: 'history', label: 'İşlem Geçmişi', adminOnly: true },
    ],
  },
];

export interface SectionProps {
  event: EventResponseDTO;
}

export const sectionPath = (eventId: string, section: SectionKey) =>
  (section === 'overview' ? `/events/${eventId}` : `/events/${eventId}?section=${section}`);
