import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Skeleton, Stack, Tab, Tabs, Tooltip, Typography, type TabsActions,
} from '@mui/material';
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import ListeningIcon from '@mui/icons-material/InsightsOutlined';
import MoreIcon from '@mui/icons-material/MoreVert';
import WarningIcon from '@mui/icons-material/ErrorOutline';
import { PageContainer, PageHeader } from '../../components/Page';
import { ConfirmDialog } from '../../components/Actions';
import { musicError, musicService, type Work } from '../../services/musicService';
import { deleteWorkMessage, fmtDate, useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import { songPath } from './listening/parts';
import WorkInfoTab from './work/WorkInfoTab';
import RecordingsTab from './work/RecordingsTab';
import LyricsTab from './work/LyricsTab';
import SourcesTab from './work/SourcesTab';
import PublishTab, { SongPublish } from './work/PublishTab';
import HistoryTab from './work/HistoryTab';
import PreviewTab from './work/PreviewTab';

/**
 * NartMusic › Şarkı düzenleme. Tek gezinme sekmelerdir; her sekme altında o bölümün durumunu yazar (kaç satır söz,
 * ses hazır mı, yayında mı). Yayın düğmesi başlıktadır ve kaydedilmemiş değişiklik varken kapalıdır; silme ve arşiv menüde.
 */
const TABS = [
  { key: 'bilgi', label: 'Bilgi ve Görseller' },
  { key: 'sozler', label: 'Sözler' },
  { key: 'kayitlar', label: 'Kayıt ve Ses' },
  { key: 'onizleme', label: 'Telefon Önizlemesi' },
  { key: 'yayin', label: 'Yayın' },
  { key: 'kaynak', label: 'Kaynak' },
  { key: 'gecmis', label: 'Geçmiş' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export default function NartMusicWorkEdit() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const { canSongs: canEdit, canDeleteSongs, canPublish: canRights, canLyrics, canApprove, canSeeListening } = useMusicCaps();
  // Yalnız sözle çalışan kişi doğrudan söz sekmesine iner.
  const tab = TABS.find((t) => t.key === params.get('sekme'))?.key ?? (!canEdit && (canLyrics || canApprove) ? 'sozler' : 'bilgi');
  const { data: dict } = useDictionaries();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  // Açık sekmede kaydedilmemiş değişiklik var; yayın yalnız kaydedilmiş hâli gönderir.
  const [unsaved, setUnsaved] = useState(false);
  const select = (key: TabKey) => setParams({ sekme: key }, { replace: true });

  const { data: work, isLoading, error } = useQuery({ queryKey: ['music', 'work', id], queryFn: () => musicService.work(id) });

  const archive = useMutation({
    mutationFn: (archived: boolean) => musicService.archiveWork(id, archived),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Kaydedildi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteWork(id),
    onSuccess: () => {
      enqueueSnackbar('Şarkı silindi', { variant: 'success' });
      navigate('/music/works');
      qc.removeQueries({ queryKey: ['music', 'work', id] });
      qc.invalidateQueries({ queryKey: ['music'] });
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  if (error) {
    return <PageContainer><Alert severity="error">{musicError(error, 'Şarkı açılamadı')}</Alert></PageContainer>;
  }

  return (
    <PageContainer>
      <PageHeader
        title={work?.title ?? ''}
        subtitle={work ? [
          work.title === work.titleLatn ? work.titleCyrl : work.titleLatn,
          work.titles.find((t) => t.script === 'pron_tr' && t.canonical)?.text,
          dict?.ethnos.find((e) => e.code === work.ethnosCode)?.name_tr,
          dict?.dialects.find((d) => d.code === work.dialectCode)?.name_tr,
        ].filter(Boolean).join(' · ') : undefined}
        loading={isLoading}
        titleStatus={work && (!canRights || work.status === 'archived') ? <WorkStatusChip status={work.status} /> : undefined}
        mb={2}
        actions={work ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <SongPublish work={work} unsaved={unsaved} />
            {canSeeListening || canEdit ? <Tooltip title="Diğer işlemler">
              <IconButton aria-label="Diğer işlemler" aria-haspopup="menu" onClick={(e) => setMenu(e.currentTarget)}><MoreIcon /></IconButton>
            </Tooltip> : null}
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              {canSeeListening ? <MenuItem component={RouterLink} to={songPath(id, 30)}>
                <ListItemIcon><ListeningIcon fontSize="small" /></ListItemIcon><ListItemText>Dinlenme Sayıları</ListItemText>
              </MenuItem> : null}
              {canEdit && work.status !== 'draft' ? (
                <MenuItem disabled={archive.isPending} onClick={() => { setMenu(null); archive.mutate(work.status !== 'archived'); }}>
                  <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
                  <ListItemText>{work.status === 'archived' ? 'Arşivden Çıkar' : 'Arşivle'}</ListItemText>
                </MenuItem>
              ) : null}
              {canDeleteSongs ? <Divider /> : null}
              {canDeleteSongs ? (
                <MenuItem sx={{ color: 'error.main' }} disabled={remove.isPending} onClick={() => { setMenu(null); setConfirmDelete(true); }}>
                  <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon><ListItemText>Şarkıyı Sil</ListItemText>
                </MenuItem>
              ) : null}
            </Menu>
          </Stack>
        ) : undefined}
      />

      <WorkTabs work={work} id={id} value={tab} onSelect={select} />

      {!work ? <Skeleton variant="rounded" height={320} /> : (
        <>
          {tab === 'bilgi' && <WorkInfoTab work={work} onUnsaved={setUnsaved} />}
          {tab === 'sozler' && <LyricsTab work={work} onUnsaved={setUnsaved} />}
          {tab === 'kayitlar' && <RecordingsTab work={work} />}
          {tab === 'kaynak' && <SourcesTab work={work} />}
          {tab === 'onizleme' && <PreviewTab work={work} />}
          {tab === 'yayin' && <PublishTab work={work} />}
          {tab === 'gecmis' && <HistoryTab workId={work.id} />}
        </>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title="Şarkıyı Sil"
        message={deleteWorkMessage(work?.title ?? '', work?.status === 'published')}
        confirmText="Kalıcı Olarak Sil"
        severity="error"
        loading={remove.isPending}
      />
    </PageContainer>
  );
}

type Note = { text: string; mark?: 'done' | 'warn' };

/** Sekmeler ve altlarındaki kısa durum. Eksik bilgi yayını durdurmaz; yalnız dinleyicinin göremeyeceği şey uyarıyla gösterilir. */
function WorkTabs({ work, id, value, onSelect }: { work?: Work; id: string; value: TabKey; onSelect: (key: TabKey) => void }) {
  const recordings = useQuery({ queryKey: ['music', 'recordings', id], queryFn: () => musicService.recordings(id) }).data;
  const versions = useQuery({ queryKey: ['music', 'lyric-versions', id], queryFn: () => musicService.lyricVersions(id) }).data;
  const sources = useQuery({ queryKey: ['music', 'sources', id], queryFn: () => musicService.workSources(id) }).data;

  const originals = (recordings ?? []).filter((r) => r.kind === 'original');
  const timedRec = originals.find((r) => r.lyricVersionId && r.originalStatus === 'ready');
  const timing = useQuery({
    queryKey: ['music', 'timing', timedRec?.id], queryFn: () => musicService.timing(timedRec!.id), enabled: !!timedRec, staleTime: 30_000,
  }).data;

  const notes: Partial<Record<TabKey, Note>> = { onizleme: { text: 'Uygulamadaki hâli' } };
  if (work) {
    const missing = [
      !work.artists?.length && 'sanatçı', !work.visuals?.coverId && 'kapak', !work.ethnosCode && 'halk',
    ].filter(Boolean).join(', ');
    notes.bilgi = missing ? { text: `Eksik: ${missing}` } : { text: 'Tamam', mark: 'done' };
    notes.gecmis = { text: fmtDate(work.updatedAt) };
  }
  if (versions && recordings) {
    const lines = (versions.find((v) => v.workDefault) ?? versions[0])?.lines ?? 0;
    // Söz girilmiş ama hiçbir ses kaydına bağlanmamışsa dinleyici sözü şarkıyla birlikte göremez.
    const loose = lines > 0 && originals.length > 0 && !originals.some((r) => r.lyricVersionId);
    const timed = !!timing?.lines.some((l) => l.startMs != null);
    notes.sozler = !lines ? { text: 'Söz yok' }
      : loose ? { text: 'Ses kaydına bağlı değil', mark: 'warn' }
        : { text: `${lines} satır${timing ? (timed ? ', zamanlı' : ', zamansız') : ''}`, mark: 'done' };
  }
  if (recordings) {
    const ready = recordings.filter((r) => r.originalStatus === 'ready').length;
    const failed = recordings.some((r) => r.originalStatus === 'failed');
    const working = recordings.some((r) => r.originalStatus === 'uploaded' || r.originalStatus === 'processing');
    notes.kayitlar = failed ? { text: 'Ses dönüştürülemedi', mark: 'warn' }
      : working ? { text: 'Ses hazırlanıyor' }
        : ready ? { text: `${ready} ses hazır`, mark: 'done' } : { text: 'Ses yok' };
    if (work) {
      const live = recordings.some((r) => r.status === 'published');
      notes.yayin = live ? { text: 'Yayında', mark: 'done' }
        : work.lyricsPublishedAt ? { text: 'Yalnız söz yayında', mark: 'done' } : { text: 'Yayında değil' };
    }
  }
  if (sources) notes.kaynak = { text: `${sources.length} kaynak` };

  // Durum yazıları sonradan gelince sekmeler genişler; seçili çizgisi yeniden yerleşmeli.
  const tabs = useRef<TabsActions>(null);
  const texts = Object.values(notes).map((x) => x.text).join('|');
  useEffect(() => { tabs.current?.updateIndicator(); }, [texts]);

  return (
    <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
      <Tabs action={tabs} value={value} onChange={(_, v: TabKey) => onSelect(v)} variant="scrollable" aria-label="Şarkının bölümleri">
        {TABS.map((t) => {
          const note = notes[t.key];
          return (
            <Tab key={t.key} value={t.key} sx={{ alignItems: 'flex-start', textAlign: 'left', textTransform: 'none', px: 2, py: 1.25 }}
              label={(
                <>
                  <Box component="span" sx={{ fontWeight: 600 }}>{t.label}</Box>
                  <Stack component="span" direction="row" spacing={0.5} alignItems="center" sx={{ minHeight: 20, color: note?.mark === 'warn' ? 'warning.dark' : 'text.secondary' }}>
                    {note?.mark === 'done' ? <CheckIcon color="success" sx={{ fontSize: 14 }} /> : null}
                    {note?.mark === 'warn' ? <WarningIcon sx={{ fontSize: 14 }} /> : null}
                    <Typography component="span" variant="caption">{note?.text ?? ''}</Typography>
                  </Stack>
                </>
              )} />
          );
        })}
      </Tabs>
    </Box>
  );
}
