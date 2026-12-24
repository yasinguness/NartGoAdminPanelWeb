import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import ArrowIcon from '@mui/icons-material/ArrowForward';
import { nbAdminService, type NbAttention } from '../../services/nartbusiness/nbAdminService';
import { NARTBUSINESS_ENABLED } from '../../config/workspaces';
import { businessClaimService } from '../../services/business/businessClaimService';
import { featuredAdminService, type FeaturedList } from '../../services/business/featuredAdminService';
import { storeActivityService, type Overview } from '../../services/nartstore/storeActivityService';
import { sellerOutreachService } from '../../services/nartstore/sellerOutreachService';
import { heritageVillageService, type PendingSummary } from '../../services/heritageVillageService';
import { heritageAdminRequestService, heritageEditorService } from '../../services/heritageEditorService';
import { heritageAnnouncementService } from '../../services/heritageAnnouncementService';
import { heritageVoiceService } from '../../services/heritageVoiceService';
import { heritagePhotoService } from '../../services/heritagePhotoService';
import { heritageMigrationService } from '../../services/heritageMigrationService';
import { heritageVillageEditorService } from '../../services/heritageVillageEditorService';
import { groupRoomService } from '../../services/groupRoomService';
import { ticketService } from '../../services/ticket/ticketService';
import { api } from '../../services/api';
import { jobMonitorService } from '../../services/jobMonitor/jobMonitorService';
import { musicContributionService } from '../../services/musicContributionService';
import { musicLyricScanService } from '../../services/musicLyricScanService';
import { musicPlaylistService } from '../../services/musicPlaylistService';
import { readingService } from '../../services/readingService';
import { deskInstagramService } from '../../services/content/deskInstagramService';
import { instagramInsightsService } from '../../services/events/instagramInsightsService';

/**
 * "Dikkat isteyenler" — panelin açılışta cevapladığı tek soru: bugün neye
 * bakmalıyım.
 *
 * Eskiden bu veriler sekiz ayrı kartta, her kart kendi başlığıyla duruyordu;
 * kartlar arası önem sırası yoktu, yani ekranın solundaki 164 kayıtlık bir
 * öneri yığını sağdaki 4 kişilik ödeme hatasıyla aynı ağırlıkta görünüyordu.
 * Artık hepsi tek listede ve aciliyete göre sıralı: önce parayı/kullanıcıyı
 * doğrudan etkileyenler, sonra bugünün işleri, en sonda birikenler.
 *
 * Her satır kendi ucundan besleniyor; biri hata verirse yalnız o satır düşer.
 * `skipAuthRedirect`: bunlar süs sayaçlar, 401'leri oturumu kapatmamalı.
 */
const PANEL_REQ: Record<string, unknown> = { skipAuthRedirect: true };

/** Aciliyet: düşük sayı önce gelir. */
type Urgency = 'critical' | 'today' | 'week';

const URGENCY_RANK: Record<Urgency, number> = { critical: 0, today: 1, week: 2 };
const URGENCY_LABEL: Record<Urgency, string> = { critical: 'Kritik', today: 'Bugün', week: 'Bu hafta' };
const URGENCY_COLOR: Record<Urgency, string> = { critical: '#b3261e', today: '#8a6100', week: '#5f6368' };

interface Item {
  key: string;
  n: number;
  title: string;
  /** Satırın ikinci satırı: neden önemli ya da ne yapılabilir. */
  hint?: string;
  urgency: Urgency;
  to: string;
}

export default function AttentionPanel() {
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const out: Item[] = [];
    const push = (i: Item) => { if (i.n > 0) out.push(i); };

    Promise.allSettled([
      storeActivityService.overview(1, PANEL_REQ).then((store: Overview) => {
        const failed = store.orders.find((o) => o.status === 'FAILED')?.count ?? 0;
        push({ key: 'store-failed', n: failed, title: "NartStore'da ödemesi başarısız sipariş",
          hint: 'bugün', urgency: 'critical', to: '/nartstore/activity' });
        push({ key: 'store-errors', n: store.totals.peopleWithErrors,
          title: 'Mağazada hata alan kullanıcı', hint: 'bugün', urgency: 'critical', to: '/nartstore/activity' });
        const pending = store.orders.find((o) => o.status === 'PENDING')?.count ?? 0;
        push({ key: 'store-pending', n: pending, title: 'Sipariş ödeme bekliyor',
          hint: 'bugün', urgency: 'today', to: '/nartstore/activity' });
      }),

      // Satıcı daveti: WhatsApp'ta yanıt veren ya da ilgilenen firma takip bekliyor.
      sellerOutreachService.summary(PANEL_REQ).then((s) => {
        push({ key: 'outreach-interested', n: s.byStatus.INTERESTED, title: 'Mağaza açmakla ilgilenen firma',
          hint: 'satış koşullarını gönderin, ilk ürünlerde yardım edin', urgency: 'today', to: '/nartstore/outreach' });
        push({ key: 'outreach-replied', n: s.byStatus.REPLIED, title: 'Davete yanıt veren firma',
          hint: 'yanıtı okuyup durumunu güncelleyin', urgency: 'today', to: '/nartstore/outreach' });
      }),

      api.get<{ data?: { frequentlyDeclined?: unknown[] } }>('/content/admin/nartlive/message-requests/stats', { params: { days: 30 }, ...PANEL_REQ })
        .then((r) => push({
          key: 'msgreq', n: r.data?.data?.frequentlyDeclined?.length ?? 0,
          title: 'İstekleri sık silinen hesap',
          hint: 'son 30 günde 3+ kez silindi, günlük sınırı 2’ye indi',
          urgency: 'critical', to: '/nartlive/users',
        })),

      api.get<{ data?: { refundNeeded?: number } }>('/businesses/admin/promotions', PANEL_REQ).then((r) => {
        const d = r.data?.data;
        push({ key: 'promo-refund', n: d?.refundNeeded ?? 0,
          title: 'Öne çıkarma ödemesi iade bekliyor',
          hint: 'ödeme alındı ama yayına alınamadı', urgency: 'critical', to: '/businesses/promotions' });
      }),

      jobMonitorService.getJobs(PANEL_REQ).then((d) => {
        if (!d) return;
        push({ key: 'jobs-failing', n: d.failingJobs ?? 0,
          title: 'Zamanlı işin son çalışması hatayla bitti', urgency: 'critical', to: '/ops/jobs' });
        push({ key: 'jobs-down', n: (d.services ?? []).filter((s) => s.status !== 'up').length,
          title: 'Servisin iş listesi okunamadı', hint: 'servis kapalı olabilir',
          urgency: 'critical', to: '/ops/jobs' });
      }),

      ...(NARTBUSINESS_ENABLED ? [
        nbAdminService.getDashboardAttention(7, PANEL_REQ).then((nb: NbAttention | null) => {
          if (!nb) return;
          push({ key: 'nb-submitted', n: nb.submitted, title: 'NartBusiness başvurusu karar bekliyor',
            urgency: 'today', to: '/nartbusiness/decision-board' });
          push({ key: 'nb-info', n: nb.needsInfo, title: 'Başvuruda eksik bilgi bekleniyor',
            urgency: 'today', to: '/nartbusiness/decision-board' });
          const overdue = nb.deadlines.filter((d) => (d.daysLeft ?? 0) < 0).length;
          push({ key: 'nb-deadline', n: nb.deadlines.length,
            title: `NartBusiness üyeliği ${nb.withinDays} gün içinde bitiyor`,
            hint: overdue ? `${overdue} tanesi gecikmiş` : 'hatırlatma gönderilebilir',
            urgency: overdue ? 'today' : 'week', to: '/nartbusiness/trial-center' });
          push({ key: 'nb-expired', n: nb.approvedExpired, title: 'Onaylı ama ödeme süresi geçmiş üyelik',
            urgency: 'today', to: '/nartbusiness/trial-center' });
        }),

        nbAdminService.listTalentApplications('NEW', PANEL_REQ).then((rows) =>
          push({ key: 'nb-talent-new', n: rows.length, title: 'Aranmayı bekleyen iş arayan aday',
            hint: 'adayı 2 iş günü içinde arayıp teyit edin',
            urgency: 'today', to: '/nartbusiness/talent' })),

        nbAdminService.listPendingPerks(PANEL_REQ).then((perks) =>
          push({ key: 'nb-perks', n: perks.length, title: 'Teyit bekleyen üye ayrıcalığı',
            hint: 'üyeyi arayıp gerçekten üyelere özel olduğunu sorun',
            urgency: 'week', to: '/nartbusiness/perks' })),
      ] : []),

      businessClaimService.getClaims({ status: 'PENDING', page: 0, size: 1 }, PANEL_REQ).then((p) =>
        push({ key: 'claims', n: p?.totalElements ?? 0, title: 'İşletme sahiplenme talebi',
          urgency: 'today', to: '/business-claims' })),

      heritageVillageService.pendingSummary(PANEL_REQ).then((h: PendingSummary | null) => {
        if (!h) return;
        push({ key: 'h-disputed', n: h.communityDisputed, title: 'Ortak Hafıza’da tartışmalı kayıt',
          hint: 'itiraz edildi', urgency: 'today', to: '/heritage/families?tab=6' });
        push({ key: 'h-decidable', n: h.decidableTasks, title: 'Karara hazır köy sorusu',
          urgency: 'today', to: '/heritage/villages?pending=1' });
        push({ key: 'h-location', n: h.locationQueue, title: 'Köy konumu incelemesi',
          urgency: 'today', to: '/heritage/locations' });
        push({ key: 'h-village', n: h.villageContributions, title: 'Köy bilgisi önerisi',
          urgency: 'week', to: '/heritage/villages?pending=1' });
        push({ key: 'h-family', n: h.familySuggestions, title: 'Yeni sülale önerisi',
          urgency: 'week', to: '/heritage/families?tab=5' });
        push({ key: 'h-ig', n: h.instagramComments, title: 'Instagram yorumu içe aktarılmayı bekliyor',
          hint: 'toplu işlenebilir', urgency: 'week', to: '/heritage/families?tab=4' });
      }),

      // Köy Editörü gözetimi (docs/plan/nartgo-koy-editoru.md): editörün eklediği köyler ve son 24 saatteki kararları.
      heritageEditorService.actions().then((e) => {
        push({ key: 'h-editor-villages', n: e.newVillages7d, title: 'Köy Editörünün eklediği yeni köy',
          hint: 'son 7 gün, bir göz atın', urgency: 'week', to: '/heritage/editor-desk?tab=1' });
        push({ key: 'h-editor-actions', n: e.last24h, title: 'Köy Editörü kararı',
          hint: 'son 24 saat', urgency: 'week', to: '/heritage/editor-desk?tab=1' });
      }),

      // Köy Editörünün yöneticiye gönderdiği kararlar (teyitli kaydı kaldırma, halklar arası birleştirme, köyü kaldırma).
      heritageAdminRequestService.list('open').then((r) =>
        push({ key: 'h-editor-requests', n: r.open, title: 'Köy Editörünün size gönderdiği karar',
          hint: 'yalnız yönetici verebilir', urgency: 'today', to: '/heritage/editor-desk' })),

      // Köy duyuruları: 3 şikâyetle gizlenen duyuru karar bekliyor (docs/plan/nartgo-koy-geri-gelme.md).
      heritageAnnouncementService.queue(PANEL_REQ).then((a) => {
        push({ key: 'h-ann-hidden', n: a.hidden, title: 'Şikâyetle gizlenen köy duyurusu',
          hint: 'yayına alın ya da kaldırın', urgency: 'today', to: '/heritage/desk?tur=announcement' });
        push({ key: 'h-ann-reported', n: a.items.length - a.hidden, title: 'Şikâyet alan köy duyurusu',
          hint: 'henüz yayında', urgency: 'week', to: '/heritage/announcements' });
      }),

      // Büyüklerden ses kaydı: onaylanmadan yayınlanmaz (docs/plan/nartgo-koy-geri-gelme.md).
      heritageVoiceService.queue('pending', PANEL_REQ).then((v) =>
        push({ key: 'h-voice-pending', n: v.pending, title: 'İnceleme bekleyen ses kaydı',
          hint: 'dinleyin, yayınlayın ya da reddedin', urgency: 'today', to: '/heritage/desk?tur=voice' })),

      // Eski fotoğraf arşivi: onaylanmadan yayınlanmaz; kaldırma talebi kişisel veri talebidir.
      heritagePhotoService.queue('pending', PANEL_REQ).then((p) => {
        push({ key: 'h-photo-removal', n: p.requested, title: 'Kaldırılması istenen arşiv fotoğrafı',
          hint: 'şu an gizli; kaldırın ya da yeniden yayınlayın', urgency: 'today', to: '/heritage/desk?tur=removal' });
        push({ key: 'h-photo-pending', n: p.pending, title: 'İnceleme bekleyen arşiv fotoğrafı',
          hint: 'yayınlayın ya da reddedin', urgency: 'today', to: '/heritage/desk?tur=photo' });
      }),

      // Göç yolu: tarihçesi ya da ses kaydı gelen, yolu henüz girilmemiş köyler (docs/plan/nartgo-goc-yolu.md).
      heritageMigrationService.queue(PANEL_REQ).then((m) =>
        push({ key: 'h-migration-waiting', n: m.waiting, title: 'Göç yolu girilebilecek köy',
          hint: 'tarihçesi ya da ses kaydı var', urgency: 'week', to: '/heritage/migration' })),

      // NartMusic topluluk katkıları (docs/plan/nartmusic-topluluk-katki.md).
      musicContributionService.count(PANEL_REQ).then((m) =>
        push({ key: 'music-contributions', n: m.pending, title: 'İnceleme bekleyen topluluk katkısı',
          hint: 'söz, zamanlama, bilgi ya da müzik; kabul edin ya da geri çevirin', urgency: 'today', to: '/music/contributions' })),
      // Söz Tarama (docs/plan/nartmusic-soz-tarama.md): bulunan söz editör kaydedene kadar şarkıya girmez.
      musicLyricScanService.count(PANEL_REQ).then((m) =>
        push({ key: 'music-lyric-scan', n: m.found, title: 'İnceleme bekleyen bulunmuş söz',
          hint: 'şarkıyla karşılaştırın, doğruysa ekleyin', urgency: 'week', to: '/music/lyric-scan' })),
      // Okuma: makale yorumu şikâyeti ve Editör Ol başvurusu (docs/plan/nartgo-okuma-etkilesim.md).
      readingService.pending(PANEL_REQ).then((r) => {
        push({ key: 'article-comments', n: r.reportedComments, title: 'Şikâyet alan makale yorumu',
          hint: 'yayında bırakın ya da kaldırın', urgency: 'today', to: '/reading/comments' });
        push({ key: 'editor-applications', n: r.editorApplications, title: 'Bekleyen editörlük başvurusu',
          hint: 'okuyun, kabul edin ya da geri çevirin', urgency: 'today', to: '/reading/editor-applications' });
      }),
      // Dinleyicilerin herkese açık çalma listeleri: uygunsuz ad ya da kapak bildirimi.
      musicPlaylistService.count(PANEL_REQ).then((m) =>
        push({ key: 'music-playlists', n: m.reported, title: 'Bildirilen çalma listesi',
          hint: 'adına ve kapağına bakın; uygunsuzsa yayından kaldırın', urgency: 'today', to: '/music/playlists' })),

      // Editör Masası (docs/plan/nartgo-editor-masasi.md): kuyrukta takılan/bekleyen paketler ve eşleşmemiş gönderiler.
      deskInstagramService.packages(PANEL_REQ).then((pkgs) => {
        const failed = pkgs.filter((p) => p.state === 'FAILED').length;
        const staleMs = Date.now() - 24 * 60 * 60 * 1000;
        const readyOld = pkgs.filter((p) => p.state === 'READY' && new Date(p.updatedAt).getTime() <= staleMs).length;
        push({ key: 'desk-ig-failed', n: failed, title: 'Instagram paylaşımı hata verdi',
          hint: 'kuyruğu açıp hatayı inceleyin', urgency: 'critical', to: '/editor-masasi?tab=paylasim' });
        push({ key: 'desk-ig-ready', n: readyOld, title: 'Desk gönderisi paylaşılmaya hazır',
          hint: '24 saatten uzun süredir kuyrukta', urgency: 'today', to: '/editor-masasi?tab=paylasim' });
      }),

      // Instagram anahtarı: süresi dolarsa Desk kuyruğu da İçerik Merkezi de paylaşamaz (günde bir yoklanır).
      api.get<{ state?: string; expiresAt?: string }>('/content/admin/desk/instagram/token-status', PANEL_REQ).then((r) => {
        const t = r.data;
        const until = t?.expiresAt ? new Date(t.expiresAt).toLocaleDateString('tr-TR') : '';
        push({ key: 'ig-token-invalid', n: t?.state === 'INVALID' ? 1 : 0, title: 'Instagram anahtarı geçersiz',
          hint: 'paylaşımlar başarısız olur; yeni uzun ömürlü anahtar alın', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
        push({ key: 'ig-token-expiring', n: t?.state === 'EXPIRING' ? 1 : 0, title: 'Instagram anahtarının süresi doluyor',
          hint: until ? `${until} tarihinde; yenileyin` : 'yenileyin', urgency: 'today', to: '/editor-masasi?tab=projeler' });
      }),

      // İçerik Merkezi (docs/plan/nartgo-icerik-merkezi.md): insan gerektiren yayınlar. Kapalıyken uç 404, satır düşer.
      api.get<{ unknown: number; failed: number; blocked: number }>('/content/admin/center/attention', PANEL_REQ).then((r) => {
        const a = r.data;
        push({ key: 'cc-unknown', n: a?.unknown ?? 0, title: 'Sonucu belirsiz yayın',
          hint: 'kanalda yayına girip girmediğine bakıp uzlaştırın', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
        push({ key: 'cc-failed', n: a?.failed ?? 0, title: 'İçerik Merkezi yayını başarısız',
          hint: 'hatayı okuyup yeniden deneyin', urgency: 'critical', to: '/editor-masasi?tab=projeler' });
        push({ key: 'cc-blocked', n: a?.blocked ?? 0, title: 'Durdurulan yayın',
          hint: 'paket onaydan sonra değişti; yeniden onaylayın', urgency: 'today', to: '/editor-masasi?tab=projeler' });
      }),

      instagramInsightsService.performance(90, PANEL_REQ).then((perf) => {
        push({ key: 'desk-ig-unmatched', n: perf.unmatched, title: 'Desk ile eşleşmemiş Instagram gönderisi',
          hint: 'elle paylaşılmış; Performans sekmesinden eşleştirin', urgency: 'week', to: '/editor-masasi?tab=performans' });
      }),

      // Köy editörlüğü başvuruları: yalnız yönetici karar verir (docs/plan/nartgo-koy-editoru-koy-bazli.md).
      heritageVillageEditorService.list('requested', PANEL_REQ).then((e) =>
        push({ key: 'h-village-editor-requests', n: e.requested, title: 'Köy editörlüğü başvurusu',
          hint: 'onaylayın ya da reddedin', urgency: 'today', to: '/heritage/village-editors' })),

      ticketService.getBankTransferAdminSummary(PANEL_REQ).then((s) => {
        if (!s || !s.firstEventId) return;
        const to = `/events/${s.firstEventId}?section=bank-transfer`;
        const where = s.events > 1 ? `${s.events} etkinlikte; en acili ${s.firstEventName ?? 'etkinlik'}` : (s.firstEventName ?? '');
        const lead = (tail: string) => (where ? `${where}; ${tail}` : tail.charAt(0).toLocaleUpperCase('tr-TR') + tail.slice(1));
        // Havale/EFT: onaylanmayan sipariş süresi dolunca iptal olur (docs/plan/nartgo-etkinlik-havale-satisi.md).
        push({ key: 'bt-expiring', n: s.expiringSoon, title: 'Süresi 12 saat içinde dolacak havale siparişi',
          hint: lead('ödeme geldiyse onaylayın'), urgency: 'critical', to });
        push({ key: 'bt-awaiting', n: s.awaiting - s.expiringSoon, title: 'Onay bekleyen havale siparişi',
          hint: lead('ödeme hesaba geçince onaylayın'), urgency: 'today', to });
      }),

      // Sohbet odaları: şikâyet alan mesaj, konu ya da yorum; üç kişiden şikâyet alan zaten gizli (docs/plan/nartgo-sohbet-odalari.md).
      groupRoomService.reportCount(PANEL_REQ).then((n) =>
        push({ key: 'room-reports', n, title: 'Odalarda şikâyet edilen mesaj ya da yorum',
          hint: 'gizleyin ya da sorun yok deyin', urgency: 'today', to: '/community/rooms?sekme=sikayet' })),

      // Çikolata: 30 günde 3+ "kabul etmedi" alan gönderenler (docs/plan/nartgo-cikolata.md).
      groupRoomService.chocolateStats(7, PANEL_REQ).then((s) =>
        push({ key: 'chocolate-braked', n: s.brakedSenders, title: 'Çikolatası sık geri çevrilen kişi',
          hint: 'şikâyet de varsa haftalık hakkı kendiliğinden 1\'e iner', urgency: 'week', to: '/community/rooms?sekme=cikolata' })),

      featuredAdminService.list(PANEL_REQ).then((f: FeaturedList) => {
        const soon = f.items.filter((x) => x.remainingDays != null && x.remainingDays <= 7);
        push({ key: 'featured', n: soon.length, title: 'İşletmenin öne çıkarması 7 gün içinde bitiyor',
          hint: 'yenileme konuşulabilir', urgency: 'week', to: '/businesses?filter=featured' });
      }),
    ]).finally(() => {
      out.sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || b.n - a.n);
      setItems(out);
      setLoaded(true);
    });
  }, []);

  if (!loaded) return null;

  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', height: '100%' }}>
      <Stack direction="row" alignItems="baseline" sx={{ px: 2.5, pt: 2, pb: 1.5 }}>
        <Typography fontWeight={700} sx={{ flex: 1 }}>Dikkat isteyenler</Typography>
        <Typography variant="caption" color="text.secondary">Önem sırasına göre</Typography>
      </Stack>
      {items.length === 0 ? (
        <Box sx={{ px: 2.5, pb: 2.5 }}>
          <Typography variant="body2" color="text.secondary">
            Bekleyen iş yok: başvuru, talep, öneri ve mağaza hatası görünmüyor.
          </Typography>
        </Box>
      ) : (
        <Box>{items.map((i) => <AttentionRow key={i.key} item={i} />)}</Box>
      )}
    </Paper>
  );
}

function AttentionRow({ item }: { item: Item }) {
  const navigate = useNavigate();
  const go = () => navigate(item.to);
  return (
    <Stack
      direction="row" alignItems="center" spacing={1.75}
      onClick={go} role="link" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
      sx={{
        px: 2.5, py: 1.25, cursor: 'pointer', borderTop: 1, borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
        '&:hover .go': { opacity: 1 },
      }}
    >
      <Chip
        label={item.n.toLocaleString('tr-TR')}
        size="small"
        sx={{
          minWidth: 44, fontWeight: 700, borderRadius: 1.5,
          bgcolor: item.urgency === 'critical' ? '#fdeceb' : item.urgency === 'today' ? '#fdf4e3' : 'action.hover',
          color: URGENCY_COLOR[item.urgency],
        }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600} noWrap>{item.title}</Typography>
        <Typography variant="caption" sx={{ color: URGENCY_COLOR[item.urgency] }}>
          {URGENCY_LABEL[item.urgency]}{item.hint ? ` · ${item.hint}` : ''}
        </Typography>
      </Box>
      <Stack direction="row" spacing={0.5} alignItems="center" className="go"
        sx={{ opacity: 0.35, transition: 'opacity .15s' }}>
        <Typography variant="caption" fontWeight={600}>Aç</Typography>
        <ArrowIcon sx={{ fontSize: 14 }} />
      </Stack>
    </Stack>
  );
}
