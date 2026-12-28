/**
 * NartGo menüsü (2026-12-23 düzeni).
 *
 * Sıra, ne kadar sık açıldığına göre: Etkinlikler, NartMusic, Kullanıcılar ile
 * Köy ve Sülale başlıksız olarak en üstte; geri kalanlar üç grup altında.
 * Menü akordeon çalışır, aynı anda tek bölüm açıktır (SidebarNav.tsx).
 *
 * - `group` verilmeyen bölüm ana alandır.
 * - Tek görünür öğesi kalan bölüm (ör. dernek hesabında "Dernekler") doğrudan satır olur.
 * - `path` değerleri RBAC eşlemesi ve rozet sayaçlarının anahtarıdır, değiştirilmez.
 * - Bölümden daha dar yetkili öğe kendi `allowedRoles` değerini taşır (ör. video akışı
 *   yalnız ADMIN, bölümü EDITOR'a açık); yazılmazsa kullanıcı bağlantıyı görüp 403 alır.
 */

import {
    Dashboard as DashboardIcon,
    Article as ContentIcon,
    Assessment as ReportsIcon,
    Insights as ExecutiveIcon,
    Event as EventIcon,
    ConfirmationNumber as TicketIcon,
    EventSeat as EventSeatIcon,
    EventNote as EventCategoryIcon,
    CameraAlt as InstagramIcon,
    EditNote as EditorsDeskIcon,
    Feed as FeedIcon,
    TrendingUp as TrendingUpIcon,
    AccountBalanceWallet as WalletIcon,
    Payments as PayoutIcon,
    AssignmentReturn as RefundIcon,
    CompareArrows as MismatchIcon,
    AccountBalance as AccountBalanceIcon,
    Storefront as StorefrontIcon,
    Inventory2 as SellerIcon,
    LocalOffer as CampaignOfferIcon,
    Business as BusinessIcon,
    FactCheck as FactCheckIcon,
    LibraryMusic as LibraryMusicIcon,
    QueueMusic as QueueMusicIcon,
    Lyrics as MusicLyricScanIcon,
    AccountTree as MusicCollectionsIcon,
    RecordVoiceOver as MusicPersonsIcon,
    Star as StarIcon,
    Category as CategoryIcon,
    AutoAwesome as FeaturedStoryIcon,
    People as PeopleIcon,
    History as HistoryIcon,
    Badge as BadgeIcon,
    Map as MapIcon,
    HomeWork as AssociationIcon,
    Forum as ForumIcon,
    Translate as TranslateIcon,
    Cottage as VillageIcon,
    Route as RouteIcon,
    Diversity3 as FamilyIcon,
    Notifications as NotificationsIcon,
    Drafts as DraftsIcon,
    EmailOutlined as EmailIcon,
    Campaign as CampaignIcon,
    LocalActivity as LocalActivityIcon,
    Groups as GroupsIcon,
    Discount as CouponIcon,
    CardGiftcard as ReferralIcon,
    Timeline as CohortIcon,
    BarChart as BarChartIcon,
    AdminPanelSettings as RbacIcon,
    VpnKey as SessionIcon,
    Shield as ShieldIcon,
    SupportAgent as SupportIcon,
    Autorenew as JobIcon,
    EmojiEvents as EmojiEventsIcon,
    Casino as CasinoIcon,
    ToggleOn as ToggleOnIcon,
    ManageSearch as AuditIcon,
    Settings as SettingsIcon,
} from '@mui/icons-material';
import type { NavSection } from './types';

export const nartgoNavSections: NavSection[] = [
    // Her gün açılan alanlar: başlıksız, en üstte.
    {
        title: 'Kontrol Paneli', icon: <DashboardIcon />,
        items: [
            { text: 'Kontrol Paneli', icon: <DashboardIcon />, path: '/dashboard', allowedRoles: ['ADMIN', 'EVENT_ORGANIZATOR', 'EDITOR', 'ASSOCIATION'] },
        ],
    },
    {
        title: 'Etkinlikler', icon: <EventIcon />,
        allowedRoles: ['ADMIN', 'EVENT_ORGANIZATOR'],
        items: [
            { text: 'Tüm Etkinlikler', icon: <EventIcon />, path: '/events' },
            { text: 'Instagram Adayları', icon: <InstagramIcon />, path: '/events/instagram-candidates', allowedRoles: ['ADMIN'] },
            { text: 'Biletler', icon: <TicketIcon />, path: '/tickets' },
            { text: 'Salon ve Koltuk Planları', icon: <EventSeatIcon />, path: '/seat-templates' },
            { text: 'Etkinlik Kategorileri', icon: <EventCategoryIcon />, path: '/event-categories', allowedRoles: ['ADMIN'] },
        ],
    },
    {
        title: 'NartMusic', icon: <LibraryMusicIcon />,
        allowedRoles: ['ADMIN', 'MUSIC_ADMIN', 'MUSIC_EDITOR', 'RIGHTS_OFFICER'],
        items: [
            {
                text: 'Genel Bakış', icon: <LibraryMusicIcon />, path: '/music',
                tabs: [
                    { text: 'Genel Bakış', path: '/music' },
                    { text: 'Dinleme', path: '/music/listening' },
                ],
            },
            { text: 'Şarkılar', icon: <QueueMusicIcon />, path: '/music/works' },
            { text: 'Sanatçılar', icon: <MusicPersonsIcon />, path: '/music/persons' },
            {
                text: 'Albümler ve Listeler', icon: <MusicCollectionsIcon />, path: '/music/albums',
                tabs: [
                    { text: 'Albümler', path: '/music/albums' },
                    { text: 'Listeler', path: '/music/lists' },
                    { text: 'Kategoriler', path: '/music/genres' },
                ],
            },
            {
                text: 'İnceleme', icon: <MusicLyricScanIcon />, path: '/music/lyric-scan',
                tabs: [
                    { text: 'Bulunan Sözler', path: '/music/lyric-scan' },
                    { text: 'Topluluk Katkıları', path: '/music/contributions' },
                    { text: 'Dinleyici Listeleri', path: '/music/playlists' },
                ],
            },
        ],
    },
    {
        title: 'Kullanıcılar', icon: <PeopleIcon />,
        allowedRoles: ['ADMIN', 'ASSOCIATION'],
        items: [
            { text: 'Tüm Kullanıcılar', icon: <PeopleIcon />, path: '/users', allowedRoles: ['ADMIN'] },
            { text: 'Kullanıcı Hareketleri', icon: <HistoryIcon />, path: '/user-activity', allowedRoles: ['ADMIN'] },
            { text: 'Dernekler', icon: <AssociationIcon />, path: '/associations' },
            { text: 'Sohbet Odaları', icon: <ForumIcon />, path: '/community/rooms', allowedRoles: ['ADMIN'] },
            { text: 'Üye Kartları', icon: <BadgeIcon />, path: '/user-cards', allowedRoles: ['ADMIN'] },
            { text: 'NartLive Haritası', icon: <MapIcon />, path: '/nartlive/users', allowedRoles: ['ADMIN'] },
        ],
    },
    {
        title: 'Köy ve Sülale', icon: <VillageIcon />,
        allowedRoles: ['ADMIN', 'NART_VILLAGE_EDITOR'],
        items: [
            {
                text: 'Gelen İşler', icon: <FactCheckIcon />, path: '/heritage/desk',
                tabs: [
                    { text: 'Fotoğraf, Ses ve Duyurular', path: '/heritage/desk' },
                    { text: 'Köy Konumları', path: '/heritage/locations' },
                    { text: 'Editörün Gönderdikleri', path: '/heritage/editor-desk', allowedRoles: ['ADMIN'] },
                ],
            },
            { text: 'Köyler', icon: <VillageIcon />, path: '/heritage/villages' },
            { text: 'Sülale Atlası', icon: <FamilyIcon />, path: '/heritage/families' },
            { text: 'Göç Yolu', icon: <RouteIcon />, path: '/heritage/migration' },
            { text: 'Köy Editörleri', icon: <GroupsIcon />, path: '/heritage/village-editors', allowedRoles: ['ADMIN'] },
        ],
    },
    {
        title: 'İçerik', icon: <ContentIcon />, group: 'Yayın ve Ticaret',
        allowedRoles: ['ADMIN', 'EDITOR'],
        items: [
            { text: 'Editör Masası', icon: <EditorsDeskIcon />, path: '/editor-masasi' },
            {
                text: 'Yorumlar ve Başvurular', icon: <FactCheckIcon />, path: '/reading/comments', allowedRoles: ['ADMIN'],
                tabs: [
                    { text: 'Yorumlar', path: '/reading/comments' },
                    { text: 'Editör Başvuruları', path: '/reading/editor-applications' },
                ],
            },
            { text: 'Çerkesçe Cümleler', icon: <TranslateIcon />, path: '/phrases', allowedRoles: ['ADMIN'] },
            { text: 'Video Akışı Moderasyonu', icon: <FeedIcon />, path: '/feeds', allowedRoles: ['ADMIN'] },
            { text: 'Öne Çıkan Hikâyeler', icon: <FeaturedStoryIcon />, path: '/featured-stories', allowedRoles: ['ADMIN'] },
        ],
    },
    {
        title: 'İşletmeler', icon: <BusinessIcon />, group: 'Yayın ve Ticaret',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Tüm İşletmeler', icon: <BusinessIcon />, path: '/businesses' },
            { text: 'Sahiplenme Talepleri', icon: <FactCheckIcon />, path: '/business-claims' },
            { text: 'Ücretli Öne Çıkarma', icon: <StarIcon />, path: '/businesses/promotions' },
            { text: 'İşletme Kategorileri', icon: <CategoryIcon />, path: '/business-categories' },
        ],
    },
    {
        title: 'NartStore', icon: <StorefrontIcon />, group: 'Yayın ve Ticaret',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Mağaza Hareketleri', icon: <StorefrontIcon />, path: '/nartstore/activity' },
            {
                text: 'Satıcılar', icon: <SellerIcon />, path: '/nartstore-interest',
                tabs: [
                    { text: 'Başvurular', path: '/nartstore-interest' },
                    { text: 'Satıcı Daveti', path: '/nartstore/outreach' },
                ],
            },
            { text: 'Mağaza Kampanyaları', icon: <CampaignOfferIcon />, path: '/nartstore/campaigns' },
        ],
    },
    {
        title: 'Satış ve Finans', icon: <WalletIcon />, group: 'Yayın ve Ticaret',
        allowedRoles: ['ADMIN', 'EVENT_ORGANIZATOR'],
        items: [
            { text: 'Satış Özeti', icon: <TrendingUpIcon />, path: '/sales-command' },
            { text: 'Gelir ve Gider', icon: <WalletIcon />, path: '/finance/overview', allowedRoles: ['ADMIN'] },
            { text: 'Organizatör Ödemeleri', icon: <PayoutIcon />, path: '/finance/payouts', allowedRoles: ['ADMIN'] },
            { text: 'İadeler', icon: <RefundIcon />, path: '/finance/refunds', allowedRoles: ['ADMIN'] },
            { text: 'Ödeme Uyuşmazlıkları', icon: <MismatchIcon />, path: '/finance/reconciliation', allowedRoles: ['ADMIN'] },
            { text: 'Alt Üye İşyerleri (iyzico)', icon: <AccountBalanceIcon />, path: '/sub-merchants', allowedRoles: ['ADMIN'] },
        ],
    },
    {
        title: 'Bildirim ve E-posta', icon: <NotificationsIcon />, group: 'İletişim ve Büyüme',
        allowedRoles: ['ADMIN'],
        items: [
            {
                text: 'Telefon Bildirimleri', icon: <NotificationsIcon />, path: '/notifications',
                tabs: [
                    { text: 'Bildirimler', path: '/notifications' },
                    { text: 'Bildirim Takvimi', path: '/notification-calendar' },
                ],
            },
            { text: 'Bültenler', icon: <CampaignIcon />, path: '/bulletins' },
            {
                text: 'E-postalar', icon: <DraftsIcon />, path: '/manual-email',
                tabs: [
                    { text: 'E-posta Gönder', path: '/manual-email' },
                    { text: 'Şablonlar', path: '/email-templates' },
                    { text: 'Gönderim Kayıtları', path: '/email-logs' },
                ],
            },
        ],
    },
    {
        title: 'Kampanya ve Çekiliş', icon: <LocalActivityIcon />, group: 'İletişim ve Büyüme',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Kuponlar', icon: <CouponIcon />, path: '/growth/coupons' },
            { text: 'Davet Programı', icon: <ReferralIcon />, path: '/growth/referrals' },
            { text: 'Kullanıcı Grupları', icon: <GroupsIcon />, path: '/growth/segments' },
            {
                text: 'Çekilişler', icon: <CasinoIcon />, path: '/raffle',
                tabs: [
                    { text: 'Çekilişler', path: '/raffle' },
                    { text: 'Yayın Ekranı', path: '/event/raffle-live' },
                ],
            },
            { text: 'Puan ve Rozetler', icon: <EmojiEventsIcon />, path: '/gamification' },
        ],
    },
    {
        title: 'Raporlar', icon: <ReportsIcon />, group: 'İletişim ve Büyüme',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Yönetici Özeti', icon: <ExecutiveIcon />, path: '/executive' },
            {
                text: 'Uygulama Kullanımı', icon: <BarChartIcon />, path: '/engagement/product-analytics',
                tabs: [
                    { text: 'Ekranlar ve Düğmeler', path: '/engagement/product-analytics' },
                    { text: 'Giriş Sıklığı', path: '/engagement/login-frequency' },
                    { text: 'Dönüşüm Adımları', path: '/growth/funnel' },
                    { text: 'Mesajlaşma', path: '/engagement/messaging' },
                ],
            },
            {
                text: 'Geri Gelme ve Kayıp', icon: <CohortIcon />, path: '/growth/cohorts',
                tabs: [
                    { text: 'Geri Gelme Oranı', path: '/growth/cohorts' },
                    { text: 'Uzun Süredir Girmeyenler', path: '/engagement/inactive-users' },
                    { text: 'Kayıp Riski Taşıyanlar', path: '/growth/churn' },
                ],
            },
        ],
    },
    {
        title: 'Destek', icon: <SupportIcon />, group: 'Yönetim',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'İletişim Mesajları', icon: <EmailIcon />, path: '/support/contact' },
        ],
    },
    {
        title: 'Güvenlik', icon: <ShieldIcon />, group: 'Yönetim',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Roller ve Yetkiler', icon: <RbacIcon />, path: '/security/rbac' },
            { text: 'Aktif Oturumlar', icon: <SessionIcon />, path: '/security/sessions' },
            {
                text: 'Şüpheli Hareketler', icon: <ShieldIcon />, path: '/security/anomalies',
                tabs: [
                    { text: 'Hesap Hareketleri', path: '/security/anomalies' },
                    { text: 'Bilet Alımları', path: '/security/fraud' },
                ],
            },
        ],
    },
    {
        title: 'Sistem', icon: <SettingsIcon />, group: 'Yönetim',
        allowedRoles: ['ADMIN'],
        items: [
            { text: 'Ayarlar', icon: <SettingsIcon />, path: '/settings' },
            { text: 'Özellik Açma / Kapama', icon: <ToggleOnIcon />, path: '/feature-flags' },
            { text: 'Panel İşlem Geçmişi', icon: <AuditIcon />, path: '/audit-log' },
            {
                text: 'Arka Plan İşleri', icon: <JobIcon />, path: '/ops/jobs',
                tabs: [
                    { text: 'Zamanlanmış Görevler', path: '/ops/jobs' },
                    { text: 'İşlenemeyen Mesajlar', path: '/ops/dlq' },
                ],
            },
        ],
    },
];
