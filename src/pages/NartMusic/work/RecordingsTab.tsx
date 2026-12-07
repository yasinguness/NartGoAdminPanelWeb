import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/UploadFile';
import {
  fmtDuration, musicError, musicService, type MediaAsset, type Recording, type RecordingInput, type Work,
} from '../../../services/musicService';
import { MediaStatusChip, RecordingStatusChip, RightsStatusChip, useMusicCaps } from '../musicUi';
import { CreditsEditor } from './WorkInfoTab';

/** Kayıtlar: bir şarkının original ve instrumental kayıtları; ses orijinali yüklenir, teslim dosyası sunucuda üretilir. */
export default function RecordingsTab({ work }: { work: Work }) {
  const { canEdit } = useMusicCaps();
  const [editing, setEditing] = useState<Recording | 'new' | null>(null);
  const { data: recordings = [], isLoading } = useQuery({
    queryKey: ['music', 'recordings', work.id],
    queryFn: () => musicService.recordings(work.id),
    // Dönüştürme sürerken durumu tazele.
    refetchInterval: (q) => ((q.state.data ?? []).some((r) => r.originalStatus === 'uploaded' || r.originalStatus === 'processing') ? 4000 : false),
  });

  return (
    <Stack spacing={2}>
      {canEdit ? (
        <Box><Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Kayıt Ekle</Button></Box>
      ) : null}
      {isLoading ? <LinearProgress /> : null}
      {!isLoading && recordings.length === 0 ? (
        <Alert severity="info">Bu şarkının kaydı yok. Kayıt olmadan da söz yayınlanabilir (Yayın sekmesi).</Alert>
      ) : null}
      {recordings.map((r) => (
        <RecordingCard key={r.id} r={r} all={recordings} onEdit={() => setEditing(r)} />
      ))}
      {editing ? (
        <RecordingDialog work={work} recording={editing === 'new' ? null : editing} all={recordings} onClose={() => setEditing(null)} />
      ) : null}
    </Stack>
  );
}

function RecordingCard({ r, all, onEdit }: { r: Recording; all: Recording[]; onEdit: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [showCredits, setShowCredits] = useState(false);
  const parent = r.instrumentalOfId ? all.find((x) => x.id === r.instrumentalOfId) : undefined;

  const listen = async () => {
    try { setAudioUrl(await musicService.recordingAudioUrl(r.id)); } catch (e) { enqueueSnackbar(musicError(e), { variant: 'error' }); }
  };
  const retry = useMutation({
    mutationFn: () => musicService.retryMedia(r.originalAssetId!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['music', 'recordings', r.workId] }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteRecording(r.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Kayıt silindi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between">
        <Box>
          <Typography fontWeight={600}>
            {r.kind === 'instrumental' ? 'Instrumental (karaoke)' : 'Original kayıt'}
            {r.titleNote ? `, ${r.titleNote}` : ''}{r.year ? ` (${r.year})` : ''}
          </Typography>
          {parent ? <Typography variant="body2" color="text.secondary">Bağlı olduğu kayıt: {parent.titleNote || 'original kayıt'}</Typography> : null}
          <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
            <RecordingStatusChip status={r.status} />
            {r.originalAssetId ? <MediaStatusChip status={r.originalStatus} /> : <Typography variant="body2" color="text.secondary">Ses yüklenmedi</Typography>}
            <RightsStatusChip status={r.rightsStatus} />
            {r.durationMs ? <Typography variant="body2" color="text.secondary">{fmtDuration(r.durationMs)}</Typography> : null}
          </Stack>
          {r.status === 'unpublished' && r.unpublishedReason ? (
            <Typography variant="body2" color="warning.main" sx={{ mt: 1 }}>Kaldırma gerekçesi: {r.unpublishedReason}</Typography>
          ) : null}
        </Box>
        <Stack direction="row" spacing={1} alignItems="flex-start" flexWrap="wrap" useFlexGap>
          {r.originalAssetId ? <Button size="small" onClick={listen}>Dinle</Button> : null}
          {canEdit && r.originalStatus === 'failed' ? <Button size="small" onClick={() => retry.mutate()}>Yeniden Dönüştür</Button> : null}
          {r.lyricVersionId && r.originalStatus === 'ready' ? (
            <Button size="small" component={RouterLink} to={`/music/recordings/${r.id}/timing`}>Zamanlama</Button>
          ) : null}
          {canEdit ? <Button size="small" onClick={onEdit}>Düzenle</Button> : null}
          <Button size="small" onClick={() => setShowCredits((v) => !v)}>Emek Verenler</Button>
          {canEdit && r.contentVersion === 0 ? (
            <Button size="small" color="error" disabled={remove.isPending}
              onClick={() => { if (window.confirm('Kayıt silinecek. Bu geri alınamaz.')) remove.mutate(); }}>Sil</Button>
          ) : null}
        </Stack>
      </Stack>
      {audioUrl ? <Box component="audio" src={audioUrl} controls autoPlay sx={{ width: '100%', mt: 2 }} /> : null}
      {showCredits ? <Box sx={{ mt: 2 }}><CreditsEditor subject="recording" subjectId={r.id} credits={r.credits} /></Box> : null}
    </Paper>
  );
}

function RecordingDialog({ work, recording, all, onClose }: { work: Work; recording: Recording | null; all: Recording[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [kind, setKind] = useState<'original' | 'instrumental'>(recording?.kind ?? 'original');
  const [instrumentalOfId, setInstrumentalOfId] = useState(recording?.instrumentalOfId ?? '');
  const [titleNote, setTitleNote] = useState(recording?.titleNote ?? '');
  const [year, setYear] = useState(recording?.year ? String(recording.year) : '');
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [lyricVersionId, setLyricVersionId] = useState(recording?.lyricVersionId ?? work.lyricVersionId ?? '');
  const { data: versions = [] } = useQuery({ queryKey: ['music', 'lyric-versions', work.id], queryFn: () => musicService.lyricVersions(work.id) });
  const originals = all.filter((r) => r.kind === 'original' && r.id !== recording?.id);

  const pick = async (file?: File) => {
    if (!file) return;
    setProgress(0);
    try {
      setAsset(await musicService.upload(file, 'audio_original', setProgress));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Dosya yüklenemedi'), { variant: 'error' });
    } finally {
      setProgress(null);
    }
  };

  const save = useMutation({
    mutationFn: () => {
      const input: RecordingInput = {
        kind, instrumentalOfId: kind === 'instrumental' ? instrumentalOfId || null : null, titleNote: titleNote || null,
        year: year ? Number(year) : null, originalAssetId: asset?.id ?? recording?.originalAssetId ?? null,
        coverAssetId: recording?.coverAssetId ?? null, lyricVersionId: lyricVersionId || null,
        downloadable: recording?.downloadable ?? false,
      };
      return recording ? musicService.updateRecording(recording.id, input) : musicService.createRecording(work.id, input);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar(asset ? 'Kaydedildi; ses dönüştürülüyor' : 'Kaydedildi', { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{recording ? 'Kaydı Düzenle' : 'Kayıt Ekle'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Tür" value={kind} onChange={(e) => setKind(e.target.value as 'original' | 'instrumental')}>
            <MenuItem value="original">Original (sözlü)</MenuItem>
            <MenuItem value="instrumental" disabled={!originals.length}>Instrumental (karaoke için, sözsüz)</MenuItem>
          </TextField>
          {kind === 'instrumental' ? (
            <TextField select label="Bağlı olduğu original kayıt" value={instrumentalOfId} onChange={(e) => setInstrumentalOfId(e.target.value)} required>
              {originals.map((o) => <MenuItem key={o.id} value={o.id}>{o.titleNote || 'Original kayıt'}{o.year ? ` (${o.year})` : ''}</MenuItem>)}
            </TextField>
          ) : null}
          <TextField select label="Söz sürümü" value={lyricVersionId} onChange={(e) => setLyricVersionId(e.target.value)}
            helperText={recording?.lyricVersionId && lyricVersionId !== recording.lyricVersionId
              ? 'Sürüm değişirse bu kaydın zamanlaması silinir.' : 'Zamanlama bu sürümün satırlarına yapılır.'}>
            <MenuItem value="">Söz yok</MenuItem>
            {versions.map((v) => <MenuItem key={v.id} value={v.id}>{v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır</MenuItem>)}
          </TextField>
          <TextField label="Kayıt notu" helperText="Örnek: seslendiren ya da derleme adı" value={titleNote} onChange={(e) => setTitleNote(e.target.value)} />
          <TextField label="Yıl" type="number" value={year} onChange={(e) => setYear(e.target.value)} inputProps={{ min: 1800, max: 2100 }} />
          <Box>
            <Button component="label" variant="outlined" startIcon={<UploadIcon />} disabled={progress !== null}>
              {recording?.originalAssetId || asset ? 'Sesi Değiştir' : 'Ses Dosyası Seç'}
              <input hidden type="file" accept="audio/*" onChange={(e) => pick(e.target.files?.[0])} />
            </Button>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              MP3, WAV, FLAC, M4A, OGG; en çok 200 MB. En iyi kaliteyi yükleyin; dinleme dosyası sunucuda üretilir, orijinal saklanır.
            </Typography>
            {progress !== null ? <LinearProgress variant="determinate" value={progress} sx={{ mt: 1 }} /> : null}
            {asset ? <Typography variant="body2" color="success.main" sx={{ mt: 1 }}>Yüklendi: {asset.originalFilename}</Typography> : null}
          </Box>
          {recording?.status === 'published' && asset ? (
            <Alert severity="info">Dinleyiciler yeniden yayınlanana kadar eski sesi duyar.</Alert>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={save.isPending || progress !== null || (kind === 'instrumental' && !instrumentalOfId)}
          onClick={() => save.mutate()}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}
