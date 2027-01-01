import type { AdminAuditAction } from '../types/admin/adminAuditLog';

/** Panel işlem kayıtlarının okunur adları. */
export const AUDIT_ACTION_LABEL: Record<AdminAuditAction, string> = {
    USER_PASSWORD_CHANGED: 'Şifre Değiştirildi',
    USER_SENSITIVE_FILTER: 'Memleket ya da Sülaleye Göre Filtrelendi',
    USER_PHONE_REVEALED: 'Telefon Numarası Görüntülendi',
    USER_PROFILE_VIEWERS_VIEWED: 'Profilini Görüntüleyenlere Bakıldı',
    USER_EXPORTED: 'Kullanıcı Listesi Dışa Aktarıldı',
    USER_BULK_ACTION: 'Toplu İşlem Yapıldı',
    USER_TAGGED: 'Etiket Eklendi',
    USER_BLOCKED: 'Kullanıcı Engellendi',
    USER_UNBLOCKED: 'Engel Kaldırıldı',
    USER_DELETED: 'Kullanıcı Silindi',
    USER_ROLE_ADDED: 'Rol Eklendi',
    USER_ROLE_REMOVED: 'Rol Kaldırıldı',
    PANEL_ROLE_CREATED: 'Panel Rolü Oluşturuldu',
    PANEL_ROLE_UPDATED: 'Panel Rolü Değiştirildi',
    PANEL_ROLE_DELETED: 'Panel Rolü Silindi',
    USER_NOTE_ADDED: 'Not Eklendi',
    USER_NOTE_DELETED: 'Not Silindi',
    USER_STATUS_CHANGED: 'Durum Değiştirildi',
    CONTENT_ARTICLE_CREATED: 'Makale Oluşturuldu',
    CONTENT_ARTICLE_PUBLISHED: 'Makale Yayınlandı',
    CONTENT_ARTICLE_UNPUBLISHED: 'Makale Yayından Kaldırıldı',
    CONTENT_ARTICLE_DELETED: 'Makale Silindi',
    CONTENT_ARTICLE_UPDATED: 'Makale Güncellendi',
    NOTIFICATION_BULK_SENT: 'Toplu Bildirim Gönderildi',
    NOTIFICATION_CAMPAIGN_CREATED: 'Kampanya Oluşturuldu',
    NOTIFICATION_CAMPAIGN_CANCELLED: 'Kampanya İptal Edildi',
    SETTLEMENT_APPROVED: 'Ödeme Onaylandı',
    SETTLEMENT_REJECTED: 'Ödeme Reddedildi',
    REFUND_ISSUED: 'İade Yapıldı',
    SUBMERCHANT_CREATED: 'Alt Üye İşyeri Oluşturuldu',
    SUBMERCHANT_UPDATED: 'Alt Üye İşyeri Güncellendi',
    SUBMERCHANT_STATUS_CHANGED: 'Alt Üye İşyeri Durumu Değişti',
    GAMIFICATION_RULE_CREATED: 'Kural Oluşturuldu',
    GAMIFICATION_RULE_UPDATED: 'Kural Güncellendi',
    GAMIFICATION_RULE_DELETED: 'Kural Silindi',
    SYSTEM_CONFIG_CHANGED: 'Sistem Ayarı Değişti',
};

/** Sunucunun boş alan yerine yazdığı kodlar (UNKNOWN_IP, UNKNOWN_REASON ...) ekranda "Bilinmiyor" okunur. */
export const orUnknown = (v?: string | null): string => (!v || /^UNKNOWN(_|$)/i.test(v) ? 'Bilinmiyor' : v);

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Yönetici', ASSOCIATION: 'Dernek', CHECK_IN_STAFF: 'Kapı Görevlisi', EDITOR: 'Editör', EVENT_ORGANIZATOR: 'Organizatör',
  RAFFLE_MODERATOR: 'Çekiliş Görevlisi', ROLE_BUSINESS: 'İşletme', ROLE_RAFFLE_ADMIN: 'Çekiliş Yöneticisi', STORE_ADMIN: 'Mağaza Yöneticisi',
  NB_ADMIN: 'NB Yöneticisi', NB_CO_ADMIN: 'NB Yardımcı Yönetici', NB_COMMITTEE: 'NB Komite', NART_VILLAGE_EDITOR: 'Köy Editörü',
  MUSIC_EDITOR: 'Müzik Editörü', RIGHTS_OFFICER: 'Müzik Hak Sorumlusu', MUSIC_ADMIN: 'Müzik Yöneticisi',
};
/** Rolün okunur adı; tanınmayan rol olduğu gibi görünür. */
export const roleLabel = (r: string): string => ROLE_LABEL[r.trim().toUpperCase()] ?? r;

const PAYOUT_LABEL: Record<string, string> = {
  PENDING: 'Bekliyor', APPROVED: 'Onaylandı', ON_HOLD: 'Bekletiliyor', PAID_OUT: 'Ödendi', PAID: 'Ödendi', REFUNDED: 'İade Edildi',
  READY: 'Ödemeye Hazır', RETRY_REQUESTED: 'Yeniden Denenecek', IN_PROGRESS: 'Ödeniyor', FAILED: 'Başarısız',
};
/** Organizatör ödemesinin durumu. */
export const payoutLabel = (s?: string | null): string => (s ? PAYOUT_LABEL[s] ?? s : '-');
