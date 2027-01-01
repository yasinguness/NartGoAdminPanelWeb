import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Link, Paper, Skeleton, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow,
  TableSortLabel, Tabs, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { EmptyState, ListDetail, NumberStrip, type NumberItem } from '../../components/Data';
import { PageContainer, PageHeader } from '../../components/Page';
import { useRole } from '../../hooks/useRole';
import { errorText } from '../../services/heritageReviewService';
import { heritageDeskService, deskQueueTotal, type DeskActivity, type DeskSummary, type DeskVillage } from '../../services/heritageDeskService';
import { heritagePhotoService, type ArchivePhoto } from '../../services/heritagePhotoService';
import { heritageVillageService, type PendingSummary } from '../../services/heritageVillageService';
import { heritageVoiceService, VOICE_PROMPT_LABEL, type VoiceMemory } from '../../services/heritageVoiceService';
import { ANNOUNCEMENT_KIND_LABEL, heritageAnnouncementService, type ReportedAnnouncement } from '../../services/heritageAnnouncementService';
import { askConfirm } from '../../components/Feedback/confirm';

/**
 * Gelen İşler (yönetici ve genel Köy Editörü). Ortak Hafıza'da karar bekleyen her şey tek kuyrukta: incelemedeki
 * fotoğraf ve ses kaydı, kaldırılması istenip gizlenen fotoğraf, şikâyetle gizlenen duyuru. Ayrıca köy bazında özet
 * ve son günlerin sayıları. Bkz. docs/plan/nartgo-koy-masasi.md
 */
type Kind = 'removal' | 'photo' | 'voice' | 'announcement';
type QueueItem =
  | { kind: 'removal' | 'photo'; id: string; at: string; village: string; photo: ArchivePhoto }
  | { kind: 'voice'; id: string; at: string; village: string; voice: VoiceMemory }
  | { kind: 'announcement'; id: string; at: string; village: string; announcement: ReportedAnnouncement };

const KIND_LABEL: Record<Kind, string> = {
  removal: 'Kaldırma İsteği',
  photo: 'Fotoğraf',
  voice: 'Ses Kaydı',
  announcement: 'Bekleyen Duyuru',
};
const KIND_COLOR: Record<Kind, 'error' | 'default' | 'warning'> = { removal: 'error', photo: 'default', voice: 'default', announcement: 'warning' };
/** Kaldırma isteği kişisel veri talebidir: her zaman en üstte. Sonra eskiden yeniye. */
const KIND_ORDER: Record<Kind, number> = { removal: 0, announcement: 1, photo: 2, voice: 2 };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const age = (iso: string) => {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000));
  return hours < 1 ? 'az önce' : hours < 48 ? `${hours} saat önce` : `${Math.round(hours / 24)} gün önce`;
};

const ACTIVITY_ROWS: { key: keyof DeskActivity; label: string }[] = [
  { key: 'photos', label: 'Eklenen eski fotoğraf' },
  { key: 'albumPhotos', label: 'Albüme eklenen fotoğraf' },
  { key: 'names', label: 'Fotoğrafa yazılan isim' },
  { key: 'voices', label: 'Eklenen ses kaydı' },
  { key: 'listens', label: 'Ses kaydı dinleyen kişi' },
  { key: 'histories', label: 'Yazılan tarihçe' },
  { key: 'announcements', label: 'Köy duyurusu' },
  { key: 'responses', label: 'Duyuruya karşılık' },
  { key: 'invites', label: 'Davet bağlantısı alan üye' },
  { key: 'inviteJoins', label: 'Davetle gelen yeni kayıt' },
];

const bulkable = (i: QueueItem) => i.kind === 'photo' || i.kind === 'voice';

type SortKey = 'name' | 'members' | 'families' | 'photos' | 'voices' | 'albums' | 'announcements30' | 'pending' | 'inviteJoins';

export default function HeritageDesk() {
  const { can, canAccess } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = params.get('sekme') ?? 'bekleyenler';
  const filter = (params.get('tur') as Kind | null) ?? null;

  const [summary, setSummary] = useState<DeskSummary | null>(null);
  // Köy Kayıtları, Konum İncelemesi ve Sülale Atlası'nın kendi kuyrukları: burada sayıları ve bağlantıları durur.
  const [other, setOther] = useState<PendingSummary | null>(null);
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [villages, setVillages] = useState<DeskVillage[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  // Telefonda liste ile ayrıntı ayrı ekranlardır.
  const [opened, setOpened] = useState(false);
  const narrow = useMediaQuery(useTheme().breakpoints.down('md'));
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'pending', dir: 'desc' });

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
    setParams(next, { replace: true });
  };

  const loadSummary = useCallback(async () => {
    try { setSummary(await heritageDeskService.summary()); } catch (e) { setError(errorText(e)); }
  }, []);

  const loadQueue = useCallback(async () => {
    // Dört kuyruk ayrı uçlardan gelir; biri hata verirse diğerleri yine gösterilir.
    const [pending, removals, voices, announcements] = await Promise.allSettled([
      heritagePhotoService.queue('pending'),
      heritagePhotoService.queue('requested'),
      heritageVoiceService.queue('pending'),
      heritageAnnouncementService.queue(),
    ]);
    const items: QueueItem[] = [];
    if (removals.status === 'fulfilled') removals.value.items.forEach((p) => items.push({ kind: 'removal', id: p.id, at: p.createdAt, village: p.villageName, photo: p }));
    if (pending.status === 'fulfilled') pending.value.items.forEach((p) => items.push({ kind: 'photo', id: p.id, at: p.createdAt, village: p.villageName, photo: p }));
    if (voices.status === 'fulfilled') voices.value.items.forEach((v) => items.push({ kind: 'voice', id: v.id, at: v.createdAt, village: v.villageName, voice: v }));
    if (announcements.status === 'fulfilled') {
      announcements.value.items.filter((a) => a.status === 'hidden' || a.status === 'pending')
        .forEach((a) => items.push({ kind: 'announcement', id: a.id, at: a.createdAt, village: a.villageName, announcement: a }));
    }
    items.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || new Date(a.at).getTime() - new Date(b.at).getTime());
    setQueue(items);
    const failed = [pending, removals, voices, announcements].filter((r) => r.status === 'rejected').length;
    setError(failed === 4 ? 'Kuyruk yüklenemedi. Sayfayı yenileyin.' : failed > 0 ? 'Kuyruğun bir bölümü yüklenemedi; liste eksik olabilir.' : '');
  }, []);

  useEffect(() => { void loadSummary(); void loadQueue(); }, [loadSummary, loadQueue]);
  useEffect(() => { heritageVillageService.pendingSummary().then(setOther).catch(() => undefined); }, []);
  useEffect(() => {
    if (tab !== 'koyler' || villages) return;
    heritageDeskService.villages().then(setVillages).catch((e) => setError(errorText(e)));
  }, [tab, villages]);

  const act = async (item: QueueItem, label: string, action: (note?: string) => Promise<void>, confirm?: string) => {
    if (confirm && !await askConfirm(confirm)) return;
    setBusy(item.id);
    try {
      await action(notes[item.id]?.trim() || undefined);
      enqueueSnackbar(label, { variant: 'success' });
      // Karar verilen kayıt listeden hemen düşer; sayılar arkadan yenilenir.
      const at = shown.findIndex((x) => x.id === item.id && x.kind === item.kind);
      const next = shown[at + 1] ?? shown[at - 1];
      setSelectedKey(next ? `${next.kind}-${next.id}` : null);
      setQueue((q) => (q ?? []).filter((x) => !(x.id === item.id && x.kind === item.kind)));
      void loadSummary();
      void queryClient.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    } catch (e) {
      enqueueSnackbar(errorText(e), { variant: 'error' });
      void loadQueue();
    } finally { setBusy(null); }
  };

  const shown = useMemo(() => (queue ?? []).filter((i) => !filter || i.kind === filter), [queue, filter]);
  const countOf = (k: Kind) => (queue ?? []).filter((i) => i.kind === k).length;

  const villageRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    const rows = (villages ?? []).filter((v) => !q || `${v.name} ${v.province} ${v.district}`.toLocaleLowerCase('tr').includes(q));
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => (sort.key === 'name' ? a.name.localeCompare(b.name, 'tr') : a[sort.key] - b[sort.key]) * dir);
  }, [villages, search, sort]);

  const noteField = (id: string) => (
    <TextField size="small" fullWidth placeholder="Not (isteğe bağlı)" value={notes[id] ?? ''}
      onChange={(e) => setNotes((n) => ({ ...n, [id]: e.target.value }))} sx={{ mb: 1 }} />
  );

  const renderItem = (item: QueueItem) => {
    const disabled = busy === item.id;
    let preview: JSX.Element; let info: JSX.Element; let actions: JSX.Element;
    if ('photo' in item) {
      const p = item.photo;
      preview = (
        <a href={p.imageUrl} target="_blank" rel="noreferrer">
          <Box component="img" src={p.imageUrl} alt={p.caption ?? 'Arşiv fotoğrafı'} loading="lazy"
            sx={{ maxWidth: '100%', maxHeight: 'min(340px, 38vh)', objectFit: 'contain', borderRadius: 1, bgcolor: 'action.hover', display: 'block' }} />
        </a>
      );
      info = (
        <>
          <Typography fontWeight={700}>{p.caption ?? (p.albumTitle ? p.albumTitle : 'Eski fotoğraf')}</Typography>
          <Typography variant="body2" color="text.secondary">
            {[p.albumTitle ? `Albüm: ${p.albumTitle}` : 'Eski fotoğraf', p.year ? `yaklaşık ${p.year}` : null].filter(Boolean).join(' · ')}
          </Typography>
          {p.names && <Typography variant="body2" sx={{ mt: 0.5 }}><b>Yazılan isimler:</b> {p.names}</Typography>}
          {p.uploaderConsent === false && (
            <Alert severity="info" sx={{ mt: 1, py: 0 }}>
              Ekleyen, fotoğraftakilerin haberi olduğunu belirtmedi. Yüzler net görünüyorsa buna göre karar verin.
            </Alert>
          )}
          {item.kind === 'removal' && (
            <Alert severity="warning" sx={{ mt: 1, py: 0 }}>
              {p.removalRequests} kişi kaldırılmasını istedi{p.removalReasons ? `: ${p.removalReasons}` : ''}. Fotoğraf şu an gizli.
            </Alert>
          )}
        </>
      );
      actions = item.kind === 'photo' ? (
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={disabled}
            onClick={() => void act(item, 'Fotoğraf yayınlandı.', (n) => heritagePhotoService.decide(p.id, 'approve', n))}>Onayla ve Yayınla</Button>
          <Button color="error" variant="outlined" disabled={disabled}
            onClick={() => void act(item, 'Fotoğraf reddedildi, dosya silindi.', (n) => heritagePhotoService.decide(p.id, 'reject', n), 'Fotoğraf dosyası kalıcı olarak silinecek. Devam edilsin mi?')}>Reddet</Button>
        </Stack>
      ) : (
        <Stack direction="row" spacing={1}>
          <Button color="error" variant="contained" disabled={disabled}
            onClick={() => void act(item, 'Fotoğraf kaldırıldı, dosya silindi.', (n) => heritagePhotoService.decide(p.id, 'remove', n), 'Fotoğraf dosyası kalıcı olarak silinecek. Devam edilsin mi?')}>Kaldır</Button>
          <Button variant="outlined" disabled={disabled}
            onClick={() => void act(item, 'Fotoğraf yeniden yayında.', (n) => heritagePhotoService.decide(p.id, 'keep', n))}>Yeniden Yayınla</Button>
        </Stack>
      );
    } else if ('voice' in item) {
      const v = item.voice;
      preview = <audio controls preload="none" src={v.audioUrl} style={{ width: '100%' }} />;
      info = (
        <>
          <Typography fontWeight={700}>{v.title ?? VOICE_PROMPT_LABEL[v.prompt] ?? v.prompt}</Typography>
          <Typography variant="body2" color="text.secondary">
            {[v.title ? VOICE_PROMPT_LABEL[v.prompt] : null, `Anlatan: ${v.narratorName}`, clock(v.durationSeconds)].filter(Boolean).join(' · ')}
          </Typography>
        </>
      );
      actions = (
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={disabled}
            onClick={() => void act(item, 'Ses kaydı yayınlandı.', (n) => heritageVoiceService.decide(v.id, 'approve', n))}>Onayla ve Yayınla</Button>
          <Button color="error" variant="outlined" disabled={disabled}
            onClick={() => void act(item, 'Ses kaydı reddedildi, dosya silindi.', (n) => heritageVoiceService.decide(v.id, 'reject', n), 'Ses dosyası kalıcı olarak silinecek. Devam edilsin mi?')}>Reddet</Button>
        </Stack>
      );
    } else {
      const a = item.announcement;
      preview = <Chip label={ANNOUNCEMENT_KIND_LABEL[a.kind] ?? a.kind} />;
      info = (
        <>
          <Typography fontWeight={700}>{a.title}</Typography>
          {a.body && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{a.body}</Typography>}
          <Typography variant="body2" color="text.secondary">
            {[a.eventDate ? a.eventDate.slice(0, 10) : null, a.eventTime, a.place].filter(Boolean).join(' · ')}
          </Typography>
          {a.status === 'pending'
            ? <Alert severity="info" sx={{ mt: 1, py: 0 }}>Doğrulama bekleyen taziye. Yayınlanınca köye bildirim gider.</Alert>
            : <Alert severity="warning" sx={{ mt: 1, py: 0 }}>{a.reports} şikâyet{a.reasons ? `: ${a.reasons}` : ''}. Duyuru şu an gizli.</Alert>}
        </>
      );
      actions = (
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" disabled={disabled}
            onClick={() => void act(item, a.status === 'pending' ? 'Taziye yayınlandı, köye bildirim gitti.' : 'Duyuru yeniden yayında.', (n) => heritageAnnouncementService.decide(a.id, 'restore', n))}>{a.status === 'pending' ? 'Yayınla' : 'Yeniden Yayınla'}</Button>
          <Button color="error" variant="contained" disabled={disabled}
            onClick={() => void act(item, 'Duyuru kaldırıldı.', (n) => heritageAnnouncementService.decide(a.id, 'remove', n))}>Kaldır</Button>
        </Stack>
      );
    }
    const author = 'voice' in item ? item.voice : 'announcement' in item ? item.announcement : item.photo;
    return (
      <Box sx={{ p: 2.5 }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
          <Chip size="small" color={KIND_COLOR[item.kind]} label={KIND_LABEL[item.kind]} />
          <Typography variant="body2" fontWeight={700}>{item.village}</Typography>
        </Stack>
        {preview}
        <Box sx={{ my: 2 }}>{info}</Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Ekleyen: {author.authorName ?? 'Silinmiş hesap'}{author.authorEmail ? ` · ${author.authorEmail}` : ''} · {age(item.at)}
        </Typography>
        <Box sx={{ maxWidth: 480 }}>
          {noteField(item.id)}
          {actions}
        </Box>
      </Box>
    );
  };

  const titleOf = (item: QueueItem) => ('photo' in item
    ? item.photo.caption || item.photo.albumTitle || 'Eski fotoğraf'
    : 'voice' in item ? item.voice.title || VOICE_PROMPT_LABEL[item.voice.prompt] || 'Ses kaydı' : item.announcement.title);
  const keyOf = (item: QueueItem) => `${item.kind}-${item.id}`;
  const current = shown.find((i) => keyOf(i) === selectedKey) ?? shown[0] ?? null;
  const picked = shown.filter((i) => checked.includes(keyOf(i)) && bulkable(i));

  /** Toplu karar yalnız yayın öncesi incelemede: kaldırma isteği ve duyuru tek tek okunur. */
  const bulk = async (action: 'approve' | 'reject') => {
    const n = picked.length;
    if (!await askConfirm(action === 'approve'
      ? { message: `${n} kayıt yayınlansın mı?`, confirmText: 'Yayınla' }
      : { message: `${n} kayıt reddedilsin mi? Dosyaları kalıcı olarak silinir.`, confirmText: 'Reddet', danger: true })) return;
    setBusy('toplu');
    const results = await Promise.allSettled(picked.map((i) => (i.kind === 'voice'
      ? heritageVoiceService.decide(i.id, action) : heritagePhotoService.decide(i.id, action))));
    const failed = results.filter((r) => r.status === 'rejected').length;
    enqueueSnackbar(failed ? `${n - failed} kayıt işlendi, ${failed} kayıtta hata oldu.` : `${n} kayıt ${action === 'approve' ? 'yayınlandı' : 'reddedildi'}.`, { variant: failed ? 'warning' : 'success' });
    setChecked([]);
    setBusy(null);
    await loadQueue();
    void loadSummary();
    void queryClient.invalidateQueries({ queryKey: ['admin-badge-counts'] });
  };

  const queueRow = (item: QueueItem) => {
    const k = keyOf(item);
    const active = current === item;
    return (
      <Stack key={k} direction="row" alignItems="center" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: active ? 'action.selected' : undefined, '&:hover': { bgcolor: 'action.hover' } }}>
        <Checkbox size="small" disabled={!bulkable(item)} checked={checked.includes(k)} inputProps={{ 'aria-label': `${titleOf(item)} seç` }}
          onChange={(_, on) => setChecked((c) => (on ? [...c, k] : c.filter((x) => x !== k)))} />
        <Box component="button" type="button" aria-current={active || undefined} onClick={() => { setSelectedKey(k); setOpened(true); }}
          sx={{ flex: 1, minWidth: 0, py: 1.25, pr: 1.5, border: 0, bgcolor: 'transparent', font: 'inherit', textAlign: 'left', cursor: 'pointer',
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
          <Typography variant="body2" fontWeight={600} noWrap>{titleOf(item)}</Typography>
          <Typography variant="caption" component="p" color="text.secondary" noWrap>{item.village} · {age(item.at)}</Typography>
          <Typography variant="caption" component="p" noWrap color={item.kind === 'removal' ? 'error.main' : 'text.secondary'}>{KIND_LABEL[item.kind]}</Typography>
        </Box>
      </Stack>
    );
  };

  const p = summary?.pending;
  const header = (key: SortKey, label: string, numeric = true) => (
    <TableCell align={numeric ? 'right' : 'left'} sortDirection={sort.key === key ? sort.dir : false}>
      <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : 'desc'}
        onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))}>{label}</TableSortLabel>
    </TableCell>
  );

  const others: NumberItem[] = [
    { label: 'Köy Katkıları', value: other ? other.villageContributions + other.decidableTasks : 0, to: '/heritage/villages?pending=1' },
    { label: 'Köy Konumu', value: other?.locationQueue ?? 0, to: '/heritage/locations' },
    { label: 'İtiraz Edilen Kayıt', value: other?.communityDisputed ?? 0, to: '/heritage/families?tab=6' },
    { label: 'Yeni Sülale Önerisi', value: other?.familySuggestions ?? 0, to: '/heritage/families?tab=5' },
    { label: 'Instagram Yorumu', value: other?.instagramComments ?? 0, to: '/heritage/families?tab=4' },
    { label: 'Göç Yolu', value: p?.migration ?? 0, to: '/heritage/migration' },
    { label: 'Köy Editörlüğü Başvurusu', value: p?.editorRequests ?? 0, to: '/heritage/village-editors' },
  ].filter((x) => x.value > 0 && canAccess(x.to.split('?')[0]) && (can('heritage.review') || !/\?(pending|tab)=/.test(x.to)));

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader title="Gelen İşler" mb={1.5}
        subtitle={`Köylerden gelen fotoğraf, ses kaydı ve duyurular.${summary?.oldestPendingHours != null && summary.oldestPendingHours >= 24
          ? ` En eski kayıt ${Math.round(summary.oldestPendingHours / 24)} gündür bekliyor.` : ''}`} />

      <Tabs value={tab} onChange={(_, v: string) => set({ sekme: v })} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="bekleyenler" label={p && deskQueueTotal(p) > 0 ? `Bekleyenler (${deskQueueTotal(p)})` : 'Bekleyenler'} />
        <Tab value="koyler" label="Köylere Göre" />
        <Tab value="sayilar" label="Sayılar" />
      </Tabs>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

      {tab === 'bekleyenler' && (
        <>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5, minHeight: 36 }} alignItems="center">
            {picked.length > 0 ? (
              <>
                <Typography variant="body2" fontWeight={600}>{picked.length} kayıt seçili</Typography>
                <Button size="small" variant="contained" disabled={busy === 'toplu'} onClick={() => void bulk('approve')}>Onayla ve Yayınla</Button>
                <Button size="small" color="error" variant="outlined" disabled={busy === 'toplu'} onClick={() => void bulk('reject')}>Reddet</Button>
                <Button size="small" color="inherit" disabled={busy === 'toplu'} onClick={() => setChecked([])}>Seçimi Kaldır</Button>
              </>
            ) : (
              <>
                <Chip label={`Tümü (${queue?.length ?? 0})`} color={!filter ? 'primary' : 'default'} onClick={() => set({ tur: null })} />
                {(['removal', 'photo', 'voice', 'announcement'] as Kind[]).map((k) => (
                  <Chip key={k} label={`${KIND_LABEL[k]} (${countOf(k)})`} color={filter === k ? 'primary' : 'default'} onClick={() => set({ tur: k })} />
                ))}
                {shown.some(bulkable) && (
                  <Button size="small" onClick={() => setChecked(shown.filter(bulkable).map(keyOf))}>Fotoğraf ve Sesleri Seç</Button>
                )}
              </>
            )}
            <Box sx={{ flex: 1 }} />
            <Typography variant="body2" color="text.secondary">
              Yayındakiler:{' '}
              <Link component={RouterLink} to="/heritage/photos">fotoğraflar</Link>,{' '}
              <Link component={RouterLink} to="/heritage/voices">ses kayıtları</Link>,{' '}
              <Link component={RouterLink} to="/heritage/announcements">şikâyet alan duyurular</Link>
            </Typography>
          </Stack>
          {!queue ? <Skeleton variant="rounded" height={420} /> : !current ? (
            <Paper variant="outlined"><EmptyState compact title={filter ? 'Bu türde bekleyen kayıt yok' : 'Bekleyen iş yok'} /></Paper>
          ) : (
            <ListDetail
              list={shown.map(queueRow)}
              detail={opened || !narrow ? <Box key={keyOf(current)}>{renderItem(current)}</Box> : null}
              onBack={() => setOpened(false)}
            />
          )}
          {others.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>Kendi sayfasında karar verilen işler</Typography>
              <NumberStrip items={others} />
            </Box>
          )}
        </>
      )}

      {tab === 'koyler' && (
        <>
          <TextField size="small" placeholder="Köy, ilçe ya da il ara" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2, width: 320, maxWidth: '100%' }} />
          {!villages && <CircularProgress size={24} />}
          {villages && villageRows.length === 0 && <Typography color="text.secondary">Köy bulunamadı.</Typography>}
          {villages && villageRows.length > 0 && (
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {header('name', 'Köy', false)}
                    {header('pending', 'Bekleyen')}
                    {header('members', 'Üye')}
                    {header('families', 'Sülale')}
                    {header('photos', 'Fotoğraf')}
                    {header('voices', 'Ses')}
                    {header('albums', 'Albüm')}
                    {header('announcements30', 'Duyuru (30 gün)')}
                    {header('inviteJoins', 'Davetle Gelen')}
                    <TableCell>Köy Editörü</TableCell>
                    <TableCell>Göç Yolu</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {villageRows.map((v) => (
                    <TableRow key={v.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {canAccess('/heritage/villages')
                          ? <Link component={RouterLink} to={`/heritage/villages?village=${v.id}`} variant="body2" fontWeight={700} color="text.primary" underline="hover">{v.name}</Link>
                          : <Typography variant="body2" fontWeight={700}>{v.name}</Typography>}
                        <Typography variant="caption" component="p" color="text.secondary">{v.district}, {v.province}</Typography>
                      </TableCell>
                      <TableCell align="right">{v.pending > 0 ? <Chip size="small" color="warning" label={v.pending} /> : 0}</TableCell>
                      <TableCell align="right">{v.members}</TableCell>
                      <TableCell align="right">{v.families}</TableCell>
                      <TableCell align="right">{v.photos}</TableCell>
                      <TableCell align="right">{v.voices}</TableCell>
                      <TableCell align="right">{v.albums}</TableCell>
                      <TableCell align="right">{v.announcements30}</TableCell>
                      <TableCell align="right">{v.inviteJoins}</TableCell>
                      <TableCell>{v.editors ?? <Typography variant="caption" color="text.secondary">Yok</Typography>}</TableCell>
                      <TableCell>
                        {canAccess('/heritage/migration') ? (
                          <Link component={RouterLink} to={`/heritage/migration?koy=${v.id}`}>
                            {v.routeStatus === 'published' ? 'Yayında' : v.routeStatus === 'draft' ? 'Taslak' : 'Gir'}
                          </Link>
                        ) : v.routeStatus === 'published' ? 'Yayında' : v.routeStatus === 'draft' ? 'Taslak' : 'Yok'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          )}
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            Üyesi, arşivi, duyurusu ya da bekleyen kaydı olan köyler listelenir (en çok 500). Başlığa tıklayarak sıralayın.
          </Typography>
        </>
      )}

      {tab === 'sayilar' && (
        !summary ? <CircularProgress size={24} /> : (
          <Stack spacing={2}>
            <NumberStrip items={[
              { label: 'Arşivi Olan Köy', value: summary.totals.villagesWithArchive, hint: 'Yayında fotoğraf ya da ses' },
              { label: 'Eski Fotoğraf', value: summary.totals.photos, hint: 'Yayında' },
              { label: 'Albüm Fotoğrafı', value: summary.totals.albumPhotos, hint: 'Yayında' },
              { label: 'Ses Kaydı', value: summary.totals.voices, hint: 'Yayında' },
              { label: 'Köy Editörü', value: summary.totals.villageEditors },
              { label: 'Göç Yolu', value: summary.totals.routesPublished, hint: 'Yayında' },
            ]} />
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto', maxWidth: 620 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell />
                    <TableCell align="right">Son 7 gün</TableCell>
                    <TableCell align="right">Son 30 gün</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ACTIVITY_ROWS.map((r) => (
                    <TableRow key={r.key}>
                      <TableCell>{r.label}</TableCell>
                      <TableCell align="right">{summary.last7[r.key]}</TableCell>
                      <TableCell align="right">{summary.last30[r.key]}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
            <Typography variant="caption" color="text.secondary">
              Eklenen fotoğraf ve ses kaydı sayıları incelemedeki ve reddedilen kayıtları da içerir. "Davetle gelen yeni kayıt" yalnız
              uygulaması yüklü olup bağlantıyı açan yeni hesapları sayar; gerçek etki daha büyüktür.
            </Typography>
          </Stack>
        )
      )}
    </PageContainer>
  );
}
