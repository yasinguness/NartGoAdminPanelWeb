import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  IconButton, LinearProgress, MenuItem, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LinkIcon from '@mui/icons-material/Link';
import AudioFileIcon from '@mui/icons-material/AudioFileOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LibraryMusicOutlinedIcon from '@mui/icons-material/LibraryMusicOutlined';
import LyricsOutlinedIcon from '@mui/icons-material/LyricsOutlined';
import MusicNoteOutlinedIcon from '@mui/icons-material/MusicNoteOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { alpha } from '@mui/material/styles';
import UploadIcon from '@mui/icons-material/CloudUpload';
import { musicError, musicService, type MediaAsset, type Person, type Title } from '../../services/musicService';
import { licenseLabel } from './linkRights';
import { ConfirmDialog } from '../../components/Actions';
import { useDictionaries, useMusicCaps } from './musicUi';
import { ImagePickerDialog, useImageUpload } from './ImageSlot';
import QueueMusicIcon from '@mui/icons-material/QueueMusicOutlined';
import { parseSong } from './musicTitles';
import { useTitleCompletion } from './useTitleCompletion';
import { readAudioTags, resolvePerson, titleFromFile, withAudioType } from './audioTags';
import ListPicker from './ListPicker';
import LyricsPasteFields from './work/LyricsPasteFields';
import { saveLineTimes } from './work/lyricLink';
import { checkPaste, EMPTY_PASTE, hasPaste, pasteBaseScript, pasteTiming, pasteToLines, type PasteTexts } from './work/lyricPaste';

const isSoundCloud = (url: string) => /^https?:\/\/([a-z]+\.)?soundcloud\.com\/./i.test(url.trim());
const duration = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Kayıt sırasında tamamlanan adımlar: bir adım hata verirse yeniden denemede kaldığı yerden sürer. */
interface Saved { workId?: string; cover?: boolean; versionId?: string; recordingId?: string; lists?: string[]; person?: { name: string; id: string } }

/**
 * Şarkı Ekle: ses, başlık, seslendiren ve söz tek pencerede. Ses de söz de isteğe bağlı; hangisi varsa o kaydedilir.
 * Söz kayıttan önce açılır ve kayıt doğrudan o söze bağlı oluşur.
 */
export default function AddSongDialog({ onClose, onCreated }: {
  onClose: () => void; onCreated: (workId: string, tab: 'bilgi' | 'sozler' | 'kayitlar') => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();

  const [source, setSource] = useState<'file' | 'link'>('file');
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [link, setLink] = useState('');
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [audioPct, setAudioPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [titleLatn, setTitleLatn] = useState('');
  const [titleCyrl, setTitleCyrl] = useState('');
  const [ethnosCode, setEthnosCode] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [isTraditional, setIsTraditional] = useState(false);
  const [year, setYear] = useState('');
  const [performer, setPerformer] = useState<Person | string | null>(null);
  const [performerSearch, setPerformerSearch] = useState('');
  const [coverId, setCoverId] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [pickingCover, setPickingCover] = useState(false);
  const { pct: coverPct, open: openCover, input: coverInput, edit: editCover } = useImageUpload((id, url) => { setCoverId(id); setCoverPreview(url); });
  const [listIds, setListIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [titlePron, setTitlePron] = useState('');
  const [dialectCode, setDialectCode] = useState('');
  const [lyrics, setLyrics] = useState<PasteTexts>(EMPTY_PASTE);
  const [details, setDetails] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [saved, setSaved] = useState<Saved>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data: settings } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });
  const dialects = dict?.dialects.filter((d) => d.ethnos_code === ethnosCode) ?? [];
  const { data: people } = useQuery({
    queryKey: ['music', 'persons', performerSearch],
    queryFn: () => musicService.persons(performerSearch || undefined),
  });

  const completion = useTitleCompletion([{ titleLatn, titleCyrl }], ethnosCode, dialectCode);
  const display = completion.complete({ titleLatn, titleCyrl });
  const edited = useRef({ title: false, artist: false });
  const suggestTitle = useCallback((title: string, artist?: string) => {
    const song = parseSong(title, artist);
    if (!edited.current.title) {
      setTitleLatn(song.titleLatn);
      setTitleCyrl(song.titleCyrl);
    }
    if (!edited.current.artist) {
      setPerformer(song.artist || null);
      setPerformerSearch(song.artist);
    }
  }, []);

  // Bağlantıdan ses: dosya depoya inene kadar (pending) izlenir; inince başlık videonun adından önerilir.
  useEffect(() => {
    if (!fetchingId) return undefined;
    let stop = false;
    const tick = async () => {
      try {
        const a = await musicService.media(fetchingId);
        if (stop) return;
        if (a.status === 'failed') {
          enqueueSnackbar(a.processingError || 'Ses alınamadı', { variant: 'error', autoHideDuration: 12000 });
          setFetchingId(null);
          return;
        }
        if (a.status !== 'pending') {
          setAsset(a);
          setFetchingId(null);
          if (!isSoundCloud(link) && a.originalFilename) suggestTitle(titleFromFile(a.originalFilename));
          return;
        }
      } catch {
        // geçici ağ hatası: bir sonraki turda yeniden sorulur
      }
      if (!stop) window.setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => { stop = true; };
  }, [fetchingId, link, suggestTitle, enqueueSnackbar]);

  // SoundCloud parçasının bilgisi bağlantı yapıştırılınca gelir.
  const [infoUrl, setInfoUrl] = useState('');
  useEffect(() => {
    const url = isSoundCloud(link) ? link.trim() : '';
    const t = window.setTimeout(() => setInfoUrl(url), url ? 500 : 0);
    return () => window.clearTimeout(t);
  }, [link]);
  const info = useQuery({
    queryKey: ['music', 'link-info', infoUrl], queryFn: () => musicService.linkInfo(infoUrl),
    enabled: source === 'link' && !!infoUrl, retry: false, staleTime: 5 * 60_000,
  });
  const track = infoUrl && infoUrl === link.trim() ? info.data : undefined;
  useEffect(() => {
    if (source === 'link' && track?.title && !saved.workId) suggestTitle(track.title);
  }, [source, track?.title, track?.url, saved.workId, suggestTitle]);
  const linkOk = !isSoundCloud(link) || (!!track && !track.blocked);

  const linkReady = !!link.trim() && linkOk;

  const fetchLink = async () => {
    setFetching(true);
    try {
      const a = await musicService.fromLink({ url: track?.url ?? link.trim() });
      setAsset(null);
      setFetchingId(a.id);
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Bağlantı kabul edilmedi'), { variant: 'error' });
    } finally {
      setFetching(false);
    }
  };

  const pickAudio = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(file.name)) {
      enqueueSnackbar('Ses dosyası seçin (MP3, WAV, FLAC, M4A, AAC, OGG)', { variant: 'error' });
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      enqueueSnackbar('Ses dosyası en çok 200 MB olabilir', { variant: 'error' });
      return;
    }
    setAudioPct(0);
    try {
      const tags = await readAudioTags(file);
      suggestTitle(tags.title || titleFromFile(file.name), tags.artist);
      if (tags.year && !year) setYear(String(tags.year));
      setAsset(await musicService.upload(withAudioType(file), 'audio_original', setAudioPct));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Dosya yüklenemedi'), { variant: 'error' });
    } finally {
      setAudioPct(null);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (busy || saved.recordingId) return;
    void pickAudio(e.dataTransfer.files?.[0]);
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const done: Saved = { ...saved };
    try {
      if (!done.workId) {
        const titles: Title[] = [];
        if (display.titleLatn.trim()) titles.push({ script: 'latn', text: display.titleLatn.trim(), canonical: true });
        if (titlePron.trim()) titles.push({ script: 'pron_tr', text: titlePron.trim(), canonical: true });
        done.workId = (await musicService.createWork({
          titleCyrl: display.titleCyrl.trim() || null, ethnosCode: ethnosCode || null, dialectCode: dialectCode || null, genres, isTraditional, titles,
        })).id;
      }
      if (coverId && !done.cover) {
        await musicService.setWorkVisuals(done.workId, { coverAssetId: coverId, backgroundAssetId: null });
        done.cover = true;
      }
      if (withLyrics) {
        if (!done.versionId) {
          done.versionId = (await musicService.createLyricVersion(done.workId, {
            label: 'Ana sürüm', baseScript: pasteBaseScript(lyrics, settings?.primaryScript),
          })).id;
        }
        await musicService.saveLyricLines(done.versionId, pasteToLines(lyrics));
      }
      if (asset && !done.recordingId) {
        done.recordingId = (await musicService.createRecording(done.workId, {
          kind: 'original', originalAssetId: asset.id, year: year ? Number(year) : null,
          lyricVersionId: withLyrics ? done.versionId : null,
        })).id;
      }
      const name = (typeof performer === 'string' ? performer : performer?.displayName ?? '').trim();
      if (name) {
        let personId = typeof performer === 'object' && performer ? performer.id : done.person?.name === name ? done.person.id : null;
        if (!personId) {
          personId = (await resolvePerson(name, new Map()))!;
          done.person = { name, id: personId };
        }
        // Ses yoksa seslendiren şarkının kişilerine yazılır.
        const credits = [{ personId, role: 'icraci' as const }];
        if (done.recordingId) await musicService.updateRecordingCredits(done.recordingId, credits);
        else await musicService.setWorkCredits(done.workId, credits);
      }
      for (const id of listIds.filter((x) => !done.lists?.includes(x))) {
        await musicService.addCollectionItems(id, [done.workId]);
        done.lists = [...(done.lists ?? []), id];
      }
      // LRC ile gelen zamanlar: yazılamazsa şarkı yine tamamdır, zamanlama sonradan yapılabilir.
      const times = withLyrics ? pasteTiming(lyrics) : null;
      if (times && done.recordingId && done.versionId) {
        try {
          await saveLineTimes(done.recordingId, done.versionId, times);
        } catch (e) {
          enqueueSnackbar(`Söz kaydedildi ama zamanlar yazılamadı: ${e instanceof Error && !('response' in e) ? e.message : musicError(e)}`, { variant: 'warning', autoHideDuration: 10000 });
        }
      }
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar(
        asset
          ? `${withLyrics ? 'Şarkı sözüyle birlikte eklendi' : 'Şarkı eklendi'}. Ses dönüştürülüyor; hazır olunca Yayın sekmesinden yayına alabilirsiniz.`
          : withLyrics ? 'Şarkı ve sözü eklendi' : 'Şarkı taslak olarak eklendi',
        { variant: 'success' },
      );
      onCreated(done.workId, withLyrics ? (asset ? 'kayitlar' : 'sozler') : asset ? 'sozler' : 'bilgi');
    } catch (e) {
      setSaved(done);
      setSaveError(musicError(e));
      if (done.workId) qc.invalidateQueries({ queryKey: ['music'] });
    } finally {
      setSaving(false);
    }
  };

  const { canLyrics, canCatalog } = useMusicCaps();
  const busy = saving || audioPct !== null || coverPct !== null || fetching || fetchingId !== null;
  const hasTitle = !!(titleLatn.trim() || titleCyrl.trim());
  const withLyrics = hasPaste(lyrics);
  const lyricError = checkPaste(lyrics).error;
  // Şarkı açıldıktan sonra kalan adım yeniden denenirken yalnız söz ve seslendiren değiştirilebilir.
  const opened = !!saved.workId;
  const dirty = !!asset || hasTitle || withLyrics || !!coverId || listIds.length > 0;
  const close = () => {
    if (busy) return;
    if (dirty) setLeaving(true);
    else onClose();
  };

  const extraSummary = [
    coverId ? 'Kapak' : '',
    genres.length ? `${genres.length} kategori` : '',
    year ? year : '',
    dialectCode ? (dialects.find((d) => d.code === dialectCode)?.name_tr ?? '') : '',
    titlePron.trim() ? 'Okunuş' : '',
  ].filter(Boolean);
  const saveSummary = [
    asset ? 'Ses' : '',
    withLyrics ? 'söz' : '',
    coverId ? 'kapak' : '',
  ].filter(Boolean);

  return (
    <Dialog open onClose={close} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pr: 1.5, pb: 1.5 }}>
        <Box sx={(t) => ({
          width: 38, height: 38, borderRadius: 1.5,
          bgcolor: alpha(t.palette.primary.main, 0.1), color: 'primary.main',
          display: 'grid', placeItems: 'center', flexShrink: 0,
        })}>
          <LibraryMusicOutlinedIcon fontSize="small" />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" component="span" fontWeight={700}>Şarkı Ekle</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            Başlık yeter; elinizde ses, söz ya da kapak varsa ekleyin. Taslak olarak açılır.
          </Typography>
        </Box>
        <IconButton aria-label="Kapat" disabled={busy} onClick={close}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ py: 0.5 }}>
          {/* 1. Ses Kaynağı */}
          <Section
            icon={<AudioFileIcon fontSize="small" />}
            title="Ses Kaynağı"
            badge="İsteğe bağlı"
            hint="Dosya yükleyebilir ya da YouTube / SoundCloud bağlantısından ses alabilirsiniz."
            action={(
              <ToggleButtonGroup
                exclusive
                size="small"
                color="primary"
                value={source}
                disabled={busy || !!saved.recordingId}
                onChange={(_, v) => { if (v) { setSource(v); setAsset(null); } }}
              >
                <ToggleButton value="file"><UploadIcon fontSize="small" sx={{ mr: 0.75 }} />Dosyadan</ToggleButton>
                <ToggleButton value="link"><LinkIcon fontSize="small" sx={{ mr: 0.75 }} />Linkten</ToggleButton>
              </ToggleButtonGroup>
            )}
          >
            {source === 'file' ? (
              <Box
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                sx={(t) => ({
                  p: 2.5,
                  borderRadius: 2,
                  border: '1.5px dashed',
                  borderColor: dragOver ? 'primary.main' : asset ? 'success.main' : 'divider',
                  bgcolor: dragOver
                    ? alpha(t.palette.primary.main, 0.08)
                    : asset ? alpha(t.palette.success.main, 0.05) : 'action.hover',
                  transition: 'border-color .15s, background-color .15s',
                })}
              >
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                    <Box sx={(t) => ({
                      width: 44, height: 44, borderRadius: 2, flexShrink: 0,
                      bgcolor: asset ? alpha(t.palette.success.main, 0.14) : 'background.paper',
                      color: asset ? 'success.main' : 'text.secondary',
                      border: 1, borderColor: asset ? 'success.light' : 'divider',
                      display: 'grid', placeItems: 'center',
                    })}>
                      {asset ? <CheckCircleIcon fontSize="small" /> : <UploadIcon fontSize="small" />}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {asset ? asset.originalFilename : 'Ses dosyasını buraya sürükleyin veya seçin'}
                      </Typography>
                      <Typography variant="caption" color={asset ? 'success.main' : 'text.secondary'}>
                        {asset ? 'Dosya yüklendi ve kayda hazır.' : 'MP3, WAV, FLAC, M4A, AAC, OGG · En çok 200 MB'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
                    {asset && !saved.recordingId ? (
                      <IconButton size="small" color="error" aria-label="Yüklenen sesi kaldır" disabled={busy} onClick={() => setAsset(null)}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    ) : null}
                    <Button component="label" size="small" variant={asset ? 'outlined' : 'contained'} startIcon={<UploadIcon />} disabled={busy || !!saved.recordingId}>
                      {asset ? 'Değiştir' : 'Dosya Seç'}
                      <input hidden type="file" accept="audio/*" onChange={(e) => void pickAudio(e.target.files?.[0])} />
                    </Button>
                  </Stack>
                </Stack>
                {audioPct !== null ? <LinearProgress variant="determinate" value={audioPct} sx={{ mt: 1.5, borderRadius: 1 }} /> : null}
              </Box>
            ) : (
              <Stack spacing={1.5} sx={(t) => ({
                p: 2, borderRadius: 2, border: '1px solid',
                borderColor: asset ? 'success.main' : 'divider',
                bgcolor: asset ? alpha(t.palette.success.main, 0.04) : 'action.hover',
              })}>
                <TextField size="small" label="YouTube ya da SoundCloud bağlantısı" placeholder="https://soundcloud.com/sanatci/sarki" value={link}
                  onChange={(e) => { setLink(e.target.value); setAsset(null); if (!saved.workId) suggestTitle(''); }} disabled={busy || !!saved.recordingId}
                  helperText="SoundCloud bağlantısında orijinal dosya veya tam ses akışı aranır." />
                {infoUrl && info.isFetching ? <LinearProgress sx={{ borderRadius: 1 }} /> : null}
                {infoUrl && info.isError && !info.isFetching ? <Alert severity="error">{musicError(info.error, 'Parçanın bilgisi alınamadı')}</Alert> : null}
                {track ? (
                  <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'background.paper' }}>
                    <Typography variant="body2" fontWeight={700}>{track.title}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                      {[track.uploader && `Yükleyen: ${track.uploader}`, track.durationMs && duration(track.durationMs), track.license && licenseLabel(track.license)].filter(Boolean).join(' · ')}
                    </Typography>
                    {track.blocked && <Alert severity="warning" sx={{ mt: 1 }}>{track.blocked}</Alert>}
                    <Button size="small" sx={{ mt: 1 }} disabled={busy || !!saved.recordingId} onClick={() => {
                      edited.current.title = true;
                      if (performer) edited.current.artist = true;
                      setSource('file');
                      setAsset(null);
                    }}>Başlığı kullan ve dosyadan yükle</Button>
                  </Paper>
                ) : null}
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Button size="small" variant="outlined" startIcon={<LinkIcon />} disabled={!linkReady || busy || !!saved.recordingId} onClick={() => void fetchLink()}>
                    {asset ? 'Yeniden Al' : 'Sesi Al'}
                  </Button>
                  {fetchingId ? <Typography variant="caption" color="text.secondary">Ses indiriliyor, bu bir iki dakika sürebilir…</Typography> : null}
                  {asset && !fetchingId ? (
                    <Chip size="small" color="success" variant="outlined" icon={<CheckCircleIcon />} label={`Alındı: ${asset.originalFilename}`} />
                  ) : null}
                </Stack>
                {fetchingId ? <LinearProgress sx={{ borderRadius: 1 }} /> : null}
              </Stack>
            )}
          </Section>

          {/* 2. Temel Bilgiler */}
          <Section
            icon={<MusicNoteOutlinedIcon fontSize="small" />}
            title="Temel Bilgiler"
            badge="Zorunlu: Başlık"
            hint="Latin ya da Kiril başlıktan biri yeter."
          >
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth size="small" label="Başlık (Latin harfle)" disabled={opened}
                  inputProps={{ maxLength: 240 }} value={display.titleLatn} onChange={(e) => { edited.current.title = true; setTitleLatn(e.target.value); }} />
                <TextField fullWidth size="small" label="Başlık (Kiril)" disabled={opened} inputProps={{ maxLength: 240 }} value={display.titleCyrl} onChange={(e) => { edited.current.title = true; setTitleCyrl(e.target.value); }} />
              </Stack>
              {completion.message && <Typography variant="caption" color="text.secondary" role="status">
                {completion.message} {completion.failed && <Button size="small" onClick={completion.retry}>Yeniden dene</Button>}
              </Typography>}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Autocomplete<Person, false, false, true>
                  fullWidth
                  freeSolo
                  options={people?.items ?? []}
                  value={performer}
                  getOptionLabel={(p) => (typeof p === 'string' ? p : p.displayName)}
                  inputValue={performerSearch}
                  onInputChange={(_, v, reason) => {
                    setPerformerSearch(v);
                    if (reason === 'input') { edited.current.artist = true; setPerformer(v || null); }
                  }}
                  onChange={(_, v) => { edited.current.artist = true; setPerformer(v); }}
                  renderInput={(p) => (
                    <TextField {...p} size="small" label="Seslendiren (isteğe bağlı)" helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
                  )}
                />
                <TextField fullWidth size="small" select label="Halk (isteğe bağlı)" value={ethnosCode} disabled={opened}
                  onChange={(e) => { setEthnosCode(e.target.value); setDialectCode(''); }}>
                  <MenuItem value="">Belirtilmedi</MenuItem>
                  {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
                </TextField>
              </Stack>
              <FormControlLabel
                sx={{ mt: -0.5 }}
                control={<Checkbox size="small" checked={isTraditional} disabled={opened} onChange={(e) => setIsTraditional(e.target.checked)} />}
                label={<Typography variant="body2">Geleneksel (anonim halk şarkısı)</Typography>}
              />
            </Stack>
          </Section>

          {/* 3. Sözler */}
          {canLyrics ? <Section
            icon={<LyricsOutlinedIcon fontSize="small" />}
            title="Sözler"
            badge="İsteğe bağlı"
            hint="Tek bir yazım yeterli. Çeviri ve okunuşu daha sonra da ekleyebilirsiniz."
          >
            <LyricsPasteFields value={lyrics} onChange={setLyrics} disabled={saving} minRows={6} ethnosCode={ethnosCode} dialectCode={dialectCode}
              stampNote={asset ? 'LRC zamanları ses kaydına satır satır yazılacak.' : 'Ses eklemediğiniz için yalnız söz alınır; zamanlar kaydedilmez.'} />
          </Section> : null}

          {/* 4. Oynatma Listeleri */}
          {canCatalog ? <Section
            icon={<QueueMusicIcon fontSize="small" />}
            title="Oynatma Listeleri"
            badge="İsteğe bağlı"
            hint="Şarkı işaretlediğiniz her listenin ve albümün sonuna eklenir. Uygulamada yayına girince görünür."
          >
            <ListPicker value={listIds} onChange={setListIds} disabled={saving} />
          </Section> : null}

          {/* 5. Diğer Bilgiler */}
          <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <Box
              role="button"
              tabIndex={0}
              aria-expanded={details}
              onClick={() => setDetails((v) => !v)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetails((v) => !v); } }}
              sx={{
                px: 2.5, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, cursor: 'pointer',
                bgcolor: details ? 'action.hover' : 'transparent',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <TuneOutlinedIcon fontSize="small" color="action" />
              <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>
                Diğer Bilgiler
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1, fontWeight: 400 }}>
                  kapak, kategori, yıl, lehçe, Türkçe okunuş
                </Typography>
              </Typography>
              {extraSummary.length > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'none', sm: 'flex' } }}>
                  {extraSummary.map((item) => (
                    <Chip key={item} size="small" color="primary" variant="outlined" label={item} sx={{ height: 20, fontSize: 11 }} />
                  ))}
                </Stack>
              ) : null}
              <ExpandMoreIcon fontSize="small" sx={{ color: 'text.secondary', transform: details ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
            </Box>
            <Collapse in={details}>
              <Stack spacing={2} sx={{ p: 2.5, borderTop: 1, borderColor: 'divider' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField fullWidth size="small" label="Başlığın Türkçe Okunuşu" value={titlePron} disabled={opened} onChange={(e) => setTitlePron(e.target.value)} />
                  {dialects.length ? (
                    <TextField fullWidth size="small" select label="Lehçe" value={dialectCode} disabled={opened} onChange={(e) => setDialectCode(e.target.value)}>
                      <MenuItem value="">Belirtilmedi</MenuItem>
                      {dialects.map((d) => <MenuItem key={d.code} value={d.code}>{d.name_tr}</MenuItem>)}
                    </TextField>
                  ) : null}
                  <TextField size="small" label="Kayıt Yılı" type="number" value={year} disabled={!asset || !!saved.recordingId}
                    onChange={(e) => setYear(e.target.value)} inputProps={{ min: 1800, max: 2100 }} sx={{ width: { sm: 160 }, flexShrink: 0 }} />
                </Stack>
                <Autocomplete
                  multiple
                  size="small"
                  disabled={opened}
                  options={dict?.genres.map((g) => g.code) ?? []}
                  value={genres}
                  getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
                  onChange={(_, v) => setGenres(v)}
                  renderInput={(p) => <TextField {...p} label="Kategoriler (isteğe bağlı)" placeholder="Tür seçin" />}
                />
                <Stack direction="row" spacing={2} alignItems="center">
                  <Box sx={{
                    width: 68, height: 68, borderRadius: 2, overflow: 'hidden', flexShrink: 0,
                    bgcolor: 'action.hover', border: 1, borderColor: 'divider',
                    display: 'grid', placeItems: 'center', color: 'text.disabled',
                  }}>
                    {coverPreview ? (
                      <Box component="img" src={coverPreview} alt="Kapak" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    ) : (
                      <ImageOutlinedIcon fontSize="small" />
                    )}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={600}>Kapak Görseli</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Kare görsel önerilir (en az 1000×1000).
                    </Typography>
                    {coverInput}
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button size="small" variant="outlined" disabled={busy || opened} onClick={openCover}>
                        {coverId ? 'Kapağı Değiştir' : 'Kapak Yükle'}
                      </Button>
                      <Button size="small" variant="outlined" disabled={busy || opened} onClick={() => setPickingCover(true)}>Yüklenenlerden Seç</Button>
                      {coverId ? <Button size="small" variant="outlined" disabled={busy || opened} onClick={() => editCover(coverId)}>Kadrajı Düzenle</Button> : null}
                      {coverId ? (
                        <Button size="small" color="error" disabled={busy || opened} onClick={() => { setCoverId(null); setCoverPreview(null); }}>Kaldır</Button>
                      ) : null}
                    </Stack>
                    {coverPct !== null ? <LinearProgress variant="determinate" value={coverPct} sx={{ mt: 1, borderRadius: 1 }} /> : null}
                  </Box>
                  {pickingCover ? (
                    <ImagePickerDialog onClose={() => setPickingCover(false)}
                      onPick={(img) => { setCoverId(img.id); setCoverPreview(img.url ?? null); setPickingCover(false); }} />
                  ) : null}
                </Stack>
              </Stack>
            </Collapse>
          </Paper>

          {saving ? <Alert severity="info">Şarkı açılıyor…</Alert> : null}
        </Stack>
      </DialogContent>
      {saveError ? (
        <Alert severity="error" sx={{ mx: 3, mt: 1.5 }} action={opened ? (
          <Button color="inherit" size="small" onClick={() => onCreated(saved.workId!, 'bilgi')}>Şarkı Sayfasını Aç</Button>
        ) : undefined}>
          {opened
            ? `Şarkı açıldı ama bir adım tamamlanamadı: ${saveError}. Yazdıklarınız duruyor, yeniden deneyebilirsiniz.`
            : saveError}
        </Alert>
      ) : null}
      <DialogActions sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color={!hasTitle ? 'text.secondary' : lyricError ? 'error.main' : 'text.secondary'} sx={{ flex: 1 }}>
          {!hasTitle
            ? 'Eklemek için Latin ya da Kiril başlık yazın.'
            : lyricError
              ? 'Sözlerdeki hatayı düzeltin.'
              : saveSummary.length
                ? `${saveSummary.join(' + ')} taslak olarak kaydedilir.`
                : 'Yalnız başlıkla taslak olarak açılır.'}
          {hasTitle && !lyricError && listIds.length ? ` Şarkı ${listIds.length} listeye eklenir.` : ''}
        </Typography>
        <Button onClick={close} disabled={busy}>Vazgeç</Button>
        <Button variant="contained" disabled={!hasTitle || !!lyricError || busy || completion.pending} onClick={() => void save()}>
          {opened ? 'Yeniden Dene' : 'Şarkıyı Ekle'}
        </Button>
      </DialogActions>
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={onClose}
        title="Pencere Kapatılsın mı?"
        message={opened ? 'Şarkı taslak olarak açıldı; kaydedilmeyen bilgiler silinir.' : 'Yazdıklarınız ve yüklediğiniz ses bu şarkıya eklenmeden silinir.'}
        confirmText="Kapat"
        cancelText="Devam Et"
      />
    </Dialog>
  );
}

function Section({ icon, title, badge, hint, action, children }: {
  icon: ReactNode; title: string; badge?: string; hint: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          <Box sx={{
            width: 30, height: 30, borderRadius: 1.25, bgcolor: 'action.hover',
            color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0,
          }}>
            {icon}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="subtitle2" fontWeight={700}>{title}</Typography>
              {badge ? <Chip size="small" variant="outlined" label={badge} sx={{ height: 20, fontSize: 11 }} /> : null}
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{hint}</Typography>
          </Box>
        </Stack>
        {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
      </Stack>
      {children}
    </Paper>
  );
}
