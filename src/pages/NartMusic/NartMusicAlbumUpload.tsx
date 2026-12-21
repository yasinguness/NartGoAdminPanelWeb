import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, LinearProgress, MenuItem, Paper, Stack, TextField,
  Tooltip, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DragIcon from '@mui/icons-material/DragIndicator';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import UploadIcon from '@mui/icons-material/CloudUpload';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { musicError, musicService, type CollectionInput, type MediaStatus, type Person, type Title } from '../../services/musicService';
import { hasCyrillic, isAudioFile, MAX_AUDIO, readAudioTags, resolvePerson, titleFromFile, withAudioType } from './audioTags';
import { ImageSlot } from './ImageSlot';
import ListPicker from './ListPicker';
import { useDictionaries, useMusicCaps } from './musicUi';
import { matchFiles, waitForAudio } from './soundCloudImport';
import PersonField from './PersonField';
import SoundCloudImport, { type ImportedTrack } from './SoundCloudImport';

/** Bir parçanın tamamlanan adımları: hata sonrası yeniden denemede kaldığı yerden sürer. */
interface Saved { assetId?: string; workId?: string; cover?: boolean; recordingId?: string; credited?: boolean; inAlbum?: boolean }
type RowStatus = 'waiting' | 'uploading' | 'saving' | 'done' | 'failed';
interface Track {
  key: string; file?: File; url?: string; blocked?: string | null; existing?: boolean; selected: boolean;
  phase?: string; title: string; artist: string; durationMs?: number;
  status: RowStatus; pct: number; error?: string; saved: Saved;
  /** SoundCloud'dan gelen parçanın kaynağı ve sunucudaki indirme durumu. */
  sourceUrl?: string; download?: MediaStatus; downloadError?: string;
}
/** İndirme bitmedi: ses depoda değil. Dönüştürme (processing) kaydı engellemez; bitince kayda geriye dönük yazılır. */
const downloading = (t: Track) => !t.file && (t.download === 'pending');

const fileKey = (f: File) => `${f.name}-${f.size}-${f.lastModified}`;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const clock = (ms?: number) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : '');
const same = (a: string, b: string) => a.trim().toLocaleLowerCase('tr') === b.trim().toLocaleLowerCase('tr');
/** En çok geçen değer; albüm adı ve sanatçısı dosyaların çoğunluğundan önerilir. */
const mostCommon = (list: (string | undefined)[]) => {
  const n = new Map<string, number>();
  list.forEach((v) => { if (v) n.set(v, (n.get(v) ?? 0) + 1); });
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/**
 * NartMusic › Albüm Yükle: bir albümün ses dosyaları birlikte seçilir; ad, sanatçı, sıra ve kapak dosyaların içinden okunur.
 * Albüm ve şarkılar taslak açılır, kapak her şarkıya da yazılır, istenirse şarkılar başka listelere de eklenir.
 */
export default function NartMusicAlbumUpload() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const { data: collections } = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });

  const [tracks, setTracks] = useState<Track[]>([]);
  const [link, setLink] = useState('');
  const selected = tracks.filter((t) => t.selected);
  const [name, setName] = useState('');
  const [nameNative, setNameNative] = useState('');
  const [artist, setArtist] = useState<Person | string | null>(null);
  const [year, setYear] = useState('');
  const [description, setDescription] = useState('');
  const [ethnosCode, setEthnosCode] = useState('circassian');
  const [genres, setGenres] = useState<string[]>([]);
  const [isTraditional, setIsTraditional] = useState(false);
  const [cover, setCover] = useState<{ id: string; url: string | null } | null>(null);
  const [listIds, setListIds] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [albumId, setAlbumId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const urlRef = useRef<string | null>(null);

  const guard = useUnsavedChangesGuard(!finished && (saving || tracks.length > 0));

  const stopPlaying = () => {
    audioRef.current?.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setPlaying(null);
  };
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const togglePlay = async (t: Track) => {
    const again = playing === t.key;
    stopPlaying();
    const el = audioRef.current;
    if (again || !el || !t.file) return;
    urlRef.current = URL.createObjectURL(t.file);
    el.src = urlRef.current;
    setPlaying(t.key);
    void el.play().catch(() => stopPlaying());
  };

  const uploadCover = async (file: File) => {
    if (!TYPES.includes(file.type) || file.size > 10 * 1024 * 1024) {
      enqueueSnackbar('Kapak JPEG, PNG ya da WebP ve en çok 10 MB olmalı', { variant: 'warning' });
      return;
    }
    try {
      const asset = await musicService.upload(file, 'cover');
      setCover({ id: asset.id, url: URL.createObjectURL(file) });
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Kapak yüklenemedi'), { variant: 'error' });
    }
  };

  const analyze = async () => {
    setReading(true);
    try {
      const result = await musicService.soundCloudCollection(link.trim());
      if (!result.tracks.length) {
        enqueueSnackbar('Listede parça bulunamadı.', { variant: 'warning' });
        return;
      }
      setName(result.title.slice(0, 120));
      setArtist(result.uploader || null);
      setTracks(result.tracks.map((t) => ({
        key: t.url, url: t.url, title: t.title || '', durationMs: t.durationMs ?? undefined,
        artist: t.uploader && t.uploader !== result.uploader ? t.uploader : '',
        blocked: t.blocked, existing: !!t.existingAssetId, selected: !t.blocked && !t.existingAssetId,
        status: 'waiting', pct: 0, saved: {},
      })));
      if (result.truncated) enqueueSnackbar('İlk 100 parça gösteriliyor.', { variant: 'warning' });
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Liste okunamadı'), { variant: 'error' });
    } finally {
      setReading(false);
    }
  };

  const addFiles = async (files: File[], target?: string) => {
    const seen = new Set(tracks.map((t) => t.file ? fileKey(t.file) : t.key));
    const audio: { key: string; file: File }[] = [];
    let tooBig = 0;
    for (const f of files.filter(isAudioFile)) {
      const key = fileKey(f);
      if (f.size > MAX_AUDIO) tooBig++;
      else if (!seen.has(key)) { seen.add(key); audio.push({ key, file: withAudioType(f) }); }
    }
    const image = files.find((f) => f.type.startsWith('image/'));
    if (tooBig) enqueueSnackbar(`${tooBig} dosya 200 MB sınırını aştığı için alınmadı`, { variant: 'warning' });
    if (!audio.length && !image) {
      if (!tooBig) enqueueSnackbar('Yeni ses dosyası bulunamadı (MP3, WAV, FLAC, M4A, AAC, OGG)', { variant: 'warning' });
      return;
    }
    setReading(true);
    try {
      const read: { key: string; file: File; tags: Awaited<ReturnType<typeof readAudioTags>> }[] = [];
      for (const a of audio) read.push({ ...a, tags: await readAudioTags(a.file) });
      read.sort((a, b) => (a.tags.disk ?? 1) - (b.tags.disk ?? 1) || (a.tags.track ?? 9999) - (b.tags.track ?? 9999)
        || a.file.name.localeCompare(b.file.name, 'tr', { numeric: true }));

      const albumArtist = mostCommon(read.map((r) => r.tags.albumArtist)) ?? mostCommon(read.map((r) => r.tags.artist));
      const current = (typeof artist === 'string' ? artist : artist?.displayName ?? '').trim();
      if (!current && albumArtist) setArtist(albumArtist);
      const main = current || albumArtist || '';
      if (!name.trim()) setName(mostCommon(read.map((r) => r.tags.album)) ?? '');
      if (!year) setYear(String(mostCommon(read.map((r) => r.tags.year?.toString())) ?? ''));

      const matches = target && read.length ? new Map([[target, read[0]]]) : matchFiles(tracks.filter((t) => !t.saved.assetId), read);
      const used = new Set(matches.values());
      const hasLinks = tracks.some((t) => t.url);
      setTracks((old) => [...old.map((t) => {
        const match = matches.get(t.key);
        if (!match) return t;
        return { ...t, file: match.file, selected: !t.existing, title: t.title || match.tags.title || titleFromFile(match.file.name),
          artist: t.artist || match.tags.artist || '', durationMs: match.tags.durationMs ?? t.durationMs };
      }), ...read.filter((r) => !used.has(r)).map(({ key, file, tags }): Track => ({
        key, file, selected: !hasLinks, title: tags.title ?? titleFromFile(file.name), artist: tags.artist && !same(tags.artist, main) ? tags.artist : '',
        durationMs: tags.durationMs, status: 'waiting', pct: 0, saved: {},
      }))]);
      if (hasLinks && read.length) enqueueSnackbar(`${matches.size} dosya eşleşti. Eşleşmeyen dosyalar seçilmeden sona eklendi.`);
      const picture = image ?? read.find((r) => r.tags.cover)?.tags.cover;
      if (picture && (image || !cover)) await uploadCover(picture);
    } finally {
      setReading(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (locked || opened) return;
    void addFiles([...e.dataTransfer.files]);
  };

  const patch = (key: string, p: Partial<Track>) => setTracks((list) => list.map((t) => (t.key === key ? { ...t, ...p } : t)));

  // SoundCloud'dan gelen parçaların indirme durumunu izle. Hazır ya da hatalı olunca bırakılır.
  const watching = tracks.filter((t) => !t.file && t.saved.assetId && (t.download === 'pending' || t.download === 'uploaded' || t.download === 'processing'))
    .map((t) => `${t.key}:${t.saved.assetId}`).join(',');
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(async () => {
      for (const pair of watching.split(',')) {
        const [key, id] = pair.split(':');
        try {
          const a = await musicService.media(id);
          patch(key, { download: a.status, downloadError: a.status === 'failed' ? a.processingError ?? 'İndirilemedi.' : undefined,
            ...(a.durationMs ? { durationMs: a.durationMs } : {}) });
        } catch { /* bir sonraki turda yeniden denenir */ }
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [watching]); // eslint-disable-line react-hooks/exhaustive-deps

  const addImported = (rows: ImportedTrack[], meta: { title: string; uploader: string | null }) => {
    setTracks((list) => [...list, ...rows.map((r): Track => ({
      key: r.assetId, title: r.title, artist: '', durationMs: r.durationMs ?? undefined,
      status: 'waiting', pct: 0, saved: { assetId: r.assetId }, sourceUrl: r.url, download: 'pending',
    }))]);
    // Albüm adı ve sanatçısı boşsa listenin adı ve yükleyeni önerilir; elle düzeltilebilir.
    if (!name.trim() && meta.title) setName(meta.title);
    if (!artist && meta.uploader) setArtist(meta.uploader);
    enqueueSnackbar(`${rows.length} parça inmeye başladı`, { variant: 'success' });
  };

  const retryDownload = async (t: Track) => {
    if (!t.saved.assetId) return;
    try {
      await musicService.retryMedia(t.saved.assetId);
      patch(t.key, { download: 'pending', downloadError: undefined });
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Yeniden denenemedi'), { variant: 'error' });
    }
  };
  const moveTo = (from: number, to: number) => setTracks((list) => {
    if (from < 0 || to < 0 || to >= list.length || from === to) return list;
    const out = [...list];
    out.splice(to, 0, ...out.splice(from, 1));
    return out;
  });

  const saveTrack = async (t: Track, album: string, artistId: string | null, people: Map<string, string>): Promise<Saved> => {
    const s: Saved = { ...t.saved };
    try {
      if (!s.workId) {
        patch(t.key, { status: 'uploading', pct: 0, error: undefined, phase: undefined });
        let asset = s.assetId ? await musicService.media(s.assetId)
          : t.file ? await musicService.upload(t.file, 'audio_original', (pct) => patch(t.key, { pct }))
          : await musicService.fromLink({ url: t.url! });
        if (s.assetId && asset.status === 'failed') asset = await musicService.retryMedia(asset.id);
        s.assetId = asset.id;
        if (t.url) {
          const ready = await waitForAudio(asset, (phase) => patch(t.key, { phase }));
          patch(t.key, { durationMs: ready.durationMs ?? t.durationMs });
        }
      }
      patch(t.key, { status: 'saving', error: undefined });
      if (!s.workId) {
        const title = t.title.trim();
        const cyrl = hasCyrillic(title);
        const titles: Title[] = cyrl ? [] : [{ script: 'latn', text: title, canonical: true }];
        s.workId = (await musicService.createWork({ titleCyrl: cyrl ? title : null, ethnosCode, genres, isTraditional, titles })).id;
      }
      // Albümde yeri hemen ayrılır: sonraki adım hata verse de şarkı sahipsiz taslak kalmaz.
      if (!s.inAlbum) { await musicService.addCollectionItems(album, [s.workId]); s.inAlbum = true; }
      if (cover && !s.cover) {
        await musicService.setWorkVisuals(s.workId, { coverAssetId: cover.id, backgroundAssetId: null });
        s.cover = true;
      }
      if (!s.recordingId) {
        s.recordingId = (await musicService.createRecording(s.workId, {
          kind: 'original', originalAssetId: s.assetId, year: year ? Number(year) : null,
        })).id;
      }
      if (!s.credited) {
        const personId = t.artist.trim() ? await resolvePerson(t.artist, people) : artistId;
        if (personId) await musicService.updateRecordingCredits(s.recordingId, [{ personId, role: 'icraci' }]);
        s.credited = true;
      }
      patch(t.key, { status: 'done', saved: s });
    } catch (e) {
      patch(t.key, { status: 'failed', saved: s, error: e instanceof Error && !('response' in e) ? e.message : musicError(e) });
    }
    return s;
  };

  const save = async () => {
    stopPlaying();
    setSaving(true);
    setError(null);
    try {
      const people = new Map<string, string>();
      const artistId = await resolvePerson(artist, people);
      const input: CollectionInput = {
        kind: 'album', parentId: null, ethnosCode: null, nameTr: name.trim(), nameNative: nameNative.trim() || null, selection: 'manual',
        status: 'draft', showOnHome: false, coverAssetId: cover?.id ?? null, artistId, releaseYear: year ? Number(year) : null,
        description: description.trim() || null,
      };
      const album = albumId
        ? (await musicService.updateCollection(albumId, input)).collection.id
        : (await musicService.createCollection(input)).collection.id;
      setAlbumId(album);

      const results: { key: string; saved: Saved }[] = [];
      for (const t of selected) {
        results.push({ key: t.key, saved: t.status === 'done' ? t.saved : await saveTrack(t, album, artistId, people) });
      }
      const ids = results.flatMap((r) => (r.saved.workId && r.saved.inAlbum ? [r.saved.workId] : []));
      const complete = results.every((r) => r.saved.credited);
      // Yeniden denemede sonradan giren parça sona düşer; sıra ekrandaki gibi yazılır.
      if (ids.length) await musicService.setCollectionItems(album, ids);
      if (complete) {
        for (const id of listIds) await musicService.addCollectionItems(id, ids);
        setFinished(true);
        window.scrollTo({ top: 0 });
      } else {
        setError('Bazı parçalar tamamlanamadı. Tamamlananlar albümde; kalanları Yeniden Dene ile sürdürebilirsiniz.');
      }
    } catch (e) {
      setError(musicError(e, 'Albüm kaydedilemedi'));
    } finally {
      setSaving(false);
      qc.invalidateQueries({ queryKey: ['music'] });
    }
  };

  const locked = saving || reading || finished;
  const opened = !!albumId;
  const doneCount = tracks.filter((t) => t.status === 'done').length;
  const untitled = selected.filter((t) => !t.title.trim()).length;
  const total = selected.reduce((n, t) => n + (t.durationMs ?? 0), 0);
  const badYear = !!year && !(Number(year) >= 1800 && Number(year) <= 2100);
  const problem = !selected.length ? 'Aktarılacak parçaları seçin.' : !name.trim() ? 'Albümün adını yazın.'
    : untitled ? `${untitled} parçanın adı boş.` : badYear ? 'Yıl 1800 ile 2100 arasında olmalı.' : null;
  const twin = useMemo(
    () => (collections ?? []).find((c) => c.kind === 'album' && c.id !== albumId && !!name.trim() && same(c.nameTr, name)),
    [collections, name, albumId],
  );

  const reset = () => {
    setLink(''); setTracks([]); setName(''); setNameNative(''); setArtist(null); setYear(''); setDescription(''); setCover(null); setListIds([]);
    setGenres([]); setIsTraditional(false); setAlbumId(null); setFinished(false); setError(null);
  };

  const header = (
    <PageHeader
      title="Albüm Yükle"
      subtitle="SoundCloud listesinden veya ses dosyalarından albüm oluşturun. Parçaları seçip bilgilerini düzenleyin."
      breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Listeler ve Albümler', href: '/music/collections' }, { label: 'Albüm Yükle' }]}
    />
  );
  if (!canEdit) return <PageContainer>{header}<Alert severity="info">Albüm yüklemek için müzik editörü yetkisi gerekir.</Alert></PageContainer>;

  if (finished) {
    return (
      <PageContainer>
        {header}
        <Paper variant="outlined" sx={{ p: 4, borderRadius: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ sm: 'center' }}>
            {cover?.url ? <Box component="img" src={cover.url} alt="" sx={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 2 }} /> : null}
            <Box sx={{ flex: 1 }}>
              <Typography variant="h6">{name} yüklendi</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                {doneCount} şarkı ve albüm taslak olarak açıldı{listIds.length ? `, şarkılar ${listIds.length} listeye eklendi` : ''}. Sesler
                dönüştürülüyor; bitince şarkıları Şarkılar sayfasından, albümü de albüm sayfasından yayına alın.
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button variant="contained" component={RouterLink} to={`/music/collections?liste=${albumId}`}>Albümü Aç</Button>
                <Button variant="outlined" component={RouterLink} to="/music/works?durum=draft">Taslak Şarkılar</Button>
                <Button onClick={reset}>Yeni Albüm Yükle</Button>
              </Stack>
            </Box>
          </Stack>
        </Paper>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}
      {guard}
      {!tracks.length && <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack spacing={1.5}>
          <Typography fontWeight={600}>SoundCloud bağlantısından</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField fullWidth size="small" label="Albüm, çalma listesi veya profil bağlantısı" disabled={locked}
              value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://soundcloud.com/hesap/sets/album" />
            <Button variant="contained" sx={{ flexShrink: 0 }} disabled={locked || !link.trim()} onClick={() => void analyze()}>
              {reading && link ? 'Analiz ediliyor…' : 'Parçaları Getir'}
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">Tek parça için Şarkı Ekle → Linkten seçeneğini kullanın. Tam ses akışı bulunmayan parçalar için kendi dosyanızı ekleyebilirsiniz.</Typography>
        </Stack>
      </Paper>}
      <audio ref={audioRef} hidden onEnded={stopPlaying} />

      <Box
        onDragOver={(e) => { if (drag) return; e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { if (!drag) onDrop(e); }}
        sx={(t) => ({
          p: tracks.length ? 2 : 5, mb: 2.5, borderRadius: 2, border: '1.5px dashed', textAlign: 'center',
          borderColor: dragOver ? 'primary.main' : 'divider', bgcolor: dragOver ? alpha(t.palette.primary.main, 0.08) : 'background.paper',
        })}
      >
        <Stack direction={tracks.length ? { xs: 'column', sm: 'row' } : 'column'} spacing={1.5} alignItems="center" justifyContent="center">
          <Box>
            <Typography fontWeight={600}>{tracks.length ? 'Başka dosya eklemek için buraya sürükleyin' : 'Albümün ses dosyalarını buraya sürükleyin'}</Typography>
            <Typography variant="body2" color="text.secondary">
              MP3, WAV, FLAC, M4A, AAC, OGG. Kapak görselini de birlikte bırakabilirsiniz.
            </Typography>
          </Box>
          <Button variant={tracks.length ? 'outlined' : 'contained'} startIcon={<UploadIcon />} disabled={locked || opened} onClick={() => fileRef.current?.click()}>
            Dosyaları Seç
          </Button>
          <input ref={fileRef} hidden multiple type="file" accept="audio/*,.flac,.aac,.m4a,.ogg,.opus,image/jpeg,image/png,image/webp"
            onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
        </Stack>
        {reading ? <LinearProgress sx={{ mt: 2, borderRadius: 1 }} /> : null}
      </Box>

      <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2 }}>
        <Typography fontWeight={600} sx={{ mb: 0.25 }}>SoundCloud bağlantısından</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Çalma listesinin ya da sanatçı profilinin bağlantısını verin; parçalar listelenir, seçtikleriniz sunucuya iner ve bu albüme eklenir.
        </Typography>
        <SoundCloudImport disabled={locked} onStarted={addImported} />
      </Paper>

      {tracks.length > 0 ? (
        <Stack spacing={2.5}>
          <PageSection title="Albüm Bilgileri">
            <Stack spacing={2}>
              <ImageSlot label="Albüm Kapağı" hint="Kare görsel, en az 1000×1000. Albümün her şarkısına da yazılır." ratio="1 / 1" width={140}
                url={cover?.url} disabled={locked || opened} onChange={(id, url) => setCover(id ? { id, url } : null)} />
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField size="small" fullWidth required label="Albüm adı" value={name} disabled={locked} inputProps={{ maxLength: 120 }}
                  onChange={(e) => setName(e.target.value)} />
                <TextField size="small" fullWidth label="Kendi dilinde adı (isteğe bağlı)" value={nameNative} disabled={locked}
                  inputProps={{ maxLength: 120 }} onChange={(e) => setNameNative(e.target.value)} />
              </Stack>
              {twin ? <Alert severity="warning">Bu adda bir albüm zaten var ({twin.itemCount} şarkı). Aynı albümü ikinci kez yüklemediğinizden emin olun.</Alert> : null}
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <PersonField label="Albüm sanatçısı (isteğe bağlı)" value={artist} onChange={setArtist} disabled={locked}
                  helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
                <TextField size="small" label="Yıl" type="number" value={year} disabled={locked} error={badYear}
                  onChange={(e) => setYear(e.target.value)} inputProps={{ min: 1800, max: 2100 }} sx={{ width: { md: 140 }, flexShrink: 0 }} />
                <TextField size="small" select label="Halk" value={ethnosCode} disabled={locked || opened} sx={{ minWidth: 180 }}
                  onChange={(e) => setEthnosCode(e.target.value)}>
                  {(dict?.ethnos ?? [{ code: ethnosCode, name_tr: '' }]).map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
                </TextField>
              </Stack>
              <Autocomplete multiple size="small" disabled={locked || opened} options={dict?.genres.map((g) => g.code) ?? []} value={genres}
                getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c} onChange={(_, v) => setGenres(v)}
                renderInput={(p) => <TextField {...p} label="Kategoriler (bütün şarkılara yazılır)" />} />
              <TextField size="small" multiline minRows={2} label="Açıklama (isteğe bağlı)" value={description} disabled={locked}
                inputProps={{ maxLength: 4000 }} placeholder="Kim çıkardı, nerede kaydedildi, kasetten mi aktarıldı"
                onChange={(e) => setDescription(e.target.value)} />
              <FormControlLabel control={<Checkbox size="small" checked={isTraditional} disabled={locked || opened} onChange={(e) => setIsTraditional(e.target.checked)} />}
                label={<Typography variant="body2">Şarkılar geleneksel (anonim halk şarkısı)</Typography>} />
            </Stack>
          </PageSection>

          <PageSection title={`Parçalar (${tracks.length}${total ? ` · ${Math.round(total / 60000)} dk` : ''})`}>
            <Stack spacing={1.5} sx={{ mb: 2 }}>
              <FormControlLabel label={`Tümünü seç (${selected.length}/${tracks.length})`} control={<Checkbox
                disabled={locked || opened} checked={selected.length > 0 && tracks.every((t) => t.selected || (!t.file && !!t.blocked))}
                indeterminate={selected.length > 0 && tracks.some((t) => !t.selected && (t.file || !t.blocked))}
                onChange={(_, checked) => setTracks((old) => old.map((t) => ({ ...t, selected: checked && (!!t.file || !t.blocked) })))} />} />
              {tracks.some((t) => t.existing) && <Button size="small" sx={{ alignSelf: 'flex-start' }} disabled={locked || opened}
                onClick={() => setTracks((rows) => rows.map((t) => t.existing ? { ...t, selected: false } : t))}>
                Daha önce alınanları atla
              </Button>}
              {tracks.some((t) => t.url) && <Alert severity="info">
                Daha önce alınan parçalar başlangıçta seçilmez. Toplu yüklemede adı tek bir parçayla eşleşen dosyalar o satıra bağlanır. Yükleyen hesabın sanatçı adını doğru yansıttığını kontrol edin.
              </Alert>}
            </Stack>
            <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
              {tracks.map((t, i) => {
                const fixed = locked || !!t.saved.workId;
                return (
                  <Box key={t.key}
                    onDragOver={(e) => { if (drag) e.preventDefault(); }}
                    onDrop={(e) => {
                      if (!drag) return;
                      e.preventDefault();
                      moveTo(tracks.findIndex((x) => x.key === drag), i);
                      setDrag(null);
                    }}
                    sx={{ borderTop: i ? 1 : 0, borderColor: 'divider', px: 1, py: 1, opacity: drag === t.key ? 0.4 : 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Checkbox size="small" checked={t.selected} disabled={locked || opened || (!!t.blocked && !t.file)}
                        inputProps={{ 'aria-label': `${i + 1}. parçayı seç` }} onChange={(_, selected) => patch(t.key, { selected })} />
                      <Box draggable={!locked} onDragStart={() => setDrag(t.key)} onDragEnd={() => setDrag(null)}
                        sx={{ display: 'flex', cursor: locked ? 'default' : 'grab', color: 'text.disabled' }}>
                        <DragIcon fontSize="small" />
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</Typography>
                      <IconButton size="small" aria-label={playing === t.key ? 'Durdur' : 'Dinle'} disabled={saving || !t.file} onClick={() => togglePlay(t)}>
                        {playing === t.key ? <PauseIcon fontSize="small" /> : <PlayIcon fontSize="small" />}
                      </IconButton>
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ flex: 1, minWidth: 180 }}>
                        <Tooltip title={t.file?.name ?? t.url ?? ''} enterDelay={600}>
                          <TextField size="small" fullWidth value={t.title} disabled={fixed} error={!t.title.trim()} placeholder="Parça adı"
                            inputProps={{ 'aria-label': `${i + 1}. parça adı` }} onChange={(e) => patch(t.key, { title: e.target.value })} />
                        </Tooltip>
                        <TextField size="small" value={t.artist} disabled={locked || !!t.saved.credited} sx={{ width: { md: 260 }, flexShrink: 0 }}
                          placeholder={(typeof artist === 'string' ? artist : artist?.displayName) || 'Seslendiren'}
                          inputProps={{ 'aria-label': `${i + 1}. parçayı seslendiren` }} onChange={(e) => patch(t.key, { artist: e.target.value })} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ width: 40, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{clock(t.durationMs)}</Typography>
                      {t.status === 'done' ? <CheckCircleIcon color="success" fontSize="small" titleAccess="Eklendi" /> : null}
                      {t.status === 'saving' ? <Chip size="small" label="Kaydediliyor" /> : null}
                      {!t.file && t.status !== 'done' && t.download === 'pending' ? <Chip size="small" label="İniyor" /> : null}
                      {!t.file && t.status !== 'done' && (t.download === 'uploaded' || t.download === 'processing') ? <Chip size="small" variant="outlined" label="İndi · dönüştürülüyor" /> : null}
                      {!t.file && t.download === 'failed' && !t.saved.recordingId ? (
                        <Button size="small" color="error" onClick={() => void retryDownload(t)} disabled={saving}>Yeniden Dene</Button>
                      ) : null}
                      <IconButton size="small" aria-label="Yukarı taşı" disabled={locked || i === 0} onClick={() => moveTo(i, i - 1)}><ArrowUpwardIcon fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label="Aşağı taşı" disabled={locked || i === tracks.length - 1} onClick={() => moveTo(i, i + 1)}><ArrowDownwardIcon fontSize="small" /></IconButton>
                      <IconButton size="small" color="error" aria-label="Parçayı çıkar" disabled={fixed || opened}
                        onClick={() => { if (playing === t.key) stopPlaying(); setTracks((l) => l.filter((x) => x.key !== t.key)); }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                    {t.url && <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                      <Chip size="small" label={t.file?.name || (t.blocked ? 'Dosya gerekli' : 'SoundCloud')} />
                      {t.existing && <Chip size="small" color="warning" label="Daha önce alındı" />}
                      {!t.file && t.blocked && <Typography variant="caption">{t.blocked}</Typography>}
                      {t.file && !opened && <Button size="small" disabled={locked} onClick={() => {
                        if (playing === t.key) stopPlaying();
                        patch(t.key, { file: undefined, selected: false, durationMs: undefined });
                      }}>Eşleşmeyi kaldır</Button>}
                      {!t.saved.assetId && <Button size="small" component="label" disabled={locked || opened}>
                        Dosya eşleştir
                        <input hidden type="file" accept="audio/*,.m4a,.aac,.flac" onChange={(e) => {
                          const file = e.target.files?.[0]; e.target.value = ''; if (file) void addFiles([file], t.key);
                        }} />
                      </Button>}
                    </Stack>}
                    {t.status === 'uploading' && <Typography variant="caption">{t.phase || (t.file ? `Yükleniyor %${t.pct}` : 'Ses alınıyor')}</Typography>}
                    {t.status === 'uploading' ? <LinearProgress variant={t.phase || !t.file ? 'indeterminate' : 'determinate'} value={t.pct} sx={{ mt: 1, borderRadius: 1 }} /> : null}
                    {t.error ? <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5, pl: 9 }}>{t.error}</Typography> : null}
                    {!t.file && t.download === 'failed' && t.downloadError ? (
                      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5, pl: 9 }}>SoundCloud: {t.downloadError}</Typography>
                    ) : null}
                  </Box>
                );
              })}
            </Paper>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Seslendiren boş kalırsa albüm sanatçısı yazılır. Kiril yazılan ad Kiril başlık olarak kaydedilir.
            </Typography>
          </PageSection>

          <PageSection title="Oynatma Listeleri">
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Albümün bütün şarkıları işaretlediğiniz listelere de eklenir. İsteğe bağlı.
            </Typography>
            <ListPicker value={listIds} onChange={setListIds} disabled={locked} withAlbums={false} />
          </PageSection>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, position: 'sticky', bottom: 12, zIndex: 2 }}>
            {error ? <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert> : null}
            {saving ? <LinearProgress variant="determinate" value={(doneCount / selected.length) * 100} sx={{ mb: 1.5, borderRadius: 1 }} /> : null}
            <Stack direction="row" spacing={2} alignItems="center">
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }} aria-live="polite">
                {saving ? `${doneCount} / ${selected.length} (%${Math.round(100 * doneCount / selected.length)}) parça tamamlandı. Bu sekmeyi kapatmayın.` : problem ?? `${selected.length} parça taslak olarak eklenecek.`}
              </Typography>
              <Button variant="contained" disabled={locked || !!problem} onClick={() => void save()}>
                {opened ? 'Yeniden Dene' : 'Seçilenleri İçe Aktar'}
              </Button>
            </Stack>
          </Paper>
        </Stack>
      ) : null}
    </PageContainer>
  );
}
