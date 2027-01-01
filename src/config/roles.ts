/**
 * Merkezi rol ve yetki tanımları.
 *
 * Backend Keycloak rolleri (tam liste):
 *   admin, association, CHECK_IN_STAFF, EDITOR,
 *   EVENT_ORGANIZATOR, RAFFLE_MODERATOR, role_business,
 *   ROLE_RAFFLE_ADMIN, store_admin
 *
 * Tüm sidebar görünürlüğü, route guard'ları ve canAccess() kontrolü
 * bu dosyadaki `ROLE_ROUTE_MAP` üzerinden çalışır.
 *
 * GÜVENLİK POLİTİKASI: Default-deny.
 * Route haritada yoksa erişim REDDEDİLİR. Her yeni sayfa eklenirken
 * ROLE_ROUTE_MAP'e eklenmelidir.
 *
 * Yeni sayfa eklerken:
 *  1. Buraya path + allowedRoles ekle
 *  2. Layout.tsx navSections'a sidebar linki ekle (allowedRoles belirt)
 *  3. App.tsx'e Route ekle
 */

import { permissionsOf, routePermissions } from './permissions';

// ─── Rol sabitleri (normalize edilmiş — uppercase) ───────────
export const ROLES = {
  ADMIN: 'ADMIN',
  ASSOCIATION: 'ASSOCIATION',
  CHECK_IN_STAFF: 'CHECK_IN_STAFF',
  EDITOR: 'EDITOR',
  EVENT_ORGANIZATOR: 'EVENT_ORGANIZATOR',
  RAFFLE_MODERATOR: 'RAFFLE_MODERATOR',
  ROLE_BUSINESS: 'ROLE_BUSINESS',
  ROLE_RAFFLE_ADMIN: 'ROLE_RAFFLE_ADMIN',
  STORE_ADMIN: 'STORE_ADMIN',
  // NartBusiness rolleri (backend @PreAuthorize ile birebir)
  NB_ADMIN: 'NB_ADMIN',
  NB_CO_ADMIN: 'NB_CO_ADMIN',
  NB_COMMITTEE: 'NB_COMMITTEE',
  // Köy Editörü (Keycloak: nart_village_editor). Yalnız Ortak Hafıza ekranları; bkz. docs/plan/nartgo-koy-editoru.md
  NART_VILLAGE_EDITOR: 'NART_VILLAGE_EDITOR',
  // NartMusic (Keycloak: music_editor, rights_officer, music_admin). Sunucu MusicRoles ile aynı; bkz. docs/plan/nartmusic-uygulama-plani.md
  MUSIC_EDITOR: 'MUSIC_EDITOR',
  RIGHTS_OFFICER: 'RIGHTS_OFFICER',
  MUSIC_ADMIN: 'MUSIC_ADMIN',
} as const;

export type Role = typeof ROLES[keyof typeof ROLES];

/** Backend'den gelen rol string'ini normalize et */
export function normalizeRole(role: string): string {
  return role.trim().toUpperCase();
}

/** Organizatör mü? (farklı backend varyantlarını destekler) */
export function isOrganizerRole(role: string): boolean {
  const r = normalizeRole(role);
  return r === 'EVENT_ORGANIZATOR' || r === 'EVENT_ORGANIZER' || r === 'ORGANIZER';
}

/** Roller dizisinde organizatör var mı? */
export function hasOrganizerRole(roles: string[]): boolean {
  return roles.some(isOrganizerRole);
}

// ─── Rol grupları (reusable) ─────────────────────────────────
export const ORG: Role[] = [ROLES.ADMIN, ROLES.EVENT_ORGANIZATOR];
export const ADMIN_ONLY: Role[] = [ROLES.ADMIN];
export const CONTENT: Role[] = [ROLES.ADMIN, ROLES.EDITOR];
export const RAFFLE: Role[] = [ROLES.ADMIN, ROLES.EVENT_ORGANIZATOR, ROLES.ROLE_RAFFLE_ADMIN, ROLES.RAFFLE_MODERATOR];
/** NartBusiness yönetimi — admin + tüm NB rolleri. Granular yetkiyi backend @PreAuthorize uygular. */
export const NB: Role[] = [ROLES.ADMIN, ROLES.NB_ADMIN, ROLES.NB_CO_ADMIN, ROLES.NB_COMMITTEE];
/** Ortak Hafıza (köy, konum, sülale). Toplu ve tehlikeli işler sayfa içinde yalnız ADMIN'e; sunucu HeritageRoles ile aynı. */
export const HERITAGE: Role[] = [ROLES.ADMIN, ROLES.NART_VILLAGE_EDITOR];
/** NartMusic: müzik rollerinden biri. Düzenleme / hak ayrımını sunucu yapar, panel `capabilities` ile düğme açar. */
export const MUSIC: Role[] = [ROLES.ADMIN, ROLES.MUSIC_ADMIN, ROLES.MUSIC_EDITOR, ROLES.RIGHTS_OFFICER];
export const AUTHENTICATED: Role[] = [
  ROLES.ADMIN, ROLES.EVENT_ORGANIZATOR, ROLES.EDITOR, ROLES.ASSOCIATION,
  ROLES.CHECK_IN_STAFF, ROLES.RAFFLE_MODERATOR, ROLES.ROLE_BUSINESS,
  ROLES.ROLE_RAFFLE_ADMIN, ROLES.STORE_ADMIN,
  ROLES.NB_ADMIN, ROLES.NB_CO_ADMIN, ROLES.NB_COMMITTEE,
  ROLES.NART_VILLAGE_EDITOR,
  ROLES.MUSIC_ADMIN, ROLES.MUSIC_EDITOR, ROLES.RIGHTS_OFFICER,
];

// ─── Path → Rol eşlemesi ─────────────────────────────────────
type RouteAccess = { path: string; roles: Role[]; description?: string };

export const ROLE_ROUTE_MAP: RouteAccess[] = [
  // ── Genel ──
  /*
   * Kök adres yalnız yönlendirme yapar: `RoleLanding` rolü okuyup kullanıcıyı
   * kendi iniş sayfasına gönderir, kendi başına hiçbir şey göstermez.
   *
   * Haritada olmadığı için default-deny devreye giriyor ve `/admin/` adresine
   * giren admin olmayan herkes "Erişim Reddedildi" görüyordu — yönlendirmeyi
   * yapacak bileşen hiç çalışamıyordu. Erişim kontrolü yönlendirilen sayfada
   * zaten uygulanıyor.
   */
  { path: '/', roles: AUTHENTICATED, description: 'Rol bazlı iniş yönlendirmesi' },
  { path: '/dashboard', roles: [...ORG, ROLES.EDITOR, ROLES.ASSOCIATION], description: 'Ana kontrol paneli' },
  { path: '/executive', roles: ADMIN_ONLY, description: 'Stratejik KPI kontrol paneli' },

  // ── Etkinlik Yönetimi (organizatör) ──
  { path: '/events', roles: ORG, description: 'Etkinlik listesi ve etkinlik sayfası' },
  { path: '/event-categories', roles: ADMIN_ONLY, description: 'Etkinlik kategorileri' },
  { path: '/events/instagram-candidates', roles: ADMIN_ONLY, description: 'Instagram etkinlik adayları' },
  { path: '/icerik-merkezi', roles: CONTENT, description: 'İçerik Merkezi: proje, kanal paketi, onay ve yayın sonucu (sunucu bayrağıyla)' },
  { path: '/editor-masasi', roles: CONTENT, description: 'Editör Masası: Desk, Instagram paylaşımı, performans, hesap analizi' },
  // Eski adresler Editör Masası sekmelerine yönlenir.
  { path: '/instagram-analytics', roles: CONTENT, description: '→ Editör Masası › Hesap' },
  { path: '/editors-desk', roles: CONTENT, description: '→ Editör Masası › Plan' },
  { path: '/instagram-queue', roles: CONTENT, description: '→ Editör Masası › Paylaşım' },
  { path: '/event-creation', roles: ORG, description: 'Etkinlik oluşturma sihirbazı' },
  { path: '/tickets', roles: ORG, description: 'Bilet yönetimi' },
  { path: '/event-operations', roles: ORG, description: '→ Etkinlik sayfası' },
  { path: '/event-console', roles: ORG, description: '→ Etkinlik sayfası' },
  { path: '/seat-templates', roles: ORG, description: 'Salon planı şablonları' },
  { path: '/event/raffle-live', roles: RAFFLE, description: 'Çekiliş canlı yayın' },

  // ── Satış & Finans ──
  { path: '/sales-command', roles: ORG, description: 'Satış komuta merkezi' },
  { path: '/box-office', roles: ORG, description: 'Gişe' },
  { path: '/venue-inventory', roles: ADMIN_ONLY, description: 'Mekan envanter (global mekan y\u00f6netimi — admin)' },
  { path: '/settlement-finance', roles: ADMIN_ONLY, description: '→ Organizatör Ödemeleri' },
  { path: '/finance/overview', roles: ADMIN_ONLY, description: 'Finansal genel bak\u0131\u015f (P&L)' },
  { path: '/finance/reconciliation', roles: ADMIN_ONLY, description: 'Iyzico \u2194 DB mutabakat\u0131' },
  { path: '/finance/payouts', roles: ADMIN_ONLY, description: 'Organizat\u00f6r payout takvimi' },
  { path: '/finance/refunds', roles: ADMIN_ONLY, description: '\u0130ade y\u00f6netimi' },
  { path: '/sub-merchants', roles: ADMIN_ONLY, description: 'Alt bayiler' },

  // ── Operasyonlar ──
  { path: '/gate-ops', roles: ORG, description: 'Kapı operasyonları' },
  { path: '/customer-support', roles: [ROLES.ADMIN], description: 'Müşteri destek' },
  { path: '/campaign-engine', roles: ADMIN_ONLY, description: '→ Kuponlar' },

  // ── İçerik (editor için) ──
  { path: '/content', roles: CONTENT, description: 'Makale / blog yönetimi' },
  { path: '/articles', roles: CONTENT, description: 'Makale listesi' },
  { path: '/phrases', roles: ADMIN_ONLY, description: 'Çerkesçe Söyle: hazır cümleler, onay, Günün Cümlesi, çeviri servisi' },
  { path: '/reading/comments', roles: ADMIN_ONLY, description: 'Makale yorumları ve şikâyetler' },
  { path: '/reading/editor-applications', roles: ADMIN_ONLY, description: 'Editör Ol başvuruları' },

  { path: '/featured-stories', roles: ADMIN_ONLY, description: 'Öne çıkan hikâyeler' },

  // ── Bildirim ──
  { path: '/notifications', roles: ADMIN_ONLY, description: 'Telefon bildirimleri' },
  { path: '/notification-calendar', roles: ADMIN_ONLY, description: 'Bildirim takvimi' },

  // ── Video & Akış (admin) ──
  { path: '/feeds', roles: ADMIN_ONLY, description: 'Video akış moderasyonu' },
  { path: '/bulletins', roles: ADMIN_ONLY, description: 'Bülten yönetimi' },

  // ── İşletme Yönetimi (admin) ──
  { path: '/businesses', roles: ADMIN_ONLY, description: 'İşletmeler' },
  { path: '/business-claims', roles: ADMIN_ONLY, description: 'İşletme talepleri' },
  { path: '/businesses/promotions', roles: ADMIN_ONLY, description: 'Ücretli öne çıkarma' },
  { path: '/business-categories', roles: ADMIN_ONLY, description: 'İşletme kategorileri' },
  { path: '/nartstore/activity', roles: ADMIN_ONLY, description: 'NartStore hareketleri: sepet, tıklama, arama, hata, sipariş' },
  { path: '/nartstore-interest', roles: ADMIN_ONLY, description: 'NartStore satıcı başvuruları ve ilgi listesi' },

  // ── Kullanıcılar ──
  { path: '/users', roles: ADMIN_ONLY, description: 'Kullanıcı yönetimi' },
  { path: '/heritage/villages', roles: HERITAGE, description: 'Köy yönetimi: ekle, düzenle, kaldır, ad ve sülale' },
  { path: '/heritage/locations', roles: HERITAGE, description: 'Köy konumu inceleme kuyruğu' },
  { path: '/heritage/editor-desk', roles: ADMIN_ONLY, description: 'Köy Editörünün yöneticiye gönderdiği kararlar ve editör hareketleri' },
  { path: '/heritage/families', roles: HERITAGE, description: 'Sülale atlası: içe aktarma, birleştirme, Instagram yorumları' },
  { path: '/heritage/announcements', roles: HERITAGE, description: 'Köy duyuruları: şikâyet alan ve gizlenen duyurular' },
  { path: '/heritage/voices', roles: HERITAGE, description: 'Büyüklerden ses kaydı: yayın öncesi inceleme' },
  { path: '/heritage/photos', roles: HERITAGE, description: 'Eski fotoğraf arşivi: yayın öncesi inceleme ve kaldırma talepleri' },
  { path: '/heritage/desk', roles: HERITAGE, description: 'Köy Masası: bekleyen fotoğraf, ses kaydı, kaldırma isteği ve duyurular tek kuyrukta; köy özeti ve sayılar' },
  { path: '/heritage/migration', roles: HERITAGE, description: 'Göç yolu: köyün köken yeri ve durakları, kaynaklı' },
  { path: '/community/rooms', roles: ADMIN_ONLY, description: 'Sohbet odaları: oda tanımı, moderatörler, şikâyet kararı' },
  { path: '/heritage/village-editors', roles: ADMIN_ONLY, description: 'Köye bağlı köy editörleri: adaylar, davet, başvuru kararı' },

  // ── NartMusic ──
  { path: '/music', roles: MUSIC, description: 'NartMusic genel bakış: şarkı ve kayıt sayıları, itiraz, süresi dolan izin' },
  { path: '/music/works', roles: MUSIC, description: 'NartMusic şarkılar: bilgi, kayıt ve ses yükleme, kaynak, hak kaydı, yayın' },
  { path: '/music/works/aktar', roles: MUSIC, description: 'NartMusic toplu aktarma: kitaptan çıkarılan şarkıları taslak olarak açar (yayınlamaz)' },
  { path: '/music/collections', roles: MUSIC, description: 'NartMusic albüm ve listelerin eski adresi; yeni sayfalara yönlenir' },
  { path: '/music/lists', roles: MUSIC, description: 'NartMusic listeler: Keşfet listeleri, halk sayfaları, şarkı sırası' },
  { path: '/music/lyric-scan', roles: MUSIC, description: 'NartMusic bulunan sözler: sözsüz şarkıları sırayla arama, bulunanı inceleme; başlatma yalnız müzik yöneticisine' },
  { path: '/music/playlists', roles: MUSIC, description: 'NartMusic dinleyici listeleri: herkese açık çalma listeleri, bildirilenler, yayından kaldırma' },
  { path: '/music/albums', roles: MUSIC, description: 'NartMusic albümler: kapak, bilgiler, şarkı sırası, yayın; albüm yükleme' },
  { path: '/music/genres', roles: MUSIC, description: 'NartMusic kategoriler: Mahalli Qafeler, Şeşenler gibi türler, şarkıları ve sırası' },
  { path: '/music/listening', roles: MUSIC, description: 'NartMusic dinleme: istatistikler, şarkı bazında dinlenme; dinleyiciler ve geçmiş yalnız müzik yöneticisine' },
  { path: '/music/persons', roles: MUSIC, description: 'NartMusic sanatçılar ve emeği geçenler: ozan, derleyen, seslendiren, çevirmen, biyografi' },
  { path: '/music/contributions', roles: MUSIC, description: 'NartMusic topluluk katkıları: dinleyicinin gönderdiği söz, zamanlama, bilgi ve müzik' },
  { path: '/music/recordings', roles: MUSIC, description: 'NartMusic zamanlama editörü: satır ve kelime zamanı, önizleme' },
  { path: '/users/360', roles: ADMIN_ONLY, description: 'User 360\u00b0 destek g\u00f6r\u00fcn\u00fcm\u00fc' },
  { path: '/associations', roles: [ROLES.ADMIN, ROLES.ASSOCIATION], description: 'Dernekler' },

  { path: '/user-activity', roles: ADMIN_ONLY, description: 'Kullanıcı hareketleri' },
  { path: '/user-cards', roles: ADMIN_ONLY, description: 'Üye kartları' },
  { path: '/nartlive/users', roles: ADMIN_ONLY, description: 'NartLive haritası: kişilerin konumu, yalnız yönetici' },
  { path: '/support/contact', roles: ADMIN_ONLY, description: 'İletişim mesajları' },
  { path: '/engagement/messaging', roles: ADMIN_ONLY, description: 'Mesajlaşma raporu' },
  { path: '/manual-email', roles: ADMIN_ONLY, description: 'E-posta gönderme' },
  { path: '/email-templates', roles: ADMIN_ONLY, description: 'E-posta şablonları' },
  { path: '/email-logs', roles: ADMIN_ONLY, description: 'E-posta gönderim kayıtları' },
  { path: '/nartstore/outreach', roles: ADMIN_ONLY, description: 'NartStore satıcı daveti' },
  { path: '/nartstore/campaigns', roles: ADMIN_ONLY, description: 'NartStore kampanyaları' },
  { path: '/feature-flags', roles: ADMIN_ONLY, description: 'Özellik açma ve kapama' },
  { path: '/raffle', roles: ADMIN_ONLY, description: 'Çekilişler' },

  // ── Operasyonel sistem ──
  { path: '/ops/dlq', roles: ADMIN_ONLY, description: 'Dead Letter Queue monitor' },
  { path: '/ops/jobs', roles: ADMIN_ONLY, description: 'Scheduled Jobs monitor' },

  // ── Growth ──
  { path: '/growth/segments', roles: ADMIN_ONLY, description: 'Kullan\u0131c\u0131 segmentleri' },
  { path: '/growth/cohorts', roles: ADMIN_ONLY, description: 'Retention kohort matrisi' },
  { path: '/growth/funnel', roles: ADMIN_ONLY, description: 'D\u00f6n\u00fc\u015f\u00fcm hunisi analizi' },
  { path: '/growth/coupons', roles: ADMIN_ONLY, description: 'Kupon y\u00f6netimi' },
  { path: '/growth/referrals', roles: ADMIN_ONLY, description: 'Davet program\u0131 (K-factor)' },
  { path: '/growth/churn', roles: ADMIN_ONLY, description: 'Churn risk skorlamas\u0131' },

  // ── G\u00fcvenlik ──
  { path: '/security/rbac', roles: ADMIN_ONLY, description: 'Roller, yetkiler ve kimde olduğu; yalnız yönetici' },
  { path: '/security/sessions', roles: ADMIN_ONLY, description: 'Aktif oturumlar' },
  { path: '/security/anomalies', roles: ADMIN_ONLY, description: 'Anomali tarama' },
  { path: '/security/fraud', roles: ADMIN_ONLY, description: 'Fraud tespiti' },

  // ── Kullanıcı Etkileşimi ──
  { path: '/engagement/inactive-users', roles: ADMIN_ONLY, description: '\u0130naktif kullan\u0131c\u0131 y\u00f6netimi' },
  { path: '/engagement/login-frequency', roles: ADMIN_ONLY, description: 'Login s\u0131kl\u0131\u011f\u0131 analizi' },
  { path: '/engagement/product-analytics', roles: ADMIN_ONLY, description: '\u00dcr\u00fcn kullan\u0131m analiti\u011fi' },

  // ── Sistem ──
  { path: '/devices', roles: ADMIN_ONLY, description: 'Cihaz yönetimi' },
  { path: '/gamification', roles: ADMIN_ONLY, description: 'Oyunlaştırma' },
  { path: '/audit-log', roles: ADMIN_ONLY, description: 'Denetim kayıtları' },
  { path: '/analytics', roles: ADMIN_ONLY, description: '→ Kontrol Paneli' },
  { path: '/settings', roles: AUTHENTICATED, description: 'Ayarlar (herkes)' },

  // ── NartBusiness (NB rolleri + admin) ──
  { path: '/nartbusiness/dashboard', roles: NB, description: 'NB KPI dashboard' },
  { path: '/nartbusiness/broadcast', roles: NB, description: 'NB toplu duyuru' },
  { path: '/nartbusiness/members', roles: NB, description: 'NB üye yönetimi' },
  { path: '/nartbusiness/verification', roles: NB, description: 'Doğrulama kuyruğu' },
  { path: '/nartbusiness/verification-policies', roles: NB, description: 'Belge politikaları' },
  { path: '/nartbusiness/sectors', roles: NB, description: 'Sektör katalogu' },
  { path: '/nartbusiness/job-titles', roles: NB, description: 'Ünvan katalogu' },
  { path: '/nartbusiness/tiers', roles: NB, description: 'Üyelik tipleri' },
  { path: '/nartbusiness/value-chain', roles: NB, description: 'Sektör değer zinciri' },
  { path: '/nartbusiness/embedding-jobs', roles: NB, description: 'Embedding & matching' },
  { path: '/nartbusiness/moderation', roles: NB, description: 'Moderasyon kuyruğu' },
  { path: '/nartbusiness/dlq', roles: NB, description: 'NB DLQ' },
  { path: '/nartbusiness/share-analytics', roles: NB, description: 'Paylaşım analitikleri' },
  { path: '/nartbusiness/testimonials', roles: NB, description: 'Referanslar' },
  { path: '/nartbusiness/perks', roles: NB, description: 'Üye ayrıcalıkları' },
  { path: '/nartbusiness/purchases', roles: NB, description: 'Alım listesi' },
  { path: '/nartbusiness/advisors', roles: NB, description: 'Kurucu danışmanlar' },
  { path: '/nartbusiness/talent', roles: NB, description: 'Aday havuzu (CV havuzu Faz 0)' },
  { path: '/nartbusiness/market-opinions', roles: NB, description: 'Üye görüşleri moderasyonu' },
  // Bu sekiz sayfa sidebar'da vardı ama haritada yoktu; default-deny gereği
  // ADMIN dışındaki NB rolleri hepsinde 403 alıyordu.
  { path: '/nartbusiness/audit', roles: NB, description: 'NB işlem kayıtları' },
  { path: '/nartbusiness/introductions', roles: NB, description: 'Tanıştırmalar' },
  { path: '/nartbusiness/tenders', roles: NB, description: 'İhaleler' },
  { path: '/nartbusiness/market-news', roles: NB, description: 'Piyasa haberleri' },
  { path: '/nartbusiness/listings', roles: NB, description: 'İlanlar (talep/arz)' },
  { path: '/nartbusiness/need-intakes', roles: [ROLES.ADMIN, ROLES.NB_ADMIN, ROLES.NB_CO_ADMIN], description: 'İhtiyaç formları' },
  { path: '/nartbusiness/referrals', roles: NB, description: 'Yönlendirmeler' },
  { path: '/nartbusiness/questions', roles: NB, description: 'Topluluk soruları' },
  { path: '/nartbusiness/jobs', roles: NB, description: 'Pozisyon ilanları' },
  { path: '/nartbusiness/email-logs', roles: NB, description: 'NB e-posta kayıtları' },
  { path: '/nartbusiness/partner-orgs', roles: NB, description: 'Kurum kataloğu' },

  // ── Panel seçimi ──
  { path: '/workspace', roles: AUTHENTICATED, description: 'Panel seçim ekranı' },
];

/**
 * Verilen path'e verilen roller ile erişilebilir mi?
 * GÜVENLİK: Default-deny — haritalanmamış path'e erişim reddedilir.
 */
export function canAccessPath(path: string, userRoles: string[]): boolean {
  const normalized = userRoles.map(normalizeRole);

  // Oturum kontrolü PrivateRoute'ta, kişisel listenin ve kaydın sahiplik kontrolü sunucuda.
  if (path === '/' || path === '/my-events' || /^\/my-events\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i.test(path)) return true;

  // Admin her yere girer
  if (normalized.includes(ROLES.ADMIN)) return true;

  // Panelden tek tek verilen yetkiler (docs/plan/nartgo-rol-yetki-yonetimi.md)
  const owned = permissionsOf(normalized);
  if (routePermissions(path).some((p) => owned.has(p))) return true;

  // En spesifik eşleşmeyi bul (uzun path önce)
  const sorted = [...ROLE_ROUTE_MAP].sort((a, b) => b.path.length - a.path.length);
  const match = sorted.find(
    (r) => path === r.path || path.startsWith(r.path + '/'),
  );

  // DEFAULT-DENY: Tanımsız route → erişim reddedilir
  if (!match) {
    if (import.meta.env.DEV) {
      console.warn(`[RBAC] Unmapped route: ${path} — default deny. Add to ROLE_ROUTE_MAP.`);
    }
    return false;
  }

  // Rol kontrolü
  return match.roles.some((requiredRole) => {
    if (isOrganizerRole(requiredRole)) {
      return hasOrganizerRole(normalized);
    }
    return normalized.includes(normalizeRole(requiredRole));
  });
}

/**
 * Route'un erişim bilgisini döndürür (debug amaçlı).
 */
export function getRouteAccess(path: string): RouteAccess | undefined {
  const sorted = [...ROLE_ROUTE_MAP].sort((a, b) => b.path.length - a.path.length);
  return sorted.find((r) => path === r.path || path.startsWith(r.path + '/'));
}

/** Verilen yetkiyle ilk iş yapılabilecek sayfa; menü sırasıyla. */
const LANDING_ORDER = [
  '/music/works', '/music/persons', '/music/contributions', '/music/lyric-scan', '/music/listening', '/music',
  '/heritage/families', '/heritage/villages', '/heritage/locations', '/heritage/desk', '/heritage/migration',
  '/events', '/users', '/associations', '/editor-masasi', '/businesses', '/nartstore-interest', '/sales-command',
  '/notifications', '/manual-email', '/email-logs', '/growth/coupons', '/executive', '/support/contact', '/security/sessions', '/feature-flags',
];

/** Varsayılan iniş sayfası (giriş sonrası ve yetkisiz sayfadan dönüş). */
export function getDefaultPath(roles: string[]): string {
  const n = roles.map(normalizeRole);
  if (n.includes(ROLES.ADMIN)) return '/dashboard';
  if (hasOrganizerRole(n)) return '/events';
  if (n.includes(ROLES.EDITOR)) return '/editor-masasi';
  if (n.includes(ROLES.ASSOCIATION)) return '/associations';
  if (n.includes(ROLES.NART_VILLAGE_EDITOR)) return '/heritage/locations';
  if (n.some((r) => r === ROLES.MUSIC_ADMIN || r === ROLES.MUSIC_EDITOR || r === ROLES.RIGHTS_OFFICER)) return '/music';
  // NartBusiness geçici olarak kapalı; yalnız NB rolü olan da buraya iner.
  return LANDING_ORDER.find((p) => canAccessPath(p, n)) ?? '/my-events';
}

/** Panelde açabileceği bir sayfa var mı? Yalnız `perm:` yetkisi olanlar için de doğrudur. */
export function hasPanelPermission(roles: string[]): boolean {
  return permissionsOf(roles).size > 0;
}

/** Sadece NB rolü mü (klasik panel rollerinden hiçbiri yok)? */
function isNbOnlyRole(normalizedRoles: string[]): boolean {
  const hasNb = normalizedRoles.some(
    (r) => r === ROLES.NB_ADMIN || r === ROLES.NB_CO_ADMIN || r === ROLES.NB_COMMITTEE,
  );
  if (!hasNb) return false;
  const hasClassic =
    normalizedRoles.includes(ROLES.ADMIN) ||
    hasOrganizerRole(normalizedRoles) ||
    normalizedRoles.includes(ROLES.EDITOR) ||
    normalizedRoles.includes(ROLES.ASSOCIATION);
  return !hasClassic;
}

/** Yetkisiz sayfada nereye yönlendirilsin? */
export function getFallbackPath(roles: string[]): string {
  const n = roles.map(normalizeRole);
  return isNbOnlyRole(n) ? '/nartbusiness/dashboard' : getDefaultPath(n);
}

/**
 * Bir rol grubuyla eşleşme kontrolü (type-safe).
 */
export function hasAnyRole(userRoles: string[], requiredRoles: Role[]): boolean {
  const normalized = userRoles.map(normalizeRole);
  if (normalized.includes(ROLES.ADMIN)) return true;
  return requiredRoles.some((r) => {
    if (isOrganizerRole(r)) return hasOrganizerRole(normalized);
    return normalized.includes(normalizeRole(r));
  });
}
