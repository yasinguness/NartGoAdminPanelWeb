/**
 * NartBusiness admin panel API client.
 *
 * Backend routes (Sprint 0-6):
 *   - nb-membership-service: /api/v1/nb/membership/**, /api/v1/nb/packages/**
 *   - nb-verification-service: /api/v1/nb/admin/verification/**
 *   - nb-directory-service: /api/v1/nb/admin/directory/**
 *   - DLQ: /api/v1/nb/admin/dlq/**
 *
 * Gateway routing tüm /api/v1/nb/** path'lerini ilgili servise yönlendirir.
 */
import { api } from '../api';
import type {
  AdminActionRequest,
  AdminImpactPreview,
  ApiEnvelope,
  CommitteeVoteRequest,
  EmbeddingJob,
  EmbeddingJobStatus,
  MatchBatchSummary,
  MembershipTier,
  NbDashboardStats,
  NbDlqEntry,
  NbMember,
  NbMemberStatus,
  NbPeriodView,
  PagedResult,
  Sector,
  JobTitle,
  Testimonial,
  TestimonialUpsert,
  TierConfig,
  TierConfigUpdate,
  TierDocumentPolicy,
  ValueChainBulkImportRequest,
  ValueChainBulkImportResult,
  ValueChainEdge,
  ValueChainEdgeCreate,
  ValueChainEdgeUpdate,
  VerificationCase,
  VerificationCaseStatus,
  VerificationDocumentType,
} from './nbTypes';

/**
 * Manuel üye oluşturma sonucu.
 * - invited=true  → hesabı olmayan e-posta; davet oluşturuldu, davet e-postası gitti.
 * - invited=false → hesap mevcuttu; üye anında oluşturuldu (member dolu).
 */
export interface CreateMemberResult {
  invited: boolean;
  message: string;
  member?: NbMember | null;
  inviteId?: string;
  email?: string;
}

/** İş ilanı (admin moderasyon görünümü). */
export interface NbJobPostingRow {
  id: string;
  ownerMemberId: string;
  ownerDisplayName?: string | null;
  ownerCompanyName?: string | null;
  title: string;
  description?: string | null;
  employmentType?: string | null;
  seniority?: string | null;
  city?: string | null;
  district?: string | null;
  remoteAllowed?: boolean;
  sectorCode?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  applyEmail?: string | null;
  applyUrl?: string | null;
  status: 'PUBLISHED' | 'CLOSED' | 'HIDDEN';
  createdAt?: string | null;
  expiresAt?: string | null;
}

export type NbListingStatus = 'ACTIVE' | 'CLOSED' | 'EXPIRED' | 'DELETED';
export type NbListingVisibility = 'TEASER' | 'SHOWCASE' | 'FULL';

export const NB_LISTING_VISIBILITY_LABEL: Record<NbListingVisibility, string> = {
  TEASER: 'Kapalı',
  SHOWCASE: 'Vitrin',
  FULL: 'Tam açık',
};

/** Seçicinin altında görünen tek satırlık açıklama. */
export const NB_LISTING_VISIBILITY_HINT: Record<NbListingVisibility, string> = {
  TEASER: 'Ziyaretçi yalnız sektör, bölge ve aralıklı miktar görür. Başlık gizli.',
  SHOWCASE: 'Başlık ve açıklamanın başı açık. Firma adı tarif edilir, iletişim kilitli.',
  FULL: 'Her şey açık, firma adı ve iletişim dahil. Yalnız sahipsiz derleme ilanları.',
};
export type NbListingType = 'REQUEST' | 'OFFER';

export interface NbListingRow {
  id: string;
  ownerMemberId: string;
  ownerDisplayName?: string | null;
  ownerCompanyName?: string | null;
  ownerSpotlight?: boolean;
  type: NbListingType;
  title: string;
  description?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  currency?: string | null;
  city?: string | null;
  district?: string | null;
  sectorCode?: string | null;
  status: NbListingStatus;
  interestCount?: number;
  createdAt?: string | null;
  expiresAt?: string | null;
  /** Herkese açık mı? true → web'de blur yok + paylaşılabilir (public detay). */
  /**
   * Üye olmayan ziyaretçiye görünürlük kademesi.
   *
   * - `TEASER` — yalnız varlığı: sektör, bölge, aralıklı miktar.
   * - `SHOWCASE` — başlık + açıklamanın başı açık; şirket adı tarif edilmiş,
   *   iletişim kilitli.
   * - `FULL` — her şey açık. Yalnız sahipsiz derleme ilanlarında.
   */
  visibility?: NbListingVisibility;
  /** Geriye dönük: `visibility === 'FULL'`. Yeni kod `visibility` okumalı. */
  isPublic?: boolean;
  /** Editöryel (NartGo derleme) ilan. */
  curated?: boolean;
}

export interface NbListingAdminStats {
  total: number;
  active: number;
  closed: number;
  expired: number;
  deleted: number;
  requests: number;
  offers: number;
  openedLast7d: number;
}

/** Bekleyen kayıt satırı (admin liste görünümü) — davet veya public başvuru. */
export interface NbPendingInvite {
  id: string;
  email: string;
  /** ADMIN_INVITE (admin daveti) | SELF_APPLY (public web başvurusu). */
  origin?: string | null;
  tier?: string | null;
  companyName?: string | null;
  adminNote?: string | null;
  createdAt?: string | null;
}

function unwrap<T>(body: any): T | null {
  if (!body) return null;
  if (typeof body === 'object' && 'success' in body && 'data' in body) {
    return (body as ApiEnvelope<T>).data ?? null;
  }
  return body as T;
}

// ============================================================
// Dashboard
// ============================================================

async function getDashboardStats(opts?: Record<string, unknown>): Promise<NbDashboardStats | null> {
  try {
    const res = await api.get<any>('/nb/admin/dashboard/stats', opts);
    return unwrap<NbDashboardStats>(res.data);
  } catch (err: any) {
    const code = err?.response?.status;
    if (code === 404 || code === 501) return null;
    throw err;
  }
}

/**
 * TYFCB — topluluğun yönlendirmelerle ürettiği kapanan iş değeri (ROI kanıtı).
 * nb-needs-service'ten gelir; endpoint yoksa null (defansif).
 */
async function getReferralImpact(): Promise<import('./nbTypes').ReferralImpact | null> {
  try {
    const res = await api.get<any>('/nb/needs/stats/referral-impact');
    return unwrap<import('./nbTypes').ReferralImpact>(res.data);
  } catch (err: any) {
    const code = err?.response?.status;
    if (code === 404 || code === 501) return null;
    throw err;
  }
}

/**
 * Admin "Modül Aktivitesi" — topluluk modüllerinin kullanım hacmi (aktivasyon ölçümü).
 * nb-community-service'ten gelir; endpoint yoksa null (defansif).
 */
async function getModuleActivity(): Promise<import('./nbTypes').ModuleActivity | null> {
  try {
    const res = await api.get<any>('/nb/community/stats/module-activity');
    return unwrap<import('./nbTypes').ModuleActivity>(res.data);
  } catch (err: any) {
    const code = err?.response?.status;
    if (code === 404 || code === 501) return null;
    throw err;
  }
}

// ============================================================
// Members
// ============================================================

async function listMembers(params: {
  status?: NbMemberStatus;
  tier?: string;
  /**
   * Serbest metin araması. Sunucuda çalışır: şirket adı, şehir, sülale, ünvan
   * ve (auth-service üzerinden) kişi adı + e-posta. İstemcide filtrelemeyin —
   * istemci yalnız açık olan sayfayı görür, aranan üye ikinci sayfadaysa
   * "sonuç yok" çıkar.
   */
  q?: string;
  page?: number;
  size?: number;
}): Promise<PagedResult<NbMember> | null> {
  try {
    const res = await api.get<any>('/nb/admin/members', { params });
    return unwrap<PagedResult<NbMember>>(res.data);
  } catch (err: any) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

/**
 * Karar panosu — fiyat/üyelik kararlarının dayanacağı üç sayı.
 *
 * `silentMembers` / `neverOpenedMembers` **null olabilir**: son-aktiflik başka
 * bir servisten geliyor, ulaşılamazsa sayı uydurulmuyor. Ekran null'ı "—"
 * göstermeli, sıfır değil.
 */
/** NEVER = hiç açmamış · SILENT = bir zamanlar açmış, eşikten beri yok · RECENT = aktif. */
export type NbEngagementBucket = 'NEVER' | 'SILENT' | 'RECENT';

/**
 * Arama listesi satırı.
 *
 * Karar panosu "43 kişi hiç açmamış" diyordu; sayı bir teşhis, liste bir iş
 * emri. 70 kişilik bir ağda yapılacak şey o 43 kişiyi aramak ve sayıyla kimse
 * aranamaz.
 */
export interface NbMemberEngagementRow {
  memberId: string;
  userId: string;
  companyName?: string | null;
  city?: string | null;
  status: NbMemberStatus;
  phone?: string | null;
  joinedAt?: string | null;
  /** null = hiç açmamış. */
  lastActiveAt?: string | null;
  engagement: NbEngagementBucket;
  trialEndsAt?: string | null;
  /** Negatif = deneme bitmiş. null = denemede değil. */
  daysUntilTrialEnd?: number | null;
}

export interface NbMemberEngagementList {
  silenceThresholdDays: number;
  /** false → liste boş ve bu "herkes aktif" demek DEĞİL, "veri yok" demek. */
  activityDataAvailable: boolean;
  rows: NbMemberEngagementRow[];
}

/**
 * Kim uygulamayı hiç açmamış, kim sessizleşmiş — aranabilir liste.
 *
 * Sayfalama yok: çıktı bir çalışma listesi, gezilecek bir tablo değil.
 */
async function memberEngagement(silenceDays = 30): Promise<NbMemberEngagementList | null> {
  const res = await api.get<any>('/nb/admin/members/engagement', {
    params: { silenceDays },
  });
  return unwrap<NbMemberEngagementList>(res.data);
}

// ============================================================
// Toplu duyuru (NB kitlesi)
// ============================================================

/**
 * Bildirim <b>ulaşabilen</b> üyelik durumları.
 *
 * Backend'deki {@code NbMemberStatus.canReceiveReferral()} ile birebir aynı
 * küme. Panelde bütün durumları listelemek yanıltıcı olurdu: askıdaki ve
 * reddedilmiş üyeye yönetici seçse bile gönderilmez, çünkü o sessizlik
 * kasıtlı. Seçilemeyen bir kutuyu hiç çizmemek, çizip reddedilmesinden
 * iyidir.
 */
export const NB_BROADCAST_STATUSES: NbMemberStatus[] = [
  'TRIAL',
  'APPROVED_PENDING_PAYMENT',
  'APPROVED_EXPIRED',
  'ACTIVE',
  'EXPIRED',
  'PENDING_VERIFICATION',
];

export interface NbBroadcastRequest {
  headline: string;
  paragraphs: string[];
  /** Boş dizi = bildirim ulaşabilen tüm durumlar. */
  statuses: NbMemberStatus[];
  sendPush: boolean;
  sendEmail: boolean;
  ctaLabel?: string;
  ctaLink?: string;
  /** true = kitleyi çöz, hiçbir ileti çıkarma. */
  dryRun: boolean;
}

/**
 * Duyuru sonucu.
 *
 * <h3>Neden her alan opsiyonel</h3>
 *
 * Alan adları sunucu tarafında tek kaynaktan doğrulanamadı; bu yüzden panel
 * hiçbir ada bağımlı değil. Bilinen adları {@link nbBroadcastNum} sırayla
 * dener, bulamazsa sayıyı "—" olarak basar ve ham yanıtı açılır panelde
 * gösterir. Yanlış ada bakıp 0 yazmak, bilinmeyeni sıfır ilan etmek olurdu.
 */
export interface NbBroadcastResult {
  dryRun?: boolean;
  audienceSize?: number;
  byStatus?: Record<string, number>;
  emailSent?: number;
  /** "Bildirim kaydı oluştu" demek; "telefonda göründü" demek DEĞİL. */
  inAppSent?: number;
  failed?: number;
  message?: string;
  [key: string]: unknown;
}

/** Yanıttaki ilk dolu sayıyı döndürür; hiçbiri yoksa null (sıfır değil). */
export function nbBroadcastNum(
  res: NbBroadcastResult | null,
  keys: string[],
): number | null {
  if (!res) return null;
  for (const k of keys) {
    const v = res[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

/** Yanıttaki durum dağılımını döndürür; yoksa null. */
export function nbBroadcastBreakdown(
  res: NbBroadcastResult | null,
): Record<string, number> | null {
  if (!res) return null;
  for (const k of ['byStatus', 'statusBreakdown', 'distribution', 'counts']) {
    const v = res[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const out: Record<string, number> = {};
      for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
        if (typeof sv === 'number' && Number.isFinite(sv)) out[sk] = sv;
      }
      if (Object.keys(out).length > 0) return out;
    }
  }
  return null;
}

/**
 * NB kitlesine duyuru — deneme ya da gerçek gönderim.
 *
 * Kitle NB tarafında çözülür, teslim notification-service'e devredilir:
 * kimin üye olduğunu bu servis bilir, teslimi o servis bilir.
 */
async function broadcast(body: NbBroadcastRequest): Promise<NbBroadcastResult | null> {
  const res = await api.post<any>('/nb/admin/broadcast', body);
  return unwrap<NbBroadcastResult>(res.data);
}

export interface NbDecisionBoard {
  referralsTotal: number;
  referralsLockedOnSend: number;
  referralsUnlockedAfterPayment: number;
  referralsStillLocked: number;
  referralsNeverViewed: number;
  referralsInterested: number;
  referralsBid: number;
  referralsWon: number;
  referralsDeclined: number;
  /** Tanıştırmadan görüşmeye dönen (görüşüldü + iş çıktı). */
  introductionsMet: number;
  /** Tanıştırmadan somut iş çıkan. */
  introductionsWon: number;
  /** Kapanan iş: kazanılan ihale + iş çıkan tanıştırma. */
  closedDeals: number;
  fullAccessMembers: number;
  silenceThresholdDays: number;
  silentMembers: number | null;
  neverOpenedMembers: number | null;
  activityDataAvailable: boolean;
}

async function getDecisionBoard(silenceDays = 30): Promise<NbDecisionBoard | null> {
  const res = await api.get<any>('/nb/admin/dashboard/decision-board', {
    params: { silenceDays },
  });
  return unwrap<NbDecisionBoard>(res.data);
}

async function getMember(memberId: string): Promise<NbMember | null> {
  const res = await api.get<any>(`/nb/admin/members/${memberId}`);
  return unwrap<NbMember>(res.data);
}

export interface NbMemberViewStats {
  memberId: string;
  total: number;
  mobile: number;
  web: number;
  unknown: number;
}

/** İşletme (profil) görüntülenme sayıları: toplam + mobil/web (nb-directory). */
async function memberViewStats(memberId: string): Promise<NbMemberViewStats | null> {
  const res = await api.get<any>(`/nb/admin/directory/${memberId}/view-stats`);
  return unwrap<NbMemberViewStats>(res.data);
}

/**
 * Sprint 24 — Admin aksiyon etki önizlemesi. Suspend/cancel öncesi çağrılır;
 * UI hangi aksiyonların geçerli olduğunu (allowedActions) ve hangi kayıtların
 * etkileneceğini bu yanıttan okur.
 */
async function getMemberImpact(memberId: string): Promise<AdminImpactPreview | null> {
  const res = await api.get<any>(`/nb/admin/members/${memberId}/impact`);
  return unwrap<AdminImpactPreview>(res.data);
}

async function suspendMember(
  memberId: string,
  body: AdminActionRequest,
): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/suspend`, body);
  return unwrap<NbMember>(res.data);
}

async function reactivateMember(
  memberId: string,
  body: AdminActionRequest,
): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/reactivate`, body);
  return unwrap<NbMember>(res.data);
}

async function cancelMember(
  memberId: string,
  body: AdminActionRequest,
): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/cancel`, body);
  return unwrap<NbMember>(res.data);
}

// ── Ücretsiz deneme yönetimi (süre üyeye göre admin'ce belirlenebilir) ──

async function grantTrial(memberId: string, days?: number): Promise<NbMember | null> {
  const qs = days && days > 0 ? `?days=${days}` : '';
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/grant-trial${qs}`);
  return unwrap<NbMember>(res.data);
}

export interface NbBulkOutcome {
  memberId: string;
  ok: boolean;
  detail?: string | null;
}

export interface NbBulkResult {
  total: number;
  succeeded: number;
  failed: number;
  outcomes: NbBulkOutcome[];
}

/**
 * Aynı işlemi birden çok üyeye uygular (tek istek).
 *
 * Panelden N ayrı istek atmak yarıda kalabilir ve hangisinin işlendiği
 * bilinmez. Backend her üyeyi tek tek deniyor ve sonucu üye üye döndürüyor;
 * kısmi başarı gizlenmiyor.
 */
export type NbBulkAction =
  | 'REOPEN_APPROVAL'
  | 'RESEND_EMAIL'
  | 'SEND_PUSH'
  | 'GRANT_TRIAL'
  /**
   * Şifre belirleme (kurtarma) e-postası. Geçici şifreli karşılama maili
   * yeniden gönderilemez — şifre hiçbir yerde saklanmıyor — bu yüzden
   * "maili alamamış üye" durumunun tek çözümü budur.
   */
  | 'SEND_SET_PASSWORD';

async function bulkMemberAction(body: {
  memberIds: string[];
  action: NbBulkAction;
  /** REOPEN_APPROVAL ve GRANT_TRIAL için süre (gün). */
  days?: number;
  template?: 'RECEIVED' | 'APPROVED' | 'NEEDS_INFO' | 'PARTNER_WELCOME';
  pushTitle?: string;
  pushMessage?: string;
  note?: string;
}): Promise<NbBulkResult | null> {
  const res = await api.post<any>('/nb/admin/members/bulk', body);
  return unwrap<NbBulkResult>(res.data);
}

export interface NbBulkHistoryRow {
  id: string;
  action: NbBulkAction;
  params?: string | null;
  note?: string | null;
  total: number;
  succeeded: number;
  failed: number;
  createdAt: string;
}

export interface NbBulkHistoryItem {
  memberId: string;
  memberName?: string | null;
  ok: boolean;
  detail?: string | null;
}

export interface NbBulkHistoryDetail {
  operation: NbBulkHistoryRow;
  items: NbBulkHistoryItem[];
}

/** Toplu işlem geçmişi — en yeni üstte. */
async function listBulkOperations(params: { page?: number; size?: number } = {}) {
  const res = await api.get<any>('/nb/admin/members/bulk/operations', { params });
  return (
    unwrap<PagedResult<NbBulkHistoryRow>>(res.data) ?? {
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: params.size ?? 20,
    }
  );
}

/** Tek bir toplu işlemin üye üye sonucu — başarısızlar üstte. */
async function getBulkOperation(operationId: string): Promise<NbBulkHistoryDetail | null> {
  const res = await api.get<any>(`/nb/admin/members/bulk/operations/${operationId}`);
  return unwrap<NbBulkHistoryDetail>(res.data);
}

/**
 * Süresi dolmuş onayı canlandırır: yeni ödeme penceresi açar, üyeye bildirim +
 * "ödeme süreniz yeniden açıldı" e-postası gönderir.
 *
 * Komite onayı kalıcı bir karar; süresi dolan yalnız ödeme penceresi. Bu uç
 * olmadan APPROVED_EXPIRED çıkmaz sokaktı.
 */
async function reopenApproval(
  memberId: string,
  days?: number,
  note?: string,
): Promise<NbMember | null> {
  const qs = new URLSearchParams();
  if (days && days > 0) qs.set('days', String(days));
  if (note && note.trim()) qs.set('note', note.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/reopen-approval${suffix}`);
  return unwrap<NbMember>(res.data);
}

async function extendTrial(memberId: string, days = 7): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/extend-trial?days=${days}`);
  return unwrap<NbMember>(res.data);
}

async function revokeTrial(memberId: string): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/revoke-trial`);
  return unwrap<NbMember>(res.data);
}

// ── Hazır e-posta template'ini elle yeniden gönderme ──

export type NbResendTemplate = 'RECEIVED' | 'APPROVED' | 'NEEDS_INFO' | 'PARTNER_WELCOME';

/**
 * Hazır NB başvuru e-postasını üyenin güncel (auth'ta düzeltilmiş) adresine —
 * ya da `email` verilirse o adrese — yeniden gönderir. Değişkenler backend'de
 * kayıttan yeniden kurulur. Dönen `to` = gönderim yapılan adres.
 */
async function resendEmail(
  memberId: string,
  template: NbResendTemplate,
  email?: string,
): Promise<{ template: string; to: string }> {
  const res = await api.post<any>(`/nb/admin/members/${memberId}/resend-email`, {
    template,
    email: email?.trim() || undefined,
  });
  return (unwrap<{ template: string; to: string }>(res.data) ?? { template, to: email ?? '' });
}

/**
 * Üyenin NartGo hesabına "şifrenizi belirleyin" e-postası (Keycloak UPDATE_PASSWORD
 * + VERIFY_EMAIL — gerçek, 72 saat geçerli link) gönderir. Onboarding maili kaybolan
 * ya da şifresini hiç belirlememiş üye için. Dönen `to` = gönderim yapılan adres.
 */
export interface NbMemberEmailContext {
  /** Üyenin kayıtlı e-posta adresi. */
  to: string;
  /** Üyeden türetilmiş hazır şablon değişkenleri. */
  variables: Record<string, string>;
}

/**
 * Üye detayındaki "E-posta Gönder" akışının hazır değişkenleri.
 *
 * Doldurmayı sunucu yapıyor: admin şirket adını ya da başvuru numarasını elle
 * yazsaydı yazım hatası alıcıya giderdi ve biçim otomatik gönderimlerden
 * ayrışırdı.
 */
async function getMemberEmailContext(memberId: string): Promise<NbMemberEmailContext> {
  const res = await api.get<any>(`/nb/admin/members/${memberId}/email-context`);
  return (
    unwrap<NbMemberEmailContext>(res.data) ?? { to: '', variables: {} }
  );
}

async function sendSetPasswordEmail(memberId: string): Promise<{ to: string }> {
  const res = await api.post<any>(
    `/nb/admin/members/${memberId}/send-set-password-email`,
    {},
  );
  return unwrap<{ to: string }>(res.data) ?? { to: '' };
}

/**
 * Havale/EFT ile ödeme yapan üyenin manuel onayı. Sadece
 * APPROVED_PENDING_PAYMENT durumundaki üyelerde geçerli — admin WhatsApp'tan
 * dekontu aldığında bu endpoint'i çağırarak üyeliği aktive eder.
 */
async function confirmBankTransfer(
  memberId: string,
  body: { paymentReference: string; adminNote?: string; planId: string; receivedAmount: number },
): Promise<NbMember | null> {
  const res = await api.post<any>(
    `/nb/admin/members/${memberId}/confirm-bank-transfer`,
    body,
  );
  return unwrap<NbMember>(res.data);
}

async function hardDeleteMember(
  memberId: string,
  body: AdminActionRequest,
): Promise<void> {
  await api.delete(`/nb/admin/members/${memberId}`, { data: body });
}

/**
 * Sprint 24 — Üyenin tüm dönemleri (yeni → eski). Detay sayfasında tablo.
 */
async function listMemberPeriods(memberId: string): Promise<NbPeriodView[]> {
  try {
    const res = await api.get<any>(`/nb/admin/members/${memberId}/periods`);
    return unwrap<NbPeriodView[]>(res.data) ?? [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Sprint 23 — Admin manuel üye oluşturma.
 * Self-service apply akışını atlayarak offline anlaşmalı işletmeler için.
 *
 * Email-davet modeli: girilen e-postanın hesabı yoksa backend Keycloak hesabı
 * AÇMAZ; bekleyen bir NB daveti oluşturup davet e-postası gönderir (invited=true).
 * Kullanıcı aynı e-postayla kaydolup profilini tamamlayınca üyelik otomatik tanımlanır.
 * Hesap zaten varsa eskisi gibi üye anında oluşturulur (invited=false, member dolu).
 */
async function createMemberManually(
  body: import('./nbTypes').AdminCreateMemberRequest,
): Promise<CreateMemberResult> {
  const res = await api.post<any>('/nb/admin/members', body);
  const data = unwrap<CreateMemberResult>(res.data);
  return data ?? { invited: false, message: 'Üye oluşturuldu.' };
}

/** Bekleyen email-davetleri (hesabı henüz olmayan/profil tamamlamamış kişiler). */
async function listPendingInvites(): Promise<NbPendingInvite[]> {
  const res = await api.get<any>('/nb/admin/membership/invites');
  return unwrap<NbPendingInvite[]>(res.data) ?? [];
}

/** Bekleyen daveti tekrar e-postayla gönder. */
async function resendInvite(inviteId: string): Promise<void> {
  await api.post(`/nb/admin/membership/invites/${inviteId}/resend`);
}

/** Bekleyen daveti iptal et (CANCELLED). */
async function cancelInvite(inviteId: string): Promise<void> {
  await api.post(`/nb/admin/membership/invites/${inviteId}/cancel`);
}

// ── İş İlanları moderasyonu ──────────────────────────────────

interface NbJobPage {
  content: NbJobPostingRow[];
  page: number;
  totalPages: number;
  totalElements: number;
}

/** İş ilanları — duruma göre (boş = tümü). */
async function listJobPostings(
  status?: 'PUBLISHED' | 'CLOSED' | 'HIDDEN',
  page = 0,
  size = 25,
): Promise<NbJobPage> {
  const res = await api.get<any>('/nb/needs/jobs/admin', {
    params: { status, page, size },
  });
  const d = unwrap<NbJobPage>(res.data);
  return d ?? { content: [], page: 0, totalPages: 0, totalElements: 0 };
}

/** İlanı gizle (HIDDEN). */
async function hideJobPosting(id: string): Promise<void> {
  await api.post(`/nb/needs/jobs/admin/${id}/hide`);
}

/** Gizlenen ilanı yeniden yayınla (PUBLISHED). */
async function publishJobPosting(id: string): Promise<void> {
  await api.post(`/nb/needs/jobs/admin/${id}/publish`);
}

// ── İlan (Talep/Arz) yönetimi ──────────────────────────────────

interface NbListingPage {
  content: NbListingRow[];
  page: number;
  totalPages: number;
  totalElements: number;
}

/** İlanlar — filtreli, sayfalı (tüm durumlar; boş filtre = tümü). */
async function listListings(params: {
  type?: NbListingType;
  status?: NbListingStatus;
  sectorCode?: string;
  city?: string;
  q?: string;
  page?: number;
  size?: number;
} = {}): Promise<NbListingPage> {
  const res = await api.get<any>('/nb/needs/admin', {
    params: { page: 0, size: 25, ...params },
  });
  const d = unwrap<NbListingPage>(res.data);
  return d ?? { content: [], page: 0, totalPages: 0, totalElements: 0 };
}

/** İlan detayı (durum farketmez). */
async function getListing(id: string): Promise<NbListingRow | null> {
  const res = await api.get<any>(`/nb/needs/admin/${id}`);
  return unwrap<NbListingRow>(res.data);
}

/** Admin düzenleme — gönderilen alanlar güncellenir (null/eksik dokunulmaz). */
async function updateListing(
  id: string,
  body: Partial<{
    title: string;
    description: string | null;
    budgetMin: number | null;
    budgetMax: number | null;
    city: string | null;
    sectorCode: string | null;
    subSectorCode: string | null;
    requestType: NbRequestType | null;
    quantity: number | null;
    unit: string | null;
    durationDays: number | null;
  }>,
): Promise<NbListingRow | null> {
  const res = await api.put<any>(`/nb/needs/admin/${id}`, body);
  return unwrap<NbListingRow>(res.data);
}

/** İlan talep alt türü (talep ilanlarında ne aradığını belirtir). */
/**
 * Talep alt türü — backend `RequestType` enum'unun birebir karşılığı.
 *
 * Panel uzun süre uydurma bir set gönderiyordu (SUPPLIER, BUYER, LOGISTICS,
 * PARTNER, OTHER). Bunlar backend'de yok; Jackson enum'a çeviremeyince gövde
 * okunamıyor ve admin ilan oluşturamıyordu. Üstelik hata 500 "Beklenmeyen bir
 * hata" olarak dönüyordu, yani sebep de görünmüyordu. Mobil baştan beri doğru
 * seti kullanıyor.
 */
export type NbRequestType =
  | 'GOODS' | 'SERVICE' | 'TRANSPORT' | 'RENTAL' | 'PROJECT';

export interface NbListingCreateBody {
  /**
   * İlanın kimin adına açılacağı. Verilirse ilan o üyenin ilanı olarak
   * yayımlanır (işletme kendi açmış gibi). Boş bırakılırsa backend ilanı
   * küratör hesabına (Pazar Panosu, curated=true) yazar.
   */
  ownerMemberId?: string;
  type: NbListingType;
  title: string;
  description?: string | null;
  requestType?: NbRequestType | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  currency?: string | null;
  city?: string | null;
  district?: string | null;
  sectorCode?: string | null;
  subSectorCode?: string | null;
  /** Sahipsiz (curated) ilanlarda aksiyon yolu: wa.me/…, tel:…, https://… */
  externalContact?: string | null;
  source?: string | null;
  durationDays?: number | null;
}

/** Admin adına ilan oluşturur. ownerMemberId verilirse ilan o işletmenin olur. */
async function createListing(body: NbListingCreateBody): Promise<NbListingRow | null> {
  const res = await api.post<any>('/nb/needs/admin/needs', body);
  return unwrap<NbListingRow>(res.data);
}

/** Moderasyon: durum değiştir (ACTIVE=yeniden aç, CLOSED=kapat, DELETED=sil). */
async function setListingStatus(id: string, status: NbListingStatus): Promise<void> {
  await api.post(`/nb/needs/admin/${id}/status`, null, { params: { status } });
}

/** Görünürlük: ilanı herkese aç/kapat. value=true → web'de blur yok + paylaşılabilir. */
/**
 * Görünürlük kademesi.
 *
 * FULL yalnız sahipsiz derleme ilanlarında kabul ediliyor: üyeye ait bir ilanı
 * tam açmak şirket adını ve iletişim bilgisini herkese görünür yapardı, yani
 * üyeliğin karşılığını bedelsiz dağıtmak olurdu. Sunucu bunu doğruluyor.
 */
async function setListingVisibility(id: string, value: NbListingVisibility): Promise<void> {
  await api.post(`/nb/needs/admin/${id}/visibility`, null, { params: { value } });
}

/** İlan yönetim özet istatistikleri. */
/**
 * Önerilen talep ↔ arz çiftleri.
 *
 * Skor ve gerekçe birlikte gelir; panel skoru gerekçesiz göstermez.
 */
export interface NbListingPair {
  request: NbListingRow;
  offer: NbListingRow;
  score: number;
  matchedOn: string[];
}

async function listingPairs(perRequest = 3): Promise<NbListingPair[]> {
  const res = await api.get<any>('/nb/needs/admin/pairs', { params: { perRequest } });
  return unwrap<NbListingPair[]>(res.data) ?? [];
}

/** "Atla" — bu çift bir daha önerilmez (kalıcı eleme). */
async function dismissListingPair(requestId: string, offerId: string): Promise<void> {
  await api.post(`/nb/needs/admin/pairs/${requestId}/${offerId}/dismiss`);
}

async function listingStats(): Promise<NbListingAdminStats | null> {
  const res = await api.get<any>('/nb/needs/admin/stats');
  return unwrap<NbListingAdminStats>(res.data);
}

export interface NbListingViewStats {
  listingId: string;
  total: number;
  mobile: number;
  web: number;
  unknown: number;
}

/** Verilen ilanlar için mobil/web/toplam görüntülenme sayıları (toplu). */
async function listingViewStats(ids: string[]): Promise<NbListingViewStats[]> {
  if (!ids.length) return [];
  const res = await api.get<any>('/nb/needs/admin/view-stats', {
    params: { ids: ids.join(',') },
  });
  return unwrap<NbListingViewStats[]>(res.data) ?? [];
}

// ── İlan yönlendirmesi (admin → üye) ─────────────────────────────────
//
// Talep ilanı yayımlandığında sektörü eşleşen üyelere kendiliğinden bildirim
// gidiyor. Buradaki uçlar onun yerine geçmiyor: o bildirim otomatik, geniş ve
// tek kanallı. Yönlendirme tek bir üyeye, adminin seçimiyle ve iz bırakarak
// gidiyor; WhatsApp ve e-posta da bu yolda devreye giriyor.

export type NbListingReferralChannel = 'WHATSAPP' | 'IN_APP' | 'DIGEST';
export type NbListingReferralStatus = 'SENT' | 'INTERESTED' | 'DECLINED' | 'WON';

export const NB_LISTING_REFERRAL_STATUS_LABEL: Record<NbListingReferralStatus, string> = {
  SENT: 'Gönderildi',
  INTERESTED: 'İlgilendi',
  DECLINED: 'İlgilenmedi',
  WON: 'İş bağlandı',
};

/**
 * Yönlendirme için üye adayı.
 *
 * `score` ile `matchedOn` birlikte gösterilir; skor gerekçesiz gösterilmez.
 * `score === null` ise bu üye öneri listesinde değil, admin elle seçmiş —
 * o satıra "%0" yazmak yanlış bilgi olur.
 */
export interface NbListingCandidate {
  memberId: string;
  companyName?: string | null;
  city?: string | null;
  district?: string | null;
  sectorCodes: string[];
  status?: string | null;
  /** WhatsApp bağlantısı için. Numarası olmayan üyede null. */
  phone?: string | null;
  score: number | null;
  matchedOn: string[];
  alreadyReferred: boolean;
}

/**
 * Yönlendirme kaydı.
 *
 * `notifiedAt` / `emailedAt` null gelebilir ve bu bir eksiklik değil bilgi:
 * kanal WhatsApp ise bildirim hiç çıkmadı, uygulama ise gönderilemedi.
 */
export interface NbListingReferral {
  id: string;
  listingId: string;
  listingTitle?: string | null;
  memberId: string;
  memberName?: string | null;
  channel: NbListingReferralChannel;
  status: NbListingReferralStatus;
  note?: string | null;
  matchScore: number | null;
  matchedOn: string[];
  notifiedAt?: string | null;
  emailedAt?: string | null;
  createdAt: string;
}

/**
 * İlana uygun üye adayları.
 *
 * `include` ile öneri listesi dışından seçilen üyeler de sonuca eklenir;
 * şirket adı ve telefonu aynı çağrıdan gelsin diye.
 */
async function listingCandidates(
  listingId: string,
  params: { include?: string[]; limit?: number } = {},
): Promise<NbListingCandidate[]> {
  const res = await api.get<any>(`/nb/needs/admin/${listingId}/referral-candidates`, {
    params: { include: params.include, limit: params.limit },
    paramsSerializer: { indexes: null },
  });
  return unwrap<NbListingCandidate[]>(res.data) ?? [];
}

/** WhatsApp taslağı — admin okur, kişiselleştirir, kendi gönderir. */
async function listingReferralDraft(listingId: string, memberId: string): Promise<string> {
  const res = await api.get<any>(`/nb/needs/admin/${listingId}/referral-draft`, {
    params: { memberId },
  });
  return unwrap<{ draft: string }>(res.data)?.draft ?? '';
}

async function referListing(
  listingId: string,
  body: { memberId: string; channel?: NbListingReferralChannel; note?: string },
): Promise<NbListingReferral | null> {
  const res = await api.post<any>(`/nb/needs/admin/${listingId}/refer`, body);
  return unwrap<NbListingReferral>(res.data);
}

/** Bir ilanın yönlendirmeleri — detaydaki "gönderilmiş" listesi. */
async function listingReferralsOf(listingId: string): Promise<NbListingReferral[]> {
  const res = await api.get<any>(`/nb/needs/admin/${listingId}/referrals`);
  return unwrap<NbListingReferral[]>(res.data) ?? [];
}

/** Takip ekranı — tüm ilan yönlendirmeleri. */
async function listListingReferrals(params: {
  status?: NbListingReferralStatus;
  page?: number;
  size?: number;
}): Promise<PagedResult<NbListingReferral>> {
  const res = await api.get<any>('/nb/needs/admin/referrals', { params });
  return (
    unwrap<PagedResult<NbListingReferral>>(res.data) ?? {
      content: [],
      page: 0,
      size: 0,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    }
  );
}

async function updateListingReferral(
  referralId: string,
  body: { status?: NbListingReferralStatus; note?: string },
): Promise<NbListingReferral | null> {
  const res = await api.patch<any>(`/nb/needs/admin/referrals/${referralId}`, body);
  return unwrap<NbListingReferral>(res.data);
}

// ── Yönlendirme (Referral) yönetimi ──────────────────────────────────

export type NbReferralStatus =
  | 'PROPOSED' | 'ACCEPTED' | 'DECLINED' | 'CLOSED_WON' | 'CLOSED_LOST' | 'CANCELLED';

export interface NbReferralRow {
  id: string;
  referrerMemberId: string;
  targetMemberId: string;
  customerName: string;
  customerPhone?: string | null;
  customerContext?: string | null;
  sectorCode?: string | null;
  status: NbReferralStatus;
  proposedAt?: string | null;
  decidedAt?: string | null;
  closedAt?: string | null;
  outcomeNote?: string | null;
  dealValueTry?: number | null;
}

export interface NbReferralAdminStats {
  total: number;
  proposed: number;
  accepted: number;
  declined: number;
  closedWon: number;
  closedLost: number;
  cancelled: number;
  totalDealValueTry: number;
  winRatePct: number;
}

interface NbReferralPage {
  content: NbReferralRow[];
  page: number;
  totalPages: number;
  totalElements: number;
}

async function listReferrals(params: {
  status?: NbReferralStatus;
  q?: string;
  page?: number;
  size?: number;
} = {}): Promise<NbReferralPage> {
  const res = await api.get<any>('/nb/referrals/admin', {
    params: { page: 0, size: 25, ...params },
  });
  const d = unwrap<NbReferralPage>(res.data);
  return d ?? { content: [], page: 0, totalPages: 0, totalElements: 0 };
}

async function getReferral(id: string): Promise<NbReferralRow | null> {
  const res = await api.get<any>(`/nb/referrals/admin/${id}`);
  return unwrap<NbReferralRow>(res.data);
}

/** Admin düzenleme — müşteri/bağlam/sektör/iş değeri/sonuç notu. */
async function updateReferral(
  id: string,
  body: Partial<{
    customerName: string;
    customerPhone: string | null;
    customerContext: string | null;
    sectorCode: string | null;
    dealValueTry: number | null;
    outcomeNote: string | null;
  }>,
): Promise<NbReferralRow | null> {
  const res = await api.put<any>(`/nb/referrals/admin/${id}`, body);
  return unwrap<NbReferralRow>(res.data);
}

/** Moderasyon: durum değiştir (örn. CANCELLED ile iptal). */
async function setReferralStatus(id: string, status: NbReferralStatus): Promise<void> {
  await api.post(`/nb/referrals/admin/${id}/status`, null, { params: { status } });
}

async function referralStats(): Promise<NbReferralAdminStats | null> {
  const res = await api.get<any>('/nb/referrals/admin/stats');
  return unwrap<NbReferralAdminStats>(res.data);
}

// ── Topluluk Soruları (Open-Call) yönetimi ──────────────────────────────────

export type NbQuestionStatus = 'OPEN' | 'ANSWERED' | 'CLOSED' | 'EXPIRED' | 'HIDDEN';

export interface NbQuestionRow {
  id: string;
  askerMemberId?: string | null;
  askerDisplayName?: string | null;
  askerCompanyName?: string | null;
  title: string;
  body?: string | null;
  sectorCode?: string | null;
  city?: string | null;
  anonymous?: boolean;
  status: NbQuestionStatus;
  acceptedAnswerId?: string | null;
  answerCount?: number;
  viewCount?: number;
  expiresAt?: string | null;
  createdAt?: string | null;
  /** Küratör hesabı adına açılmış "ortak pano" sorusu mu. */
  curated?: boolean;
}

export interface NbQuestionAdminStats {
  total: number;
  open: number;
  answered: number;
  closed: number;
  expired: number;
  hidden: number;
}

interface NbQuestionPage {
  content: NbQuestionRow[];
  page: number;
  totalPages: number;
  totalElements: number;
}

async function listQuestions(params: {
  status?: NbQuestionStatus;
  q?: string;
  page?: number;
  size?: number;
} = {}): Promise<NbQuestionPage> {
  const res = await api.get<any>('/nb/admin/community/questions', {
    params: { page: 0, size: 25, ...params },
  });
  const d = unwrap<NbQuestionPage>(res.data);
  return d ?? { content: [], page: 0, totalPages: 0, totalElements: 0 };
}

export interface NbQuestionCreateBody {
  /**
   * Soruyu kimin adına açıyoruz. Boş bırakılırsa küratör hesabı adına
   * (ortak pano) yayımlanır. İlan oluşturmadaki ownerMemberId ile aynı model.
   */
  askerMemberId?: string;
  title: string;
  body: string;
  sectorCode?: string | null;
  city?: string | null;
  durationDays?: number | null;
  /** Kaynak notu ("WhatsApp grubu" gibi) — yalnız admin görür. */
  source?: string | null;
}

/** Admin adına topluluk sorusu açar. */
async function createQuestion(body: NbQuestionCreateBody): Promise<NbQuestionRow | null> {
  const res = await api.post<any>('/nb/admin/community/questions', body);
  return unwrap<NbQuestionRow>(res.data);
}

async function getQuestion(id: string): Promise<NbQuestionRow | null> {
  const res = await api.get<any>(`/nb/admin/community/questions/${id}`);
  return unwrap<NbQuestionRow>(res.data);
}

/** Admin düzenleme — başlık/içerik/sektör/şehir. */
async function updateQuestion(
  id: string,
  body: Partial<{
    title: string;
    body: string;
    sectorCode: string | null;
    city: string | null;
  }>,
): Promise<NbQuestionRow | null> {
  const res = await api.put<any>(`/nb/admin/community/questions/${id}`, body);
  return unwrap<NbQuestionRow>(res.data);
}

/** Moderasyon: durum değiştir (OPEN=aç, CLOSED=kapat, HIDDEN=gizle/kaldır). */
async function setQuestionStatus(id: string, status: NbQuestionStatus): Promise<void> {
  await api.post(`/nb/admin/community/questions/${id}/status`, null, { params: { status } });
}

async function questionStats(): Promise<NbQuestionAdminStats | null> {
  const res = await api.get<any>('/nb/admin/community/questions/stats');
  return unwrap<NbQuestionAdminStats>(res.data);
}

/**
 * Mevcut üyenin işletme bilgilerini düzenle (CRUD-Update).
 * Backend NbMember'ı günceller ve directory-service'e override sinyali yayar.
 */
async function updateMemberBusiness(
  memberId: string,
  body: import('./nbTypes').AdminUpdateBusinessRequest,
): Promise<NbMember | null> {
  const res = await api.put<any>(`/nb/admin/members/${memberId}/business`, body);
  return unwrap<NbMember>(res.data);
}

/**
 * Admin panel — directory profilini ve logoyu güncelle.
 * Backend DirectoryProfile'ı günceller.
 */
/**
 * Üyenin dizin profilini okur.
 *
 * Düzenleme diyaloğu bunu çağırmadan açıldığında dizine ait alanlar (logo,
 * telefon, şirket türü, büyüklük, kuruluş yılı, sosyal hesaplar) boş
 * geliyordu: üyelik servisinin MemberView'ü onları taşımıyor, çünkü onlar
 * dizin profilinin alanları. Admin dolu bir alanı boş görüp yeniden yazıyor,
 * kaydediyor ve tekrar açtığında yine boş buluyordu.
 */
/**
 * Uyenin telefonu — uc kaynak sirayla denenir, ilk dolu olan kazanir.
 *
 * Tek kaynaga bakmak yetmiyor. 4 Ekim 2026 olcumu (81 uye):
 *   56 uyede hem dizin profili hem basvuru numarasi var
 *    9 uyede YALNIZ dizin profili
 *    3 uyede YALNIZ basvuru numarasi
 *   13 uyede hicbiri
 * Yani tek alan okunursa 12 uye gereksiz yere "numarasi yok" gorunur.
 *
 * Ilk surumde `member.phoneNumber` okunuyordu ve o alan MemberView'da HIC YOK
 * (dogru ad `submittedPhone`), bu yuzden herkes numarasiz gorundu. Ad
 * benzerligi sessizce yanlis sonuc verdigi icin cozum tek yerde toplandi.
 *
 * Sira: dizin profili (uyenin kendi guncelledigi) > basvuru formu > NartGo
 * hesabi. Dizin once, cunku uye orayi gunceller; basvuru numarasi donem donem
 * eskir.
 */
async function resolveMemberPhone(memberId: string): Promise<string | null> {
  const [member, profile] = await Promise.all([
    getMember(memberId).catch(() => null),
    getDirectoryProfile(memberId).catch(() => null),
  ]);
  const pick = (v: unknown) => {
    const t = v == null ? '' : String(v).trim();
    return t ? t : null;
  };
  const fromDirectory = pick(profile?.phoneNumber);
  if (fromDirectory) return fromDirectory;
  const fromApplication = pick(member?.submittedPhone);
  if (fromApplication) return fromApplication;
  if (member?.userId) {
    const user = await getUserById(member.userId).catch(() => null);
    const fromAccount = pick((user as { phone?: string } | null)?.phone);
    if (fromAccount) return fromAccount;
  }
  return null;
}

async function getDirectoryProfile(memberId: string): Promise<any | null> {
  try {
    const res = await api.get<any>(`/nb/admin/directory/${memberId}/profile`);
    return unwrap<any>(res.data);
  } catch (err: any) {
    // Profil henüz oluşmamış olabilir (üye dizine denormalize edilmeden önce).
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

/**
 * Tanıtım metni TASLAĞI üretir. Kaydetmez.
 *
 * Metin yalnız profilde GERÇEKTEN dolu olan alanlardan (sektör, şehir,
 * hizmetler, markalar…) üretilir. "Ad + sektör" ile üretilen bir metin
 * kaçınılmaz olarak ya boş övgü ya da uydurma iddia olurdu; doğrulanmış
 * işletme ağında bu, boş bir alandan daha zararlı.
 *
 * Yeterli bilgi yoksa sunucu 422 ve sebebini döner.
 */
async function generateDescriptionDraft(memberId: string): Promise<
  { draft: string } | { message: string }
> {
  try {
    const res = await api.post<any>(`/nb/admin/directory/${memberId}/description-draft`);
    return unwrap<{ draft: string }>(res.data) ?? { message: 'Taslak üretilemedi.' };
  } catch (err: any) {
    const data = err?.response?.data;
    const msg = data?.data?.message ?? data?.message;
    return { message: msg ?? 'Taslak üretilemedi.' };
  }
}

async function updateDirectoryProfile(
  memberId: string,
  body: import('./nbTypes').AdminUpdateDirectoryProfileRequest,
): Promise<any> {
  const res = await api.put<any>(`/nb/admin/directory/${memberId}/profile`, body);
  return unwrap(res.data);
}

// ── Üye ayrıcalıkları (nb-directory V39) ──

/** Teyit bekleyen ayrıcalıklar, en eski önce. */
async function listPendingPerks(config?: Record<string, unknown>): Promise<import('./nbTypes').NbMemberPerk[]> {
  const res = await api.get<any>('/nb/admin/directory/perks/pending', config);
  return unwrap<import('./nbTypes').NbMemberPerk[]>(res.data) ?? [];
}

/**
 * Teyitli ayrıcalıklar. Üyelerin gördüğü listeyle aynı uç; admin rolü
 * NB_MEMBER'ı kapsadığı için ayrı bir admin ucu gerekmiyor.
 */
async function listVerifiedPerks(): Promise<import('./nbTypes').NbMemberPerk[]> {
  const res = await api.get<any>('/nb/directory/perks');
  return unwrap<import('./nbTypes').NbMemberPerk[]>(res.data) ?? [];
}

async function verifyPerk(memberId: string): Promise<import('./nbTypes').NbMemberPerk | null> {
  const res = await api.post<any>(`/nb/admin/directory/${memberId}/perk/verify`);
  return unwrap(res.data);
}

async function unverifyPerk(memberId: string): Promise<import('./nbTypes').NbMemberPerk | null> {
  const res = await api.delete<any>(`/nb/admin/directory/${memberId}/perk/verify`);
  return unwrap(res.data);
}

/** Ayrıcalık metnini yazar ya da siler (""). Metin değişirse teyit düşer. */
async function setMemberPerk(memberId: string, perk: string, adminNote: string): Promise<void> {
  await api.put<any>(`/nb/admin/directory/${memberId}/profile`, { memberPerk: perk, adminNote });
}

// ── CV havuzu Faz 0 (nb-needs V33) ──

async function listTalentApplications(
  status?: import('./nbTypes').NbTalentStatus,
  config?: Record<string, unknown>,
): Promise<import('./nbTypes').NbTalentApplication[]> {
  const res = await api.get<any>('/nb/needs/admin/talent', { ...(config ?? {}), params: status ? { status } : undefined });
  return unwrap<import('./nbTypes').NbTalentApplication[]>(res.data) ?? [];
}

async function updateTalentApplication(
  id: string,
  body: { status?: import('./nbTypes').NbTalentStatus; teamNote?: string },
): Promise<import('./nbTypes').NbTalentApplication | null> {
  const res = await api.patch<any>(`/nb/needs/admin/talent/${id}`, body);
  return unwrap(res.data);
}

/**
 * Adayın CV'sini indirir. Dosyanın açık adresi yok; yetkili istekle gelen
 * içerikten geçici bir indirme yapılır. Her indirme sunucuda denetim kaydına düşer.
 */
async function downloadTalentCv(id: string, fileName: string): Promise<void> {
  const res = await api.get<Blob>(`/nb/needs/admin/talent/${id}/cv`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ── Kurucu danışmanlar (nb-directory V42) ──

async function listFoundingAdvisors(): Promise<import('./nbTypes').NbFoundingAdvisor[]> {
  const res = await api.get<any>('/nb/admin/directory/advisors');
  return unwrap<import('./nbTypes').NbFoundingAdvisor[]>(res.data) ?? [];
}

async function grantFoundingAdvisor(memberId: string): Promise<void> {
  await api.post<any>(`/nb/admin/directory/${memberId}/advisor`);
}

async function revokeFoundingAdvisor(memberId: string): Promise<void> {
  await api.delete<any>(`/nb/admin/directory/${memberId}/advisor`);
}

// ── Alım listesi (nb-directory V40) ──

/** Bütün üyeler ve düzenli aldıkları; listesi boş olanlar da gelir. */
async function listRegularPurchases(): Promise<import('./nbTypes').NbRegularPurchasesRow[]> {
  const res = await api.get<any>('/nb/admin/directory/purchases');
  return unwrap<import('./nbTypes').NbRegularPurchasesRow[]>(res.data) ?? [];
}

async function setRegularPurchases(memberId: string, items: string[]): Promise<void> {
  await api.put<any>(`/nb/admin/directory/${memberId}/profile`, {
    regularPurchases: items,
    adminNote: 'Alım listesi güncellendi',
  });
}

/** Giriş kaydı satırı — auth_logs üzerinden, NB üyeleriyle sınırlı. */
export interface NbLoginLogRow {
  id: string;
  occurredAt: string;
  userId: string;
  keycloakUserId?: string | null;
  email?: string | null;
  fullName?: string | null;
  action?: string | null;
  status?: string | null;
  failureReason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  deviceInfo?: string | null;
}

export interface NbLoginLogPage {
  content: NbLoginLogRow[];
  totalElements: number;
  totalPages: number;
  number: number;
  /** auth-service erişilemediğinde true — "kayıt yok" ile karıştırılmasın. */
  degraded?: boolean;
}


/** Pano "ilgilenmen gerekenler" satırı — süresi dolan/dolacak üyelik. */
export interface NbDeadlineRow {
  memberId: string;
  companyName?: string | null;
  applicationNumber?: string | null;
  status?: string | null;
  /** TRIAL = ücretsiz deneme, PAYMENT_WINDOW = onay sonrası ödeme süresi. */
  kind: 'TRIAL' | 'PAYMENT_WINDOW';
  deadlineAt?: string | null;
  /** Sunucuda hesaplanır (saat dilimi kayması olmasın). Negatif = gecikmiş. */
  daysLeft?: number | null;
}

export interface NbAttention {
  deadlines: NbDeadlineRow[];
  submitted: number;
  needsInfo: number;
  approvedExpired: number;
  withinDays: number;
}

/**
 * Panonun eyleme dönük verisi: süresi dolan/dolacak üyelikler ve bekleyen
 * kuyruk sayıları. Sayı yerine SATIR döner; pano her satıra aksiyon koyabilsin.
 */
async function getDashboardAttention(withinDays = 7, opts?: Record<string, unknown>): Promise<NbAttention | null> {
  try {
    const res = await api.get<any>('/nb/admin/dashboard/attention', {
      params: { withinDays },
      ...opts,
    });
    return unwrap<NbAttention>(res.data);
  } catch {
    // Pano tek bir bölüm yüzünden komple boş kalmasın.
    return null;
  }
}

/**
 * NB üyelerinin giriş kayıtları. Kayıt auth-service'te tutuluyor;
 * nb-membership-service üyeleri süzüp oraya soruyor.
 */
async function getLoginLogs(params: {
  status?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
} = {}): Promise<NbLoginLogPage> {
  const res = await api.get<any>('/nb/admin/login-logs', { params });
  return (unwrap<NbLoginLogPage>(res.data) ?? {
    content: [], totalElements: 0, totalPages: 0, number: 0,
  }) as NbLoginLogPage;
}

/**
 * Profil fotoğrafı/logo upload için presigned URL al (admin yetkisiyle).
 */
async function getPresignedProfileUpload(
  memberId: string,
  kind: 'avatar' | 'cover' | 'gallery' | 'video',
  contentType: string,
  fileSize: number,
): Promise<{ uploadUrl: string; publicUrl: string }> {
  const body = { memberId, kind, contentType, fileSize };
  const res = await api.post<any>('/media/nb/presign/profile', body);
  // publicUrl = dosyanın okunacağı CDN adresi. uploadUrl yalnız PUT içindir;
  // query'si kırpılıp saklanamaz (R2'nin özel S3 adresi kalır, herkese açık değil).
  const presigned = unwrap<{ uploadUrl: string; publicUrl: string }>(res.data);
  if (!presigned) {
    // Sessizce null dönmek, çağıranın undefined bir adrese PUT atmasına yol
    // açıyordu; hata burada, kaynağında görünsün.
    throw new Error('Yükleme adresi alınamadı (presign boş döndü).');
  }
  return presigned;
}

/**
 * Dosyayı presigned URL'e doğrudan (PUT) yükle
 */
async function uploadFileToPresigned(uploadUrl: string, file: File, contentType: string): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
    },
    body: file,
  });
  if (!res.ok) {
    throw new Error('Upload failed');
  }
}


/**
 * Sprint 23.1 — NartGo kullanıcı autocomplete arama (admin manuel üye dropdown).
 *
 * Backend: GET /api/v1/nb/admin/users/search?q=...&limit=20
 * Admin JWT korumalı; nb-membership-service internal token ile auth-service'e proxy yapar.
 *
 * @param q     prefix arama (min 2 karakter; daha kısa string boş array döner)
 * @param limit max sonuç (default 20, max 50)
 */
export interface NbUserSearchResult {
  /** auth-service iç DB UUID'si — telefon/profil lookup için. NB üyeliği için KULLANMA. */
  userId: string;
  /** Keycloak UUID (JWT sub) — NB sistemi kullanıcıyı bununla tanır; NbMember.userId bu olmalı. */
  keycloakUserId?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  // Sprint 23.1+ — autocomplete kartı zenginleştirmesi
  phone?: string | null;
  createdAt?: string | null;
  /** ACTIVE / SUBMITTED / NEEDS_INFO / APPROVED_PENDING_PAYMENT vs. null. */
  nbMemberStatus?: string | null;
  /** True ise kullanıcı zaten "aktif" bir NB üyeliği içinde — submit bloklanmalı. */
  nbMemberConflict?: boolean;
  // Sprint 24 — NartGo profilinden NB formu pre-fill için
  race?: string | null;
  family?: string | null;
  currentCity?: string | null;
  currentDistrict?: string | null;
  hometownCity?: string | null;
  hometownVillage?: string | null;
  companyName?: string | null;
}

/** auth-service /families/race/{race} yanıtı. */
export interface RaceFamily {
  id: number;
  familyName: string;
  race: string;
}

async function searchUsers(q: string, limit = 20): Promise<NbUserSearchResult[]> {
  if (!q || q.trim().length < 3) return [];
  try {
    const res = await api.get<any>('/nb/admin/users/search', {
      params: { q: q.trim(), limit },
    });
    const data = unwrap<NbUserSearchResult[]>(res.data);
    return data ?? [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Sprint 24 — Sülale katalogunu seçilen ırka göre döner.
 * Endpoint: GET /api/v1/auth/families/race/{race} (auth-service, gateway-routed).
 * Race değerleri: adige, abhaz, cecen, dagistan, karacay, oset, other.
 *
 * Sülale autocomplete'i için kullanılır — admin manuel üye + verify case
 * detayları gibi NB formlarında ortak.
 */
async function listFamiliesByRace(race: string): Promise<RaceFamily[]> {
  if (!race || !race.trim()) return [];
  try {
    const res = await api.get<any>(`/auth/families/race/${encodeURIComponent(race)}`);
    return unwrap<RaceFamily[]>(res.data) ?? [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Sprint 24 — Kataloga yeni sülale ekle (admin).
 * Backend conflict check yapar (aynı race + familyName varsa 409). Caller 409'u
 * tolere edip mevcut kaydı seçtirebilir.
 *
 * Endpoint: POST /api/v1/auth/families body {familyName, race}.
 */
async function createFamily(familyName: string, race: string): Promise<RaceFamily | null> {
  const res = await api.post<any>('/auth/families', {
    familyName: familyName.trim(),
    race,
  });
  return unwrap<RaceFamily>(res.data);
}

/**
 * Sprint 23.1+ — Yeni-kullanıcı modunda email blur'da çalışır.
 * Email zaten kayıtlıysa frontend uyarı + tek-tıkla mod değişimi sunar.
 *
 * Yanıt:
 *  - null     : email kayıtlı değil (güvenle yeni-user akışı sürdürülebilir)
 *  - obje     : kullanıcı bulundu (userId, nbMemberStatus, nbMemberConflict, vs.)
 */
async function lookupUserByEmail(email: string): Promise<NbUserSearchResult | null> {
  if (!email || !email.trim()) return null;
  try {
    const res = await api.get<any>('/nb/admin/users/lookup', {
      params: { email: email.trim().toLowerCase() },
    });
    const data = unwrap<NbUserSearchResult | null>(res.data);
    // Boş obje veya kimliği olmayan veri yanlış-pozitif "kayıtlı" mesajına
    // neden oluyordu — userId yoksa null kabul et.
    if (!data || !data.userId) return null;
    return data;
  } catch (err: any) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

/**
 * Sprint 24 — userId ile NartGo kullanıcısı detayı (NB detay sayfası).
 * Aynı NbUserSearchResult şekli — NB üyelik durumu da iliştirilmiş.
 */
async function getUserById(userId: string): Promise<NbUserSearchResult | null> {
  if (!userId || !userId.trim()) return null;
  try {
    const res = await api.get<any>(`/nb/admin/users/${userId}`);
    const data = unwrap<NbUserSearchResult | null>(res.data);
    if (!data || !data.userId) return null;
    return data;
  } catch (err: any) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

// ============================================================
// Verification Queue
// ============================================================

async function listVerificationQueue(
  page = 0,
  size = 25,
  status?: VerificationCaseStatus,
): Promise<PagedResult<VerificationCase> | null> {
  try {
    const params: Record<string, string | number> = { page, size };
    if (status) params.status = status;
    const res = await api.get<any>('/nb/admin/verification/queue', { params });
    return unwrap<PagedResult<VerificationCase>>(res.data) ?? null;
  } catch (err: any) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

async function getVerificationCase(caseId: string): Promise<VerificationCase | null> {
  const res = await api.get<any>(`/nb/admin/verification/cases/${caseId}`);
  return unwrap<VerificationCase>(res.data);
}

/** Sprint 23 — Case'in tarihçesi (admin denetim görünümü). */
async function getCaseTimeline(
  caseId: string,
): Promise<import('./nbTypes').CaseTimelineEntry[]> {
  const res = await api.get<any>(`/nb/admin/verification/cases/${caseId}/timeline`);
  return unwrap<import('./nbTypes').CaseTimelineEntry[]>(res.data) ?? [];
}

async function submitCommitteeVote(caseId: string, body: CommitteeVoteRequest): Promise<void> {
  await api.post(`/nb/admin/verification/cases/${caseId}/votes`, body);
}

async function decideVerification(
  caseId: string,
  status: VerificationCaseStatus,
  note?: string
): Promise<VerificationCase | null> {
  const res = await api.post<any>(`/nb/admin/verification/cases/${caseId}/decide`, null, {
    params: { status, note },
  });
  return unwrap<VerificationCase>(res.data);
}

/**
 * Bu üyeye deneme teklif edilsin mi — üyeye özel ticari karar.
 *
 * <b>Onaydan önce</b> çağrılmalı: onay e-postası da bu karara bakıyor, sonradan
 * değiştirmek gönderilmiş maili geri almaz.
 */
async function setTrialOffer(memberId: string, allowed: boolean): Promise<NbMember | null> {
  const res = await api.patch<any>(`/nb/admin/members/${memberId}/trial-offer`, null, {
    params: { allowed },
  });
  return unwrap<NbMember>(res.data);
}

async function listTierDocPolicies(): Promise<TierDocumentPolicy[]> {
  const res = await api.get<any>('/nb/admin/verification/tier-doc-policies');
  return unwrap<TierDocumentPolicy[]>(res.data) ?? [];
}

async function updateTierDocPolicy(
  tier: MembershipTier,
  requiredDocTypes: VerificationDocumentType[],
): Promise<TierDocumentPolicy | null> {
  const res = await api.put<any>(`/nb/admin/verification/tier-doc-policies/${tier}`, {
    requiredDocTypes,
  });
  return unwrap<TierDocumentPolicy>(res.data);
}

// ============================================================
// Tiers (Sprint 26 — dynamic tier management)
// ============================================================

async function listTiers(): Promise<TierConfig[]> {
  const res = await api.get<any>('/nb/admin/membership/tiers');
  return unwrap<TierConfig[]>(res.data) ?? [];
}

async function upsertTier(id: string, body: TierConfigUpdate): Promise<TierConfig | null> {
  const res = await api.put<any>(`/nb/admin/membership/tiers/${id}`, body);
  return unwrap<TierConfig>(res.data);
}

// ============================================================
// Sectors
// ============================================================

async function listSectors(): Promise<Sector[]> {
  const res = await api.get<any>('/nb/admin/directory/sectors');
  return unwrap<Sector[]>(res.data) ?? [];
}

async function upsertSector(body: Sector): Promise<Sector | null> {
  const res = await api.put<any>('/nb/admin/directory/sectors', body);
  return unwrap<Sector>(res.data);
}

// ============================================================
// Job Titles (ünvan/pozisyon kataloğu — profesyonel üyelik)
// ============================================================

async function listJobTitles(): Promise<JobTitle[]> {
  const res = await api.get<any>('/nb/admin/directory/job-titles');
  return unwrap<JobTitle[]>(res.data) ?? [];
}

async function upsertJobTitle(body: JobTitle): Promise<JobTitle | null> {
  const res = await api.put<any>('/nb/admin/directory/job-titles', body);
  return unwrap<JobTitle>(res.data);
}

async function deleteJobTitle(id: string): Promise<void> {
  await api.delete(`/nb/admin/directory/job-titles/${id}`);
}

// ============================================================
// Testimonials (referanslar — küratörlü üye sözleri)
// ============================================================

async function listTestimonials(): Promise<Testimonial[]> {
  const res = await api.get<any>('/nb/admin/membership/testimonials');
  return unwrap<Testimonial[]>(res.data) ?? [];
}

async function createTestimonial(body: TestimonialUpsert): Promise<Testimonial | null> {
  const res = await api.post<any>('/nb/admin/membership/testimonials', body);
  return unwrap<Testimonial>(res.data);
}

async function updateTestimonial(id: string, body: TestimonialUpsert): Promise<Testimonial | null> {
  const res = await api.put<any>(`/nb/admin/membership/testimonials/${id}`, body);
  return unwrap<Testimonial>(res.data);
}

async function deleteTestimonial(id: string): Promise<void> {
  await api.delete(`/nb/admin/membership/testimonials/${id}`);
}

// ============================================================
// Value Chain (Sprint 9 — Matching #1)
// ============================================================

async function listValueChain(): Promise<ValueChainEdge[]> {
  const res = await api.get<any>('/nb/admin/directory/value-chain');
  return unwrap<ValueChainEdge[]>(res.data) ?? [];
}

async function createValueChain(body: ValueChainEdgeCreate): Promise<ValueChainEdge | null> {
  const res = await api.post<any>('/nb/admin/directory/value-chain', body);
  return unwrap<ValueChainEdge>(res.data);
}

async function updateValueChain(id: string, body: ValueChainEdgeUpdate): Promise<ValueChainEdge | null> {
  const res = await api.put<any>(`/nb/admin/directory/value-chain/${id}`, body);
  return unwrap<ValueChainEdge>(res.data);
}

async function deleteValueChain(id: string): Promise<void> {
  await api.delete(`/nb/admin/directory/value-chain/${id}`);
}

async function bulkImportValueChain(
  body: ValueChainBulkImportRequest,
): Promise<ValueChainBulkImportResult | null> {
  const res = await api.post<any>('/nb/admin/directory/value-chain/bulk-import', body);
  return unwrap<ValueChainBulkImportResult>(res.data);
}

// ============================================================
// Matching batch + Embedding jobs (Sprint 10)
// ============================================================

async function triggerMatchingBatch(): Promise<MatchBatchSummary | null> {
  const res = await api.post<any>('/nb/admin/directory/matching/batch/trigger');
  return unwrap<MatchBatchSummary>(res.data);
}

async function listEmbeddingJobs(
  status: EmbeddingJobStatus = 'FAILED',
  page = 0,
  size = 50,
): Promise<EmbeddingJob[]> {
  const res = await api.get<any>('/nb/admin/directory/embedding/jobs', {
    params: { status, page, size },
  });
  return unwrap<EmbeddingJob[]>(res.data) ?? [];
}

async function retryEmbeddingJob(id: string): Promise<EmbeddingJob | null> {
  const res = await api.post<any>(`/nb/admin/directory/embedding/jobs/${id}/retry`);
  return unwrap<EmbeddingJob>(res.data);
}

// ============================================================
// DLQ (per-service)
// ============================================================

async function listDlqEntries(service: string, page = 0, size = 50): Promise<NbDlqEntry[]> {
  try {
    const res = await api.get<any>(`/nb/admin/dlq/${service}`, { params: { page, size } });
    return unwrap<NbDlqEntry[]>(res.data) ?? [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

async function replayDlqEntry(service: string, eventDbId: string): Promise<NbDlqEntry | null> {
  const res = await api.post<any>(`/nb/admin/dlq/${service}/${eventDbId}/replay`);
  return unwrap<NbDlqEntry>(res.data);
}

// ── Admin İletişim & Tanıştırma (docs/plan/nb-admin-iletisim-tanistir.md) ────

/** Üyeye tekil push bildirimi (in-app kaydı + FCM; NB tercih kapısı uygulanır). */
async function sendPush(
  memberId: string,
  body: { title: string; message: string },
): Promise<void> {
  await api.post(`/nb/admin/members/${memberId}/push`, body);
}

export type NbIntroductionStatus =
  | 'INTRODUCED'
  | 'MEETING_PENDING'
  | 'MET'
  | 'CLOSED_SUCCESS'
  | 'CLOSED_NO_RESULT';

export const NB_INTRODUCTION_STATUS_LABEL: Record<NbIntroductionStatus, string> = {
  INTRODUCED: 'Tanıştırıldı',
  MEETING_PENDING: 'Görüşme bekliyor',
  MET: 'Görüştüler',
  CLOSED_SUCCESS: 'Sonuç: iş birliği',
  CLOSED_NO_RESULT: 'Sonuçsuz kapandı',
};

export interface NbIntroduction {
  id: string;
  memberAId: string;
  memberAName: string;
  memberBId: string;
  memberBName: string;
  /** Ortak/varsayılan metin. Tarafa özel metin yoksa iki tarafa da bu gider. */
  reason: string;
  /** A tarafına özel metin; null ise `reason` gösterilmiştir. */
  reasonForA?: string | null;
  /** B tarafına özel metin; null ise `reason` gösterilmiştir. */
  reasonForB?: string | null;
  status: NbIntroductionStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Sonuç sorusu özeti. Yalnız liste cevaplarında dolu. */
  feedback?: NbIntroFeedbackSummary | null;
}

// ── Tanıştırma sonuç sorusu (docs/plan/nb-tanistirma-geri-bildirim.md) ──

export type NbFeedbackAnswer = 'WON' | 'NO_RESULT' | 'UNDECIDED';

export const NB_FEEDBACK_ANSWER_LABEL: Record<NbFeedbackAnswer, string> = {
  WON: 'İş birliği sağlandı',
  NO_RESULT: 'Sonuç alınmadı',
  UNDECIDED: 'Henüz netleşmedi',
};

/** Bir tarafın soru durumu: sorulmadı, cevap bekleniyor, cevapladı, süre doldu. */
export type NbFeedbackSideState = 'NOT_ASKED' | 'WAITING' | 'ANSWERED' | 'NO_ANSWER';

export interface NbIntroFeedbackSummary {
  a: { state: NbFeedbackSideState; answer: NbFeedbackAnswer | null };
  b: { state: NbFeedbackSideState; answer: NbFeedbackAnswer | null };
  /** Taraflar ya da taraf ile kayıtlı durum birbirini tutmuyor. */
  conflict: boolean;
}

export interface NbIntroFeedbackRow {
  id: string;
  channel: 'EMAIL' | 'WHATSAPP' | 'ADMIN';
  askedAt: string;
  remindedAt?: string | null;
  answer?: NbFeedbackAnswer | null;
  note?: string | null;
  answeredAt?: string | null;
  answerChannel?: 'EMAIL_LINK' | 'WHATSAPP' | 'APP' | 'ADMIN' | null;
  closesAt: string;
  closed: boolean;
  /** Hatırlatmanın açılacağı an; null = gönderilemez. */
  remindAvailableAt?: string | null;
}

export interface NbIntroFeedbackSide {
  memberId: string;
  companyName?: string | null;
  sendable: boolean;
  blockReason?: string | null;
  feedback?: NbIntroFeedbackRow | null;
}

export interface NbIntroFeedbackView {
  introductionId: string;
  status: NbIntroductionStatus;
  introducedAt: string;
  /** "Sonuç sorulabilir" ipucu (tanıştırma + 30 gün). */
  suggestedAskAt?: string | null;
  conflict: boolean;
  sides: NbIntroFeedbackSide[];
}

export interface NbIntroFeedbackSendResult {
  view: NbIntroFeedbackView;
  results: { memberId: string; sent: boolean; error?: string | null }[];
}

async function introFeedback(introId: string): Promise<NbIntroFeedbackView> {
  const res = await api.get<any>(`/nb/admin/introductions/${introId}/feedback`);
  return unwrap<NbIntroFeedbackView>(res.data) as NbIntroFeedbackView;
}

/** Seçili taraflara sonuç sorusu e-postası. Taraf başına sonuç döner. */
async function sendIntroFeedback(introId: string, memberIds: string[]): Promise<NbIntroFeedbackSendResult> {
  const res = await api.post<any>(`/nb/admin/introductions/${introId}/feedback/send`, { memberIds });
  return unwrap<NbIntroFeedbackSendResult>(res.data) as NbIntroFeedbackSendResult;
}

async function remindIntroFeedback(introId: string, memberId: string): Promise<NbIntroFeedbackView> {
  const res = await api.post<any>(`/nb/admin/introductions/${introId}/feedback/remind`, { memberId });
  return unwrap<NbIntroFeedbackView>(res.data) as NbIntroFeedbackView;
}

/** Admin cevabı üyeden kendisi aldı (telefon, yüz yüze) ve işliyor. */
async function recordIntroFeedback(
  introId: string,
  body: { memberId: string; answer: NbFeedbackAnswer; note?: string },
): Promise<NbIntroFeedbackView> {
  const res = await api.post<any>(`/nb/admin/introductions/${introId}/feedback/record`, body);
  return unwrap<NbIntroFeedbackView>(res.data) as NbIntroFeedbackView;
}

/**
 * İki üyeyi tanıştır — iki tarafa push + e-posta gider, kayıt döner.
 *
 * `reason` ortak metin; `reasonForA` / `reasonForB` verilirse o tarafa onun
 * metni gider. Tanıştırma mesajı doğası gereği taraflı: bir tarafa "sizin de
 * Kocaeli merkezli EPC firmanız var" demek anlamlı, aynı cümle diğer tarafa
 * gittiğinde anlamsız duruyor.
 *
 * Her tarafın göreceği bir metin olmak zorunda: ya ortak metin dolu olmalı ya
 * da iki taraf metni de yazılmalı. Sunucu bunu doğruluyor.
 */
/** Bir tarafın teslim sonucu: uygulama bildirimi kaydedildi mi, e-posta gitti mi. */
export interface NbIntroDelivery {
  push: boolean;
  email: boolean;
}

export interface NbIntroduceResult {
  introduction: NbIntroduction;
  /** Seçili üyeye (A) teslim. Teslim best-effort: biri düşse de kayıt kalır. */
  deliveryA: NbIntroDelivery;
  deliveryB: NbIntroDelivery;
}

async function createIntroduction(body: {
  memberAId: string;
  memberBId: string;
  reason?: string;
  reasonForA?: string;
  reasonForB?: string;
}): Promise<NbIntroduceResult> {
  const res = await api.post<any>('/nb/admin/introductions', body);
  return unwrap<NbIntroduceResult>(res.data) as NbIntroduceResult;
}

/**
 * Eşleştirme motorunun bir aday önerisi. Puanın bileşenleri ayrı geliyor;
 * panel bunlardan "neden önerildi" cümlesini kuruyor.
 */
export interface NbMatchSuggestion {
  memberId: string;
  displayName?: string | null;
  companyName?: string | null;
  logoUrl?: string | null;
  sectorCode?: string | null;
  city?: string | null;
  summary?: string | null;
  /** 0 = birebir, 2 = zıt. Benzerlik = 1 - cosineDistance / 2. */
  cosineDistance?: number | null;
  /** Sektörler arası tedarik ilişkisinin ağırlığı (0-1); ilişki yoksa 0. */
  valueChainWeight?: number | null;
  sameCity?: boolean | null;
  verifiedBusiness?: boolean | null;
  /** Bileşik puan (0-1 civarı). */
  score?: number | null;
}

/** READY = öneri üretilebilir; NO_PROFILE / NO_EMBEDDING = veri eksik. */
export type NbMatchAnchorState = 'READY' | 'NO_PROFILE' | 'NO_EMBEDDING';

/**
 * Tanıştır ekranı için: seçili üyeye eşleştirme motorunun en uygun adayları.
 * Liste boşsa `anchorState` sebebi söyler (aday mı yok, veri mi yok).
 */
export interface NbDismissedSuggestion { memberId: string; companyName: string; reason?: string | null; dismissedAt: string }

async function introductionSuggestions(
  memberId: string, limit = 10,
): Promise<{ items: NbMatchSuggestion[]; anchorState: NbMatchAnchorState; dismissed?: NbDismissedSuggestion[] }> {
  const res = await api.get(`/nb/admin/directory/match/${memberId}/suggestions`, { params: { limit } });
  return unwrap<{ items: NbMatchSuggestion[]; anchorState: NbMatchAnchorState; dismissed?: NbDismissedSuggestion[] }>(res.data)
    ?? { items: [], anchorState: 'NO_PROFILE' };
}

async function dismissIntroductionSuggestion(memberId: string, candidateId: string, reason?: string) {
  await api.put(`/nb/admin/directory/match/${memberId}/dismissed/${candidateId}`, { reason });
}

async function restoreIntroductionSuggestion(memberId: string, candidateId: string) {
  await api.delete(`/nb/admin/directory/match/${memberId}/dismissed/${candidateId}`);
}

/** Bir tarafa gönderilecek WhatsApp taslağı. */
export interface NbIntroDraft {
  memberId: string;
  memberName?: string | null;
  /** Numarası kayıtlı olmayan üyede null — panel çalışmayan düğme çizmez. */
  phone?: string | null;
  draft: string;
}

/**
 * Tanıştırmanın üçüncü kanalı: uygulama bildirimi ve e-posta sunucudan çıkar,
 * WhatsApp mesajını admin kendi gönderir. Taslak karşı tarafın gerçeklerini
 * (şirket, şehir, sektör) doldurur.
 */
async function introductionDrafts(body: {
  memberAId: string;
  memberBId: string;
  reason?: string;
  reasonForA?: string;
  reasonForB?: string;
}): Promise<{ a: NbIntroDraft; b: NbIntroDraft } | null> {
  const res = await api.post<any>('/nb/admin/introductions/draft', body);
  return unwrap<{ a: NbIntroDraft; b: NbIntroDraft }>(res.data);
}

async function listIntroductions(params: {
  memberId?: string;
  page?: number;
  size?: number;
}): Promise<{ items: NbIntroduction[]; totalElements: number; totalPages: number; page: number; stats?: { total: number; open: number; successful: number } }> {
  const res = await api.get<any>('/nb/admin/introductions', { params });
  return (
    unwrap<{ items: NbIntroduction[]; totalElements: number; totalPages: number; page: number; stats?: { total: number; open: number; successful: number } }>(
      res.data,
    ) ?? { items: [], totalElements: 0, totalPages: 0, page: 0 }
  );
}

/** Tanıştırma takip kaydını güncelle (durum ve/veya not). */
async function updateIntroduction(
  introId: string,
  body: { status?: NbIntroductionStatus; adminNote?: string },
): Promise<NbIntroduction> {
  const res = await api.patch<any>(`/nb/admin/introductions/${introId}`, body);
  return unwrap<NbIntroduction>(res.data) as NbIntroduction;
}


// ─────────────────────────────────────────────────────────────
// İhale modülü (docs/NartBusiness_Ihale_Modulu_Spec.docx)
//
// Sistem önerir, insan karar verir: eşleşmeler ÖNERİdir, yönlendirmeyi
// admin manuel yapar. Otomatik toplu bildirim yok.
// ─────────────────────────────────────────────────────────────

export type NbTenderStatus = 'NEW' | 'REVIEWED' | 'ARCHIVED';
export type NbTenderReferralStatus = 'SENT' | 'INTERESTED' | 'BID' | 'DECLINED' | 'WON';
export type NbTenderChannel = 'WHATSAPP' | 'IN_APP';

export const NB_TENDER_STATUS_LABEL: Record<NbTenderStatus, string> = {
  NEW: 'Yeni',
  REVIEWED: 'İncelendi',
  ARCHIVED: 'Arşiv',
};

export const NB_TENDER_REFERRAL_STATUS_LABEL: Record<NbTenderReferralStatus, string> = {
  SENT: 'Gönderildi',
  INTERESTED: 'İlgilendi',
  BID: 'Teklif verdi',
  DECLINED: 'İlgilenmedi',
  WON: 'Kazandı',
};

export interface NbTenderListItem {
  id: string;
  source: string;
  externalId: string;
  title: string;
  tenderType?: string | null;
  province?: string | null;
  authority?: string | null;
  deadline?: string | null;
  status: NbTenderStatus;
  matchCount: number;
  createdAt: string;
  /**
   * Son teklif tarihi geçti mi. Sunucu bu satırları varsayılan olarak hiç
   * göndermez; yalnız includeExpired ile istendiğinde gelir ve o zaman
   * yönlendirilemez olduğunu bu alan taşır.
   */
  expired?: boolean;
}

export interface NbTenderMatch {
  memberId: string;
  memberName: string;
  city?: string | null;
  sectorCodes: string[];
  score: number;
  matchedOn: string[];
  alreadyReferred: boolean;
  /** Üyelik durumu (ACTIVE, TRIAL, APPROVED_PENDING_PAYMENT, EXPIRED…). */
  memberStatus?: string | null;
  /**
   * Üye bildirimi alır ama ihaleyi göremez — ödemesi bekliyor.
   * Bu üyeye yönlendirme yapmak kasıtlı olabilir: haber onu geri getirir,
   * içerik ödemeden sonra açılır.
   */
  paywalled: boolean;
}

export interface NbTenderReferral {
  tenderId?: string;
  tenderTitle?: string | null;
  id: string;
  memberId: string;
  memberName: string;
  channel: NbTenderChannel;
  status: NbTenderReferralStatus;
  note?: string | null;
  consortiumIds: string[];
  createdAt: string;
  /** Uygulama içi bildirimin gerçekten gittiği an (IN_APP kanalı). */
  notifiedAt?: string | null;
  /** Gönderim anında üye ödemesizdi — maskeli teaser gördü. */
  lockedOnSend: boolean;
  /** Üyenin yönlendirmeyi ilk açtığı an. */
  viewedAt?: string | null;
  /** Kilitli gidip ödeme sonrası açılan yönlendirme — duvarın getirisi. */
  unlockedAt?: string | null;
  /**
   * Admin bu üyeyi eşleşme listesi DIŞINDAN seçti (algoritma önermedi).
   * Sunucu hesaplar; algoritmanın gerçek isabetini ölçmeyi mümkün kılar.
   */
  manualPick?: boolean;
  /**
   * Tanışma yönlendirmesi olarak duvarsız gitti (üyenin ilki).
   * Ödemesiz üyenin ihaleyi neden açık gördüğünü açıklar.
   */
  grantedOpen?: boolean;
}

export interface NbTenderDetail {
  id: string;
  source: string;
  externalId: string;
  title: string;
  description?: string | null;
  tenderType?: string | null;
  okasCodes: string[];
  province?: string | null;
  authority?: string | null;
  deadline?: string | null;
  sourceUrl?: string | null;
  status: NbTenderStatus;
  createdAt: string;
  matches: NbTenderMatch[];
  referrals: NbTenderReferral[];
}

export interface NbConsortiumCandidate {
  memberId: string;
  memberName: string;
  sector: string;
  score: number;
  matchedOn: string[];
}

async function listTenders(params: {
  status?: NbTenderStatus;
  /** Süresi geçmiş ihaleleri de getir. Varsayılan: getirme. */
  includeExpired?: boolean;
  page?: number;
  size?: number;
}): Promise<PagedResult<NbTenderListItem>> {
  const res = await api.get<any>('/nb/admin/tenders', { params });
  return (
    unwrap<PagedResult<NbTenderListItem>>(res.data) ?? {
      content: [],
      page: 0,
      size: 0,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    }
  );
}

async function getTenderCounts(): Promise<Record<string, number>> {
  const res = await api.get<any>('/nb/admin/tenders/counts');
  return unwrap<Record<string, number>>(res.data) ?? {};
}

async function getTenderDetail(id: string): Promise<NbTenderDetail | null> {
  const res = await api.get<any>(`/nb/admin/tenders/${id}`);
  return unwrap<NbTenderDetail>(res.data);
}

async function updateTenderStatus(id: string, status: NbTenderStatus): Promise<void> {
  await api.patch(`/nb/admin/tenders/${id}/status`, { status });
}

/** Üye profilleri değiştiyse eşleştirmeyi yeniden çalıştırır. */
async function rematchTender(id: string): Promise<number> {
  const res = await api.post<any>(`/nb/admin/tenders/${id}/rematch`);
  return unwrap<number>(res.data) ?? 0;
}

/** Mesaj taslağı — partnerIds verilirse konsorsiyum şablonu döner. */
async function getTenderDraft(
  id: string,
  memberId: string,
  partnerIds?: string[],
): Promise<string> {
  const res = await api.get<any>(`/nb/admin/tenders/${id}/draft`, {
    params: { memberId, partnerIds },
    paramsSerializer: { indexes: null },
  });
  return unwrap<{ draft: string }>(res.data)?.draft ?? '';
}

async function referTender(
  id: string,
  body: { memberId: string; channel?: NbTenderChannel; consortiumIds?: string[]; note?: string },
): Promise<NbTenderReferral | null> {
  const res = await api.post<any>(`/nb/admin/tenders/${id}/refer`, body);
  return unwrap<NbTenderReferral>(res.data);
}

async function referTenderBatch(
  body: { memberId: string; tenderIds: string[]; channel?: NbTenderChannel; note?: string },
): Promise<NbTenderReferral[]> {
  const res = await api.post<any>('/nb/admin/tenders/refer-batch', body);
  return unwrap<NbTenderReferral[]>(res.data) ?? [];
}

async function updateTenderReferral(
  referralId: string,
  body: { status?: NbTenderReferralStatus; note?: string },
): Promise<NbTenderReferral | null> {
  const res = await api.patch<any>(`/nb/admin/tenders/referrals/${referralId}`, body);
  return unwrap<NbTenderReferral>(res.data);
}

async function listTenderReferrals(params: {
  memberId?: string;
  status?: NbTenderReferralStatus;
  page?: number;
  size?: number;
}): Promise<PagedResult<NbTenderReferral>> {
  const res = await api.get<any>('/nb/admin/tenders/referrals', { params });
  return (
    unwrap<PagedResult<NbTenderReferral>>(res.data) ?? {
      content: [],
      page: 0,
      size: 0,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    }
  );
}

/**
 * Yanlış eşleşme bildir — skorlama modeline negatif sinyal.
 *
 * Eşleşme listesinden çıkarmakla kalmaz, sinyali kalıcı kaydeder: aynı üye
 * bu ihaleyle bir daha eşleşmez ve kayıt, kelime ağırlıklarının gözden
 * geçirilmesinde kullanılır. Sessizce gizlemek, aynı hatanın yarın başka bir
 * ihalede tekrarlanması demekti.
 */
async function reportTenderMismatch(tenderId: string, memberId: string): Promise<void> {
  await api.post(`/nb/admin/tenders/${tenderId}/matches/${memberId}/mismatch`);
}

/** Tamamlayıcı (farklı sektörlerden) üye grubu önerisi. */
async function suggestConsortium(id: string): Promise<NbConsortiumCandidate[]> {
  const res = await api.get<any>(`/nb/admin/tenders/${id}/consortium`);
  return unwrap<NbConsortiumCandidate[]>(res.data) ?? [];
}


// ============================================================
// Kurum kataloğu (partner organizasyonlar)
// ============================================================
//
// Kurum, üyenin ağa hangi kuruluş aracılığıyla geldiğini söyler. Üyenin hangi
// KAPIDAN girdiğini söyleyen "source" alanından ayrıdır: source kapalı bir küme
// (web formu / uygulama / admin paneli), kurum ise açık uçlu ve panelden
// yönetilebilir. Yeni bir iş birliği başladığında sürüm çıkmadan eklenir.

export interface NbPartnerOrg {
  id: string;
  code: string;
  name: string;
  shortName: string;
  /** "KAFSİAD üyesi" — sunucuda kurulur ki mobil, web ve panel aynı ifadeyi göstersin. */
  badgeLabel: string;
  city?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  active: boolean;
  sortOrder: number;
  memberCount: number;
}

export interface NbPartnerOrgPayload {
  code?: string;
  name?: string;
  shortName?: string;
  city?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  active?: boolean;
  sortOrder?: number;
}

/** Pasifler dahil tüm katalog, her satırda bağlı üye sayısıyla. */
async function listPartnerOrgs(): Promise<NbPartnerOrg[]> {
  const res = await api.get<any>('/nb/admin/partner-orgs');
  return unwrap<NbPartnerOrg[]>(res.data) ?? [];
}

async function createPartnerOrg(payload: NbPartnerOrgPayload): Promise<NbPartnerOrg | null> {
  const res = await api.post<any>('/nb/admin/partner-orgs', payload);
  return unwrap<NbPartnerOrg>(res.data);
}

async function updatePartnerOrg(
  id: string,
  payload: NbPartnerOrgPayload,
): Promise<NbPartnerOrg | null> {
  const res = await api.put<any>(`/nb/admin/partner-orgs/${id}`, payload);
  return unwrap<NbPartnerOrg>(res.data);
}

/**
 * Kurumu pasifleştirir. Kalıcı silme bilerek yok: kayıt silinirse o kurumdan
 * gelen üyelerin geçmişi de silinmiş olur.
 */
async function deactivatePartnerOrg(id: string): Promise<NbPartnerOrg | null> {
  const res = await api.delete<any>(`/nb/admin/partner-orgs/${id}`);
  return unwrap<NbPartnerOrg>(res.data);
}

/**
 * Üyeyi bir kuruma bağlar. partnerOrgId null gönderilirse bağ kaldırılır.
 * badgeVisible null bırakılırsa mevcut rozet ayarı korunur.
 */
async function assignPartnerOrg(
  memberId: string,
  partnerOrgId: string | null,
  badgeVisible?: boolean,
): Promise<void> {
  await api.put(`/nb/admin/partner-orgs/members/${memberId}`, {
    partnerOrgId,
    badgeVisible: badgeVisible ?? null,
  });
}

export const nbAdminService = {
  // CV havuzu Faz 0
  listTalentApplications,
  updateTalentApplication,
  downloadTalentCv,
  // Kurucu danışmanlar
  listFoundingAdvisors,
  grantFoundingAdvisor,
  revokeFoundingAdvisor,
  // Alım listesi
  listRegularPurchases,
  setRegularPurchases,
  // Üye ayrıcalıkları
  listPendingPerks,
  listVerifiedPerks,
  verifyPerk,
  unverifyPerk,
  setMemberPerk,
  // Dashboard
  getDashboardStats,
  getReferralImpact,
  getModuleActivity,
  // Tiers
  listTiers,
  upsertTier,
  // Members
  listMembers,
  getDecisionBoard,
  memberEngagement,
  broadcast,
  getMember,
  memberViewStats,
  createMemberManually,
  listPendingInvites,
  resendInvite,
  cancelInvite,
  listJobPostings,
  hideJobPosting,
  publishJobPosting,
  listListings,
  createListing,
  getListing,
  updateListing,
  setListingStatus,
  setListingVisibility,
  listingStats,
  listingPairs,
  dismissListingPair,
  listingViewStats,
  listingCandidates,
  listingReferralDraft,
  referListing,
  listingReferralsOf,
  listListingReferrals,
  updateListingReferral,
  listReferrals,
  getReferral,
  updateReferral,
  setReferralStatus,
  referralStats,
  listQuestions,
  createQuestion,
  getQuestion,
  updateQuestion,
  setQuestionStatus,
  questionStats,
  updateMemberBusiness,
  generateDescriptionDraft,
  getDirectoryProfile,
  resolveMemberPhone,
  updateDirectoryProfile,
  getDashboardAttention,
  getLoginLogs,
  getPresignedProfileUpload,
  uploadFileToPresigned,
  searchUsers,
  lookupUserByEmail,
  getUserById,
  listFamiliesByRace,
  createFamily,
  getMemberImpact,
  suspendMember,
  reactivateMember,
  cancelMember,
  confirmBankTransfer,
  hardDeleteMember,
  listMemberPeriods,
  resendEmail,
  sendSetPasswordEmail,
  getMemberEmailContext,
  // İletişim & Tanıştırma
  sendPush,
  createIntroduction,
  introductionDrafts,
  listIntroductions,
  introductionSuggestions,
  dismissIntroductionSuggestion,
  restoreIntroductionSuggestion,
  updateIntroduction,
  introFeedback,
  sendIntroFeedback,
  remindIntroFeedback,
  recordIntroFeedback,
  // Deneme
  grantTrial,
  extendTrial,
  reopenApproval,
  bulkMemberAction,
  listBulkOperations,
  getBulkOperation,
  revokeTrial,
  // Verification
  listVerificationQueue,
  getVerificationCase,
  getCaseTimeline,
  submitCommitteeVote,
  decideVerification,
  setTrialOffer,
  listTierDocPolicies,
  updateTierDocPolicy,
  // Sectors
  listSectors,
  upsertSector,
  // Job Titles
  listJobTitles,
  upsertJobTitle,
  deleteJobTitle,
  // Testimonials (referanslar)
  listTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
  // Value Chain
  listValueChain,
  createValueChain,
  updateValueChain,
  deleteValueChain,
  bulkImportValueChain,
  // Matching + Embedding (Sprint 10)
  triggerMatchingBatch,
  listEmbeddingJobs,
  retryEmbeddingJob,
  // DLQ
  listDlqEntries,
  replayDlqEntry,
  // İhale modülü
  listTenders,
  getTenderCounts,
  getTenderDetail,
  updateTenderStatus,
  rematchTender,
  getTenderDraft,
  referTender,
  referTenderBatch,
  updateTenderReferral,
  listTenderReferrals,
  suggestConsortium,
  reportTenderMismatch,
  // Kurum kataloğu
  listPartnerOrgs,
  createPartnerOrg,
  updatePartnerOrg,
  deactivatePartnerOrg,
  assignPartnerOrg,
};
