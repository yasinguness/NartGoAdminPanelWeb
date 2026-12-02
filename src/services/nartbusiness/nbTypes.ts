// NartBusiness admin panel için DTO tipleri
// Sprint 7 — backend response şekilleriyle eşleşmeli.

export type MembershipTier = 'KURUCU' | 'STANDART' | 'GENC_GIRISIMCI' | 'PROFESYONEL' | 'PATRON';

// Sprint 23 — Komite-onaylı-sonra-öde akışı:
//   SUBMITTED → NEEDS_INFO → SUBMITTED → APPROVED_PENDING_PAYMENT → ACTIVE
//                                                                 → APPROVED_EXPIRED
//   SUBMITTED → REJECTED (komite reddi veya 3. NEEDS_INFO)
export type NbMemberStatus =
  | 'SUBMITTED'
  | 'NEEDS_INFO'
  | 'REJECTED'
  | 'APPROVED_PENDING_PAYMENT'
  | 'APPROVED_EXPIRED'
  | 'TRIAL'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'CANCELLED'
  /** @deprecated Sprint 22.5 ve öncesi. */
  | 'PENDING_VERIFICATION';

export type NbRace =
  | 'adige'
  | 'abhaz'
  | 'cecen'
  | 'karacay'
  | 'dagistan'
  | 'oset'
  | 'other';

/**
 * Google Places'tan gelen yapılandırılmış şirket adresi.
 * Tüm alanlar opsiyonel — formattedAddress (`description`) ve placeId en kritik olanlar.
 */
export interface CompanyAddressRequest {
  city?: string;
  district?: string;
  country?: string;
  postalCode?: string;
  /** Google Places `formatted_address` (en fazla 500 karakter). */
  description?: string;
  latitude?: number;
  longitude?: number;
  placeId?: string;
}

/**
 * Sprint 23 — Admin manuel üye oluşturma payload'ı.
 * Backend: POST /api/v1/nb/admin/members
 *
 * Sprint 23.1 — userId veya email'den en az biri zorunlu:
 *  - userId verilmişse direkt kullanılır
 *  - email verilmişse backend auth-service'te lookup yapar
 *  - email yok + createIfMissing=true → Keycloak'ta yeni user yaratılır (firstName + lastName zorunlu)
 */
export interface AdminCreateMemberRequest {
  userId?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  /** Ülke kodu — `+90` gibi. Mevcut user lookup'unda profil telefonu boşsa doldurulur. */
  phoneCode?: string;
  /** GSM numarası — sadece rakam, ülke kodu hariç (10-15 hane). */
  gsmNo?: string;
  createIfMissing?: boolean;
  /**
   * APPROVED_PENDING_PAYMENT ile oluştururken ödeme penceresi (gün, 1-365).
   * Boş → 7. Uzun tanıtım dönemlerinde mutlaka doldur; aksi hâlde üye 7 gün
   * sonra sessizce "onay süresi doldu"ya düşer.
   */
  paymentWindowDays?: number;
  requestedTier: MembershipTier;
  /** Üye tipi: BUSINESS (varsayılan) | PROFESSIONAL (kurumda karar verici). */
  memberType?: 'BUSINESS' | 'PROFESSIONAL';
  companyName: string;
  /** PROFESSIONAL: ünvan/pozisyon. */
  personJobTitle?: string;
  /** PROFESSIONAL: uzmanlık alanları. */
  expertise?: string;
  sectorCodes: string[];
  city: string;
  /** Google Places'tan gelen yapılandırılmış adres — opsiyonel ama önerilir. */
  companyAddress?: CompanyAddressRequest;
  /** Opsiyonel işletme tanıtım metni (max 300 karakter). */
  businessDescription?: string;
  race?: NbRace;
  clanName?: string;
  hometownDetail?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  instagramUrl?: string;
  /** TRIAL için trialDurationDays zorunludur. */
  targetStatus: 'ACTIVE' | 'APPROVED_PENDING_PAYMENT' | 'TRIAL';
  trialDurationDays?: number;
  grantFreeMembership?: boolean;
  verifiedBusiness?: boolean;
  /** Üyenin geldiği kurum. Boş bırakılabilir; kurumsuz üye normal durumdur. */
  partnerOrgId?: string | null;
  adminNote: string;
}

/**
 * Admin panel — mevcut üyenin işletme bilgilerini düzenleme payload'ı.
 * Backend: PUT /api/v1/nb/admin/members/{memberId}/business
 *
 * Lifecycle alanları (tier/status/period/ödeme) buraya dahil değil — onlar
 * suspend/cancel/reactivate gibi ayrı aksiyon endpoint'lerinde.
 */
export interface AdminUpdateBusinessRequest {
  companyName: string;
  sectorCodes: string[];
  city: string;
  companyAddress?: CompanyAddressRequest;
  businessDescription?: string;
  race?: NbRace;
  clanName?: string;
  hometownDetail?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  instagramUrl?: string;
  /** "Doğrulanmış İşletme" rozeti — admin elle açıp kapatabilir. */
  verifiedBusiness?: boolean;
  /** Audit trail — zorunlu. */
  adminNote: string;
}

/**
 * Admin panel — directory profil alanlarını ve logoyu güncelleme payload'ı.
 * Backend: PUT /api/v1/nb/admin/directory/{memberId}/profile
 */
export interface AdminUpdateDirectoryProfileRequest {
  adminNote: string;
  logoUrl?: string;
  displayName?: string;
  personRole?: string;
  expertise?: string;
  companyName?: string;
  sectorCodes?: string[];
  sectorCode?: string;
  subSectorCode?: string;
  companySize?: 'MICRO' | 'SMALL' | 'MEDIUM' | 'LARGE' | 'ENTERPRISE';
  foundedYear?: number;
  address?: CompanyAddressRequest;
  websiteUrl?: string;
  summary?: string;
  isPublic?: boolean;
  race?: NbRace;
  clanName?: string;
  hometownDetail?: string;
  linkedinUrl?: string;
  instagramUrl?: string;
  phoneNumber?: string;
  whatsappEnabled?: boolean;
  phoneVisibility?: 'NOBODY' | 'VERIFIED_MEMBERS' | 'MESSAGE_SENDERS' | 'EVERYONE';
  offerings?: any[];
  seeking?: any[];
  facebookUrl?: string;
  twitterUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  companyType?: 'SOLE_PROPRIETOR' | 'LLC' | 'JSC' | 'COOPERATIVE' | 'OTHER';
  brands?: string[];
  serviceCategories?: string[];
  workingHours?: Record<string, any>;
  photoUrls?: string[];
  promoVideoUrl?: string;
  promoVideoDurationSeconds?: number;
  /** Üyelere özel ayrıcalık ("" = temizle). Kaydetmek teyit etmez; teyit ayrı uçtan. */
  memberPerk?: string;
  /** Alım listesi: en fazla 5 kalem ([] = temizle). */
  regularPurchases?: string[];
  /** Bağlantılı ülke/bölgeler, ISO 3166 kodu ([] = temizle). */
  abroadCountries?: string[];
  // verifiedBusiness bilerek yok: rozetin doğruluk kaynağı üyelik servisi,
  // dizin profili oradan periyodik olarak hizalanıyor.
}

export interface NbMember {
  memberId: string;
  userId: string;
  /** Basvuru formundan gelen telefon (phoneCode + gsmNo birlesik). Backend
   *  MemberView'da bu adla gonderiyor; `phoneNumber` DEGIL. */
  submittedPhone?: string;
  /** NartGo hesabındaki e-posta (admin listesi ve detayında dolu; 2026-11-06). */
  email?: string;
  tier: MembershipTier;
  /** Üye tipi: BUSINESS (işletme) | PROFESSIONAL (kurumda karar verici). */
  memberType?: 'BUSINESS' | 'PROFESSIONAL';
  status: NbMemberStatus;
  joinedAt: string;
  currentPeriodId?: string;
  verificationCaseId?: string;

  // Profesyonel
  personJobTitle?: string;
  expertise?: string;

  // Ücretsiz deneme
  trialEndsAt?: string;
  trialUsed?: boolean;
  /**
   * Bu üyeye ücretsiz deneme teklif edilecek mi (yönetici kararı).
   *
   * `trialUsed` ile karıştırma: o "hakkını kullandı", bu "ona hiç
   * teklif etmedik". İkisi ayrı tutuluyor, yoksa deneme dönüşümü
   * ölçülemez hâle gelir.
   */
  trialOfferAllowed?: boolean;

  /**
   * NB uygulamasını en son ne zaman açtı. null = hiç açmamış.
   *
   * Üyelik kaydında değil auth-service'te tutuluyor; yalnız onu dolduran
   * uçlarda (üye listesi) dolu gelir, tekil üye okumasında null kalır.
   */
  nbLastActiveAt?: string | null;

  // Sprint 23 — Hafif KYC
  companyName?: string;
  sectorCodes?: string[];
  sectorCode?: string;
  city?: string;
  district?: string;
  country?: string;
  postalCode?: string;
  companyFormattedAddress?: string;
  businessDescription?: string;
  race?: NbRace;
  clanName?: string;
  hometownDetail?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  instagramUrl?: string;
  displayName?: string;
  personRole?: string;
  companySize?: 'MICRO' | 'SMALL' | 'MEDIUM' | 'LARGE' | 'ENTERPRISE';
  foundedYear?: number;
  phoneNumber?: string;
  whatsappEnabled?: boolean;
  phoneVisibility?: 'NOBODY' | 'VERIFIED_MEMBERS' | 'MESSAGE_SENDERS' | 'EVERYONE';
  facebookUrl?: string;
  twitterUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  companyType?: 'SOLE_PROPRIETOR' | 'LLC' | 'JSC' | 'COOPERATIVE' | 'OTHER';
  nartgoTenureMonths?: number | null;

  // Kurum — üyenin ağa hangi kuruluş aracılığıyla geldiği.
  //
  // Etiket değil id taşınıyor: kurum kataloğu az sayıda ve yavaş değişen bir
  // liste, panel onu tek seferde çekip eşliyor. Sayfalı üye listesinde satır
  // başına kurum sorgusu açmak gereksiz maliyet olurdu.
  partnerOrgId?: string | null;
  /**
   * Rozet profilde gösterilsin mi. Kurum bağından AYRI anahtar: bağ üyenin
   * nereden geldiğini kaydeder ve değişmez, rozet ise kurum üyeliği düştüğünde
   * kapatılır.
   */
  partnerOrgBadgeVisible?: boolean;

  // Sprint 23 — Komite döngüsü
  needsInfoCount?: number;

  // Sprint 23 — 7-gün ödeme penceresi
  approvedAt?: string;
  approvalExpiresAt?: string;

  // Sprint 23 — "Doğrulanmış İşletme" rozeti
  verifiedBusiness?: boolean;
  verifiedAt?: string;
  
  // Directory Profile Alanları
  logoUrl?: string;

  // Sprint 27 — Apply form'da seçilen ödeme yöntemi (Kart vs Havale)
  paymentMethod?: 'IYZICO' | 'BANK_TRANSFER';
}

export type VerificationCaseStatus =
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'NEEDS_INFO'
  | 'APPROVED'
  | 'REJECTED';

export type VerificationDocumentType =
  | 'VERGI_LEVHASI'
  | 'TICARET_SICIL'
  | 'IMZA_SIRKULERI'
  | 'KIMLIK'
  | 'KULTUREL_BEYAN';

export interface VerificationDocument {
  id: string;
  caseId: string;
  type: VerificationDocumentType;
  mediaUrl: string;
  uploadedAt: string;
}

export type CaseTimelineEntryType =
  | 'SUBMITTED'
  | 'VOTE'
  | 'NEEDS_INFO'
  | 'APPROVED'
  | 'REJECTED'
  | 'USER_RESPONSE';

export interface CaseTimelineEntry {
  at: string;
  type: CaseTimelineEntryType;
  actorUserId?: string;
  actorDisplayName?: string;
  description: string;
  detail?: string;
}

export interface VerificationCase {
  caseId: string;
  memberId: string;
  userId: string;
  tier?: MembershipTier;
  status: VerificationCaseStatus;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
  needsInfoCount?: number;

  // Sprint 23 — Hafif KYC denormalize (event payload'undan)
  companyName?: string;
  sectorCodes?: string[];
  sectorCode?: string;
  city?: string;
  district?: string;
  country?: string;
  race?: NbRace;
  clanName?: string;
  hometownDetail?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  instagramUrl?: string;
  nartgoTenureMonths?: number | null;

  documents: VerificationDocument[];
}

// Sprint 26 — admin'den yönetilen dinamik üyelik tier konfigürasyonu
/** Tier'a bağlı yetkiler — admin düzenler, üye UI'ında gösterilir. */
export interface NbEntitlements {
  directoryBoost: boolean;
  weeklySpotlight: boolean;
  goldBadge: boolean;
  searchPriority: boolean;
  mediaSlots: number;
  matchPriority: boolean;
  profileAnalytics: boolean;
  conciergeSupport: boolean;
  teamSeats: number;
  jobPostingEnabled: boolean;
  rfqEarlyAccess: boolean;
}

export interface TierConfig {
  id: string;
  code: string;
  displayName: string;
  priceAmount: number;
  currency: string;
  pricePeriod: string;
  shortDescription?: string;
  features: string[];
  sortOrder: number;
  active: boolean;
  entitlements?: NbEntitlements;
}

export interface TierConfigUpdate {
  displayName: string;
  priceAmount: number;
  currency: string;
  pricePeriod: string;
  shortDescription?: string;
  features: string[];
  sortOrder: number;
  active: boolean;
  entitlements?: NbEntitlements;
}

export interface Sector {
  code: string;
  parentCode?: string;
  nameTr: string;
  nameEn?: string;
  /**
   * Sektör seçiminde gösterilen kısa örnekler ("müteahhitlik, hafriyat, …").
   * Admin notu DEĞİL: başvuru ve profil formlarında sektör adının altında
   * görünür ve kullanıcının doğru sektörü seçmesini sağlar.
   */
  description?: string;
  /** Aynı örneklerin İngilizcesi. Boşsa istemci Türkçesini gösterir. */
  descriptionEn?: string;
  sortOrder: number;
  active: boolean;
}

// Profesyonel üye ünvan/pozisyon kataloğu (admin'den yönetilir — sektörler gibi).
export interface JobTitle {
  id?: string; // null/undefined = yeni kayıt
  /**
   * Türkçe etiket — KİMLİK. Üyenin ünvanı arka uca bu metinle kaydediliyor;
   * değiştirmek kayıtlı üyelerin ünvanını koparır.
   */
  label: string;
  /** İngilizce gösterim adı. Boşsa istemci Türkçesine düşer. */
  labelEn?: string;
  sortOrder: number;
  active: boolean;
}

// Sprint 9 — sektör değer-zinciri (Matching #1)
export type ChainDirection = 'SUPPLIES_TO' | 'BUYS_FROM' | 'COLLABORATES';

export interface ValueChainEdge {
  id: string;
  sourceSector: string;
  targetSector: string;
  direction: ChainDirection;
  weight: number;     // 0.0 - 1.0
  notes?: string;
  active: boolean;
  updatedAt: string;
}

export interface ValueChainEdgeCreate {
  sourceSector: string;
  targetSector: string;
  direction: ChainDirection;
  weight: number;
  notes?: string;
  alsoReverse?: boolean;
}

export interface ValueChainBulkImportRequest {
  edges: ValueChainEdgeCreate[];
  upsert: boolean;
}

export interface ValueChainBulkImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export interface ValueChainEdgeUpdate {
  weight?: number;
  notes?: string;
  active?: boolean;
}

// Sprint 10
export type EmbeddingJobStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

export interface EmbeddingJob {
  id: string;
  memberId: string;
  status: EmbeddingJobStatus;
  attempts: number;
  lastError?: string;
  enqueuedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface MatchBatchSummary {
  anchorsProcessed: number;
  suggestionsEmitted: number;
  elapsedMs: number;
}

/**
 * TYFCB — topluluğun yönlendirmelerle ürettiği kapanan iş değeri.
 * Backend: GET /api/v1/nb/needs/stats/referral-impact
 */
export interface ReferralImpact {
  totalDealValueTry: number;
  wonCount: number;
  dealValueTryLast12Months: number;
  wonCountLast12Months: number;
}

/**
 * Admin "Modül Aktivitesi" — topluluk modüllerinin kullanım hacmi.
 * Backend: GET /api/v1/nb/community/stats/module-activity
 */
export interface ModuleActivity {
  mentorshipTotal: number;
  mentorshipMatched: number;
  mentorshipLast30: number;
  ventureTotal: number;
  ventureFormed: number;
  ventureLast30: number;
  questionTotal: number;
  questionLast30: number;
}

export interface NbDashboardStats {
  totalMembers: number;
  activeMembers: number;
  pendingVerification: number;
  paymentPending: number;
  membersByTier: Record<MembershipTier, number>;
  recentApplicationsLast7Days: number;
}

export type CommitteeVoteType = 'APPROVE' | 'REJECT' | 'NEEDS_INFO';

export type MembershipPeriodStatus =
  | 'PAYMENT_PENDING'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'REFUNDED'
  | 'CANCELLED';

export interface NbPeriodView {
  bankTransferReference?: string | null;
  paymentConfirmedAt?: string | null;
  paymentConfirmedBy?: string | null;
  durationMonths?: number | null;
  planId?: string | null;
  id: string;
  memberId: string;
  tier: MembershipTier;
  startsAt: string;
  endsAt: string;
  fee: number;
  currency: string;
  paymentId?: string | null;
  status: MembershipPeriodStatus;
  createdAt: string;
}

// Sprint 24 — admin lifecycle aksiyonları
export type AdminMemberAction = 'SUSPEND' | 'REACTIVATE' | 'CANCEL';

/** PATCH suspend/reactivate/cancel payload — kategori + min-30-char gerekçe. */
export interface AdminActionRequest {
  category: string;
  note: string;
}

/**
 * GET /members/{memberId}/impact yanıtı — UI aksiyon butonlarını disable/enable
 * eder ve kullanıcıya "şu kayıtlar etkilenecek" uyarısı verir.
 */
export interface AdminImpactPreview {
  memberId: string;
  status: NbMemberStatus;
  tier: MembershipTier;
  activePeriods: number;
  paymentPendingPeriods: number;
  verifiedBusiness: boolean;
  currentPeriodId?: string | null;
  allowedActions: AdminMemberAction[];
}

export interface CommitteeVoteRequest {
  vote: CommitteeVoteType;
  note?: string;
}

export interface NbDlqEntry {
  id: string;
  eventId: string;
  topic: string;
  eventType: string;
  aggregateId: string;
  retryCount: number;
  lastError?: string;
  createdAt: string;
  deadLetteredAt: string;
}

export interface PagedResult<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface TierDocumentPolicy {
  tier: MembershipTier;
  requiredDocTypes: VerificationDocumentType[];
  updatedAt?: string;
  updatedByUserId?: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp?: string;
}

// ── Referanslar (küratörlü üye sözleri) ──

export interface Testimonial {
  id: string;
  authorName: string;
  authorCompany?: string;
  authorTitle?: string;
  quote: string;
  avatarUrl?: string;
  approved: boolean;
  sortOrder: number;
}

export interface TestimonialUpsert {
  authorName: string;
  authorCompany?: string;
  authorTitle?: string;
  quote: string;
  avatarUrl?: string;
  memberId?: string;
  approved: boolean;
  sortOrder: number;
}

/**
 * Üye ayrıcalığı satırı (nb-directory V39).
 * Backend: GET /nb/admin/directory/perks/pending, POST|DELETE /nb/admin/directory/{memberId}/perk/verify
 */
export interface NbMemberPerk {
  memberId: string;
  companyName?: string | null;
  displayName?: string | null;
  personTitle?: string | null;
  logoUrl?: string | null;
  sectorCodes?: string[] | null;
  sectorCode?: string | null;
  city?: string | null;
  verifiedBusiness: boolean;
  perk: string;
  /** null = teyit bekliyor. */
  verifiedAt?: string | null;
  updatedAt?: string | null;
}

/** Alım listesi satırı (nb-directory V40). Backend: GET /nb/admin/directory/purchases */
export interface NbRegularPurchasesRow {
  memberId: string;
  companyName?: string | null;
  displayName?: string | null;
  sectorCode?: string | null;
  city?: string | null;
  phoneNumber?: string | null;
  /** Düzenli aldıkları; boş olabilir. */
  items: string[];
  /** Sundukları (başlıklar): "kim kime satabilir" eşlemesi için. */
  offerings: string[];
  updatedAt?: string | null;
}

/** Kurucu danışman (nb-directory V42). Backend: GET /nb/admin/directory/advisors */
export interface NbFoundingAdvisor {
  memberId: string;
  displayName?: string | null;
  personTitle?: string | null;
  companyName?: string | null;
  logoUrl?: string | null;
  sectorCode?: string | null;
  city?: string | null;
  since: string;
}

/** CV havuzu Faz 0 aday başvurusu (nb-needs V33). Backend: /nb/needs/admin/talent */
export type NbTalentStatus = 'NEW' | 'CONFIRMED' | 'PROPOSED' | 'INTERVIEWED' | 'HIRED' | 'WITHDRAWN';
export interface NbTalentApplication {
  id: string;
  fullName: string;
  phone: string;
  email?: string | null;
  city: string;
  occupation: string;
  experience: 'NONE' | 'Y1_3' | 'Y3_5' | 'Y5_10' | 'Y10_PLUS';
  skills: string[];
  languages?: string | null;
  workTypes: Array<'FULL_TIME' | 'PART_TIME' | 'PROJECT' | 'INTERNSHIP'>;
  relocate?: 'YES' | 'NO' | 'MAYBE' | null;
  startWhen: 'NOW' | 'ONE_MONTH' | 'THREE_MONTHS';
  status: NbTalentStatus;
  teamNote?: string | null;
  /** CV dosyasının künyesi (nb-needs V34); dosya yalnız indirme ucundan gelir. */
  cv?: { fileName: string; sizeBytes: number; uploadedAt: string } | null;
  createdAt: string;
  updatedAt: string;
}
