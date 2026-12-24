import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import { nbAdminService } from '../services/nartbusiness/nbAdminService';
import { emailTemplateService } from '../services/emailTemplateService';
import { heritageVillageService } from '../services/heritageVillageService';
import { deskQueueTotal, heritageDeskService } from '../services/heritageDeskService';
import { musicContributionService } from '../services/musicContributionService';
import { musicLyricScanService } from '../services/musicLyricScanService';
import { musicPlaylistService } from '../services/musicPlaylistService';
import { readingService } from '../services/readingService';
import { instagramCandidateService } from '../services/events/instagramCandidateService';
import { NARTBUSINESS_ENABLED } from '../config/workspaces';

/**
 * Admin "müdahale bekleyen" kuyruk sayıları — sidebar nav badge'lerini besler.
 *
 * Admin paneli saf REST (websocket yok); bu yüzden 60 sn polling + pencere
 * odaklanınca yenileme ile "yeni iş geldi mi" sinyali veriyoruz. Her alt-çağrı
 * defansif: hata/403/404 → o kuyruk 0 sayılır, badge sistemi tek bir servisin
 * down olmasından etkilenmez.
 *
 * Dönen anahtarlar nav item path'leridir (Layout eşlemesi için).
 */
export interface AdminBadgeCounts {
  '/nartbusiness/verification': number;
  '/nartbusiness/members': number;
  '/nartbusiness/moderation': number;
  '/nartbusiness/market-opinions': number;
  '/nartbusiness/market-news': number;
  '/nartbusiness/trial-center': number;
  '/business-claims': number;
  '/email-logs': number;
  '/heritage/desk': number;
  '/heritage/villages': number;
  '/heritage/locations': number;
  '/heritage/families': number;
  '/music/contributions': number;
  '/music/playlists': number;
  '/music/lyric-scan': number;
  '/reading/comments': number;
  '/reading/editor-applications': number;
  '/events/instagram-candidates': number;
}

const EMPTY: AdminBadgeCounts = {
  '/nartbusiness/verification': 0,
  '/nartbusiness/members': 0,
  '/nartbusiness/moderation': 0,
  '/nartbusiness/market-opinions': 0,
  '/nartbusiness/market-news': 0,
  '/nartbusiness/trial-center': 0,
  '/business-claims': 0,
  '/email-logs': 0,
  '/heritage/desk': 0,
  '/heritage/villages': 0,
  '/heritage/locations': 0,
  '/heritage/families': 0,
  '/music/contributions': 0,
  '/music/playlists': 0,
  '/music/lyric-scan': 0,
  '/reading/comments': 0,
  '/reading/editor-applications': 0,
  '/events/instagram-candidates': 0,
};

function unwrap(body: any): any {
  if (body && typeof body === 'object' && 'data' in body) return body.data;
  return body;
}

/**
 * Rozet sayaçları süstür: kaç iş beklediğini gösterir, oturumun kaderini
 * belirlemez. Bu yüzden her istek `skipAuthRedirect` ile gider.
 *
 * Önceden gitmiyordu ve sonuç ağırdı: bu uçlardan herhangi biri 401 dönünce
 * global interceptor token'ı silip kullanıcıyı login'e atıyordu. `safe()`
 * hatayı yutuyor olsa da interceptor ondan önce çalıştığı için oturum çoktan
 * kapanmış oluyordu. Sayaç 60 saniyede bir yenilendiğinden, servislerden biri
 * yeniden başladığında herkes tekrar tekrar dışarı atılıyordu.
 */
const BADGE_REQ: Record<string, unknown> = { skipAuthRedirect: true };

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

async function fetchCounts(): Promise<AdminBadgeCounts> {
  const [stats, moderation, opinions, news, claims, emailFailed, tasksToday, heritage, desk, music, musicPlaylists, musicLyrics, reading, instagram] = await Promise.all([
    // Üyelik dashboard istatistikleri — NartBusiness kapalıyken istek atılmaz.
    NARTBUSINESS_ENABLED
      ? safe(async () => {
          const s: any = await nbAdminService.getDashboardStats(BADGE_REQ);
          return {
            pendingVerification: Number(s?.pendingVerification ?? 0),
            paymentPending: Number(s?.paymentPending ?? 0),
          };
        }, { pendingVerification: 0, paymentPending: 0 })
      : Promise.resolve({ pendingVerification: 0, paymentPending: 0 }),
    // Topluluk şikayet moderasyonu — açık (OPEN) kayıtlar
    NARTBUSINESS_ENABLED
      ? safe(async () => {
          const res = await api.get<any>('/nb/admin/community/reports', { params: { limit: 100 }, ...BADGE_REQ });
          const list = unwrap(res.data);
          if (!Array.isArray(list)) return 0;
          return list.filter((r: any) => (r?.status ?? 'OPEN') === 'OPEN').length;
        }, 0)
      : Promise.resolve(0),
    // Üye görüşleri — onay bekleyen
    NARTBUSINESS_ENABLED
      ? safe(async () => {
          const res = await api.get<any>('/nb/market/admin/opinions/pending', { params: { limit: 100 }, ...BADGE_REQ });
          const list = unwrap(res.data);
          return Array.isArray(list) ? list.length : 0;
        }, 0)
      : Promise.resolve(0),
    // Piyasa haberleri — onay bekleyen (hibrit moderasyon)
    NARTBUSINESS_ENABLED
      ? safe(async () => {
          const res = await api.get<any>('/nb/market/admin/news/pending', { params: { limit: 100 }, ...BADGE_REQ });
          const list = unwrap(res.data);
          return Array.isArray(list) ? list.length : 0;
        }, 0)
      : Promise.resolve(0),
    // İşletme talepleri — PENDING toplam (size=1 ile sadece sayım)
    safe(async () => {
      const res = await api.get<any>('/businesses/admin/claims', { params: { status: 'PENDING', page: 0, size: 1 }, ...BADGE_REQ });
      const body = unwrap(res.data);
      return Number(body?.totalElements ?? body?.total ?? 0);
    }, 0),
    // Başarısız e-postalar
    safe(async () => {
      const page = await emailTemplateService.logs({ status: 'FAILED', page: 0, size: 1 }, BADGE_REQ);
      return Number(page?.totalElements ?? 0);
    }, 0),
    // Deneme Merkezi — bugün vadesi gelen ya da geçmiş açık görevler
    NARTBUSINESS_ENABLED
      ? safe(async () => {
          const res = await api.get<unknown>('/nb/admin/tasks', { params: { scope: 'today' }, ...BADGE_REQ });
          const list = unwrap(res.data);
          return Array.isArray(list) ? list.length : 0;
        }, 0)
      : Promise.resolve(0),
    // Köy ve sülale: yönetici kararı bekleyen işler (köylü teyidi bekleyenler sayılmaz, kendiliğinden kesinleşir)
    safe(() => heritageVillageService.pendingSummary(BADGE_REQ), null),
    // Köy Masası: karar bekleyen fotoğraf, ses kaydı, kaldırma isteği ve gizlenen duyuru
    safe(async () => deskQueueTotal((await heritageDeskService.summary(BADGE_REQ)).pending), 0),
    // NartMusic: karar bekleyen topluluk katkıları
    safe(async () => Number((await musicContributionService.count(BADGE_REQ))?.pending ?? 0), 0),
    // NartMusic: bildirilen ve henüz bakılmamış dinleyici listeleri
    safe(async () => Number((await musicPlaylistService.count(BADGE_REQ))?.reported ?? 0), 0),
    // NartMusic: taramanın bulduğu, editörün bakmadığı sözler
    safe(async () => Number((await musicLyricScanService.count(BADGE_REQ))?.found ?? 0), 0),
    // Okuma: şikâyet alan makale yorumu ve bekleyen editörlük başvurusu
    safe(() => readingService.pending(BADGE_REQ), null),
    // Instagram'dan bekleyen etkinlik adayları
    safe(async () => (await instagramCandidateService.sources(BADGE_REQ)).reduce((sum, s) => sum + Number(s.pending ?? 0), 0), 0),
  ]);

  return {
    '/nartbusiness/verification': stats.pendingVerification,
    // Bekleyen kayıt: komiteye sunulan + onaylanıp ödeme bekleyen üyeler
    // (members sayfasındaki "Bekleyen" stat'ıyla aynı mantık).
    '/nartbusiness/members': stats.pendingVerification + stats.paymentPending,
    '/nartbusiness/moderation': moderation,
    '/nartbusiness/market-opinions': opinions,
    '/nartbusiness/market-news': news,
    '/nartbusiness/trial-center': tasksToday,
    '/business-claims': claims,
    '/email-logs': emailFailed,
    // Köyler: kullanıcı katkıları ve karara hazır köy soruları
    '/heritage/desk': desk,
    '/heritage/villages': (heritage?.villageContributions ?? 0) + (heritage?.decidableTasks ?? 0),
    '/heritage/locations': heritage?.locationQueue ?? 0,
    // Sülale Atlası: tartışmalı kayıtlar, yeni sülale önerileri, Instagram yorumları
    '/heritage/families': (heritage?.communityDisputed ?? 0) + (heritage?.familySuggestions ?? 0) + (heritage?.instagramComments ?? 0),
    '/music/contributions': music,
    '/music/playlists': musicPlaylists,
    '/music/lyric-scan': musicLyrics,
    '/reading/comments': reading?.reportedComments ?? 0,
    '/reading/editor-applications': reading?.editorApplications ?? 0,
    '/events/instagram-candidates': instagram,
  };
}

/**
 * Nav badge sayıları. 60 sn'de bir + pencere odaklanınca yenilenir.
 * `counts[path]` ile Layout her nav item için badge gösterir.
 */
export function useAdminBadgeCounts(enabled = true): Record<string, number> {
  const { data } = useQuery({
    queryKey: ['admin-badge-counts'],
    queryFn: fetchCounts,
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    placeholderData: EMPTY,
  });
  return (data ?? EMPTY) as unknown as Record<string, number>;
}
