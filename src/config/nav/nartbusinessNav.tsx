/**
 * NartBusiness workspace navigasyonu.
 *
 * Eskiden bu 22 öğe, NartGo'nun kenar çubuğunda "NartBusiness" başlıklı tek
 * bir bölümde düz liste hâlindeydi — paneldeki en uzun bölümdü ve içindeki
 * hiçbir şey birbirinden ayrışmıyordu. Sekiz farklı sayfa aynı FactCheck
 * ikonunu paylaşıyordu, yani ikon da bir ayırt edici değildi.
 *
 * Burada aynı öğeler altı işlevsel alana bölündü: üyelik yaşam döngüsü,
 * topluluk moderasyonu, ticaret akışları, katalog bakımı ve sistem. Rol
 * filtreleri birebir korundu; değişen yalnızca gruplama ve ikonografi.
 */

import {
    SpaceDashboard as NbDashboardIcon,
    Balance as DecisionIcon,
    Campaign as BroadcastIcon,
    People as MembersIcon,
    VerifiedUser as VerificationIcon,
    Policy as PolicyIcon,
    WorkspacePremium as TierIcon,
    CorporateFare as PartnerOrgIcon,
    FactCheck as ModerationIcon,
    Forum as OpinionsIcon,
    QuestionAnswer as QuestionsIcon,
    Newspaper as NewsIcon,
    FormatQuote as TestimonialIcon,
    Redeem as PerkIcon,
    ShoppingCart as PurchasesIcon,
    MilitaryTech as AdvisorIcon,
    Badge as TalentIcon,
    Assignment as NeedIcon,
    Storefront as ListingIcon,
    Gavel as TenderIcon,
    WorkOutline as JobIcon,
    Handshake as IntroductionIcon,
    AltRoute as ReferralIcon,
    Category as SectorIcon,
    Badge as JobTitleIcon,
    AccountTree as ValueChainIcon,
    Share as ShareIcon,
    Hub as EmbeddingIcon,
    ManageSearch as AuditIcon,
    Email as EmailIcon,
    Login as LoginIcon,
    ReportProblem as DlqIcon,
    Settings as SettingsIcon,
    HourglassBottom as TrialIcon,
    PlaylistAddCheck as ShortlistIcon,
    Tune as OpsSettingsIcon,
    Autorenew as BillingIcon,
    MarkEmailRead as DigestIcon,
    TrendingUp as ConversionIcon,
} from '@mui/icons-material';
import type { NavSection } from './types';

/** Yönetim rolleri — komite üyesi bu sayfaları görmez. */
const NB_MANAGE = ['ADMIN', 'NB_ADMIN', 'NB_CO_ADMIN'];
/** Moderasyon rolleri — komite üyesi dahil. */
const NB_MODERATE = ['ADMIN', 'NB_ADMIN', 'NB_CO_ADMIN', 'NB_COMMITTEE'];

export const nartbusinessNavSections: NavSection[] = [
    {
        title: 'Genel',
        items: [
            { text: 'Kontrol Paneli', icon: <NbDashboardIcon />, path: '/nartbusiness/dashboard' },
            // Kontrol paneli "bugün ne oluyor" der; karar panosu tek bir soruyu
            // cevaplar: denemeyi/fiyatı değiştirmeli miyiz. Ayrı duruyor ki o
            // soru günlük gürültünün içinde kaybolmasın.
            { text: 'Karar Panosu', icon: <DecisionIcon />, path: '/nartbusiness/decision-board', allowedRoles: NB_MANAGE },
            { text: 'Dönüşüm Panosu', icon: <ConversionIcon />, path: '/nartbusiness/conversion-board', allowedRoles: NB_MANAGE },
            // Karar panosu teşhis, duyuru tedavi: 71 üyenin 56'sında kayıtlı
            // cihaz yok, yani bu kitleye ulaşmanın yolu e-posta. İkisi yan yana
            // duruyor ki "kimse açmamış" sayısını gören kişi ne yapacağını
            // aynı ekranda bulsun.
            { text: 'Toplu Duyuru', icon: <BroadcastIcon />, path: '/nartbusiness/broadcast', allowedRoles: NB_MANAGE },
        ],
    },
    {
        title: 'Üyelik',
        items: [
            { text: 'Üyeler', icon: <MembersIcon />, path: '/nartbusiness/members' },
            { text: 'Deneme Takibi', icon: <TrialIcon />, path: '/nartbusiness/trial-center', allowedRoles: NB_MODERATE },
            { text: 'Doğrulama Kuyruğu', icon: <VerificationIcon />, path: '/nartbusiness/verification' },
            { text: 'Belge Politikaları', icon: <PolicyIcon />, path: '/nartbusiness/verification-policies', allowedRoles: NB_MANAGE },
            { text: 'Üyelik Tipleri', icon: <TierIcon />, path: '/nartbusiness/tiers', allowedRoles: NB_MANAGE },
            { text: 'Üyelik Süreleri & Ödemeler', icon: <BillingIcon />, path: '/nartbusiness/billing', allowedRoles: NB_MANAGE },
            { text: 'Kurumlar', icon: <PartnerOrgIcon />, path: '/nartbusiness/partner-orgs', allowedRoles: NB_MANAGE },
            // Üyeden üyeye ayrıcalık: ekip telefonda toplar, teyit eder.
            { text: 'Üye Ayrıcalıkları', icon: <PerkIcon />, path: '/nartbusiness/perks', allowedRoles: NB_MODERATE },
            // Alım listesi: ekip telefonda "düzenli ne alıyorsunuz?" diye sorar.
            { text: 'Alım Listesi', icon: <PurchasesIcon />, path: '/nartbusiness/purchases', allowedRoles: NB_MODERATE },
            // Ağabey katmanı: rolü yalnız ekip verir, açık sitede tanıtılır.
            { text: 'Kurucu Danışmanlar', icon: <AdvisorIcon />, path: '/nartbusiness/advisors', allowedRoles: NB_MANAGE },
        ],
    },
    {
        title: 'Topluluk Moderasyonu',
        items: [
            { text: 'Moderasyon Kuyruğu', icon: <ModerationIcon />, path: '/nartbusiness/moderation', allowedRoles: NB_MODERATE },
            { text: 'Üye Görüşleri', icon: <OpinionsIcon />, path: '/nartbusiness/market-opinions', allowedRoles: NB_MODERATE },
            { text: 'Topluluk Soruları', icon: <QuestionsIcon />, path: '/nartbusiness/questions', allowedRoles: NB_MODERATE },
            { text: 'Piyasa Haberleri', icon: <NewsIcon />, path: '/nartbusiness/market-news', allowedRoles: NB_MODERATE },
            { text: 'Referanslar', icon: <TestimonialIcon />, path: '/nartbusiness/testimonials', allowedRoles: NB_MANAGE },
        ],
    },
    {
        title: 'Ticaret & Fırsatlar',
        items: [
            { text: 'İhtiyaç Formları', icon: <NeedIcon />, path: '/nartbusiness/need-intakes', allowedRoles: NB_MANAGE },
            // CV havuzu Faz 0: nartgo.net/is-ariyorum başvuruları.
            { text: 'Aday Havuzu', icon: <TalentIcon />, path: '/nartbusiness/talent', allowedRoles: NB_MANAGE },
            { text: 'İlanlar (Talep/Arz)', icon: <ListingIcon />, path: '/nartbusiness/listings', allowedRoles: NB_MODERATE },
            { text: 'İhaleler', icon: <TenderIcon />, path: '/nartbusiness/tenders', allowedRoles: NB_MANAGE },
            { text: 'Haftalık İhale Seçkisi', icon: <ShortlistIcon />, path: '/nartbusiness/weekly-shortlist', allowedRoles: NB_MANAGE },
            { text: 'Bülten', icon: <DigestIcon />, path: '/nartbusiness/weekly-digest', allowedRoles: NB_MANAGE },
            { text: 'Pozisyon İlanları', icon: <JobIcon />, path: '/nartbusiness/jobs', allowedRoles: NB_MODERATE },
            { text: 'Tanıştırmalar', icon: <IntroductionIcon />, path: '/nartbusiness/introductions', allowedRoles: NB_MANAGE },
            // Üç ayrı yönlendirme var ve üçü farklı iş: ihale bildirimlerinin
            // sonucu, bir ilanın belirli bir üyeye elle gönderilmesi ve üyenin
            // üyeye geçirdiği iş. Menüde hepsi "Yönlendirmeler" diye dururken
            // hangisinin hangisi olduğu tıklamadan anlaşılmıyordu.
            { text: 'İhale Yönlendirmeleri', icon: <ReferralIcon />, path: '/nartbusiness/tender-referrals', allowedRoles: NB_MANAGE },
            { text: 'İlan Yönlendirmeleri', icon: <ReferralIcon />, path: '/nartbusiness/listing-referrals', allowedRoles: NB_MANAGE },
            { text: 'İş Yönlendirmeleri', icon: <ReferralIcon />, path: '/nartbusiness/referrals', allowedRoles: NB_MODERATE },
        ],
    },
    {
        title: 'Katalog',
        allowedRoles: NB_MANAGE,
        items: [
            { text: 'Sektör Katalogu', icon: <SectorIcon />, path: '/nartbusiness/sectors' },
            { text: 'Ünvan Katalogu', icon: <JobTitleIcon />, path: '/nartbusiness/job-titles' },
            { text: 'Sektör Değer Zinciri', icon: <ValueChainIcon />, path: '/nartbusiness/value-chain' },
        ],
    },
    {
        // Bölüm seviyesinde kısıt yok: "Ayarlar" her role açık olmalı,
        // kısıt tek tek analitik/sistem öğelerinde.
        title: 'Analitik & Sistem',
        items: [
            { text: 'Paylaşım Analitikleri', icon: <ShareIcon />, path: '/nartbusiness/share-analytics', allowedRoles: NB_MANAGE },
            { text: 'Eşleştirme İşleri (AI)', icon: <EmbeddingIcon />, path: '/nartbusiness/embedding-jobs', allowedRoles: NB_MANAGE },
            { text: 'İşlem Kayıtları', icon: <AuditIcon />, path: '/nartbusiness/audit', allowedRoles: NB_MANAGE },
            { text: 'E-posta Kayıtları', icon: <EmailIcon />, path: '/nartbusiness/email-logs', allowedRoles: NB_MANAGE },
            { text: 'Giriş Kayıtları', icon: <LoginIcon />, path: '/nartbusiness/login-logs', allowedRoles: NB_MANAGE },
            { text: 'Başarısız Mesajlar', icon: <DlqIcon />, path: '/nartbusiness/dlq', allowedRoles: NB_MANAGE },
            { text: 'Operasyon Ayarları', icon: <OpsSettingsIcon />, path: '/nartbusiness/ops-settings', allowedRoles: NB_MANAGE },
            { text: 'Ayarlar', icon: <SettingsIcon />, path: '/settings' },
        ],
    },
];
