import { useEffect, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { NARTBUSINESS_ENABLED } from '../config/workspaces';
import { api, onServerChange } from '../services/api';
import { businessClaimService } from '../services/business/businessClaimService';
import { featuredAdminService } from '../services/business/featuredAdminService';
import { deskInstagramService } from '../services/content/deskInstagramService';
import { familyAtlasService } from '../services/familyAtlasService';
import { emailTemplateService } from '../services/emailTemplateService';
import { instagramCandidateService } from '../services/events/instagramCandidateService';
import { instagramInsightsService } from '../services/events/instagramInsightsService';
import { groupRoomService } from '../services/groupRoomService';
import { heritageAnnouncementService } from '../services/heritageAnnouncementService';
import { heritageAdminRequestService, heritageEditorService } from '../services/heritageEditorService';
import { heritageMigrationService } from '../services/heritageMigrationService';
import { heritagePhotoService } from '../services/heritagePhotoService';
import { heritageVillageEditorService } from '../services/heritageVillageEditorService';
import { heritageVillageService } from '../services/heritageVillageService';
import { heritageVoiceService } from '../services/heritageVoiceService';
import { jobMonitorService } from '../services/jobMonitor/jobMonitorService';
import { musicContributionService } from '../services/musicContributionService';
import { musicLyricScanService } from '../services/musicLyricScanService';
import { musicPlaylistService } from '../services/musicPlaylistService';
import { phraseService } from '../services/phraseService';
import { broadcastService } from '../services/notification/broadcastService';
import { nbAdminService } from '../services/nartbusiness/nbAdminService';
import { sellerOutreachService } from '../services/nartstore/sellerOutreachService';
import { storeActivityService } from '../services/nartstore/storeActivityService';
import { readingService } from '../services/readingService';
import { ticketService } from '../services/ticket/ticketService';
import type { Permission } from '../config/permissions';
import { useRole } from './useRole';

/**
 * Bekleyen işlerin tek kaynağı. Kontrol Paneli'ndeki "Dikkat İsteyenler",
 * üst çubuktaki zil ve menüdeki sayılar aynı listeden okunur; böylece üçü
 * birbirinden farklı sayı gösteremez.
 *
 * Yeni bir inceleme kuyruğu eklerken buraya bir kaynak yazmak yeterlidir.
 *
 * Kırmızı sayı bir söz verir: "karar verince düşerim". Yöneticinin bitiremeyeceği
 * sayılar (bugünkü hata, son 3 ayın oranı) `info: true` olur; yoksa sayı hiç sıfırlanmaz
 * ve gerçek iş arasında kaybolur.
 *
 * `skipAuthRedirect`: bunlar bilgi amaçlı sayılar; birinin 401 dönmesi oturumu
 * kapatmamalı (kapatıyordu: servislerden biri yeniden başlarken herkes çıkıyordu).
 */
const REQ: Record<string, unknown> = { skipAuthRedirect: true };

/** Aciliyet: önce parayı ve kullanıcıyı etkileyenler, sonra bugünün işleri, en sonda birikenler. */
export type Urgency = 'critical' | 'today' | 'week';
const RANK: Record<Urgency, number> = { critical: 0, today: 1, week: 2 };

export interface AttentionItem {
  key: string;
  n: number;
  title: string;
  /** İkinci satır: neden önemli ya da ne yapılabilir. */
  hint?: string;
  urgency: Urgency;
  to: string;
  /** Yalnız bilgi: karar istemez, zilde ve menüde sayılmaz. */
  info?: boolean;
  /** Satırdaki işi yapabilmek için gereken yetkilerden biri; yoksa satır çıkmaz. */
  perm?: Permission[];
}

type Push = (item: AttentionItem) => void;

interface Source {
  /** Veri gelmezse ekranda bu adla söylenir. */
  name: string;
  /** Bu sayfayı açabilen kişi için sorulur. */
  path: string;
  /** Sayfayı açan herkesin okuyamadığı veri: bunlardan biri gerekir. Yetkisiz istek hiç atılmaz. */
  perm?: Permission[];
  load: (push: Push) => Promise<unknown>;
}

const data = <T,>(body: unknown): T | undefined =>
  (body && typeof body === 'object' && 'data' in body ? (body as { data: T }).data : body) as T | undefined;

const SOURCES: Source[] = [
  {
    name: 'Mağaza hareketleri', path: '/nartstore/activity',
    load: (push) => storeActivityService.overview(1, REQ).then((store) => {
      const count = (status: string) => store.orders.find((o) => o.status === status)?.count ?? 0;
      push({ key: 'store-failed', n: count('FAILED'), title: "NartStore'da ödemesi başarısız sipariş", hint: 'bugün', urgency: 'today', to: '/nartstore/activity', info: true });
      push({ key: 'store-errors', n: store.totals.peopleWithErrors, title: 'Mağazada hata alan kullanıcı', hint: 'bugün', urgency: 'today', to: '/nartstore/activity', info: true });
      push({ key: 'store-pending', n: count('PENDING'), title: 'Ödeme bekleyen mağaza siparişi', hint: 'bugün', urgency: 'today', to: '/nartstore/activity', info: true });
    }),
  },
  {
    name: 'Satıcı daveti', path: '/nartstore/outreach',
    load: (push) => sellerOutreachService.summary(REQ).then((s) => {
      push({ key: 'outreach-interested', n: s.byStatus.INTERESTED, title: 'Mağaza açmakla ilgilenen firma', hint: 'satış koşullarını gönderin, ilk ürünlerde yardım edin', urgency: 'today', to: '/nartstore/outreach' });
      push({ key: 'outreach-replied', n: s.byStatus.REPLIED, title: 'Davete yanıt veren firma', hint: 'yanıtı okuyup durumunu güncelleyin', urgency: 'today', to: '/nartstore/outreach' });
    }),
  },
  {
    name: 'Satıcı başvuruları', path: '/nartstore-interest',
    load: (push) => api.get('/businesses/nartstore-applications/summary', REQ).then((r) =>
      push({ key: 'store-applications', n: data<{ pendingCount?: number }>(r.data)?.pendingCount ?? 0, title: 'NartStore satıcı başvurusu', hint: 'onaylayın ya da reddedin', urgency: 'today', to: '/nartstore-interest' })),
  },
  {
    name: 'İadeler', path: '/finance/refunds',
    load: (push) => api.get('/finance/admin/refunds', REQ).then((r) => {
      const s = data<{ summary?: { pendingCount?: number; failedCount?: number; slaBreachCount?: number } }>(r.data)?.summary;
      const late = s?.slaBreachCount ?? 0;
      push({ key: 'refund-failed', n: s?.failedCount ?? 0, title: 'Başarısız iade', hint: 'para kullanıcıya dönmedi; yeniden deneyin', urgency: 'critical', to: '/finance/refunds' });
      push({ key: 'refund-pending', n: s?.pendingCount ?? 0, title: 'Bekleyen iade', hint: late ? `${late} tanesi gecikti` : 'onaylayın ya da reddedin', urgency: late ? 'critical' : 'today', to: '/finance/refunds' });
    }),
  },
  {
    name: 'Ödeme uyuşmazlıkları', path: '/finance/reconciliation',
    load: (push) => api.get('/finance/admin/reconciliation/mismatches', REQ).then((r) => {
      const s = data<{ summary?: { criticalCount?: number; stalePending?: number; paidNotRecorded?: number } }>(r.data)?.summary;
      // Eski ödeme servisi olağan satışları da "kritik" sayar; yenisi yayınlanana kadar bu sayıya güvenilmez.
      if (s?.paidNotRecorded === undefined) return;
      push({ key: 'reconciliation', n: s?.criticalCount ?? 0, title: 'iyzico ile çelişen ödeme', hint: 'müşteri ödemiş ama bileti olmayabilir', urgency: 'critical', to: '/finance/reconciliation' });
      push({ key: 'reconciliation-stale', n: s?.stalePending ?? 0, title: 'Sonucu gelmemiş ödeme', hint: 'iyzico’ya sorun', urgency: 'today', to: '/finance/reconciliation' });
    }),
  },
  {
    name: 'Organizatör ödemeleri', path: '/finance/payouts',
    load: (push) => api.get('/finance/admin/payouts/by-organizer', REQ).then((r) => {
      const s = data<{ summary?: { organizersWithPending?: number; totalFailedBatches?: number } }>(r.data)?.summary;
      push({ key: 'payout-failed', n: s?.totalFailedBatches ?? 0, title: 'Başarısız organizatör ödemesi', hint: 'yeniden deneyin', urgency: 'critical', to: '/finance/payouts' });
      push({ key: 'payout-pending', n: s?.organizersWithPending ?? 0, title: 'Ödeme bekleyen organizatör', urgency: 'today', to: '/finance/payouts' });
    }),
  },
  {
    name: 'Havale siparişleri', path: '/events', perm: ['payments.view'],
    load: (push) => ticketService.getBankTransferAdminSummary(REQ).then((s) => {
      if (!s?.firstEventId) return;
      const to = `/events/${s.firstEventId}?section=bank-transfer`;
      const where = s.events > 1 ? `${s.events} etkinlikte; en acili ${s.firstEventName ?? 'etkinlik'}` : (s.firstEventName ?? '');
      const lead = (tail: string) => (where ? `${where}; ${tail}` : tail);
      // Onaylanmayan sipariş süresi dolunca iptal olur (docs/plan/nartgo-etkinlik-havale-satisi.md).
      push({ key: 'bt-expiring', n: s.expiringSoon, title: 'Süresi 12 saat içinde dolacak havale siparişi', hint: lead('ödeme geldiyse onaylayın'), urgency: 'critical', to });
      push({ key: 'bt-awaiting', n: s.awaiting - s.expiringSoon, title: 'Onay bekleyen havale siparişi', hint: lead('ödeme hesaba geçince onaylayın'), urgency: 'today', to });
    }),
  },
  {
    name: 'Instagram adayları', path: '/events/instagram-candidates',
    load: (push) => instagramCandidateService.sources(REQ).then((list) =>
      push({ key: 'ig-candidates', n: list.reduce((sum, s) => sum + Number(s.pending ?? 0), 0), title: 'Instagram’dan bulunan etkinlik adayı', hint: 'yayınlayın ya da eleyin', urgency: 'today', to: '/events/instagram-candidates' })),
  },
  {
    name: 'İletişim mesajları', path: '/support/contact',
    load: (push) => api.get('/auth/contact', { params: { page: 0, size: 500, sort: 'createdDate,desc' }, ...REQ }).then((r) => {
      const rows = data<{ content?: { status?: string }[] }>(r.data)?.content ?? [];
      push({ key: 'contact', n: rows.filter((m) => m.status === 'PENDING').length, title: 'Yanıt bekleyen iletişim mesajı', hint: 'e-postayla yanıtlayıp işaretleyin', urgency: 'today', to: '/support/contact' });
    }),
  },
  {
    name: 'E-posta kayıtları', path: '/email-logs',
    // Kayıtlar silinmez ve buradan yeniden gönderilemez: eskiler sayılırsa sayı hiç düşmez. Yeniden eskiye gelir.
    load: (push) => emailTemplateService.logs({ status: 'FAILED', page: 0, size: 100 }, REQ).then((p) => {
      const since = Date.now() - 3 * 24 * 60 * 60 * 1000;
      push({ key: 'email-failed', n: (p?.content ?? []).filter((e) => new Date(e.createdAt).getTime() >= since).length, title: 'Gönderilemeyen e-posta', hint: 'son 3 gün; satıra tıklayınca nedeni yazar', urgency: 'week', to: '/email-logs?status=FAILED', info: true });
    }),
  },
  {
    name: 'Dolandırıcılık tespiti', path: '/security/fraud',
    load: (push) => api.get('/tickets/admin/fraud/overview', REQ).then((r) => {
      const list = data<{ suspicious?: { severity?: string }[] }>(r.data)?.suspicious ?? [];
      push({ key: 'fraud', n: list.filter((s) => String(s.severity).toLowerCase() === 'high').length, title: 'Yüksek riskli bilet alıcısı', hint: 'son 3 ay; iade oranı yüksek', urgency: 'week', to: '/security/fraud', info: true });
    }),
  },
  {
    name: 'İşlenemeyen mesajlar', path: '/ops/dlq',
    load: (push) => api.get('/notifications/admin/dead-letters/stats', REQ).then((r) =>
      push({ key: 'dlq', n: data<{ pending?: number }>(r.data)?.pending ?? 0, title: 'İşlenemeyen sistem mesajı', hint: 'yeniden deneyin ya da kapatın', urgency: 'today', to: '/ops/dlq' })),
  },
  {
    name: 'NartLive istekleri', path: '/nartlive/users',
    load: (push) => api.get('/content/admin/nartlive/message-requests/stats', { params: { days: 30 }, ...REQ }).then((r) =>
      push({ key: 'msgreq', n: data<{ frequentlyDeclined?: unknown[] }>(r.data)?.frequentlyDeclined?.length ?? 0, title: 'Mesaj istekleri sık silinen hesap', hint: 'son 30 günde 3 ve üzeri; günlük sınırı 2’ye indi', urgency: 'week', to: '/engagement/messaging', info: true })),
  },
  {
    name: 'Öne çıkarma ödemeleri', path: '/businesses/promotions',
    load: (push) => api.get('/businesses/admin/promotions', REQ).then((r) =>
      push({ key: 'promo-refund', n: data<{ refundNeeded?: number }>(r.data)?.refundNeeded ?? 0, title: 'Öne çıkarma ödemesi iade bekliyor', hint: 'ödeme alındı ama yayına alınamadı', urgency: 'critical', to: '/businesses/promotions' })),
  },
  {
    name: 'Zamanlanmış görevler', path: '/ops/jobs',
    load: (push) => jobMonitorService.getJobs(REQ).then((d) => {
      if (!d) return;
      push({ key: 'jobs-failing', n: d.failingJobs ?? 0, title: 'Son çalışması hatayla biten zamanlı görev', urgency: 'critical', to: '/ops/jobs' });
      push({ key: 'jobs-down', n: (d.services ?? []).filter((s) => s.status !== 'up').length, title: 'Görev listesi okunamayan servis', hint: 'servis kapalı olabilir', urgency: 'critical', to: '/ops/jobs' });
    }),
  },
  {
    name: 'İşletme talepleri', path: '/business-claims',
    load: (push) => businessClaimService.getClaims({ status: 'PENDING', page: 0, size: 1 }, REQ).then((p) =>
      push({ key: 'claims', n: p?.totalElements ?? 0, title: 'İşletme sahiplenme talebi', urgency: 'today', to: '/business-claims' })),
  },
  {
    name: 'Öne çıkan işletmeler', path: '/businesses', perm: ['businesses.view'],
    load: (push) => featuredAdminService.list(REQ).then((f) =>
      push({ key: 'featured', n: f.items.filter((x) => x.remainingDays != null && x.remainingDays <= 7).length, title: 'Öne çıkarması 7 gün içinde bitecek işletme', hint: 'yenileme konuşulabilir', urgency: 'week', to: '/businesses?filter=featured', info: true })),
  },
  {
    // Günlük pay: hepsi değil, yalnız bugün cevaplanacak kadarı sayılır.
    name: 'Sülale soruları', path: '/heritage/families', perm: ['heritage.family.merge'],
    load: (push) => familyAtlasService.daily(false, REQ).then((d) =>
      push({ key: 'h-family-daily', n: d.items.length, title: 'Günün sülale sorusu', hint: 'aynı mı, farklı mı; tek dokunuşla cevaplayın', urgency: 'today', to: '/heritage/families?tab=3' })),
  },
  {
    name: 'Köy ve sülale kuyrukları', path: '/heritage/villages', perm: ['heritage.review', 'heritage.village.location'],
    load: (push) => heritageVillageService.pendingSummary(REQ).then((h) => {
      if (!h) return;
      push({ key: 'h-disputed', perm: ['heritage.review'], n: h.communityDisputed, title: 'İtiraz edilen köy ya da sülale kaydı', urgency: 'today', to: '/heritage/families?tab=6' });
      push({ key: 'h-decidable', perm: ['heritage.review'], n: h.decidableTasks, title: 'Karara hazır köy sorusu', urgency: 'today', to: '/heritage/villages?pending=1' });
      push({ key: 'h-location', perm: ['heritage.village.location'], n: h.locationQueue, title: 'Köy konumu incelemesi', urgency: 'today', to: '/heritage/locations' });
      push({ key: 'h-village', perm: ['heritage.review'], n: h.villageContributions, title: 'Köy bilgisi önerisi', urgency: 'week', to: '/heritage/villages?pending=1' });
      push({ key: 'h-family', perm: ['heritage.review'], n: h.familySuggestions, title: 'Yeni sülale önerisi', urgency: 'week', to: '/heritage/families?tab=5' });
      push({ key: 'h-ig', perm: ['heritage.review'], n: h.instagramComments, title: 'Köye bağlanmamış Instagram yorumu', hint: 'acelesi yok; boş vaktinizde eşleştirin', urgency: 'week', to: '/heritage/families?tab=4', info: true });
    }),
  },
  {
    // docs/plan/nartgo-koy-geri-gelme.md: üç şikâyetle gizlenen duyuru karar bekler.
    name: 'Köy duyuruları', path: '/heritage/desk',
    load: (push) => heritageAnnouncementService.queue(REQ).then((a) => {
      push({ key: 'h-ann-hidden', n: a.hidden, title: 'Şikâyetle gizlenen köy duyurusu', hint: 'yayına alın ya da kaldırın', urgency: 'today', to: '/heritage/desk?tur=announcement' });
      push({ key: 'h-ann-reported', n: a.items.length - a.hidden, title: 'Şikâyet alan köy duyurusu', hint: 'henüz yayında', urgency: 'week', to: '/heritage/announcements', info: true });
    }),
  },
  {
    name: 'Köy ses kayıtları', path: '/heritage/desk',
    load: (push) => heritageVoiceService.queue('pending', REQ).then((v) =>
      push({ key: 'h-voice-pending', n: v.pending, title: 'İnceleme bekleyen ses kaydı', hint: 'dinleyin, yayınlayın ya da reddedin', urgency: 'today', to: '/heritage/desk?tur=voice' })),
  },
  {
    // Kaldırma talebi kişisel veri talebidir.
    name: 'Köy fotoğrafları', path: '/heritage/desk',
    load: (push) => heritagePhotoService.queue('pending', REQ).then((p) => {
      push({ key: 'h-photo-removal', n: p.requested, title: 'Kaldırılması istenen arşiv fotoğrafı', hint: 'şu an gizli; kaldırın ya da yeniden yayınlayın', urgency: 'today', to: '/heritage/desk?tur=removal' });
      push({ key: 'h-photo-pending', n: p.pending, title: 'İnceleme bekleyen arşiv fotoğrafı', hint: 'yayınlayın ya da reddedin', urgency: 'today', to: '/heritage/desk?tur=photo' });
    }),
  },
  {
    // docs/plan/nartgo-koy-editoru.md: editörün yetkisini aşan kararlar.
    name: 'Köy editörü kararları', path: '/heritage/editor-desk',
    load: (push) => heritageAdminRequestService.list('open', REQ).then((r) =>
      push({ key: 'h-editor-requests', n: r.open, title: 'Köy editörünün size gönderdiği karar', hint: 'yalnız yönetici verebilir', urgency: 'today', to: '/heritage/editor-desk' })),
  },
  {
    name: 'Köy editörü hareketleri', path: '/heritage/editor-desk',
    load: (push) => heritageEditorService.actions(REQ).then((e) => {
      push({ key: 'h-editor-villages', n: e.newVillages7d, title: 'Köy editörünün eklediği yeni köy', hint: 'son 7 gün, bir göz atın', urgency: 'week', to: '/heritage/editor-desk?tab=1', info: true });
      push({ key: 'h-editor-actions', n: e.last24h, title: 'Köy editörünün verdiği karar', hint: 'son 24 saat', urgency: 'week', to: '/heritage/editor-desk?tab=1', info: true });
    }),
  },
  {
    name: 'Köy editörlüğü başvuruları', path: '/heritage/village-editors',
    load: (push) => heritageVillageEditorService.list('requested', REQ).then((e) =>
      push({ key: 'h-village-editor-requests', n: e.requested, title: 'Köy editörlüğü başvurusu', hint: 'onaylayın ya da reddedin', urgency: 'today', to: '/heritage/village-editors' })),
  },
  {
    name: 'Göç yolu', path: '/heritage/migration',
    load: (push) => heritageMigrationService.queue(REQ).then((m) =>
      push({ key: 'h-migration-waiting', n: m.waiting, title: 'Göç yolu girilebilecek köy', hint: 'tarihçesi ya da ses kaydı var', urgency: 'week', to: '/heritage/migration', info: true })),
  },
  {
    name: 'NartMusic katkıları', path: '/music/contributions',
    load: (push) => musicContributionService.count(REQ).then((m) =>
      push({ key: 'music-contributions', n: m.pending, title: 'NartMusic topluluk katkısı', hint: 'söz, zamanlama, bilgi ya da müzik; kabul edin ya da geri çevirin', urgency: 'today', to: '/music/contributions' })),
  },
  {
    // Bulunan söz editör kaydedene kadar şarkıya girmez (docs/plan/nartmusic-soz-tarama.md).
    name: 'Bulunan sözler', path: '/music/lyric-scan',
    load: (push) => musicLyricScanService.count(REQ).then((m) =>
      push({ key: 'music-lyric-scan', n: m.found, title: 'NartMusic için bulunan söz', hint: 'şarkıyla karşılaştırın, doğruysa ekleyin', urgency: 'week', to: '/music/lyric-scan' })),
  },
  {
    name: 'Dinleyici listeleri', path: '/music/playlists',
    load: (push) => musicPlaylistService.count(REQ).then((m) =>
      push({ key: 'music-playlists', n: m.reported, title: 'Bildirilen çalma listesi', hint: 'adına ve kapağına bakın; uygunsuzsa yayından kaldırın', urgency: 'today', to: '/music/playlists' })),
  },
  {
    name: 'Okuma yorumları ve başvuruları', path: '/reading/comments',
    load: (push) => readingService.pending(REQ).then((r) => {
      push({ key: 'article-comments', n: r.reportedComments, title: 'Şikâyet alan makale yorumu', hint: 'yayında bırakın ya da kaldırın', urgency: 'today', to: '/reading/comments' });
      push({ key: 'editor-applications', n: r.editorApplications, title: 'Bekleyen editörlük başvurusu', hint: 'okuyun, kabul edin ya da geri çevirin', urgency: 'today', to: '/reading/editor-applications' });
    }),
  },
  {
    // docs/plan/nartgo-cerkesce-soyle.md: onaysız cümle uygulamada görünmez; yazan onaylayamaz.
    name: 'Çerkesçe cümleler', path: '/phrases',
    load: (push) => phraseService.pending(REQ).then((p) =>
      push({ key: 'phrases-pending', n: p.pending, title: 'Onay bekleyen Çerkesçe cümle', hint: 'dili bilen ikinci bir kişi onaylamalı', urgency: 'week', to: '/phrases' })),
  },
  {
    name: 'Instagram paylaşım kuyruğu', path: '/editor-masasi',
    load: (push) => deskInstagramService.packages(REQ).then((pkgs) => {
      const stale = Date.now() - 24 * 60 * 60 * 1000;
      push({ key: 'desk-ig-failed', n: pkgs.filter((p) => p.state === 'FAILED').length, title: 'Hata veren Instagram paylaşımı', hint: 'kuyruğu açıp hatayı inceleyin', urgency: 'critical', to: '/editor-masasi?tab=paylasim' });
      push({ key: 'desk-ig-ready', n: pkgs.filter((p) => p.state === 'READY' && new Date(p.updatedAt).getTime() <= stale).length, title: 'Paylaşılmaya hazır Instagram gönderisi', hint: '24 saatten uzun süredir kuyrukta', urgency: 'today', to: '/editor-masasi?tab=paylasim' });
    }),
  },
  {
    // Süresi dolarsa hiçbir Instagram paylaşımı çıkmaz (günde bir yoklanır).
    name: 'Instagram bağlantısı', path: '/editor-masasi',
    load: (push) => api.get<{ state?: string; expiresAt?: string }>('/content/admin/desk/instagram/token-status', REQ).then((r) => {
      const until = r.data?.expiresAt ? new Date(r.data.expiresAt).toLocaleDateString('tr-TR') : '';
      push({ key: 'ig-token-invalid', n: r.data?.state === 'INVALID' ? 1 : 0, title: 'Instagram bağlantısı geçersiz', hint: 'paylaşımlar başarısız olur; yeni uzun ömürlü anahtar alın', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
      push({ key: 'ig-token-expiring', n: r.data?.state === 'EXPIRING' ? 1 : 0, title: 'Instagram bağlantısının süresi doluyor', hint: until ? `${until} tarihinde; yenileyin` : 'yenileyin', urgency: 'today', to: '/editor-masasi?tab=projeler' });
    }),
  },
  {
    name: 'İçerik projeleri', path: '/editor-masasi',
    load: (push) => api.get<{ unknown: number; failed: number; blocked: number }>('/content/admin/center/attention', REQ).then((r) => {
      push({ key: 'cc-unknown', n: r.data?.unknown ?? 0, title: 'Sonucu belirsiz yayın', hint: 'kanalda yayına girip girmediğine bakın', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
      push({ key: 'cc-failed', n: r.data?.failed ?? 0, title: 'Başarısız içerik yayını', hint: 'hatayı okuyup yeniden deneyin', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
      push({ key: 'cc-blocked', n: r.data?.blocked ?? 0, title: 'Durdurulan yayın', hint: 'onaydan sonra değişti; yeniden onaylayın', urgency: 'today', to: '/editor-masasi?tab=projeler' });
    }),
  },
  {
    name: 'Instagram performansı', path: '/editor-masasi',
    load: (push) => instagramInsightsService.performance(90, REQ).then((perf) =>
      push({ key: 'desk-ig-unmatched', n: perf.unmatched, title: 'Panelde karşılığı bulunamayan Instagram gönderisi', hint: 'elle paylaşılmış; Performans sekmesinden eşleştirin', urgency: 'week', to: '/editor-masasi?tab=performans', info: true })),
  },
  {
    // Üç kişiden şikâyet alan zaten gizlidir (docs/plan/nartgo-sohbet-odalari.md).
    name: 'Sohbet odası şikâyetleri', path: '/community/rooms',
    load: (push) => groupRoomService.reportCount(REQ).then((n) =>
      push({ key: 'room-reports', n, title: 'Odalarda şikâyet edilen mesaj ya da yorum', hint: 'gizleyin ya da sorun yok deyin', urgency: 'today', to: '/community/rooms?sekme=sikayet' })),
  },
  {
    // "Gördüm" denince iner (docs/plan/nartgo-telefon-bildirimleri.md).
    name: 'Telefon bildirimleri', path: '/notifications',
    load: (push) => broadcastService.list({ page: 0, size: 1 }, REQ).then((p) =>
      push({ key: 'broadcast-problems', n: p.attention, title: 'Gönderilemeyen ya da eksik kalan telefon bildirimi', hint: 'sebebine bakın, sonra "Gördüm" deyin', urgency: 'today', to: '/notifications?sekme=sorunlu' })),
  },
  ...(NARTBUSINESS_ENABLED ? [
    {
      name: 'NartBusiness', path: '/nartbusiness/decision-board',
      load: (push: Push) => nbAdminService.getDashboardAttention(7, REQ).then((nb) => {
        if (!nb) return;
        const overdue = nb.deadlines.filter((d) => (d.daysLeft ?? 0) < 0).length;
        push({ key: 'nb-submitted', n: nb.submitted, title: 'NartBusiness başvurusu karar bekliyor', urgency: 'today', to: '/nartbusiness/decision-board' });
        push({ key: 'nb-info', n: nb.needsInfo, title: 'Başvuruda eksik bilgi bekleniyor', urgency: 'today', to: '/nartbusiness/decision-board' });
        push({ key: 'nb-deadline', n: nb.deadlines.length, title: `NartBusiness üyeliği ${nb.withinDays} gün içinde bitiyor`, hint: overdue ? `${overdue} tanesi gecikmiş` : 'hatırlatma gönderilebilir', urgency: overdue ? 'today' : 'week', to: '/nartbusiness/trial-center' });
        push({ key: 'nb-expired', n: nb.approvedExpired, title: 'Onaylı ama ödeme süresi geçmiş üyelik', urgency: 'today', to: '/nartbusiness/trial-center' });
      }),
    },
    {
      name: 'Aday havuzu', path: '/nartbusiness/talent',
      load: (push: Push) => nbAdminService.listTalentApplications('NEW', REQ).then((rows) =>
        push({ key: 'nb-talent-new', n: rows.length, title: 'Aranmayı bekleyen iş arayan aday', hint: 'adayı 2 iş günü içinde arayıp teyit edin', urgency: 'today', to: '/nartbusiness/talent' })),
    },
    {
      name: 'Üye ayrıcalıkları', path: '/nartbusiness/perks',
      load: (push: Push) => nbAdminService.listPendingPerks(REQ).then((perks) =>
        push({ key: 'nb-perks', n: perks.length, title: 'Teyit bekleyen üye ayrıcalığı', hint: 'üyeyi arayıp gerçekten üyelere özel olduğunu sorun', urgency: 'week', to: '/nartbusiness/perks' })),
    },
  ] : []),
];

export interface Attention {
  items: AttentionItem[];
  /** Verisi alınamayan kaynakların adları. */
  failed: string[];
  loading: boolean;
  refetch: () => void;
  updatedAt: number;
  /** Menü yolu → bugün karar bekleyen iş sayısı. Acelesi olmayanlar yalnız Kontrol Paneli ve zilde durur. */
  badges: Record<string, number>;
  /** Menü yolu → sayının neyden oluştuğu (üzerine gelince yazar). */
  badgeNotes: Record<string, string[]>;
}

async function loadAll(names: string[]): Promise<{ items: AttentionItem[]; failed: string[] }> {
  const items: AttentionItem[] = [];
  const failed: string[] = [];
  const push: Push = (i) => { if (i.n > 0) items.push(i); };
  await Promise.all(SOURCES.filter((s) => names.includes(s.name)).map(async (s) => {
    try {
      await s.load(push);
    } catch (e) {
      // 404: bu özellik sunucuda henüz yok ya da kapalı; eksik sayılmaz.
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status !== 404 && status !== 403) failed.push(s.name);
    }
  }));
  // Bilgi satırları karar bekleyenlerin önüne geçmez.
  items.sort((a, b) => Number(!!a.info) - Number(!!b.info) || RANK[a.urgency] - RANK[b.urgency] || b.n - a.n);
  return { items, failed };
}

const NONE = { items: [] as AttentionItem[], failed: [] as string[] };

export function useAttention(enabled = true): Attention {
  const { canAccess, can } = useRole();
  const names = useMemo(() => SOURCES.filter((s) => canAccess(s.path) && (!s.perm || can(...s.perm))).map((s) => s.name), [canAccess, can]);

  const query = useQuery({
    // Karar veren sayfalar bu anahtarı geçersiz kılarak sayıları hemen tazeler.
    queryKey: ['admin-badge-counts', names],
    queryFn: () => loadAll(names),
    enabled: enabled && names.length > 0,
    refetchInterval: 2 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  // Panelde bir karar kaydedilince sayı iki dakika beklemeden düşer; sayfaların bunu bilmesi gerekmez.
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onServerChange(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void client.invalidateQueries({ queryKey: ['admin-badge-counts'] }), 1500);
    });
    return () => { clearTimeout(timer); off(); };
  }, [client, enabled]);

  const { items: all, failed } = query.data ?? NONE;
  // Açamayacağı sayfaya götüren satır gösterilmez.
  const items = useMemo(() => all.filter((i) => canAccess(i.to.split('?')[0]) && (!i.perm || can(...i.perm))), [all, canAccess, can]);
  const { badges, badgeNotes } = useMemo(() => {
    const out: Record<string, number> = {};
    const notes: Record<string, string[]> = {};
    for (const i of items) {
      if (i.info || i.urgency === 'week') continue;
      // Etkinliğe giden havale satırı menüde "Tüm Etkinlikler" altında sayılır.
      const path = i.to.split('?')[0].replace(/^\/events\/(?!instagram-candidates).+/, '/events');
      out[path] = (out[path] ?? 0) + i.n;
      (notes[path] ??= []).push(`${i.n.toLocaleString('tr-TR')} ${i.title}`);
    }
    return { badges: out, badgeNotes: notes };
  }, [items]);

  return {
    items, failed, badges, badgeNotes,
    loading: query.isLoading,
    refetch: () => void query.refetch(),
    updatedAt: query.dataUpdatedAt,
  };
}
