import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Link, Stack, TextField, Typography,
} from '@mui/material';
import { musicError, musicService, type MusicCollection, type PublicationJob } from '../../../services/musicService';
import { useMusicCaps } from '../musicUi';
import {
  jobActive, mapLimit, otherPlaces, planPublish, planUnpublish, songResults, type AlbumTask, type BulkAction, type BulkPlan, type SongNote,
} from './bulkPublish';
import { toInput } from './collectionModel';

/** Şarkılar nedene göre öbekli; ada tıklayınca şarkının yayın sekmesi yeni sekmede açılır. */
function SongNotes({ title, songs }: { title: string; songs: SongNote[] }) {
  const groups = new Map<string, SongNote[]>();
  songs.forEach((s) => groups.set(s.reason, [...(groups.get(s.reason) ?? []), s]));
  if (!songs.length) return null;
  return (
    <Box>
      <Typography fontWeight={600} sx={{ mb: 0.5 }}>{title}</Typography>
      <Stack spacing={1} sx={{ maxHeight: 220, overflowY: 'auto', border: 1, borderColor: 'divider', borderRadius: 1, px: 1.5, py: 1 }}>
        {[...groups].map(([reason, list]) => (
          <Box key={reason}>
            {reason ? <Typography variant="body2" color="text.secondary">{reason} ({list.length})</Typography> : null}
            <Typography variant="body2">
              {list.map((s, i) => (
                <span key={s.workId}>{i ? ', ' : ''}<Link component={RouterLink} to={`/music/works/${s.workId}?sekme=yayin`} target="_blank" rel="noopener">{s.title}</Link></span>
              ))}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

const AlbumNotes = ({ list }: { list: { album: MusicCollection; reason: string }[] }) => (list.length ? (
  <Box>
    <Typography fontWeight={600}>{list.length} albümde değişiklik olmayacak</Typography>
    {list.slice(0, 8).map(({ album, reason }) => <Typography key={album.id} variant="body2" color="text.secondary">{album.nameTr}: {reason}</Typography>)}
    {list.length > 8 ? <Typography variant="body2" color="text.secondary">ve {list.length - 8} albüm daha</Typography> : null}
  </Box>
) : null);

/** Seçilen albümlerin toplu yayını: önce neyin değişeceği, sonra ilerleme, sonunda sonuç. Şarkıları sunucudaki yayın işi yürütür. */
export default function BulkPublishDialog({ action, albums, all, onStarted, onClose }: {
  action: BulkAction; albums: MusicCollection[]; all: MusicCollection[]; onStarted: () => void; onClose: () => void;
}) {
  const removing = action === 'unpublish';
  const { canPublish: canRights } = useMusicCaps();
  const qc = useQueryClient();
  const [withSongs, setWithSongs] = useState(false);
  const [reason, setReason] = useState('');
  /** Onaylanan plan; sayfa arkada tazelense de değişmez. */
  const [plan, setPlan] = useState<BulkPlan | null>(null);
  const [jobs, setJobs] = useState<Record<string, PublicationJob>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(0);

  const ids = albums.map((c) => c.id);
  const details = useQuery({
    queryKey: ['album-bulk', ids], queryFn: () => mapLimit(ids, 4, musicService.collection), enabled: !plan, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false,
  });
  const preview = useMemo(() => (details.data ? (removing ? planUnpublish(details.data, withSongs) : planPublish(details.data)) : null), [details.data, removing, withSongs]);
  const places = otherPlaces(all, new Set(ids));
  const others = useQuery({
    queryKey: ['album-bulk-places', places.map((c) => c.id)], queryFn: () => mapLimit(places, 4, (c) => musicService.collection(c.id)),
    enabled: withSongs && !plan, staleTime: 60_000, refetchOnWindowFocus: false,
  });
  const songIds = new Set((plan ?? preview)?.songs.map((s) => s.workId));
  const shared = (others.data ?? []).map((d) => ({ name: d.collection.nameTr, songs: d.items.filter((i) => songIds.has(i.workId)) })).filter((x) => x.songs.length);
  const sharedCount = new Set(shared.flatMap((x) => x.songs.map((i) => i.workId))).size;

  const send = useMutation({
    mutationFn: async (tasks: AlbumTask[]) => {
      setSent(0);
      for (const t of tasks) {
        try {
          if (t.hide) {
            // Pencere açıkken başkası albümü düzenlemiş olabilir; güncel kaydın yalnız yayın durumu değişir.
            const { collection } = await musicService.collection(t.album.id);
            if (collection.status === 'published') await musicService.updateCollection(collection.id, { ...toInput(collection), status: 'hidden' });
            setHidden((x) => (x.includes(collection.id) ? x : [...x, collection.id]));
          }
          for (const r of t.requests) {
            const job = await musicService.startPublicationJob(r);
            setJobs((x) => ({ ...x, [job.id]: job }));
          }
          setErrors(({ [t.album.id]: _, ...rest }) => rest);
        } catch (e) {
          setErrors((x) => ({ ...x, [t.album.id]: musicError(e) }));
        }
        setSent((n) => n + 1);
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['publication-jobs'] });
      void qc.invalidateQueries({ queryKey: ['music'] });
    },
  });
  const jobList = Object.values(jobs);
  const pending = jobList.filter(jobActive);
  const running = !!plan && (send.isPending || pending.length > 0);
  /** Sunucu işleri açılış sırasıyla yürütür; yalnız sıradaki birkaçı sorulur. `at`, yanıt aynı kalsa da sonucu yeniletir. */
  const poll = useQuery({
    queryKey: ['album-bulk-jobs', plan?.tasks[0]?.album.id], enabled: !!plan && !send.isPending && pending.length > 0, refetchInterval: 1500, staleTime: 0, gcTime: 0,
    queryFn: async () => ({ at: Date.now(), list: await mapLimit(pending.slice(0, 4), 4, (j) => musicService.publicationJob(j.id)) }),
  });
  const { data: polled } = poll;
  useEffect(() => {
    if (polled) setJobs((x) => ({ ...x, ...Object.fromEntries(polled.list.map((j) => [j.id, j])) }));
  }, [polled]);
  const finished = !!plan && !running;
  useEffect(() => { if (finished) void qc.invalidateQueries({ queryKey: ['music'] }); }, [finished, qc]);

  const start = () => {
    if (!preview) return;
    const text = reason.trim();
    const ready = { ...preview, tasks: preview.tasks.map((t) => ({ ...t, requests: t.requests.map((r) => (removing ? { ...r, reason: text } : r)) })) };
    setPlan(ready);
    onStarted();
    send.mutate(ready.tasks);
  };
  const retry = useMutation({
    mutationFn: async () => {
      const again = jobList.filter((j) => !jobActive(j) && (j.failed > 0 || j.error));
      const next = await mapLimit(again, 4, (j) => musicService.retryPublicationJob(j.id));
      setJobs((x) => ({ ...x, ...Object.fromEntries(next.map((j) => [j.id, j])) }));
      const unsent = plan?.tasks.filter((t) => errors[t.album.id]) ?? [];
      if (unsent.length) await send.mutateAsync(unsent);
    },
  });

  const noun = removing ? 'Yayından Kaldır' : 'Yayına Al';
  const songsToo = removing && withSongs;
  const opening = preview?.tasks.filter((t) => (removing ? t.hide : t.requests.some((r) => r.publishAlbum))).length ?? 0;
  const already = (preview?.tasks.length ?? 0) - opening;

  // ── sonuç ──
  const result = songResults(jobList, songIds);
  const skipped = [...(plan?.skipped ?? []), ...result.skipped];
  const total = jobList.reduce((n, j) => n + j.total, 0);
  const done = jobList.reduce((n, j) => n + j.succeeded + j.failed + j.skipped, 0);
  const jobAlbums = new Set(jobList.map((j) => j.albumId));
  const pendingAlbums = new Set(pending.map((j) => j.albumId));
  const openedAlbums = new Set(jobList.filter((j) => j.publishAlbum && !jobActive(j) && !j.error).map((j) => j.albumId));
  const albumErrors = (plan?.tasks ?? []).flatMap((t) => {
    const job = jobList.find((j) => j.albumId === t.album.id && j.error);
    const message = errors[t.album.id] ?? (openedAlbums.has(t.album.id) ? undefined : job?.error);
    return message ? [{ name: t.album.nameTr, message }] : [];
  });
  const canRetry = albumErrors.length > 0 || result.failed.length > 0;
  const busy = send.isPending || retry.isPending;

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={() => { if (!busy) onClose(); }}>
      <DialogTitle>{plan ? (running ? 'İşlem Sürüyor' : 'İşlem Bitti') : `${albums.length} Albümü ${noun}`}</DialogTitle>
      <DialogContent dividers>
        {!plan ? (
          <Stack spacing={2}>
            {details.isError ? <Alert severity="error" action={<Button onClick={() => void details.refetch()}>Yeniden Dene</Button>}>{musicError(details.error, 'Albümler alınamadı')}</Alert> : null}
            {details.isFetching ? <Box><Typography sx={{ mb: 1 }}>Albümlerin şarkıları kontrol ediliyor…</Typography><LinearProgress /></Box> : null}
            {preview && !details.isFetching ? (
              <>
                <Box>
                  <Typography fontWeight={600}>
                    {!preview.tasks.length ? 'Seçilen albümlerde yapılacak bir şey yok.'
                      : removing ? [opening ? `${opening} albüm` : '', songsToo && preview.songs.length ? `${preview.songs.length} şarkı` : ''].filter(Boolean).join(' ve ') + ' yayından kaldırılacak.'
                        : [opening ? `${opening} albüm` : '', preview.songs.length ? `${preview.songs.length} şarkı` : ''].filter(Boolean).join(' ve ') + ' yayına alınacak.'}
                  </Typography>
                  {!removing && already ? <Typography variant="body2" color="text.secondary">{already} albüm zaten açık; yalnız bekleyen şarkıları yayına alınacak.</Typography> : null}
                  {!removing && preview.songs.length ? <Typography variant="body2" color="text.secondary">Şarkıların sesi yayına girer. Sözlerin ayrı yayını değişmez.</Typography> : null}
                  {removing && !withSongs && preview.songs.length ? (
                    <Typography variant="body2" color="text.secondary">İçlerindeki {preview.songs.length} şarkı yayında kalır; aramada ve bulundukları öbür albüm ve listelerde görünür.</Typography>
                  ) : null}
                </Box>
                {removing && canRights && preview.songs.length ? (
                  <Box>
                    <FormControlLabel control={<Checkbox checked={withSongs} onChange={(_, v) => setWithSongs(v)} />} label={`İçlerindeki ${preview.songs.length} şarkıyı da yayından kaldır`} />
                    {withSongs ? (
                      <Stack spacing={1.5} sx={{ mt: 1 }}>
                        <Alert severity="warning">
                          Şarkıların sesi uygulamanın her yerinden kalkar; ayrıca yayınlanmış sözler kalır. Toplu olarak geri alınamaz; her şarkı kendi sayfasından yeniden yayına alınır.
                          {others.isFetching ? ' Başka hangi albüm ve listelerde oldukları kontrol ediliyor…' : null}
                          {others.isError ? ' Başka hangi albüm ve listelerde oldukları alınamadı.' : null}
                          {!others.isFetching && sharedCount ? (
                            <Box component="span" sx={{ display: 'block', mt: 1 }}>
                              {sharedCount} şarkı şu yayındaki albüm ve listelerden de kalkacak: {shared.slice(0, 6).map((x) => `${x.name} (${x.songs.length})`).join(', ')}
                              {shared.length > 6 ? ` ve ${shared.length - 6} yer daha` : ''}.
                            </Box>
                          ) : null}
                        </Alert>
                        <TextField label="Kaldırma Gerekçesi" required value={reason} multiline minRows={2} inputProps={{ maxLength: 1000 }} onChange={(e) => setReason(e.target.value)} />
                      </Stack>
                    ) : null}
                  </Box>
                ) : null}
                <SongNotes title={`${preview.skipped.length} şarkı atlanacak`} songs={preview.skipped} />
                <AlbumNotes list={preview.idle} />
              </>
            ) : null}
          </Stack>
        ) : (
          <Stack spacing={2}>
            {running ? (
              <Box role="status">
                <Typography sx={{ mb: 1 }}>{send.isPending ? `Albümler gönderiliyor: ${sent} / ${plan.tasks.length}` : `${jobAlbums.size - pendingAlbums.size} / ${jobAlbums.size} albümün şarkıları işlendi`}</Typography>
                <LinearProgress variant="determinate" value={send.isPending ? (100 * sent) / Math.max(1, plan.tasks.length) : (100 * done) / Math.max(1, total)} aria-label="İlerleme" />
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {send.isPending ? 'Gönderim bitene kadar sayfadan ayrılmayın.' : 'Pencereyi kapatabilirsiniz; işlem sürer, sonucu Yayın İşlerim’de görürsünüz.'}
                </Typography>
                {poll.isError ? <Alert severity="warning" sx={{ mt: 1 }}>İlerleme alınamadı; işlem sunucuda sürüyor.</Alert> : null}
              </Box>
            ) : (
              <Box role="status">
                <Typography fontWeight={600}>
                  {removing ? `${hidden.length} albüm yayından kaldırıldı.` : openedAlbums.size ? `${openedAlbums.size} albüm yayına alındı.` : 'Yeni açılan albüm yok.'}
                </Typography>
                {!removing || total ? <Typography>Şarkılar: {result.succeeded} başarılı, {skipped.length} atlandı, {result.failed.length} hatalı</Typography> : null}
              </Box>
            )}
            {albumErrors.length ? (
              <Alert severity="error">{albumErrors.map((a) => <Box key={a.name + a.message}>{a.name}: {a.message}</Box>)}</Alert>
            ) : null}
            {retry.isError ? <Alert severity="error">{musicError(retry.error)}</Alert> : null}
            <SongNotes title={`Hatalı ${result.failed.length} Şarkı`} songs={result.failed} />
            {!running ? <SongNotes title={`Atlanan ${skipped.length} Şarkı`} songs={skipped} /> : null}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {plan ? (
          <>
            {!running && canRetry ? <Button disabled={busy} onClick={() => retry.mutate()}>Hatalıları Yeniden Dene</Button> : null}
            <Button variant="contained" disabled={busy} onClick={onClose}>Kapat</Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Vazgeç</Button>
            <Button variant="contained" color={removing ? 'warning' : 'primary'} onClick={start}
              disabled={!preview?.tasks.length || details.isFetching || (songsToo && (!reason.trim() || others.isFetching))}>
              {songsToo ? 'Albümleri ve Şarkıları Kaldır' : noun}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
