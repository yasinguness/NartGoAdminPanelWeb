import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Alert, Box, Button, Skeleton, Stack, Tab, Tabs } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError, musicService } from '../../services/musicService';
import { useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import WorkInfoTab from './work/WorkInfoTab';
import RecordingsTab from './work/RecordingsTab';
import LyricsTab from './work/LyricsTab';
import SourcesRightsTab from './work/SourcesRightsTab';
import PublishTab from './work/PublishTab';
import HistoryTab from './work/HistoryTab';

/** NartMusic › Şarkı düzenleme. Sekmeler: Bilgi, Sözler, Kayıtlar, Kaynak ve Hak, Yayın, Geçmiş. */
const TABS = [
  { key: 'bilgi', label: 'Bilgi' },
  { key: 'sozler', label: 'Sözler' },
  { key: 'kayitlar', label: 'Kayıtlar' },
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

  const { data: work, isLoading, error } = useQuery({ queryKey: ['music', 'work', id], queryFn: () => musicService.work(id) });

  const archive = useMutation({
    mutationFn: (archived: boolean) => musicService.archiveWork(id, archived),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Kaydedildi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteWork(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Şarkı silindi', { variant: 'success' }); navigate('/music/works'); },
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
          dict?.ethnos.find((e) => e.code === work.ethnosCode)?.name_tr,
          dict?.dialects.find((d) => d.code === work.dialectCode)?.name_tr,
        ].filter(Boolean).join(' · ') : undefined}
        loading={isLoading}
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Şarkılar', href: '/music/works' }, { label: work?.titleCyrl ?? '' }]}
        actions={work ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <WorkStatusChip status={work.status} />
            {canEdit && work.status === 'draft' ? (
              <Button color="error" disabled={remove.isPending}
                onClick={() => { if (window.confirm('Şarkı, kayıtları ve hak kayıtlarıyla birlikte silinecek. Bu geri alınamaz.')) remove.mutate(); }}>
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
    </PageContainer>
  );
}
