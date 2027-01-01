import { QuickPublish } from './PublishTab';
import { useRef, useState, type DragEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  LinearProgress, Menu, MenuItem, Paper, Stack, TextField, Typography, alpha,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/UploadFile';
import MoreIcon from '@mui/icons-material/MoreVert';
import PlayIcon from '@mui/icons-material/PlayArrow';
import AutoFixIcon from '@mui/icons-material/AutoFixHigh';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import ImageIcon from '@mui/icons-material/ImageOutlined';
import DownloadIcon from '@mui/icons-material/DownloadDoneOutlined';
import { ConfirmDialog } from '../../../components/Actions';
import {
  fmtDuration, MEDIA_STATUS_LABEL, musicError, musicService, type MediaAsset, type Recording,
  type RecordingInput, type Work,
} from '../../../services/musicService';
import { MediaStatusChip, recordingLabel, RecordingStatusChip, useMusicCaps } from '../musicUi';
import { CreditsEditor } from './WorkInfoTab';

/** Kayıtlar: bir şarkının sözlü kayıtları ve altyapıları (karaoke); ses orijinali yüklenir, teslim dosyası sunucuda üretilir. */
export default function RecordingsTab({ work }: { work: Work }) {
  const { canSongs: canEdit } = useMusicCaps();
  const [editing, setEditing] = useState<Recording | 'new' | null>(null);
  const { data: recordings = [], isLoading } = useQuery({
    queryKey: ['music', 'recordings', work.id],
    queryFn: () => musicService.recordings(work.id),
    refetchInterval: (q) => ((q.state.data ?? []).some((r) => r.originalStatus === 'uploaded' || r.originalStatus === 'processing') ? 4000 : false),
  });

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1}>
        <Typography variant="body2" color="text.secondary">
          Bir şarkının birden çok kaydı ve karaoke için sözsüz altyapısı olabilir.
        </Typography>
        {canEdit ? (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')} sx={{ flexShrink: 0 }}>
            Kayıt Ekle
          </Button>
        ) : null}
      </Stack>

      {isLoading ? <LinearProgress /> : null}
      {!isLoading && recordings.length === 0 ? (
        <Alert severity="info">Bu şarkının ses kaydı yok. Ses olmadan da sözünü Yayın sekmesinden yayınlayabilirsiniz.</Alert>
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
  const { canSongs: canEdit, canDeleteSongs, canLyrics, canPublish: canRights } = useMusicCaps();
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [showCredits, setShowCredits] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);

  const parent = r.instrumentalOfId ? all.find((x) => x.id === r.instrumentalOfId) : undefined;
  const canTime = r.originalStatus === 'ready';

  const { data: coverUrl } = useQuery({
    queryKey: ['music', 'media-url', r.coverAssetId],
    queryFn: () => musicService.mediaUrl(r.coverAssetId!),
    enabled: !!r.coverAssetId,
    staleTime: 10 * 60_000,
  });

  const { data: timing } = useQuery({
    queryKey: ['music', 'timing', r.id],
    queryFn: () => musicService.timing(r.id),
    enabled: !!r.lyricVersionId,
    staleTime: 30_000,
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['music', 'lyric-versions', r.workId], queryFn: () => musicService.lyricVersions(r.workId), staleTime: 30_000,
  });
  const needsLyrics = r.kind === 'original' && (r.lyricVersionId ? !!timing && !timing.lines.length : true);
  /** Şarkının sözü var ama bu kayda bağlı değil. */
  const loose = !r.lyricVersionId && versions.some((v) => v.lines > 0);

  const listen = async () => {
    try {
      setAudioUrl(await musicService.recordingAudioUrl(r.id));
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    }
  };
  const retry = useMutation({
    mutationFn: () => musicService.retryMedia(r.originalAssetId!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['music', 'recordings', r.workId] }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteRecording(r.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Kayıt silindi', { variant: 'success' });
      setConfirmDelete(false);
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  const mediaText = !r.originalAssetId ? 'Ses Yok'
    : r.originalStatus === 'ready' ? 'Ses hazır' : `Ses: ${MEDIA_STATUS_LABEL[r.originalStatus ?? 'pending']}`;
  const backing = all.filter((x) => x.instrumentalOfId === r.id);

  const timingChipLabel = !r.lyricVersionId
    ? 'Söz Bağlı Değil'
    : !timing
      ? null
      : timing.status === 'previewed'
        ? `${timing.sync === 'word' ? 'Kelime' : 'Satır'} Zamanlaması Hazır`
        : timing.sync !== 'none'
          ? `${timing.sync === 'word' ? 'Kelime' : 'Satır'} Zamanlaması Onay Bekliyor`
          : 'Zamanlama Yok';

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'center' }}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0 }}>
          {r.coverAssetId && coverUrl ? (
            <Box
              component="img"
              src={coverUrl}
              alt={recordingLabel(r)}
              sx={{ width: 56, height: 56, borderRadius: 1.5, objectFit: 'cover', flexShrink: 0, bgcolor: 'action.hover' }}
            />
          ) : (
            <Box sx={{
              width: 56, height: 56, borderRadius: 1.5, bgcolor: 'action.hover',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.disabled', flexShrink: 0,
            }}>
              <ImageIcon />
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography fontWeight={700}>{recordingLabel(r)}</Typography>
              {canRights && r.status === 'published' ? null : <RecordingStatusChip status={r.status} />}
              {r.originalStatus ? <MediaStatusChip status={r.originalStatus} /> : <Chip size="small" variant="outlined" label={mediaText} />}
              {r.downloadable ? <Chip size="small" variant="outlined" icon={<DownloadIcon />} label="Çevrimdışı" /> : null}
            </Stack>
            <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
              {r.durationMs ? <Typography variant="caption" color="text.secondary">Süre: {fmtDuration(r.durationMs)}</Typography> : null}
              {timingChipLabel ? (
                <Chip
                  size="small"
                  variant="outlined"
                  color={timing?.status === 'previewed' ? 'success' : timing?.sync && timing.sync !== 'none' ? 'warning' : 'default'}
                  label={timingChipLabel}
                  sx={{ height: 22 }}
                />
              ) : null}
            </Stack>
            {parent ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Altyapısı olduğu kayıt: {recordingLabel(parent, false)}</Typography> : null}
            {r.status === 'unpublished' && r.unpublishedReason ? (
              <Typography variant="body2" color="warning.main" sx={{ mt: 0.5 }}>Kaldırma gerekçesi: {r.unpublishedReason}</Typography>
            ) : null}
          </Box>
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center" flexShrink={0} flexWrap="wrap" useFlexGap>
          {r.originalAssetId && r.originalStatus === 'ready' ? (
            <Button size="small" variant="outlined" startIcon={<PlayIcon />} onClick={listen}>Dinle</Button>
          ) : null}
          {canEdit && r.originalStatus === 'failed' ? (
            <Button size="small" color="error" variant="outlined" onClick={() => retry.mutate()}>Yeniden Dönüştür</Button>
          ) : null}
          {/* Söz yoksa tek yol Sözler sekmesi; söz varsa stüdyo. */}
          {canLyrics && needsLyrics ? (
            <Button size="small" variant="contained" startIcon={<AddIcon />} component={RouterLink}
              to={`/music/works/${r.workId}?sekme=sozler${r.lyricVersionId ? `&surum=${r.lyricVersionId}` : ''}`}>
              {loose ? 'Sözü Bağla' : 'Söz Ekle'}
            </Button>
          ) : null}
          {canTime && canLyrics && !needsLyrics && timing?.sync === 'none' && timing.lines.length ? (
            <Button size="small" variant="contained" startIcon={<AutoFixIcon />} component={RouterLink} to={`/music/recordings/${r.id}/timing?otomatik=1`}>
              Otomatik Zamanla
            </Button>
          ) : null}
          {canTime && r.lyricVersionId && !needsLyrics ? (
            <Button size="small" variant={timing?.status === 'previewed' || timing?.sync === 'none' ? 'outlined' : 'contained'} startIcon={<TimerIcon />}
              component={RouterLink} to={`/music/recordings/${r.id}/timing`}>
              Zamanlama Stüdyosu
            </Button>
          ) : null}
          <QuickPublish recording={r} />
          {canEdit ? <Button size="small" variant="outlined" onClick={onEdit}>Düzenle</Button> : null}
          <IconButton size="small" aria-label="Diğer işlemler" onClick={(e) => setMenu(e.currentTarget)}>
            <MoreIcon fontSize="small" />
          </IconButton>
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
            <MenuItem onClick={() => { setMenu(null); setShowCredits((v) => !v); }}>
              {showCredits ? 'Emek Verenleri Gizle' : `Emek Verenler (${r.credits.length})`}
            </MenuItem>
            {canDeleteSongs ? (
              <MenuItem sx={{ color: 'error.main' }} disabled={remove.isPending} onClick={() => { setMenu(null); setConfirmDelete(true); }}>
                Kaydı Sil
              </MenuItem>
            ) : null}
          </Menu>
        </Stack>
      </Stack>

      {audioUrl ? <Box component="audio" src={audioUrl} controls autoPlay sx={{ width: '100%', mt: 2 }} /> : null}
      {showCredits ? <Box sx={{ mt: 2 }}><CreditsEditor subject="recording" subjectId={r.id} credits={r.credits} /></Box> : null}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title="Kaydı Sil"
        message={`"${recordingLabel(r)}" ses dosyası, zamanlaması ve dinlenme sayılarıyla kalıcı olarak silinecek.${
          backing.length ? ` Buna bağlı ${backing.length} altyapı da silinir.` : ''}${
          r.status === 'published' ? ' Kayıt şu an yayında; dinleyiciler de artık dinleyemez.' : ''} Şarkı ve sözleri kalır. Bu işlem geri alınamaz.`}
        confirmText="Sil"
        severity="error"
        loading={remove.isPending}
      />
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
  const [downloadable, setDownloadable] = useState(recording?.downloadable ?? false);
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(recording?.coverAssetId ?? null);
  const [coverPct, setCoverPct] = useState<number | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [lyricVersionId, setLyricVersionId] = useState(recording?.lyricVersionId ?? work.lyricVersionId ?? '');
  const { data: versions = [] } = useQuery({ queryKey: ['music', 'lyric-versions', work.id], queryFn: () => musicService.lyricVersions(work.id) });
  const { data: coverUrl } = useQuery({
    queryKey: ['music', 'media-url', coverAssetId],
    queryFn: () => musicService.mediaUrl(coverAssetId!),
    enabled: !!coverAssetId,
    staleTime: 10 * 60_000,
  });
  const originals = all.filter((r) => r.kind === 'original' && r.id !== recording?.id);

  const pickAudio = async (file?: File) => {
    if (!file) return;
    if (file.size > 200 * 1024 * 1024) {
      enqueueSnackbar('Ses dosyası en çok 200 MB olabilir', { variant: 'error' });
      return;
    }
    setProgress(0);
    try {
      setAsset(await musicService.upload(file, 'audio_original', setProgress));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Dosya yüklenemedi'), { variant: 'error' });
    } finally {
      setProgress(null);
    }
  };

  const pickCover = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      enqueueSnackbar('Kapak JPEG, PNG ya da WebP olmalı', { variant: 'error' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      enqueueSnackbar('Kapak en çok 10 MB olabilir', { variant: 'error' });
      return;
    }
    setCoverPct(0);
    try {
      const uploaded = await musicService.upload(file, 'cover', setCoverPct);
      setCoverAssetId(uploaded.id);
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Kapak yüklenemedi'), { variant: 'error' });
    } finally {
      setCoverPct(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void pickAudio(file);
  };

  const save = useMutation({
    mutationFn: () => {
      const input: RecordingInput = {
        kind,
        instrumentalOfId: kind === 'instrumental' ? instrumentalOfId || null : null,
        titleNote: titleNote || null,
        year: year ? Number(year) : null,
        originalAssetId: asset?.id ?? recording?.originalAssetId ?? null,
        coverAssetId,
        lyricVersionId: lyricVersionId || null,
        downloadable,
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
      <DialogTitle>{recording ? 'Kaydı Düzenle' : 'Yeni Kayıt Ekle'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Tür" value={kind} onChange={(e) => setKind(e.target.value as 'original' | 'instrumental')}>
            <MenuItem value="original">Şarkı kaydı (sözlü ya da sözsüz)</MenuItem>
            <MenuItem value="instrumental" disabled={!originals.length}>Altyapı (karaoke için, sözsüz)</MenuItem>
          </TextField>

          {kind === 'instrumental' ? (
            <TextField select label="Altyapısı olduğu şarkı kaydı" value={instrumentalOfId} onChange={(e) => setInstrumentalOfId(e.target.value)} required>
              {originals.map((o) => <MenuItem key={o.id} value={o.id}>{o.titleNote || 'Şarkı kaydı'}{o.year ? ` (${o.year})` : ''}</MenuItem>)}
            </TextField>
          ) : null}

          <TextField select label="Söz sürümü" value={lyricVersionId} onChange={(e) => setLyricVersionId(e.target.value)}
            helperText={recording?.lyricVersionId && lyricVersionId !== recording.lyricVersionId
              ? 'Sürüm değişirse bu kaydın zamanlaması silinir.' : 'Zamanlama bu sürümün satırlarına yapılır.'}>
            <MenuItem value="">Söz yok</MenuItem>
            {versions.map((v) => <MenuItem key={v.id} value={v.id}>{v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır</MenuItem>)}
          </TextField>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField fullWidth label="Kayıt notu" helperText="Örnek: seslendiren ya da derleme adı" value={titleNote} onChange={(e) => setTitleNote(e.target.value)} />
            <TextField label="Yıl" type="number" value={year} onChange={(e) => setYear(e.target.value)} inputProps={{ min: 1800, max: 2100 }} sx={{ width: { sm: 130 } }} />
          </Stack>

          <FormControlLabel
            control={<Checkbox checked={downloadable} onChange={(e) => setDownloadable(e.target.checked)} />}
            label="Çevrimdışı indirmeye izin ver"
          />

          {/* Ses Dosyası Sürükle-Bırak Alanı */}
          <Box
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            sx={(t) => ({
              p: 2,
              borderRadius: 1.5,
              border: '1.5px dashed',
              borderColor: dragOver ? 'primary.main' : 'divider',
              bgcolor: dragOver ? alpha(t.palette.primary.main, 0.06) : 'action.hover',
            })}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Box>
                <Typography variant="body2" fontWeight={600}>Ses Dosyası</Typography>
                <Typography variant="caption" color="text.secondary">
                  MP3, WAV, FLAC, M4A, OGG; en çok 200 MB. Dosyayı buraya sürükleyin veya seçin.
                </Typography>
              </Box>
              <Button component="label" variant="outlined" startIcon={<UploadIcon />} disabled={progress !== null} sx={{ flexShrink: 0 }}>
                {recording?.originalAssetId || asset ? 'Sesi Değiştir' : 'Dosya Seç'}
                <input hidden type="file" accept="audio/*" onChange={(e) => void pickAudio(e.target.files?.[0])} />
              </Button>
            </Stack>
            {progress !== null ? <LinearProgress variant="determinate" value={progress} sx={{ mt: 1.5 }} /> : null}
            {asset ? (
              <Typography variant="body2" color="success.main" sx={{ mt: 1 }}>
                Yüklendi: {asset.originalFilename}
              </Typography>
            ) : null}
          </Box>

          {/* Kayıt Kapağı */}
          <Box>
            <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>Kayıt Kapağı (isteğe bağlı)</Typography>
            <Stack direction="row" spacing={2} alignItems="center">
              {coverAssetId && coverUrl ? (
                <Box component="img" src={coverUrl} alt="Kayıt kapağı"
                  sx={{ width: 64, height: 64, borderRadius: 1, objectFit: 'cover', bgcolor: 'action.hover' }} />
              ) : null}
              <Stack direction="row" spacing={1}>
                <input ref={coverInputRef} type="file" hidden accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void pickCover(e.target.files?.[0])} />
                <Button size="small" variant="outlined" disabled={coverPct !== null} onClick={() => coverInputRef.current?.click()}>
                  {coverAssetId ? 'Kapağı Değiştir' : 'Kapak Yükle'}
                </Button>
                {coverAssetId ? (
                  <Button size="small" color="error" disabled={coverPct !== null} onClick={() => setCoverAssetId(null)}>Kaldır</Button>
                ) : null}
              </Stack>
            </Stack>
            {coverPct !== null ? <LinearProgress variant="determinate" value={coverPct} sx={{ mt: 1 }} /> : null}
          </Box>

          {recording?.status === 'published' && asset ? (
            <Alert severity="info">Dinleyiciler yeniden yayınlanana kadar eski sesi duyar.</Alert>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button
          variant="contained"
          disabled={save.isPending || progress !== null || coverPct !== null || (kind === 'instrumental' && !instrumentalOfId)}
          onClick={() => save.mutate()}
        >
          Kaydet
        </Button>
      </DialogActions>
    </Dialog>
  );
}
