import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Paper, Skeleton, Stack, Tab, Tabs, Tooltip, Typography, alpha,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { PageContainer, PageHeader } from '../../components/Page';
import { ConfirmDialog } from '../../components/Actions';
import { musicError, musicService, type Work } from '../../services/musicService';
import { useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import WorkInfoTab from './work/WorkInfoTab';
import RecordingsTab from './work/RecordingsTab';
import LyricsTab from './work/LyricsTab';
import SourcesRightsTab from './work/SourcesRightsTab';
import PublishTab from './work/PublishTab';
import HistoryTab from './work/HistoryTab';

/** NartMusic › Şarkı düzenleme. Sekmeler + üstte Yayın Hazırlık Çubuğu (adım adım yönlendirme). */
const TABS = [
  { key: 'bilgi', label: 'Bilgi & Kişiler' },
  { key: 'sozler', label: 'Sözler Stüdyosu' },
  { key: 'kayitlar', label: 'Kayıtlar & Ses' },
  { key: 'kaynak', label: 'Kaynak ve Hak' },
  { key: 'yayin', label: 'Yayın' },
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
        title={work?.titleCyrl ?? ''}
        subtitle={work ? [
          work.titles.find((t) => t.script === 'latn' && t.canonical)?.text,
          work.titles.find((t) => t.script === 'pron_tr' && t.canonical)?.text,
          dict?.ethnos.find((e) => e.code === work.ethnosCode)?.name_tr,
          dict?.dialects.find((d) => d.code === work.dialectCode)?.name_tr,
        ].filter(Boolean).join(' · ') : undefined}
        loading={isLoading}
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Şarkılar', href: '/music/works' }, { label: work?.titleCyrl ?? '' }]}
        actions={work ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <WorkStatusChip status={work.status} />
            {canEdit && work.status === 'draft' ? (
              <Button color="error" disabled={remove.isPending} onClick={() => setConfirmDelete(true)}>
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
 * Yayın Hazırlık Çubuğu: şarkıyı yayına almak için hangi adımın tamamlandığını,
 * hangisinin eksik olduğunu ve nereden yapılacağını tek bakışta gösterir.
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
  const readyAudioCount = recordings.filter((r) => r.originalStatus === 'ready').length;
  const usableRightsCount = rights.filter((r) => r.usable).length;
  const publishedRecs = recordings.filter((r) => r.status === 'published').length;

  const steps = [
    {
      key: 'bilgi',
      num: 1,
      label: 'Bilgi & Kişiler',
      detail: work.credits.length ? `${work.credits.length} emek veren` : 'Kişi eklenmedi',
      state: work.credits.length > 0 ? 'done' : 'warn',
      onClick: () => onSelectTab('bilgi'),
      tip: 'Başlık, halk, hikâye ve emek verenleri düzenleyin',
    },
    {
      key: 'sozler',
      num: 2,
      label: 'Sözler',
      detail: hasLyrics ? `${defaultVersion.lines} satır` : 'Söz girilmedi',
      state: hasLyrics ? 'done' : 'todo',
      onClick: () => onSelectTab('sozler'),
      tip: 'Söz sürümü ekleyin, katmanları yazın ve onaylayın',
    },
    {
      key: 'kayitlar',
      num: 3,
      label: 'Kayıt & Ses',
      detail: readyAudioCount ? `${readyAudioCount} ses hazır` : recordings.length ? `${recordings.length} kayıt (ses bekliyor)` : 'Kayıt yok',
      state: readyAudioCount > 0 ? 'done' : recordings.length > 0 ? 'warn' : 'todo',
      onClick: () => onSelectTab('kayitlar'),
      tip: 'Ses kaydı ekleyin ve ses dosyasını yükleyin',
    },
    {
      key: 'timing',
      num: 4,
      label: 'Zamanlama',
      detail: !canCheckTiming
        ? 'Ses + söz bekleniyor'
        : timing?.status === 'previewed'
          ? `Önizlendi (${timing.sync === 'word' ? 'kelime' : 'satır'})`
          : 'Senkron bekliyor',
      state: !canCheckTiming ? 'todo' : timing?.status === 'previewed' ? 'done' : 'warn',
      onClick: () => (canCheckTiming && primaryRec ? onOpenTiming(primaryRec.id) : onSelectTab('kayitlar')),
      tip: canCheckTiming ? 'Zamanlama Stüdyosunu aç' : 'Önce bir kayda ses yükleyip söz sürümü bağlayın',
    },
    {
      key: 'kaynak',
      num: 5,
      label: 'Kaynak & Hak',
      detail: `${sources.length} kaynak · ${usableRightsCount} geçerli hak`,
      state: sources.length > 0 && usableRightsCount > 0 ? 'done' : (sources.length > 0 || usableRightsCount > 0) ? 'warn' : 'todo',
      onClick: () => onSelectTab('kaynak'),
      tip: 'Kaynak bağlayın ve ses/söz hak kayıtlarını girin',
    },
    {
      key: 'yayin',
      num: 6,
      label: 'Yayın',
      detail: publishedRecs > 0 ? `${publishedRecs} kayıt yayında` : work.lyricsPublishedAt ? 'Yalnız söz yayında' : 'Yayında değil',
      state: publishedRecs > 0 || work.lyricsPublishedAt ? 'done' : 'todo',
      onClick: () => onSelectTab('yayin'),
      tip: 'Yayın şartlarını kontrol edip yayına alın',
    },
  ] as const;

  const doneCount = steps.filter((s) => s.state === 'done').length;

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" gap={1}>
        <Typography variant="body2" fontWeight={700}>
          Yayın Hazırlık Durumu ({doneCount}/{steps.length} adım tamam)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Herhangi bir adıma tıklayarak doğrudan o aşamaya geçebilirsiniz.
        </Typography>
      </Stack>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' } }}>
        {steps.map((s) => {
          const selected = activeTab === s.key;
          const color = s.state === 'done' ? 'success' : s.state === 'warn' ? 'warning' : 'inherit';
          const Icon = s.state === 'done' ? CheckCircleIcon : s.state === 'warn' ? WarningAmberIcon : RadioButtonUncheckedIcon;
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
                  borderColor: selected ? 'primary.main' : 'divider',
                  bgcolor: selected ? alpha(t.palette.primary.main, 0.06) : 'background.paper',
                  cursor: 'pointer',
                  transition: 'border-color .15s, background-color .15s',
                  '&:hover': { borderColor: 'primary.main', bgcolor: alpha(t.palette.primary.main, 0.04) },
                })}
              >
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 0.35 }}>
                  <Icon fontSize="small" color={color === 'inherit' ? 'disabled' : color} sx={{ fontSize: 16 }} />
                  <Typography variant="caption" fontWeight={700} noWrap sx={{ flex: 1 }}>
                    {s.num}. {s.label}
                  </Typography>
                  {s.key === 'timing' && canCheckTiming ? <ArrowForwardIcon sx={{ fontSize: 13, color: 'text.secondary' }} /> : null}
                </Stack>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                  {s.detail}
                </Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
    </Paper>
  );
}
