import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { SnackbarProvider } from 'notistack';
import { theme } from './theme/index';
import Layout from './components/Layout';
import { ConfirmHost } from './components/Feedback/confirm';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Users = lazy(() => import('./pages/Users'));
const UserDetails = lazy(() => import('./pages/Users/UserDetails'));
const UserActivity = lazy(() => import('./pages/Users/UserActivity'));
const NartLiveUsers = lazy(() => import('./pages/NartLive/NartLiveUsers'));
const ContactInbox = lazy(() => import('./pages/ContactInbox/ContactInbox'));
const MessagingInsights = lazy(() => import('./pages/Messaging/MessagingInsights'));
const HeritageLocations = lazy(() => import('./pages/HeritageLocations/HeritageLocations'));
const HeritageFamilies = lazy(() => import('./pages/HeritageFamilies/HeritageFamilies'));
const HeritageEditorDesk = lazy(() => import('./pages/HeritageEditorDesk/HeritageEditorDesk'));
const HeritageAnnouncements = lazy(() => import('./pages/HeritageAnnouncements/HeritageAnnouncements'));
const HeritageVoices = lazy(() => import('./pages/HeritageVoices/HeritageVoices'));
const HeritagePhotos = lazy(() => import('./pages/HeritagePhotos/HeritagePhotos'));
const HeritageMigration = lazy(() => import('./pages/HeritageMigration/HeritageMigration'));
const HeritageVillageEditors = lazy(() => import('./pages/HeritageVillageEditors/HeritageVillageEditors'));
const GroupRooms = lazy(() => import('./pages/GroupRooms/GroupRooms'));
const Phrases = lazy(() => import('./pages/Phrases/Phrases'));
const HeritageDesk = lazy(() => import('./pages/HeritageDesk/HeritageDesk'));
const NartMusicOverview = lazy(() => import('./pages/NartMusic/NartMusicOverview'));
const NartMusicWorks = lazy(() => import('./pages/NartMusic/NartMusicWorks'));
const NartMusicWorkEdit = lazy(() => import('./pages/NartMusic/NartMusicWorkEdit'));
const NartMusicContributions = lazy(() => import('./pages/NartMusic/NartMusicContributions'));
const NartMusicTiming = lazy(() => import('./pages/NartMusic/timing/NartMusicTiming'));
const NartMusicCollections = lazy(() => import('./pages/NartMusic/NartMusicCollections'));
const NartMusicAlbums = lazy(() => import('./pages/NartMusic/NartMusicAlbums'));
const NartMusicLists = lazy(() => import('./pages/NartMusic/NartMusicLists'));
const NartMusicCollection = lazy(() => import('./pages/NartMusic/NartMusicCollection'));
const NartMusicLyricScan = lazy(() => import('./pages/NartMusic/NartMusicLyricScan'));
const NartMusicPlaylists = lazy(() => import('./pages/NartMusic/NartMusicPlaylists'));
const NartMusicListening = lazy(() => import('./pages/NartMusic/NartMusicListening'));
const NartMusicListenerDetail = lazy(() => import('./pages/NartMusic/NartMusicListenerDetail'));
const NartMusicSongListening = lazy(() => import('./pages/NartMusic/NartMusicSongListening'));
const NartMusicGenres = lazy(() => import('./pages/NartMusic/NartMusicGenres'));
const NartMusicPersons = lazy(() => import('./pages/NartMusic/NartMusicPersons'));
const NartMusicAlbumUpload = lazy(() => import('./pages/NartMusic/NartMusicAlbumUpload'));
const NartMusicImport = lazy(() => import('./pages/NartMusic/NartMusicImport'));
const HeritageVillages = lazy(() => import('./pages/HeritageVillages/HeritageVillages'));
const NbAuditLog = lazy(() => import('./pages/NartBusiness/NbAuditLog'));
const NbEmailLogs = lazy(() => import('./pages/NartBusiness/NbEmailLogs'));
const NbLoginLogs = lazy(() => import('./pages/NartBusiness/NbLoginLogs'));
const Login = lazy(() => import('./pages/Login'));
import PrivateRoute from './components/PrivateRoute';
import { useAuthStore } from './store/authStore';
import { normalizeRole } from './config/roles';
import { getLandingPath, NARTBUSINESS_ENABLED } from './config/workspaces';
const WorkspaceSelect = lazy(() => import('./pages/WorkspaceSelect'));
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const InstagramCandidates = lazy(() => import('./pages/Events/InstagramCandidates'));
const EditorMasasi = lazy(() => import('./pages/EditorMasasi/EditorMasasi'));
import { useParams as useParams360 } from 'react-router-dom';
// import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
const Businesses = lazy(() => import('./pages/Businesses/Businesses'));
const BusinessDetails = lazy(() => import('./pages/Businesses/BusinessDetails'));
const BusinessCreate = lazy(() => import('./pages/Businesses/BusinessCreate'));
const BusinessClaims = lazy(() => import('./pages/Businesses/BusinessClaims'));
const BusinessPromotions = lazy(() => import('./pages/Businesses/BusinessPromotions'));
const BusinessCategories = lazy(() => import('./pages/BusinessCategories/BusinessCategories'));
const FeaturedStories = lazy(() => import('./pages/FeaturedStories/FeaturedStories'));
const UserCards = lazy(() => import('./pages/UserCards/UserCards'));
const NartStoreInterest = lazy(() => import('./pages/NartStoreInterest/NartStoreInterest'));
const StoreActivity = lazy(() => import('./pages/NartStore/StoreActivity'));
const SellerOutreach = lazy(() => import('./pages/NartStore/SellerOutreach'));
const StoreCampaigns = lazy(() => import('./pages/NartStore/StoreCampaigns'));
const FeatureFlags = lazy(() => import('./pages/FeatureFlags/FeatureFlags'));
const Events = lazy(() => import('./pages/Events/Events'));
const EventCategories = lazy(() => import('./pages/EventCategories/EventCategories'));
const AssociationDetails = lazy(() => import('./pages/Associations/AssociationDetails'));
const Associations = lazy(() => import('./pages/Associations/Associations'));
const AssociationCreatePage = lazy(() => import('./pages/Associations/AssociationCreatePage'));
const PhoneNotifications = lazy(() => import('./pages/Notifications/broadcast/PhoneNotifications'));
const NotificationComposer = lazy(() => import('./pages/Notifications/broadcast/NotificationComposer'));
const NotificationDetail = lazy(() => import('./pages/Notifications/broadcast/NotificationDetail'));
const ManualEmailSender = lazy(() => import('./pages/ManualEmail/ManualEmailSender'));
const EmailLogs = lazy(() => import('./pages/ManualEmail/EmailLogs'));
const EmailTemplateEditor = lazy(() => import('./pages/ManualEmail/EmailTemplateEditor'));
const TicketCreationPage = lazy(() => import('./pages/Tickets/TicketCreationPage'));
const RaffleLivePage = lazy(() => import('./pages/Event/RaffleLivePage'));
const FeedVideos = lazy(() => import('./pages/Feeds/FeedVideos'));
const Bulletins = lazy(() => import('./pages/Bulletins/Bulletins'));
const ContentDetail = lazy(() => import('./pages/Content/ContentDetail'));
const ArticleComments = lazy(() => import('./pages/Reading/ArticleComments'));
const EditorApplications = lazy(() => import('./pages/Reading/EditorApplications'));
const ContentEditor = lazy(() => import('./pages/Content/ContentEditor'));
const GamificationSettings = lazy(() => import('./pages/Gamification/GamificationSettings'));
const RaffleCampaigns = lazy(() => import('./pages/Raffle/RaffleCampaigns'));
const SubMerchants = lazy(() => import('./pages/SubMerchants/SubMerchants'));
const SubMerchantForm = lazy(() => import('./pages/SubMerchants/SubMerchantForm'));
const SubMerchantDetails = lazy(() => import('./pages/SubMerchants/SubMerchantDetails'));
const SalesCommandCenter = lazy(() => import('./pages/SalesCommandCenter/SalesCommandCenter'));
const SeatMapLive = lazy(() => import('./pages/SeatMap/SeatMapLive'));
const NotificationCalendar = lazy(() => import('./pages/NotificationCalendar/NotificationCalendar'));
const OwnedEvent = lazy(() => import('./pages/EventConsole/OwnedEvent'));
const EventConsole = lazy(() => import('./pages/EventConsole/EventConsole'));
const SeatTemplateList = lazy(() => import('./pages/SeatTemplates/SeatTemplateList'));
const SeatTemplateWizard = lazy(() => import('./pages/SeatTemplates/SeatTemplateWizard'));
const Settings = lazy(() => import('./pages/Settings'));
const AuditLog = lazy(() => import('./pages/AuditLog/AuditLog'));
const TicketManagement = lazy(() => import('./pages/Tickets/TicketManagement'));
const ExecutiveDashboard = lazy(() => import('./pages/Executive/ExecutiveDashboard'));
const FinanceOverview = lazy(() => import('./pages/FinanceOverview/FinanceOverview'));
const Reconciliation = lazy(() => import('./pages/Reconciliation/Reconciliation'));
const Payouts = lazy(() => import('./pages/Payouts/Payouts'));
const Refunds = lazy(() => import('./pages/Refunds/Refunds'));
const DeadLetterQueue = lazy(() => import('./pages/DeadLetterQueue/DeadLetterQueue'));
const JobMonitor = lazy(() => import('./pages/JobMonitor/JobMonitor'));
const Segments = lazy(() => import('./pages/Segments/Segments'));
const Cohorts = lazy(() => import('./pages/Cohorts/Cohorts'));
const FunnelAnalytics = lazy(() => import('./pages/FunnelAnalytics/FunnelAnalytics'));
const Coupons = lazy(() => import('./pages/Coupons/Coupons'));
const Referrals = lazy(() => import('./pages/Referrals/Referrals'));
const RbacMatrix = lazy(() => import('./pages/RbacMatrix/RbacMatrix'));
const ActiveSessions = lazy(() => import('./pages/ActiveSessions/ActiveSessions'));
const AnomalyDetector = lazy(() => import('./pages/AnomalyDetector/AnomalyDetector'));
const FraudDetection = lazy(() => import('./pages/FraudDetection/FraudDetection'));
const ChurnRisk = lazy(() => import('./pages/ChurnRisk/ChurnRisk'));
const InactiveUsers = lazy(() => import('./pages/EngagementAnalytics/InactiveUsers'));
const LoginFrequency = lazy(() => import('./pages/EngagementAnalytics/LoginFrequency'));
const ProductAnalytics = lazy(() => import('./pages/EngagementAnalytics/ProductAnalytics'));
const NbDashboard = lazy(() => import('./pages/NartBusiness/NbDashboard'));
const NbDecisionBoard = lazy(() => import('./pages/NartBusiness/NbDecisionBoard'));
const NbBroadcast = lazy(() => import('./pages/NartBusiness/NbBroadcast'));
const NbMembers = lazy(() => import('./pages/NartBusiness/NbMembers'));
const NbMemberDetail = lazy(() => import('./pages/NartBusiness/NbMemberDetail'));
const NbVerificationQueue = lazy(() => import('./pages/NartBusiness/NbVerificationQueue'));
const NbVerificationPolicies = lazy(() => import('./pages/NartBusiness/NbVerificationPolicies'));
const NbPartnerOrgs = lazy(() => import('./pages/NartBusiness/NbPartnerOrgs'));
const NbSectors = lazy(() => import('./pages/NartBusiness/NbSectors'));
const NbJobTitles = lazy(() => import('./pages/NartBusiness/NbJobTitles'));
const NbTierManagement = lazy(() => import('./pages/NartBusiness/NbTierManagement'));
const NbValueChain = lazy(() => import('./pages/NartBusiness/NbValueChain'));
const NbEmbeddingJobs = lazy(() => import('./pages/NartBusiness/NbEmbeddingJobs'));
const NbModerationQueue = lazy(() => import('./pages/NartBusiness/NbModerationQueue'));
const NbIntroductions = lazy(() => import('./pages/NartBusiness/NbIntroductions'));
const NbTenders = lazy(() => import('./pages/NartBusiness/NbTenders'));
const NbTrialCenter = lazy(() => import('./pages/NartBusiness/NbTrialCenter'));
const NbWeeklyShortlist = lazy(() => import('./pages/NartBusiness/NbWeeklyShortlist'));
const NbOpsSettings = lazy(() => import('./pages/NartBusiness/NbOpsSettings'));
const NbBilling = lazy(() => import('./pages/NartBusiness/NbBilling'));
const NbWeeklyDigest = lazy(() => import('./pages/NartBusiness/NbWeeklyDigest'));
const NbConversionBoard = lazy(() => import('./pages/NartBusiness/NbConversionBoard'));
const NbTenderReferrals = lazy(() => import('./pages/NartBusiness/NbTenderReferrals'));
const NbDlqPanel = lazy(() => import('./pages/NartBusiness/NbDlqPanel'));
const NbShareAnalytics = lazy(() => import('./pages/NartBusiness/NbShareAnalytics'));
const NbTestimonials = lazy(() => import('./pages/NartBusiness/NbTestimonials'));
const NbMemberPerks = lazy(() => import('./pages/NartBusiness/NbMemberPerks'));
const NbRegularPurchases = lazy(() => import('./pages/NartBusiness/NbRegularPurchases'));
const NbFoundingAdvisors = lazy(() => import('./pages/NartBusiness/NbFoundingAdvisors'));
const NbTalentPool = lazy(() => import('./pages/NartBusiness/NbTalentPool'));
const NbMarketOpinions = lazy(() => import('./pages/NartBusiness/NbMarketOpinions'));
const NbMarketNews = lazy(() => import('./pages/NartBusiness/NbMarketNews'));
const NbJobModeration = lazy(() => import('./pages/NartBusiness/NbJobModeration'));
const NbListingModeration = lazy(() => import('./pages/NartBusiness/NbListingModeration'));
const NbNeedIntakes = lazy(() => import('./pages/NartBusiness/NbNeedIntakes'));
const NbListingReferrals = lazy(() => import('./pages/NartBusiness/NbListingReferrals'));
const NbReferralModeration = lazy(() => import('./pages/NartBusiness/NbReferralModeration'));
const NbQuestionModeration = lazy(() => import('./pages/NartBusiness/NbQuestionModeration'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
    },
  },
});

const routerBasename =
  import.meta.env.BASE_URL === '/'
    ? undefined
    : import.meta.env.BASE_URL.replace(/\/$/, '');

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <SnackbarProvider maxSnack={3}>
          <CssBaseline />
          <ConfirmHost />
          <BrowserRouter basename={routerBasename}>
            <Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>Yükleniyor...</div>}>
              <Routes>
              <Route path="/login" element={<Login />} />

              {/* Panel seçimi — NartBusiness kapalıyken doğrudan NartGo/NartMusic'e yönlenir */}
              <Route path="/workspace" element={<PrivateRoute>{NARTBUSINESS_ENABLED ? <WorkspaceSelect /> : <RoleLanding />}</PrivateRoute>} />

              {/* SeatMap standalone — Layout'suz, etkinlik sayfasındaki Koltuk Planı bölümünden çağrılır */}
              <Route path="/events/:eventId/seat-map/embed" element={<PrivateRoute><SeatMapLive /></PrivateRoute>} />

              <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
                <Route index element={<RoleLanding />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="executive" element={<ExecutiveDashboard />} />
                <Route path="finance/overview" element={<FinanceOverview />} />
                <Route path="finance/reconciliation" element={<Reconciliation />} />
                <Route path="finance/payouts" element={<Payouts />} />
                <Route path="finance/refunds" element={<Refunds />} />
                <Route path="ops/dlq" element={<DeadLetterQueue />} />
                <Route path="ops/jobs" element={<JobMonitor />} />
                <Route path="growth/segments" element={<Segments />} />
                <Route path="growth/cohorts" element={<Cohorts />} />
                <Route path="growth/funnel" element={<FunnelAnalytics />} />
                <Route path="growth/coupons" element={<Coupons />} />
                <Route path="growth/referrals" element={<Referrals />} />
                <Route path="security/rbac" element={<RbacMatrix />} />
                <Route path="security/sessions" element={<ActiveSessions />} />
                <Route path="security/anomalies" element={<AnomalyDetector />} />
                <Route path="security/fraud" element={<FraudDetection />} />
                <Route path="growth/churn" element={<ChurnRisk />} />

                {/* Kullanıcı Etkileşimi */}
                <Route path="engagement/inactive-users" element={<InactiveUsers />} />
                <Route path="engagement/login-frequency" element={<LoginFrequency />} />
                <Route path="engagement/product-analytics" element={<ProductAnalytics />} />

                <Route path="devices" element={<Navigate to="/users" replace />} />
                <Route path="notifications" element={<PhoneNotifications />} />
                <Route path="notifications/new" element={<NotificationComposer />} />
                <Route path="notifications/:id" element={<NotificationDetail />} />
                <Route path="notifications/:id/edit" element={<NotificationComposer />} />
                <Route path="manual-email" element={<ManualEmailSender />} />
                <Route path="email-templates" element={<EmailTemplateEditor />} />
                <Route path="email-logs" element={<EmailLogs />} />
                <Route path="feeds" element={<FeedVideos />} />
                <Route path="bulletins" element={<Bulletins />} />
                <Route path="content" element={<Navigate to="/editor-masasi?tab=makaleler" replace />} />
                <Route path="content/ingest" element={<Navigate to="/editor-masasi?tab=kaynak" replace />} />
                <Route path="reading/comments" element={<ArticleComments />} />
                <Route path="reading/editor-applications" element={<EditorApplications />} />
                <Route path="content/new" element={<ContentEditor />} />
                <Route path="content/:id" element={<ContentDetail />} />
                <Route path="content/:id/edit" element={<ContentEditor />} />
                <Route path="users" element={<Users />} />
                <Route path="user-activity" element={<UserActivity />} />
                <Route path="nartlive/users" element={<NartLiveUsers />} />
                <Route path="support/contact" element={<ContactInbox />} />
                <Route path="engagement/messaging" element={<MessagingInsights />} />
                <Route path="heritage/locations" element={<HeritageLocations />} />
                <Route path="heritage/villages" element={<HeritageVillages />} />
                <Route path="heritage/families" element={<HeritageFamilies />} />
                <Route path="heritage/editor-desk" element={<HeritageEditorDesk />} />
                <Route path="heritage/announcements" element={<HeritageAnnouncements />} />
                <Route path="heritage/voices" element={<HeritageVoices />} />
                <Route path="heritage/photos" element={<HeritagePhotos />} />
                <Route path="heritage/migration" element={<HeritageMigration />} />
                <Route path="heritage/village-editors" element={<HeritageVillageEditors />} />
                <Route path="community/rooms" element={<GroupRooms />} />
                <Route path="phrases" element={<Phrases />} />
                <Route path="heritage/desk" element={<HeritageDesk />} />
                <Route path="music" element={<NartMusicOverview />} />
                <Route path="music/works" element={<NartMusicWorks />} />
                <Route path="music/works/aktar" element={<NartMusicImport />} />
                <Route path="music/works/:id" element={<NartMusicWorkEdit />} />
                <Route path="music/contributions" element={<NartMusicContributions />} />
                <Route path="music/albums/yeni" element={<NartMusicAlbumUpload />} />
                <Route path="music/albums" element={<NartMusicAlbums />} />
                <Route path="music/albums/:id" element={<NartMusicCollection section="albums" />} />
                <Route path="music/lists" element={<NartMusicLists />} />
                <Route path="music/lists/:id" element={<NartMusicCollection section="lists" />} />
                <Route path="music/collections" element={<NartMusicCollections />} />
                <Route path="music/lyric-scan" element={<NartMusicLyricScan />} />
                <Route path="music/playlists" element={<NartMusicPlaylists />} />
                <Route path="music/genres" element={<NartMusicGenres />} />
                <Route path="music/listening" element={<NartMusicListening />} />
                <Route path="music/listening/dinleyici/:userId" element={<NartMusicListenerDetail />} />
                <Route path="music/listening/sarki/:workId" element={<NartMusicSongListening />} />
                {/* Eski "Erişim ve Dinleme" adresi; yer imleri kırılmasın. */}
                <Route path="music/access" element={<Navigate to="/music/listening" replace />} />
                <Route path="music/persons" element={<NartMusicPersons />} />
                <Route path="music/recordings/:id/timing" element={<NartMusicTiming />} />
                <Route path="users/:id" element={<UserDetails />} />
                {/* 360° ayrı bir sayfaydı ve içeriğinin dördü kullanıcı
                    detayında zaten vardı; benzersiz olan ticari özet oraya
                    taşındı. Rota korunuyor ki eski yer imleri kırılmasın. */}
                <Route path="users/:id/360" element={<User360Redirect />} />
                <Route path="businesses" element={<Businesses />} />
                <Route path="businesses/new" element={<BusinessCreate />} />
                <Route path="businesses/:id" element={<BusinessDetails />} />
                <Route path="business-claims" element={<BusinessClaims />} />
                <Route path="businesses/promotions" element={<BusinessPromotions />} />
                <Route path="business-categories" element={<BusinessCategories />} />
                <Route path="featured-stories" element={<FeaturedStories />} />
                <Route path="user-cards" element={<UserCards />} />
                <Route path="nartstore-interest" element={<NartStoreInterest />} />
                <Route path="nartstore/activity" element={<StoreActivity />} />
                <Route path="nartstore/outreach" element={<SellerOutreach />} />
                <Route path="nartstore/campaigns" element={<StoreCampaigns />} />
                <Route path="feature-flags" element={<FeatureFlags />} />
                <Route path="events" element={<Events />} />
                <Route path="my-events" element={<Events ownerOnly />} />
                <Route path="my-events/:eventId" element={<OwnedEvent />} />
                <Route path="events/:eventId" element={<EventConsole />} />
                {/* Eski adresler: e-posta, Telegram ve yer imi bağlantıları */}
                <Route path="event-console/:eventId" element={<EventRedirect />} />
                {/* Kaldırılan sayfalar (docs/plan/admin-panel-yenileme.md): eski yer imleri yaşayan karşılığına gider. */}
                <Route path="sales-command" element={<SalesCommandCenter />} />
                <Route path="venue-inventory" element={<Navigate to="/seat-templates" replace />} />
                <Route path="box-office" element={<Navigate to="/events" replace />} />
                <Route path="settlement-finance" element={<Navigate to="/finance/payouts" replace />} />
                <Route path="gate-ops" element={<GateOpsRedirect />} />
                <Route path="customer-support" element={<Navigate to="/tickets" replace />} />
                <Route path="campaign-engine" element={<Navigate to="/growth/coupons" replace />} />
                <Route path="associations" element={<Associations />} />
                <Route path="associations/new" element={<AssociationCreatePage />} />
                <Route path="event-operations" element={<Navigate to="/events" replace />} />
                <Route path="event-operations/:eventId" element={<EventRedirect />} />
                <Route path="event-categories" element={<EventCategories />} />
                <Route path="events/instagram-candidates" element={<InstagramCandidates />} />
                <Route path="editor-masasi" element={<EditorMasasi />} />
                <Route path="icerik-merkezi" element={<Navigate to="/editor-masasi?tab=projeler" replace />} />
                {/* Eski adresler Editör Masası sekmelerine (yer imleri, bildirim bağlantıları). */}
                <Route path="editors-desk" element={<Navigate to="/editor-masasi?tab=plan" replace />} />
                <Route path="instagram-queue" element={<Navigate to="/editor-masasi?tab=paylasim" replace />} />
                <Route path="instagram-analytics" element={<Navigate to="/editor-masasi?tab=hesap" replace />} />
                <Route path="event/raffle-live" element={<RaffleLivePage />} />
                <Route path="event-creation" element={<TicketCreationPage />} />
                <Route path="event-creation/:eventId" element={<EventSetupRoute />} />
                <Route path="tickets" element={<TicketManagement />} />
                <Route path="notification-calendar" element={<NotificationCalendar />} />
                <Route path="seat-templates" element={<SeatTemplateList />} />
                <Route path="seat-templates/new" element={<SeatTemplateWizard />} />
                <Route path="events/:eventId/seat-map" element={<SeatMapLive />} />
                <Route path="associations/:associationId/:ownerId" element={<AssociationDetails />} />
                <Route path="gamification" element={<GamificationSettings />} />
                <Route path="raffle" element={<RaffleCampaigns />} />
                <Route path="sub-merchants" element={<SubMerchants />} />
                <Route path="sub-merchants/new" element={<SubMerchantForm />} />
                <Route path="sub-merchants/:id/edit" element={<SubMerchantForm />} />
                <Route path="sub-merchants/:id" element={<SubMerchantDetails />} />
                <Route path="settings" element={<Settings />} />
                <Route path="audit-log" element={<AuditLog />} />
                <Route path="analytics" element={<Navigate to="/dashboard" replace />} />
                {/* NartBusiness — geçici olarak kapalıyken tüm adresler NartGo/NartMusic inişine yönlenir */}
                {!NARTBUSINESS_ENABLED ? (
                  <Route path="nartbusiness/*" element={<RoleLanding />} />
                ) : (
                  <>
                {/* NartBusiness (Sprint 7) */}
                <Route path="nartbusiness/dashboard" element={<NbDashboard />} />
                <Route path="nartbusiness/decision-board" element={<NbDecisionBoard />} />
                <Route path="nartbusiness/broadcast" element={<NbBroadcast />} />
                <Route path="nartbusiness/audit" element={<NbAuditLog />} />
                <Route path="nartbusiness/email-logs" element={<NbEmailLogs />} />
                <Route path="nartbusiness/login-logs" element={<NbLoginLogs />} />
                <Route path="nartbusiness/members" element={<NbMembers />} />
                <Route
                  path="nartbusiness/members/:memberId"
                  element={<NbMemberDetail />}
                />
                <Route path="nartbusiness/verification" element={<NbVerificationQueue />} />
                <Route path="nartbusiness/verification-policies" element={<NbVerificationPolicies />} />
                <Route path="nartbusiness/sectors" element={<NbSectors />} />
                <Route path="nartbusiness/partner-orgs" element={<NbPartnerOrgs />} />
                <Route path="nartbusiness/job-titles" element={<NbJobTitles />} />
                <Route path="nartbusiness/tiers" element={<NbTierManagement />} />
                <Route path="nartbusiness/value-chain" element={<NbValueChain />} />
                <Route path="nartbusiness/embedding-jobs" element={<NbEmbeddingJobs />} />
                <Route path="nartbusiness/moderation" element={<NbModerationQueue />} />
                <Route path="nartbusiness/introductions" element={<NbIntroductions />} />
                <Route path="nartbusiness/tenders" element={<NbTenders />} />
                <Route path="nartbusiness/trial-center" element={<NbTrialCenter />} />
                <Route path="nartbusiness/weekly-shortlist" element={<NbWeeklyShortlist />} />
                <Route path="nartbusiness/ops-settings" element={<NbOpsSettings />} />
                <Route path="nartbusiness/billing" element={<NbBilling />} />
                <Route path="nartbusiness/weekly-digest" element={<NbWeeklyDigest />} />
                <Route path="nartbusiness/conversion-board" element={<NbConversionBoard />} />
                <Route path="nartbusiness/tender-referrals" element={<NbTenderReferrals />} />
                <Route path="nartbusiness/dlq" element={<NbDlqPanel />} />
                <Route path="nartbusiness/share-analytics" element={<NbShareAnalytics />} />
                <Route path="nartbusiness/testimonials" element={<NbTestimonials />} />
                <Route path="nartbusiness/perks" element={<NbMemberPerks />} />
                <Route path="nartbusiness/purchases" element={<NbRegularPurchases />} />
                <Route path="nartbusiness/advisors" element={<NbFoundingAdvisors />} />
                <Route path="nartbusiness/talent" element={<NbTalentPool />} />
                <Route path="nartbusiness/market-opinions" element={<NbMarketOpinions />} />
                <Route path="nartbusiness/market-news" element={<NbMarketNews />} />
                <Route path="nartbusiness/jobs" element={<NbJobModeration />} />
                <Route path="nartbusiness/listings" element={<NbListingModeration />} />
                <Route path="nartbusiness/need-intakes" element={<NbNeedIntakes />} />
                <Route path="nartbusiness/listing-referrals" element={<NbListingReferrals />} />
                <Route path="nartbusiness/referrals" element={<NbReferralModeration />} />
                <Route path="nartbusiness/questions" element={<NbQuestionModeration />} />
                  </>
                )}
              </Route>

              {/* Bilinmeyen path → rol-bilinçli landing (boş ekran yerine). */}
              <Route path="*" element={<RoleLanding />} />
            </Routes>
            </Suspense>
          </BrowserRouter>
          {/* <ReactQueryDevtools initialIsOpen={false} /> */}
        </SnackbarProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

/** Eski etkinlik konsolu adreslerini `/events/:id` sayfasına taşır; `?section=` korunur. */
function EventRedirect() {
  const { eventId } = useParams<{ eventId: string }>();
  const { search } = useLocation();
  return <Navigate to={`/events/${eventId}${search}`} replace />;
}

/** Kapı ekranı etkinlik sayfasının Kapı bölümünde. */
function GateOpsRedirect() {
  const [params] = useSearchParams();
  const id = params.get('eventId');
  return <Navigate to={id ? `/events/${id}?section=check-in` : '/events'} replace />;
}

/** Sihirbaz yalnız ücretsiz etkinliği biletliye çevirirken kayıtlı etkinlikle açılır; düzenleme etkinlik sayfasındadır. */
function EventSetupRoute() {
  const { eventId } = useParams<{ eventId: string }>();
  const [params] = useSearchParams();
  return params.get('convert') === 'true'
    ? <TicketCreationPage />
    : <Navigate to={`/events/${eventId}?section=edit`} replace />;
}

/** Eski 360° adresini kullanıcı detayına taşır. */
function User360Redirect() {
  const { id } = useParams360<{ id: string }>();
  return <Navigate to={id ? `/users/${id}` : '/users'} replace />;
}

/**
 * Rol-bilinçli landing — index ("/") ve catch-all ("*") için. Kullanıcının
 * rolüne göre erişebileceği varsayılan sayfaya yönlendirir (NB-only kullanıcı
 * /dashboard yerine /nartbusiness/dashboard'a iner). İki panele de yetkisi
 * olan önce /workspace'te seçim yapar. Oturum yoksa /login'e.
 */
function RoleLanding() {
  const user = useAuthStore((s) => s.user);
  const roles: string[] = [];
  const r = user?.role as unknown;
  if (r instanceof Set) r.forEach((x) => roles.push(normalizeRole(String(x))));
  else if (Array.isArray(r)) r.forEach((x) => roles.push(normalizeRole(String(x))));
  else if (typeof r === 'string') roles.push(normalizeRole(r));

  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getLandingPath(roles)} replace />;
}

export default App;
