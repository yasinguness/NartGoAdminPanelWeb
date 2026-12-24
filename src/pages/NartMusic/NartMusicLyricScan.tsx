import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Alert, Box, Button, Chip, LinearProgress, Link, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrow';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError, musicService } from '../../services/musicService';
import { musicLyricScanService, type LyricScanItem, type LyricScanState } from '../../services/musicLyricScanService';
import { fmtDateTime, useMusicCaps } from './musicUi';

const SIZE = 50;
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/**
 * NartMusic › Bulunan Sözler: taramanın bulduğu sözler. Söz buradan kaydedilmez; "İncele ve Ekle" şarkının Sözler sekmesini
 * bulunan metin kutularda hazır olarak açar (söz eklemenin tek yeri orasıdır).
 */
export default function NartMusicLyricScan() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit, canManage } = useMusicCaps();
  const [found, setFound] = useState(true);
  const [page, setPage] = useState(0);
  const state = useQuery({ queryKey: ['music', 'lyric-scan', 'state'], queryFn: musicLyricScanService.state,
    refetchInterval: (q) => (q.state.data?.on || q.state.data?.current ? 15_000 : false) });
  const { data: items, isLoading, error } = useQuery({
    queryKey: ['music', 'lyric-scan', 'items', found, page, found ? state.data?.found : state.data?.notFound],
    queryFn: () => musicLyricScanService.items(found, page),
    placeholderData: (old) => old,
  });
  const fail = (e: unknown) => enqueueSnackbar(musicError(e), { variant: 'error' });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['music', 'lyric-scan'] });
    qc.invalidateQueries({ queryKey: ['music', 'lyric-find'] });
    qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
  };
  const turn = useMutation({ mutationFn: musicLyricScanService.turn, onSuccess: refresh, onError: fail });
  const reject = useMutation({ mutationFn: musicLyricScanService.reject, onError: fail,
    onSuccess: () => { refresh(); enqueueSnackbar('Söz kaldırıldı. Bu şarkı kendiliğinden yeniden aranmaz.', { variant: 'success' }); } });
  const again = useMutation({ mutationFn: musicLyricScanService.again, onError: fail,
    onSuccess: () => { refresh(); enqueueSnackbar('Şarkı yeniden sıraya alındı', { variant: 'success' }); } });
  const s = state.data;

  return (
    <PageContainer>
      <PageHeader title="Bulunan Sözler" breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Bulunan Sözler' }]}
        subtitle="Sözü olmayan şarkılar sırayla internette aranır. Bulunan söz siz kaydetmeden şarkıya girmez ve yayınlanmaz." />

      {state.error ? <Alert severity="error" sx={{ mb: 2 }}>{musicError(state.error, 'Tarama durumu alınamadı')}</Alert> : null}
      {s ? <ScanStatus state={s} canManage={canManage} busy={turn.isPending} onTurn={(on) => turn.mutate(on)} /> : null}

      <ToggleButtonGroup size="small" exclusive value={found ? 'found' : 'none'} sx={{ my: 2 }}
        onChange={(_, v) => { if (v) { setFound(v === 'found'); setPage(0); } }}>
        <ToggleButton value="found">Bulunanlar{s ? ` (${s.found})` : ''}</ToggleButton>
        <ToggleButton value="none">Bulunamayanlar{s ? ` (${s.notFound})` : ''}</ToggleButton>
      </ToggleButtonGroup>

      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Liste alınamadı')}</Alert> : null}
      {items && !items.length ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 2 }}>
          <Typography color="text.secondary">{found ? 'İnceleme bekleyen söz yok.' : 'Aranıp bulunamayan şarkı yok.'}</Typography>
        </Paper>
      ) : null}
      <Stack spacing={1.5}>
        {items?.map((x) => (
          <ItemCard key={x.workId} item={x} canEdit={canEdit} busy={reject.isPending || again.isPending}
            onReject={() => reject.mutate(x.workId)} onAgain={() => again.mutate(x.workId)} />
        ))}
      </Stack>
      {page > 0 || items?.length === SIZE ? (
        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <Button disabled={page === 0} onClick={() => setPage(page - 1)}>Önceki</Button>
          <Button disabled={items?.length !== SIZE} onClick={() => setPage(page + 1)}>Sonraki</Button>
        </Stack>
      ) : null}
    </PageContainer>
  );
}

function ScanStatus({ state: s, canManage, busy, onTurn }: { state: LyricScanState; canManage: boolean; busy: boolean; onTurn: (on: boolean) => void }) {
  const ready = s.claude || s.astra;
  const dayDone = s.on && s.today >= s.dailySongs;
  const line = s.current ? `Şu an aranıyor: ${s.current}`
    : !s.on ? 'Tarama kapalı.'
    : dayDone ? `Bugünlük sınır doldu (${s.dailySongs} şarkı). Yarın kaldığı yerden sürer.`
    : s.waiting ? 'Sıradaki şarkı birazdan aranacak.' : 'Aranacak şarkı kalmadı. Yeni eklenen sözsüz şarkılar kendiliğinden aranır.';
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
        <Box>
          <Typography fontWeight={600}>{line}</Typography>
          <Typography variant="body2" color="text.secondary">
            {`Sırada ${s.waiting} şarkı var, bugün ${s.today} şarkı arandı. Claude araması bu ay ${s.monthUsd.toFixed(2)} dolar tuttu.`}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Dans, Mahalli Qafeler ve Şeşenler kategorisindeki şarkılar sözsüz sayılır, aranmaz.
          </Typography>
        </Box>
        {canManage ? (
          <Button variant={s.on ? 'outlined' : 'contained'} disabled={busy || (!ready && !s.on)} onClick={() => onTurn(!s.on)} sx={{ flexShrink: 0 }}>
            {s.on ? 'Taramayı Durdur' : 'Taramayı Başlat'}
          </Button>
        ) : null}
      </Stack>
      {s.stopped ? <Alert severity="warning" sx={{ mt: 2 }}>{`Tarama durdu: ${s.stopped} Düzelttikten sonra yeniden başlatın.`}</Alert> : null}
      {!ready ? <Alert severity="info" sx={{ mt: 2 }}>Tarama için sunucuda Claude ya da OpenAI anahtarı tanımlı olmalı.</Alert>
        : !s.astra ? <Alert severity="info" sx={{ mt: 2 }}>OpenAI anahtarı tanımlı değil. İnternette bulunamayan şarkılar Astra ile dinlenerek aranamıyor.</Alert>
        : !s.claude ? <Alert severity="info" sx={{ mt: 2 }}>Claude anahtarı tanımlı değil. Bütün şarkıları Astra dinleyerek arar.</Alert> : null}
    </Paper>
  );
}

function ItemCard({ item: x, canEdit, busy, onReject, onAgain }: { item: LyricScanItem; canEdit: boolean; busy: boolean; onReject: () => void; onAgain: () => void }) {
  const [open, setOpen] = useState(false);
  const lines = (x.answer?.lines ?? []).map((l) => l.orig || l.latn || '').filter(Boolean);
  const heard = (x.answer?.lines ?? []).filter((l) => l.from === 'heard').length;
  const shown = open ? lines : lines.slice(0, 6);
  const isFound = x.status === 'found';
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between">
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>{x.title}</Typography>
          <Typography variant="body2" color="text.secondary">{[x.performer, x.finishedAt && fmtDateTime(x.finishedAt)].filter(Boolean).join(' · ')}</Typography>
          {isFound ? (
            <Stack direction="row" spacing={0.75} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
              {!lines.length ? <Chip size="small" color="warning" variant="outlined" label="Metin Alınamadı" />
                : heard ? <Chip size="small" color="warning" variant="outlined" label={heard === lines.length ? 'Dinlenerek Yazıldı' : `${heard} Satır Dinlenerek Yazıldı`} />
                : <Chip size="small" color="success" variant="outlined" label="İnternetten Alındı" />}
            </Stack>
          ) : null}
          {x.note ? <Typography variant="body2" sx={{ mt: 1 }}>{x.note}</Typography> : null}
          {x.sourceUrl && /^https?:\/\//i.test(x.sourceUrl) ? (
            <Typography variant="body2" sx={{ mt: 0.5 }}>Kaynak: <Link href={x.sourceUrl} target="_blank" rel="noreferrer">{host(x.sourceUrl)}</Link></Typography>
          ) : null}
          {isFound && !lines.length ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Sayfa bulundu ama metin alınamadı. Kaynağı açıp sözü kopyalayın, Sözler sekmesine yapıştırın.</Typography>
          ) : null}
          {shown.length ? <Typography component="div" sx={{ mt: 1.5, whiteSpace: 'pre-line', lineHeight: 1.7 }}>{shown.join('\n')}</Typography> : null}
          {lines.length > 6 ? <Button size="small" onClick={() => setOpen(!open)}>{open ? 'Kısalt' : `Tamamını Göster (${lines.length} satır)`}</Button> : null}
          {isFound && x.recordingId ? <Listen recordingId={x.recordingId} /> : null}
        </Box>
        {canEdit ? (
          <Stack spacing={1} sx={{ flexShrink: 0, alignItems: { xs: 'flex-start', md: 'stretch' } }}>
            {isFound ? (
              <>
                <Button variant="contained" component={RouterLink} to={`/music/works/${x.workId}?sekme=sozler`}>İncele ve Ekle</Button>
                <Button color="error" disabled={busy} onClick={onReject}>Bu Şarkının Değil</Button>
              </>
            ) : (
              <>
                <Button variant="outlined" disabled={busy} onClick={onAgain}>Yeniden Ara</Button>
                <Button component={RouterLink} to={`/music/works/${x.workId}?sekme=sozler`}>Şarkıyı Aç</Button>
              </>
            )}
          </Stack>
        ) : null}
      </Stack>
    </Paper>
  );
}

/** Ses istenince yüklenir; listede onlarca kayıt birden açılmasın. */
function Listen({ recordingId }: { recordingId: string }) {
  const [on, setOn] = useState(false);
  const { data: url, error } = useQuery({
    queryKey: ['music', 'audio-url', recordingId], queryFn: () => musicService.recordingAudioUrl(recordingId), enabled: on, staleTime: 600_000, refetchOnWindowFocus: false,
  });
  if (error) return <Typography variant="body2" color="error" sx={{ mt: 1 }}>{musicError(error, 'Ses açılamadı')}</Typography>;
  if (!on) return <Button size="small" startIcon={<PlayIcon />} sx={{ mt: 1 }} onClick={() => setOn(true)}>Şarkıyı Dinle</Button>;
  return url ? <Box component="audio" controls autoPlay src={url} sx={{ mt: 1.5, width: '100%', maxWidth: 420, display: 'block' }} /> : <LinearProgress sx={{ mt: 2, maxWidth: 420 }} />;
}
