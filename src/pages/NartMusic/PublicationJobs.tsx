import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  LinearProgress, Link, Stack, TextField, Typography,
} from '@mui/material';
import { musicError, musicService, type PublicationJob, type PublicationRequest } from '../../services/musicService';
import { useCollections } from './collections/useCollections';
import { fmtDateTime, useMusicCaps } from './musicUi';

type Target = { workId: string; title: string };
type Props = {
  albumId?: string; enableAlbum?: boolean; publish: Target[]; unpublish: Target[];
  disabled?: boolean; onStarted?: () => void;
  /** Düğmede şarkı sayısı yazıyla: albüm sayfasında albümün kendi yayınıyla karışmasın. */
  songs?: boolean;
};

const active = (job: PublicationJob) => job.status === 'pending' || job.status === 'running';
const title = (action: PublicationRequest['action']) => action === 'publish' ? 'Yayına Al' : 'Yayından Kaldır';
const counts = (job: PublicationJob) => `${job.publishAlbum && !active(job) && !job.error ? 'albüm yayında, ' : ''}${job.succeeded} başarılı, ${job.skipped} atlandı, ${job.failed} hata`;
const jobKey = (albumId?: string) => ['publication-jobs', albumId ?? 'all'];

export function PublicationActions({ publish, unpublish, disabled, albumId, enableAlbum, onStarted, songs }: Props) {
  const { canPublish: canRights, canCatalog: canEdit } = useMusicCaps();
  const [choice, setChoice] = useState<{ requestId: string; action: PublicationRequest['action']; tracks: Target[] }>();
  const [reason, setReason] = useState('');
  const [publishAlbum, setPublishAlbum] = useState(false);
  const qc = useQueryClient();
  const submit = useMutation({
    mutationFn: musicService.startPublicationJob,
    onSuccess: (job) => {
      qc.setQueryData<PublicationJob[]>(jobKey(albumId), (prev) => [job, ...(prev ?? []).filter(j => j.id !== job.id)]);
      qc.invalidateQueries({ queryKey: ['publication-jobs'] });
      qc.invalidateQueries({ queryKey: ['music'] });
      setChoice(undefined);
      onStarted?.();
    },
  });
  if (!canRights) return null;
  const open = (action: PublicationRequest['action'], tracks: Target[]) => {
    submit.reset();
    setReason('');
    setPublishAlbum(!!enableAlbum && canEdit && action === 'publish');
    setChoice({ requestId: crypto.randomUUID(), action, tracks });
  };
  const removing = choice?.action === 'unpublish';
  return <>
    {publish.length > 0 && <Button size="small" variant="contained" disabled={disabled || submit.isPending}
      onClick={() => open('publish', publish)}>{songs ? `${publish.length} Şarkıyı Yayına Al` : `Yayına Al (${publish.length})`}</Button>}
    {unpublish.length > 0 && <Button size="small" color="warning" disabled={disabled || submit.isPending}
      onClick={() => open('unpublish', unpublish)}>{songs ? `${unpublish.length} Şarkıyı Yayından Kaldır` : `Yayından Kaldır (${unpublish.length})`}</Button>}
    {choice && <Dialog open fullWidth maxWidth="sm" onClose={() => { if (!submit.isPending) setChoice(undefined); }}>
      <DialogTitle>{title(choice.action)} · {choice.tracks.length} şarkı</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Alert severity={removing ? 'warning' : 'info'}>
            {removing ? 'Seçilen şarkıların tüm yayındaki ses kayıtları katalogun tamamından kaldırılacak. Sözler ve albüm ayarları korunacak.'
              : 'Tek bir taslak ses kaydı bulunan ve yayın kontrolünden geçen şarkılar katalog genelinde yayımlanacak. Söz yayını değişmeyecek.'}
          </Alert>
          {!removing && enableAlbum && canEdit && <FormControlLabel control={<Checkbox checked={publishAlbum}
            onChange={(_, value) => setPublishAlbum(value)} />} label="Albümü de Keşfet’te göster" />}
          {removing && <TextField label="Kaldırma gerekçesi" required value={reason} multiline minRows={2}
            inputProps={{ maxLength: 1000 }} onChange={e => setReason(e.target.value)} />}
          {choice.tracks.length > 200 && <Alert severity="warning">Tek işlemde en fazla 200 şarkı seçin.</Alert>}
          {submit.isError && <Alert severity="error">{musicError(submit.error)}</Alert>}
          {choice.tracks.map(i => <Link key={i.workId} component={RouterLink} target="_blank" rel="noopener"
            to={`/music/works/${i.workId}?sekme=onizleme`}>{i.title} · Telefon önizlemesi</Link>)}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={submit.isPending} onClick={() => setChoice(undefined)}>Vazgeç</Button>
        <Button variant="contained" color={removing ? 'warning' : 'primary'} disabled={submit.isPending || disabled || choice.tracks.length > 200 || (removing && !reason.trim())}
          onClick={() => submit.mutate({ requestId: choice.requestId, action: choice.action, albumId, workIds: choice.tracks.map(i => i.workId),
            reason: removing ? reason.trim() : undefined, publishAlbum: !removing && !!enableAlbum && canEdit && publishAlbum })}>
          {title(choice.action)}
        </Button>
      </DialogActions>
    </Dialog>}
  </>;
}

export function PublicationHistory({ albumId }: { albumId?: string }) {
  const { canPublish: canRights } = useMusicCaps();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: collections } = useCollections();
  const jobs = useQuery({
    queryKey: jobKey(albumId), enabled: canRights, queryFn: () => musicService.publicationJobs(albumId),
    refetchInterval: query => query.state.data?.some(active) ? 2000 : false,
    staleTime: 0, retry: 1,
  });
  const retry = useMutation({
    mutationFn: musicService.retryPublicationJob,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['publication-jobs'] }),
  });
  const current = jobs.data ?? [];
  const progress = current.map(j => [j.id, j.status, j.succeeded, j.failed, j.skipped].join('/')).join(',');
  const last = useRef<string>();
  useEffect(() => {
    if (!progress || progress === last.current) return;
    last.current = progress;
    qc.invalidateQueries({ queryKey: ['music', 'works'] });
    qc.invalidateQueries({ queryKey: ['music', 'collection'] });
    qc.invalidateQueries({ queryKey: ['music', 'collections'] });
    qc.invalidateQueries({ queryKey: ['music', 'recordings'] });
    qc.invalidateQueries({ queryKey: ['music', 'overview'] });
  }, [progress, qc]);
  if (!canRights) return null;
  if (jobs.isError) return <Alert severity="warning" action={<Button onClick={() => jobs.refetch()}>Yenile</Button>}>Yayın işleri alınamadı.</Alert>;
  if (!current.length) return null;
  const pending = current.filter(active);
  return <>
    <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
      <Button size="small" onClick={() => setOpen(true)}>Yayın İşlerim</Button>
      {pending.length ? <Typography variant="body2">{pending.length} işlem sürüyor</Typography>
        : <Typography variant="body2" color="text.secondary">Son işlem · {counts(current[0])}</Typography>}
    </Stack>
    {pending.map(j => <LinearProgress key={j.id} variant="determinate" aria-label="Yayın ilerlemesi"
      value={100 * (j.succeeded + j.failed + j.skipped) / Math.max(1, j.total)} />)}
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>Yayın İşlerim</DialogTitle>
      <DialogContent dividers>
        {retry.isError && <Alert severity="error">{musicError(retry.error)}</Alert>}
        {current.map(job => <Stack key={job.id} spacing={0.75} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
          <Typography fontWeight={600}>{fmtDateTime(job.createdAt)} · {title(job.action)} · {[collections?.find(c => c.id === job.albumId)?.nameTr, `${job.total} şarkı`].filter(Boolean).join(' · ')}</Typography>
          <Typography variant="body2">{active(job) ? 'Sürüyor · ' : ''}{counts(job)}</Typography>
          {job.error && <Alert severity="warning">{job.error}</Alert>}
          {job.items.filter(i => i.message).map(i => <Link key={i.workId} component={RouterLink} to={`/music/works/${i.workId}?sekme=yayin`}>
            {i.title} · {i.message}</Link>)}
          {!active(job) && job.failed > 0 && <Button disabled={retry.isPending} onClick={() => retry.mutate(job.id)}>Başarısızları Yeniden Dene</Button>}
        </Stack>)}
      </DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Kapat</Button></DialogActions>
    </Dialog>
  </>;
}
