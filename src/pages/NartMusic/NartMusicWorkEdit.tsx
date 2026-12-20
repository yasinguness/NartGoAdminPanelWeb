import { useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, LinearProgress, Paper, Skeleton, Stack, Tab, Tabs, Tooltip, Typography, alpha,
} from '@mui/material';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { PageContainer, PageHeader } from '../../components/Page';
import { ConfirmDialog } from '../../components/Actions';
import { musicError, musicService, type Work } from '../../services/musicService';
import { useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import WorkInfoTab from './work/WorkInfoTab';
import RecordingsTab from './work/RecordingsTab';
import LyricsTab from './work/LyricsTab';
import SourcesRightsTab from './work/SourcesRightsTab';
import PublishTab, { QuickPublish } from './work/PublishTab';
import HistoryTab from './work/HistoryTab';
import PreviewTab from './work/PreviewTab';

/**
 * NartMusic › Şarkı düzenleme. Üstte yayın hazırlığı: üç zorunlu adım (söz ya da ses, önizleme, yayın) ve
 * isteğe bağlı eksikler. Kaynak, izin, kişiler, zamanlama ve görseller yayını durdurmaz (Teslimat 7).
 */
const TABS = [
  { key: 'bilgi', label: 'Bilgi & Görseller' },
  { key: 'sozler', label: 'Sözler' },
  { key: 'kayitlar', label: 'Kayıt & Ses' },
  { key: 'onizleme', label: 'Telefon Önizlemesi' },
  { key: 'yayin', label: 'Yayın' },
  { key: 'kaynak', label: 'Kaynak ve İzin' },
  { key: 'gecmis', label: 'Geçmiş' },
] as const;

export default function NartMusicWorkEdit() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('sekme'))?.key ?? 'bilgi';
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: work, isLoading, error } = useQuery({ queryKey: ['music', 'work', id], queryFn: () => musicService.work(id) });

  const archive = useMutation({
    mutationFn: (archived: boolean) => musicService.archiveWork(id, archived),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Kaydedildi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteWork(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Şarkı silindi', { variant: 'success' });
      navigate('/music/works');
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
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
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Şarkılar', href: '/music/works' }, { label: work?.title ?? '' }]}
        actions={work ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <WorkStatusChip status={work.status} />
            {['onizleme', 'gecmis', 'kaynak'].includes(tab) && <QuickPublish work={work} />}
            <Button variant="outlined" size="small" startIcon={<PhoneIphoneIcon />} onClick={() => setParams({ sekme: 'onizleme' }, { replace: true })}>
              Önizle
            </Button>
            {canEdit && work.status === 'draft' ? (
              <Button color="error" variant="outlined" size="small" disabled={remove.isPending} onClick={() => setConfirmDelete(true)}>
                Sil
              </Button>
            ) : null}
            {canEdit && work.status !== 'archived' && work.status !== 'draft' ? (
              <Button disabled={archive.isPending} onClick={() => archive.mutate(true)}>Arşivle</Button>
            ) : null}
            {canEdit && work.status === 'archived' ? (
              <Button disabled={archive.isPending} onClick={() => archive.mutate(false)}>Arşivden Çıkar</Button>
            ) : null}
          </Stack>
        ) : undefined}
      />

      {work ? (
        <WorkReadinessBar
          work={work}
          activeTab={tab}
          onSelectTab={(k) => setParams({ sekme: k }, { replace: true })}
          onOpenTiming={(recId) => navigate(`/music/recordings/${recId}/timing`)}
        />
      ) : null}

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setParams({ sekme: v }, { replace: true })} variant="scrollable">
          {TABS.map((t) => <Tab key={t.key} value={t.key} label={t.label} />)}
        </Tabs>
      </Box>

      {!work ? <Skeleton variant="rounded" height={320} /> : (
        <>
          {tab === 'bilgi' && <WorkInfoTab work={work} />}
          {tab === 'sozler' && <LyricsTab work={work} />}
          {tab === 'kayitlar' && <RecordingsTab work={work} />}
          {tab === 'kaynak' && <SourcesRightsTab work={work} />}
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
        message="Şarkı, kayıtları ve hak kayıtlarıyla birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz."
        confirmText="Kalıcı Olarak Sil"
        severity="error"
        loading={remove.isPending}
      />
    </PageContainer>
  );
}

/**
 * Yayın hazırlığı: zorunlu adımlar (söz ya da ses, önizleme, yayın) numaralı; isteğe bağlı olanlar altta küçük
 * çiplerle. İsteğe bağlı eksik yayını durdurmaz, yalnız tamamlanınca işaretlenir.
 */
function WorkReadinessBar({ work, activeTab, onSelectTab, onOpenTiming }: {
  work: Work;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onOpenTiming: (recordingId: string) => void;
}) {
  const { data: recordings = [] } = useQuery({
    queryKey: ['music', 'recordings', work.id],
    queryFn: () => musicService.recordings(work.id),
  });
  const { data: versions = [] } = useQuery({
    queryKey: ['music', 'lyric-versions', work.id],
    queryFn: () => musicService.lyricVersions(work.id),
  });
  const { data: rights = [] } = useQuery({
    queryKey: ['music', 'rights', work.id],
    queryFn: () => musicService.workRights(work.id),
  });
  const { data: sources = [] } = useQuery({
    queryKey: ['music', 'sources', work.id],
    queryFn: () => musicService.workSources(work.id),
  });

  const primaryRec = recordings.find((r) => r.kind === 'original' && r.originalStatus === 'ready')
    ?? recordings.find((r) => r.originalStatus === 'ready')
    ?? recordings[0];
  const canCheckTiming = !!(primaryRec?.id && primaryRec.lyricVersionId && primaryRec.originalStatus === 'ready');
  const { data: timing } = useQuery({
    queryKey: ['music', 'timing', primaryRec?.id],
    queryFn: () => musicService.timing(primaryRec!.id),
    enabled: canCheckTiming,
    staleTime: 30_000,
  });

  const defaultVersion = versions.find((v) => v.workDefault) ?? versions[0];
  const hasLyrics = !!defaultVersion && defaultVersion.lines > 0;
  // Söz girilmiş ama hiçbir ses kaydına bağlanmamışsa dinleyici sözü görmez; adım tamam sayılmaz.
  const originals = recordings.filter((r) => r.kind === 'original');
  const lyricsLoose = hasLyrics && originals.length > 0 && !originals.some((r) => r.lyricVersionId);
  const readyAudioCount = recordings.filter((r) => r.originalStatus === 'ready').length;
  const publishedRecs = recordings.filter((r) => r.status === 'published').length;
  const live = publishedRecs > 0 || !!work.lyricsPublishedAt;
  const timed = !!timing && timing.lines.some((l) => l.startMs != null);

  const steps: { key: string; num: number; label: string; detail: string; state: 'done' | 'todo'; onClick: () => void; tip: string }[] = [
    {
      key: 'sozler',
      num: 1,
      label: 'Söz',
      detail: lyricsLoose ? 'Ses kaydına bağlı değil' : hasLyrics ? `${defaultVersion.lines} satır` : 'Söz girilmedi',
      state: hasLyrics && !lyricsLoose ? 'done' : 'todo',
      onClick: () => onSelectTab('sozler'),
      tip: 'Sözleri yapıştırın: Latin, Kiril ya da ikisi',
    },
    {
      key: 'kayitlar',
      num: 2,
      label: 'Ses',
      detail: readyAudioCount ? `${readyAudioCount} ses hazır` : recordings.length ? 'Ses işleniyor ya da bekliyor' : 'Yalnız söz de yayınlanabilir',
      state: readyAudioCount > 0 ? 'done' : 'todo',
      onClick: () => onSelectTab('kayitlar'),
      tip: 'Ses dosyasını yükleyin; sessiz şarkının yalnız sözü de yayınlanabilir',
    },
    {
      key: 'onizleme',
      num: 3,
      label: 'Önizle',
      detail: 'Telefonda nasıl görünür',
      state: hasLyrics || readyAudioCount > 0 ? 'done' : 'todo',
      onClick: () => onSelectTab('onizleme'),
      tip: 'Yayından önce uygulamadaki görünümü deneyin',
    },
    {
      key: 'yayin',
      num: 4,
      label: 'Yayın',
      detail: publishedRecs > 0 ? `${publishedRecs} kayıt yayında` : work.lyricsPublishedAt ? 'Söz yayında' : 'Yayında değil',
      state: live ? 'done' : 'todo',
      onClick: () => onSelectTab('yayin'),
      tip: 'Yayına alın',
    },
  ];

  const optional: { key: string; label: string; done: boolean; onClick: () => void }[] = [
    { key: 'gorsel', label: 'Kapak', done: !!work.visuals?.coverId, onClick: () => onSelectTab('bilgi') },
    {
      key: 'timing',
      label: 'Zamanlama',
      done: timed,
      onClick: () => (canCheckTiming && primaryRec ? onOpenTiming(primaryRec.id) : onSelectTab('kayitlar')),
    },
    { key: 'kisi', label: 'Kişiler', done: work.credits.length > 0, onClick: () => onSelectTab('bilgi') },
    { key: 'kaynak', label: 'Kaynak ve İzin', done: sources.length > 0 || rights.some((r) => r.usable), onClick: () => onSelectTab('kaynak') },
  ];

  const doneSteps = steps.filter((s) => s.state === 'done').length;
  const optionalDone = optional.filter((o) => o.done).length;

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
        <Typography variant="caption" fontWeight={700} color="text.secondary">
          Yayın Hazırlığı · {doneSteps}/{steps.length} adım hazır
        </Typography>
        <Box sx={{ flex: 1, minWidth: 120, maxWidth: 240 }}>
          <LinearProgress
            variant="determinate"
            color={doneSteps === steps.length ? 'success' : 'primary'}
            value={(doneSteps / steps.length) * 100}
            sx={{ height: 6, borderRadius: 3 }}
          />
        </Box>
      </Stack>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
        {steps.map((s, idx) => {
          const selected = activeTab === s.key;
          const isDone = s.state === 'done';
          return (
            <Tooltip key={s.key} title={s.tip}>
              <Box
                role="button"
                tabIndex={0}
                onClick={s.onClick}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.onClick(); } }}
                sx={(t) => ({
                  p: 1.25,
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: selected ? 'primary.main' : isDone ? alpha(t.palette.success.main, 0.35) : 'divider',
                  bgcolor: selected
                    ? alpha(t.palette.primary.main, 0.06)
                    : isDone ? alpha(t.palette.success.main, 0.04) : 'background.paper',
                  cursor: 'pointer',
                  transition: 'border-color .15s, background-color .15s',
                  '&:hover': { borderColor: 'primary.main', bgcolor: alpha(t.palette.primary.main, 0.05) },
                })}
              >
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.4 }}>
                  {isDone ? (
                    <CheckCircleIcon color="success" sx={{ fontSize: 18, flexShrink: 0 }} />
                  ) : (
                    <Box sx={{
                      width: 18, height: 18, borderRadius: '50%', fontSize: 11, fontWeight: 700, flexShrink: 0,
                      display: 'grid', placeItems: 'center',
                      border: 1.5, borderColor: selected ? 'primary.main' : 'text.disabled',
                      color: selected ? 'primary.main' : 'text.secondary',
                    }}>
                      {s.num}
                    </Box>
                  )}
                  <Typography variant="caption" fontWeight={700} noWrap sx={{ flex: 1 }}>{s.label}</Typography>
                  {s.key === 'onizleme'
                    ? <ArrowForwardIcon sx={{ fontSize: 13, color: 'text.secondary' }} />
                    : idx < steps.length - 1
                      ? <ChevronRightIcon sx={{ fontSize: 14, color: 'text.disabled', display: { xs: 'none', md: 'block' } }} />
                      : null}
                </Stack>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', pl: 3.25 }}>{s.detail}</Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1.5, pt: 1.25, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
          İsteğe bağlı ({optionalDone}/{optional.length}):
        </Typography>
        {optional.map((o) => (
          <OptionalChip key={o.key} done={o.done} onClick={o.onClick}>{o.label}</OptionalChip>
        ))}
      </Stack>
    </Paper>
  );
}

function OptionalChip({ done, onClick, children }: { done: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={done ? 'success' : 'default'}
      icon={done ? <CheckCircleIcon /> : undefined}
      label={children}
      onClick={onClick}
      sx={{ height: 24 }}
    />
  );
}
