import { useRef, useState, type DragEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  LinearProgress, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import UploadIcon from '@mui/icons-material/CloudUpload';
import { musicError, musicService, type MediaAsset, type Person, type Title } from '../../services/musicService';
import { useDictionaries } from './musicUi';

/** Dosya adından başlık önerisi: uzantı, baştaki sıra numarası ve alt çizgiler atılır. */
const titleFromFile = (name: string) =>
  name.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Müzik Yükle: sözü olmayan bir şarkıyı tek pencerede açar (şarkı + ses kaydı + isteğe bağlı seslendiren ve kapak).
 * Söz sonradan eklenebilir; sözsüz kayıt yayını durdurmaz. Ses dönüştürülünce Yayın sekmesinden yayına alınır.
 */
export default function UploadSongDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (workId: string) => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();

  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [audioPct, setAudioPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [titleLatn, setTitleLatn] = useState('');
  const [titleCyrl, setTitleCyrl] = useState('');
  const [ethnosCode, setEthnosCode] = useState('circassian');
  const [genres, setGenres] = useState<string[]>([]);
  const [isTraditional, setIsTraditional] = useState(false);
  const [year, setYear] = useState('');
  const [performer, setPerformer] = useState<Person | string | null>(null);
  const [performerSearch, setPerformerSearch] = useState('');
  const [coverId, setCoverId] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverPct, setCoverPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);

  const { data: people } = useQuery({
    queryKey: ['music', 'persons', performerSearch],
    queryFn: () => musicService.persons(performerSearch || undefined),
  });

  const pickAudio = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(file.name)) {
      enqueueSnackbar('Ses dosyası seçin (MP3, WAV, FLAC, M4A, OGG)', { variant: 'error' });
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      enqueueSnackbar('Ses dosyası en çok 200 MB olabilir', { variant: 'error' });
      return;
    }
    if (!titleLatn.trim() && !titleCyrl.trim()) setTitleLatn(titleFromFile(file.name));
    setAudioPct(0);
    try {
      setAsset(await musicService.upload(file, 'audio_original', setAudioPct));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Dosya yüklenemedi'), { variant: 'error' });
    } finally {
      setAudioPct(null);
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
      setCoverId(uploaded.id);
      setCoverPreview(URL.createObjectURL(file));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Kapak yüklenemedi'), { variant: 'error' });
    } finally {
      setCoverPct(null);
      if (coverInput.current) coverInput.current.value = '';
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    void pickAudio(e.dataTransfer.files?.[0]);
  };

  const save = async () => {
    if (!asset) return;
    setSaving(true);
    let workId: string | null = null;
    try {
      const titles: Title[] = titleLatn.trim() ? [{ script: 'latn', text: titleLatn.trim(), canonical: true }] : [];
      const work = await musicService.createWork({
        titleCyrl: titleCyrl.trim() || null, ethnosCode, genres, isTraditional, titles,
      });
      workId = work.id;
      if (coverId) await musicService.setWorkVisuals(work.id, { coverAssetId: coverId, backgroundAssetId: null });
      const rec = await musicService.createRecording(work.id, {
        kind: 'original', originalAssetId: asset.id, year: year ? Number(year) : null, lyricVersionId: null,
      });
      let person: Person | null = typeof performer === 'string' ? null : performer;
      if (typeof performer === 'string' && performer.trim()) {
        person = await musicService.createPerson({ displayName: performer.trim() });
      }
      if (person) await musicService.updateRecordingCredits(rec.id, [{ personId: person.id, role: 'icraci' }]);
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Şarkı yüklendi. Ses dönüştürülüyor; hazır olunca Yayın sekmesinden yayına alabilirsiniz.', { variant: 'success' });
      onCreated(work.id);
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
      if (workId) {
        // Şarkı açıldı ama bir sonraki adım kaldı: kullanıcı şarkı sayfasında tamamlar.
        qc.invalidateQueries({ queryKey: ['music'] });
        onCreated(workId);
      }
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || audioPct !== null || coverPct !== null;
  const hasTitle = !!(titleLatn.trim() || titleCyrl.trim());

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Müzik Yükle</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Sözü olmayan şarkıyı doğrudan yükleyin. Söz gerekmez; isterseniz sonra şarkı sayfasından eklersiniz.
          </Typography>

          <Box
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            sx={(t) => ({
              p: 2, borderRadius: 1.5, border: '1.5px dashed',
              borderColor: dragOver ? 'primary.main' : asset ? 'success.main' : 'divider',
              bgcolor: dragOver ? alpha(t.palette.primary.main, 0.06) : 'action.hover',
            })}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600}>Ses Dosyası</Typography>
                <Typography variant="caption" color="text.secondary">
                  MP3, WAV, FLAC, M4A, OGG; en çok 200 MB. Dosyayı buraya sürükleyin veya seçin.
                </Typography>
                {asset ? (
                  <Typography variant="body2" color="success.main" noWrap sx={{ mt: 0.5 }}>Yüklendi: {asset.originalFilename}</Typography>
                ) : null}
              </Box>
              <Button component="label" variant="outlined" startIcon={<UploadIcon />} disabled={busy} sx={{ flexShrink: 0 }}>
                {asset ? 'Değiştir' : 'Dosya Seç'}
                <input hidden type="file" accept="audio/*" onChange={(e) => void pickAudio(e.target.files?.[0])} />
              </Button>
            </Stack>
            {audioPct !== null ? <LinearProgress variant="determinate" value={audioPct} sx={{ mt: 1.5 }} /> : null}
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField fullWidth label="Başlık (Latin harfle)" helperText="Uygulamada önce bu gösterilir"
              value={titleLatn} onChange={(e) => setTitleLatn(e.target.value)} />
            <TextField fullWidth label="Başlık (Kiril, isteğe bağlı)" value={titleCyrl} onChange={(e) => setTitleCyrl(e.target.value)} />
          </Stack>

          <Autocomplete<Person, false, false, true>
            freeSolo
            options={people?.items ?? []}
            value={performer}
            getOptionLabel={(p) => (typeof p === 'string' ? p : p.displayName)}
            inputValue={performerSearch}
            onInputChange={(_, v, reason) => {
              setPerformerSearch(v);
              if (reason === 'input') setPerformer(v || null);
            }}
            onChange={(_, v) => setPerformer(v)}
            renderInput={(p) => (
              <TextField {...p} label="Seslendiren (isteğe bağlı)" helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
            )}
          />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField fullWidth select label="Halk" value={ethnosCode} onChange={(e) => setEthnosCode(e.target.value)}>
              {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
            </TextField>
            <TextField label="Yıl" type="number" value={year} onChange={(e) => setYear(e.target.value)}
              inputProps={{ min: 1800, max: 2100 }} sx={{ width: { sm: 130 } }} />
          </Stack>

          <Autocomplete
            multiple
            options={dict?.genres.map((g) => g.code) ?? []}
            value={genres}
            getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
            onChange={(_, v) => setGenres(v)}
            renderInput={(p) => <TextField {...p} label="Türler (isteğe bağlı)" />}
          />

          <Box>
            <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>Kapak (isteğe bağlı)</Typography>
            <Stack direction="row" spacing={2} alignItems="center">
              {coverPreview ? (
                <Box component="img" src={coverPreview} alt="Kapak"
                  sx={{ width: 64, height: 64, borderRadius: 1, objectFit: 'cover', bgcolor: 'action.hover' }} />
              ) : null}
              <input ref={coverInput} type="file" hidden accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void pickCover(e.target.files?.[0])} />
              <Button size="small" variant="outlined" disabled={busy} onClick={() => coverInput.current?.click()}>
                {coverId ? 'Kapağı Değiştir' : 'Kapak Yükle'}
              </Button>
              {coverId ? (
                <Button size="small" color="error" disabled={busy} onClick={() => { setCoverId(null); setCoverPreview(null); }}>Kaldır</Button>
              ) : null}
            </Stack>
            {coverPct !== null ? <LinearProgress variant="determinate" value={coverPct} sx={{ mt: 1 }} /> : null}
          </Box>

          <FormControlLabel
            control={<Checkbox checked={isTraditional} onChange={(e) => setIsTraditional(e.target.checked)} />}
            label="Geleneksel (anonim halk şarkısı)"
          />

          {saving ? <Alert severity="info">Şarkı açılıyor…</Alert> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Vazgeç</Button>
        <Button variant="contained" disabled={!asset || !hasTitle || busy} onClick={() => void save()}>
          Yükle ve Şarkıyı Aç
        </Button>
      </DialogActions>
    </Dialog>
  );
}
