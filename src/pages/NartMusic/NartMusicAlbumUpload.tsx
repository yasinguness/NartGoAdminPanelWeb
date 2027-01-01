import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, LinearProgress, MenuItem, Pagination, Paper, Stack, TextField,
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
import { musicError, musicService, type AlbumImportTrack, type CollectionInput, type SoundCloudCollection, type Person } from '../../services/musicService';
import { formatLabel, isGenericTitle, parseSong, type TitlePair } from './musicTitles';
import { useTitleCompletion } from './useTitleCompletion';
import { imageBands } from './coverBands';
import { isAudioFile, MAX_AUDIO, readAudioTags, resolvePerson, titleFromFile, withAudioType } from './audioTags';
import { ImageSlot, useImageUpload } from './ImageSlot';
import AlbumImportStatus from './AlbumImportStatus';
import AlbumPublication from './AlbumPublication';
import ListPicker from './ListPicker';
import { useDictionaries, useMusicCaps } from './musicUi';
import { matchFiles } from './albumAudio';
import PersonField from './PersonField';
import { licenseLabel } from './linkRights';
import SoundCloudImport from './SoundCloudImport';

type RowStatus = 'waiting' | 'uploading' | 'done' | 'failed';
interface Track extends TitlePair {
  key: string; file?: File; url?: string; blocked?: string | null; existing?: boolean; selected: boolean;
  artist: string; durationMs?: number;
  /** `assetId`: dosya sunucuya ulaştı; yeniden denemede bir daha yüklenmez. */
  status: RowStatus; pct: number; error?: string; assetId?: string;
  license?: string | null;
}

const fileKey = (f: File) => `${f.name}-${f.size}-${f.lastModified}`;
/** Alınamayan parça ancak sesi zaten sunucudaysa ya da dosyası eşleştirildiyse seçilir. */
const usable = (t: Pick<Track, 'file' | 'blocked' | 'existing'>) => !!t.file || !t.blocked || !!t.existing;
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
 * Tarayıcının işi dosyaları yüklemekle biter; şarkıları açma, SoundCloud'dan indirme ve sıralama sunucuda sürer
 * (AlbumImports). Sesi zaten olan parça yeniden kullanılır, kopyası açılmaz. `?album=` ile var olan albüme devam edilir.
 */
export default function NartMusicAlbumUpload() {
  const [params] = useSearchParams();
  const listMode = params.has('list');
  const initialId = params.get(listMode ? 'list' : 'album');
  return <CollectionUpload key={`${listMode}-${initialId}`} listMode={listMode} initialId={initialId} />;
}

function CollectionUpload({ listMode, initialId }: { listMode: boolean; initialId: string | null }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canAlbumUpload: canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const { data: collections, isError: collectionsError } = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });

  const [targetId, setTargetId] = useState(initialId);
  const target = targetId ? collections?.find((c) => c.id === targetId && (listMode ? c.kind !== 'album' && c.selection === 'manual' : c.kind === 'album')) ?? null : null;

  const [tracks, setTracks] = useState<Track[]>([]);
  const [page, setPage] = useState(1);
  const [readProgress, setReadProgress] = useState('');
  const [skipped, setSkipped] = useState('');
  const pageSize = 20;
  const pages = Math.ceil(tracks.length / pageSize);
  const currentPage = Math.min(page, Math.max(pages, 1));
  const offset = (currentPage - 1) * pageSize;
  const selected = tracks.filter((t) => t.selected);
  const [name, setName] = useState('');
  const [nameNative, setNameNative] = useState('');
  const [artist, setArtist] = useState<Person | string | null>(null);
  const [year, setYear] = useState('');
  const [description, setDescription] = useState('');
  const [ethnosCode, setEthnosCode] = useState('');
  const completion = useTitleCompletion(selected, ethnosCode);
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
  /** Aynı gönderim iki kez ulaşsa da sunucu bir kez işler. */
  const requestRef = useRef<string | null>(null);
  const coverUpload = useImageUpload((id, url) => setCover({ id, url }));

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

  /** Kareye yakın kapak doğrudan yüklenir; siyah bantlılar ve öbürleri kadraj penceresinde açılır. */
  const uploadCover = async (file: File) => {
    try {
      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      if (imageBands(bitmap) || Math.abs(width / height - 1) > 0.03 || file.size > 10 * 1024 * 1024) { coverUpload.pick(file); return; }
      const asset = await musicService.upload(file, 'cover');
      setCover({ id: asset.id, url: URL.createObjectURL(file) });
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Kapak yüklenemedi'), { variant: 'error' });
    }
  };

  const addCollection = (result: SoundCloudCollection) => {
    const seen = new Set(tracks.map((t) => t.key));
    const fresh = result.tracks.filter((t) => !seen.has(t.url));
    if (!fresh.length) {
      enqueueSnackbar('Listede eklenecek yeni parça yok.', { variant: 'info' });
      return;
    }
    const parsed = fresh.map((t) => ({ track: t, song: parseSong(t.title || '') }));
    const suggested = mostCommon(parsed.map(({ song }) => song.artist)) || formatLabel(result.uploader || '');
    if (!name.trim()) setName(formatLabel(result.title).slice(0, 120));
    if (!artist) setArtist(suggested || null);
    const main = (typeof artist === 'string' ? artist : artist?.displayName) || suggested;
    setTracks((old) => [...old, ...parsed.map(({ track: t, song }): Track => ({
      key: t.url, url: t.url, ...song, durationMs: t.durationMs ?? undefined,
      artist: song.artist || (t.uploader && t.uploader !== result.uploader && t.uploader !== main ? formatLabel(t.uploader) : ''),
      license: t.license, blocked: t.blocked, existing: !!t.existingAssetId, selected: !t.blocked || !!t.existingAssetId,
      status: 'waiting', pct: 0,
    }))]);
    if (result.truncated) enqueueSnackbar('İlk 100 parça gösteriliyor.', { variant: 'warning' });
  };

  const addFiles = async (files: File[], rowKey?: string) => {
    const seen = new Set(tracks.map((t) => t.file ? fileKey(t.file) : t.key));
    const audio: { key: string; file: File }[] = [];
    let tooBig = 0, invalid = 0, duplicates = 0;
    for (const f of files) {
      if (!f.size || !isAudioFile(f) || (listMode && !/\.(mp3|wav|flac|m4a|ogg|opus|aac)$/i.test(f.name))) {
        invalid++;
        continue;
      }
      const key = fileKey(f);
      if (f.size > MAX_AUDIO) tooBig++;
      else if (!seen.has(key)) { seen.add(key); audio.push({ key, file: withAudioType(f) }); }
      else duplicates++;
    }
    const image = listMode ? undefined : files.find((f) => f.type.startsWith('image/'));
    if (listMode) setSkipped([tooBig && `${tooBig} dosya 200 MB sınırını aşıyor`, invalid && `${invalid} dosya boş veya desteklenmiyor`,
      duplicates && `${duplicates} dosya zaten seçilmiş`].filter(Boolean).join(' · '));
    if (tooBig && !listMode) enqueueSnackbar(`${tooBig} dosya 200 MB sınırını aştığı için alınmadı`, { variant: 'warning' });
    if (!audio.length && !image) {
      if (!tooBig && !listMode) enqueueSnackbar('Yeni ses dosyası bulunamadı (MP3, WAV, FLAC, M4A, AAC, OGG)', { variant: 'warning' });
      return;
    }
    setReading(true);
    try {
      const read: { key: string; file: File; tags: Awaited<ReturnType<typeof readAudioTags>> }[] = [];
      for (const a of audio) {
        setReadProgress(`Dosyalar okunuyor · ${read.length + 1}/${audio.length}`);
        read.push({ ...a, tags: await readAudioTags(a.file, listMode) });
      }
      read.sort((a, b) => (a.tags.disk ?? 1) - (b.tags.disk ?? 1) || (a.tags.track ?? 9999) - (b.tags.track ?? 9999)
        || a.file.name.localeCompare(b.file.name, 'tr', { numeric: true }));

      const albumArtist = mostCommon(read.map((r) => r.tags.albumArtist)) ?? mostCommon(read.map((r) => r.tags.artist));
      const current = (typeof artist === 'string' ? artist : artist?.displayName ?? '').trim();
      if (!current && albumArtist) setArtist(formatLabel(albumArtist));
      if (!name.trim()) setName(formatLabel(mostCommon(read.map((r) => r.tags.album)) ?? '').slice(0, 120));
      if (!year) setYear(String(mostCommon(read.map((r) => r.tags.year?.toString())) ?? ''));

      const matches = rowKey && read.length ? new Map([[rowKey, read[0]]]) : matchFiles(tracks.filter((t) => !t.assetId), read);
      const used = new Set(matches.values());
      const hasLinks = tracks.some((t) => t.url);
      setTracks((old) => [...old.map((t) => {
        const match = matches.get(t.key);
        if (!match) return t;
        const song = parseSong(match.tags.title || titleFromFile(match.file.name), match.tags.artist);
        return { ...t, ...(!t.titleCyrl && !t.titleLatn ? song : {}), file: match.file, selected: true,
          artist: t.artist || song.artist, durationMs: match.tags.durationMs ?? t.durationMs };
      }), ...read.filter((r) => !used.has(r)).map(({ key, file, tags }): Track => ({
        key, file, selected: !hasLinks, ...parseSong(tags.title || titleFromFile(file.name), tags.artist),
        durationMs: tags.durationMs, status: 'waiting', pct: 0,
      }))]);
      if (hasLinks && read.length) enqueueSnackbar(`${matches.size} dosya eşleşti. Eşleşmeyen dosyalar seçilmeden sona eklendi.`);
      const picture = image ?? read.find((r) => r.tags.cover)?.tags.cover;
      if (picture && !targetId && (image || !cover)) await uploadCover(picture);
    } finally {
      setReadProgress('');
      setReading(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (locked) return;
    void addFiles([...e.dataTransfer.files]);
  };

  const patch = (key: string, p: Partial<Track>) => setTracks((list) => list.map((t) => (t.key === key ? { ...t, ...p } : t)));

  const moveTo = (from: number, to: number) => setTracks((list) => {
    if (from < 0 || to < 0 || to >= list.length || from === to) return list;
    const out = [...list];
    out.splice(to, 0, ...out.splice(from, 1));
    return out;
  });

  /** Dosyayı sunucuya yükler; SoundCloud parçasını sunucu kendisi alır. */
  const uploadTrack = async (t: Track): Promise<string | null> => {
    if (!t.file) return null;
    if (t.assetId) return t.assetId;
    patch(t.key, { status: 'uploading', pct: 0, error: undefined });
    try {
      const asset = await musicService.upload(t.file, 'audio_original', (pct) => patch(t.key, { pct }));
      patch(t.key, { status: 'done', assetId: asset.id });
      return asset.id;
    } catch (e) {
      patch(t.key, { status: 'failed', error: e instanceof Error && !('response' in e) ? e.message : musicError(e) });
      return null;
    }
  };

  const save = async () => {
    stopPlaying();
    setSaving(true);
    setError(null);
    try {
      const assets = new Map<string, string>();
      let missing = 0;
      let firstFailed = -1;
      for (const t of selected) {
        if (!t.file) continue;
        const id = await uploadTrack(t);
        if (id) assets.set(t.key, id);
        else {
          if (firstFailed < 0) firstFailed = tracks.indexOf(t);
          missing++;
          if (!navigator.onLine) break;
        }
      }
      if (missing) {
        setPage(Math.floor(firstFailed / pageSize) + 1);
        setError(!navigator.onLine ? 'Bağlantı kesildi. İnternet geri geldiğinde yeniden deneyin. Yüklenen dosyalar korunur.' : `${missing} dosya yüklenemedi. Aktarım henüz başlamadı. Yeniden deneyin ya da bu parçaların seçimini kaldırın.`);
        return;
      }

      const people = new Map<string, string>();
      let album = targetId;
      if (!album) {
        const input: CollectionInput = {
          kind: 'album', parentId: null, ethnosCode: null, nameTr: name.trim(), nameNative: nameNative.trim() || null, selection: 'manual',
          status: 'draft', showOnHome: false, coverAssetId: cover?.id ?? null, artistId: await resolvePerson(artist, people),
          releaseYear: year ? Number(year) : null, description: description.trim() || null,
        };
        album = (albumId ? await musicService.updateCollection(albumId, input) : await musicService.createCollection(input)).collection.id;
      }
      setAlbumId(album);

      const list: AlbumImportTrack[] = [];
      for (const t of selected) {
        const { titleCyrl, titleLatn } = completion.complete(t);
        list.push({
          ...(t.file ? { assetId: assets.get(t.key) } : { url: t.url }),
          artistId: t.artist.trim() ? await resolvePerson(t.artist, people) : null,
          ethnosCode: ethnosCode || null, titleCyrl: titleCyrl.trim() || null, titleLatn: titleLatn.trim() || null, traditional: isTraditional, genres, listIds,
        });
      }
      requestRef.current ??= crypto.randomUUID();
      await musicService.startAlbumImport(album, { requestId: requestRef.current, tracks: list });
      requestRef.current = null;
      setFinished(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(musicError(e, 'Aktarım başlatılamadı'));
    } finally {
      setSaving(false);
      qc.invalidateQueries({ queryKey: ['music'] });
    }
  };

  const locked = saving || reading || finished;
  const files = selected.filter((t) => t.file);
  const active = files.find((t) => t.status === 'uploading');
  const bytes = files.reduce((n, t) => n + (t.file?.size ?? 0), 0);
  const sent = files.reduce((n, t) => n + (t.file?.size ?? 0) * (t.assetId ? 1 : t.status === 'uploading' ? t.pct / 100 : 0), 0);
  const doneCount = files.filter((t) => t.assetId).length;
  const generic = selected.filter((t) => !t.existing && isGenericTitle(t.titleLatn || t.titleCyrl)).length;
  const untitled = selected.filter((t) => !t.titleLatn.trim() && !t.titleCyrl.trim()).length;
  const total = selected.reduce((n, t) => n + (t.durationMs ?? 0), 0);
  const badYear = !!year && !(Number(year) >= 1800 && Number(year) <= 2100);
  const problem = selected.length > 500 ? 'Tek seferde en fazla 500 parça seçebilirsiniz.' : !selected.length ? 'Aktarılacak parçaları seçin.' : targetId ? (!target ? 'Albüm yükleniyor.' : untitled ? `${untitled} parçanın adı boş.` : null)
    : !name.trim() ? 'Albümün adını yazın.'
    : untitled ? `${untitled} parçanın adı boş.` : badYear ? 'Yıl 1800 ile 2100 arasında olmalı.' : null;
  const twin = useMemo(
    () => (collections ?? []).find((c) => c.kind === 'album' && c.id !== albumId && !!name.trim() && same(c.nameTr, name)),
    [collections, name, albumId],
  );

  const unfinished = (collections ?? []).filter((c) => c.kind === 'album' && (c.publishedAudioCount ?? 0) < Math.max(1, c.itemCount));

  const reset = () => {
    setPage(1); setSkipped('');
    if (!listMode) setTargetId(null);
    setTracks([]); setName(''); setNameNative(''); setArtist(null); setYear(''); setDescription(''); setCover(null); setListIds([]);
    setGenres([]); setIsTraditional(false); setAlbumId(null); setFinished(false); setError(null);
  };

  const header = (
    <PageHeader
      title={listMode ? 'Listeye Toplu Yükle' : target ? 'Albüme Parça Yükle' : 'Albüm Yükle'}
      subtitle={listMode ? 'Ses dosyalarını seçin, şarkı adlarını ve sırasını kontrol edin.' : target ? `Parçalar “${target.nameTr}” albümüne eklenir. Albümde zaten olan ses ikinci kez açılmaz.`
        : 'SoundCloud listesinden veya ses dosyalarından albüm oluşturun. Parçaları seçip bilgilerini düzenleyin.'}
    />
  );
  if (!canEdit) return <PageContainer>{header}<Alert severity="info">Parça yüklemek için hem şarkı hem albüm yetkisi gerekir.</Alert></PageContainer>;

  if (listMode && !target) return (
    <PageContainer>{header}
      {collectionsError || collections ? <Alert severity="warning">Liste bulunamadı veya elle düzenlenemiyor.</Alert> : <LinearProgress />}
    </PageContainer>
  );

  if (finished && albumId) {
    const album = collections?.find((c) => c.id === albumId);
    return (
      <PageContainer>
        {header}
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" sx={{ mb: 2.5 }}>
            {cover?.url ? <Box component="img" src={cover.url} alt="" sx={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 2 }} /> : null}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h6" noWrap>{album?.nameTr ?? name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {listMode ? 'Yeni şarkılar taslak olarak eklenir. Yayın durumlarını listeden yönetebilirsiniz.'
                  : 'Aktarım bitince şarkıları buradan yayına alabilirsiniz. Aynı işlemler albüm sayfasında da var.'}
              </Typography>
            </Box>
            <Button variant="outlined" component={RouterLink} to={`/music/${listMode ? 'lists' : 'albums'}/${albumId}`}>{listMode ? 'Listeyi Aç' : 'Albümü Aç'}</Button>
            <Button onClick={reset}>{listMode ? 'Başka Parçalar Yükle' : 'Yeni Albüm Yükle'}</Button>
          </Stack>
          <AlbumImportStatus albumId={albumId} showFinished />
          {!listMode && <AlbumPublication id={albumId} visible={album?.status === 'published'} unsaved={false} />}
        </Paper>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}
      {guard}
      {coverUpload.input}
      {listMode && target ? (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          “{target.nameTr}” listesinde {target.itemCount} şarkı var. Yeni parçalar sona eklenir. Aynı ses ikinci kez eklenmez.
        </Alert>
      ) : target ? (
        <Alert severity="info" sx={{ mb: 2.5 }} action={<Button size="small" disabled={locked} onClick={() => setTargetId(null)}>Yeni Albüm Aç</Button>}>
          “{target.nameTr}” albümüne devam ediyorsunuz ({target.itemCount} şarkı). Listenin tamamını seçerseniz eksik parçalar kendi sırasına girer.
        </Alert>
      ) : targetId && collections ? <Alert severity="warning" sx={{ mb: 2.5 }} action={<Button size="small" onClick={() => setTargetId(null)}>Yeni Albüm Aç</Button>}>Bu albüm bulunamadı.</Alert> : null}
      {!listMode && <SoundCloudImport disabled={locked} onReading={setReading} onResult={addCollection} />}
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
            <Typography fontWeight={600}>{tracks.length ? 'Başka dosya eklemek için buraya sürükleyin' : 'Ses dosyalarını buraya sürükleyin'}</Typography>
            <Typography variant="body2" color="text.secondary">
              MP3, WAV, FLAC, M4A, AAC, OGG. {listMode ? 'Dosya başına en fazla 200 MB, tek seferde 500 parça.' : 'Kapak görselini de birlikte bırakabilirsiniz.'}
            </Typography>
          </Box>
          <Button variant={tracks.length ? 'outlined' : 'contained'} startIcon={<UploadIcon />} disabled={locked} onClick={() => fileRef.current?.click()}>
            Dosyaları Seç
          </Button>
          <input ref={fileRef} hidden multiple type="file" accept={listMode ? 'audio/*,.flac,.aac,.m4a,.ogg,.opus' : 'audio/*,.flac,.aac,.m4a,.ogg,.opus,image/jpeg,image/png,image/webp'}
            onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
        </Stack>
        {skipped && <Alert severity="warning" sx={{ mt: 1 }} onClose={() => setSkipped('')}>{skipped}</Alert>}
        {readProgress && <Typography variant="body2" role="status">{readProgress}</Typography>}
        {reading ? <LinearProgress sx={{ mt: 2, borderRadius: 1 }} /> : null}
      </Box>

      {!tracks.length && !targetId && unfinished.length ? (
        <PageSection title={`Tamamlanmayan Albümler (${unfinished.length})`}>
          {unfinished.map((c, i) => (
            <Stack key={c.id} direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
              <Box sx={{ flex: { xs: '1 0 100%', md: 1 }, minWidth: 0, order: { xs: 1, md: 0 } }}>
                <Typography variant="body2" fontWeight={600} noWrap>{c.nameTr}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[c.artistName, c.itemCount ? `${c.publishedAudioCount ?? 0}/${c.itemCount} ses yayında` : 'Şarkı yok'].filter(Boolean).join(' · ')}
                </Typography>
              </Box>
              <Button size="small" onClick={() => { setTargetId(c.id); window.scrollTo({ top: 0 }); }}>Parça Yükle</Button>
              <Button size="small" variant="outlined" component={RouterLink} to={`/music/albums/${c.id}`}>{c.itemCount ? 'Yayına Al' : 'Albümü Aç'}</Button>
            </Stack>
          ))}
        </PageSection>
      ) : null}

      {tracks.length > 0 ? (
        <Stack spacing={2.5}>
          <PageSection title={target ? 'Yeni Şarkıların Bilgileri' : 'Albüm Bilgileri'}>
            <Stack spacing={2}>
              {target ? null : <>
              <ImageSlot label="Albüm Kapağı" assetId={cover?.id} hint="Kare görsel, en az 1000×1000. Albümün her şarkısına da yazılır." ratio="1 / 1" width={140}
                url={cover?.url} disabled={locked} onChange={(id, url) => setCover(id ? { id, url } : null)} />
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField size="small" fullWidth required label="Albüm adı" value={name} disabled={locked} inputProps={{ maxLength: 120 }}
                  onChange={(e) => setName(e.target.value)} />
                <TextField size="small" fullWidth label="Kendi dilinde adı (isteğe bağlı)" value={nameNative} disabled={locked}
                  inputProps={{ maxLength: 120 }} onChange={(e) => setNameNative(e.target.value)} />
              </Stack>
              {twin ? (
                <Alert severity="warning" action={<Button size="small" disabled={locked} onClick={() => setTargetId(twin.id)}>Bu Albüme Ekle</Button>}>
                  Bu adda bir albüm zaten var ({twin.itemCount} şarkı). İkinci bir albüm açmak yerine ona devam edebilirsiniz.
                </Alert>
              ) : null}
              </>}
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                {target ? null : <><PersonField label="Albüm sanatçısı (isteğe bağlı)" value={artist} onChange={setArtist} disabled={locked}
                  helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
                <TextField size="small" label="Yıl" type="number" value={year} disabled={locked} error={badYear}
                  onChange={(e) => setYear(e.target.value)} inputProps={{ min: 1800, max: 2100 }} sx={{ width: { md: 140 }, flexShrink: 0 }} /></>}
                <TextField size="small" select label="Halk (isteğe bağlı)" value={ethnosCode} disabled={locked} sx={{ minWidth: 200 }}
                  onChange={(e) => setEthnosCode(e.target.value)}>
                  <MenuItem value="">Belirtilmedi</MenuItem>
                  {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
                </TextField>
              </Stack>
              <Autocomplete multiple size="small" disabled={locked} options={dict?.genres.map((g) => g.code) ?? []} value={genres}
                getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c} onChange={(_, v) => setGenres(v)}
                renderInput={(p) => <TextField {...p} label="Kategoriler (bütün şarkılara yazılır)" />} />
              {target ? null : <TextField size="small" multiline minRows={2} label="Açıklama (isteğe bağlı)" value={description} disabled={locked}
                inputProps={{ maxLength: 4000 }} placeholder="Kim çıkardı, nerede kaydedildi, kasetten mi aktarıldı"
                onChange={(e) => setDescription(e.target.value)} />}
              <FormControlLabel control={<Checkbox size="small" checked={isTraditional} disabled={locked} onChange={(e) => setIsTraditional(e.target.checked)} />}
                label={<Typography variant="body2">Şarkılar geleneksel (anonim halk şarkısı)</Typography>} />
            </Stack>
          </PageSection>

          <PageSection title={`Parçalar (${tracks.length}${total ? ` · ${Math.round(total / 60000)} dk` : ''})`}>
            <Stack spacing={1.5} sx={{ mb: 2 }}>
              <FormControlLabel label={`Tümünü seç (${selected.length}/${tracks.length})`} control={<Checkbox
                disabled={locked} checked={selected.length > 0 && tracks.every((t) => t.selected || !usable(t))}
                indeterminate={selected.length > 0 && tracks.some((t) => !t.selected && usable(t))}
                onChange={(_, checked) => setTracks((old) => old.map((t) => ({ ...t, selected: checked && usable(t) })))} />} />
              {tracks.some((t) => t.existing) && <Button size="small" sx={{ alignSelf: 'flex-start' }} disabled={locked}
                onClick={() => setTracks((rows) => rows.map((t) => t.existing ? { ...t, selected: false } : t))}>
                Daha Önce Alınanları Atla
              </Button>}
              {tracks.some((t) => t.url) && <Alert severity="info">
                Daha önce alınan parça yeniden indirilmez; var olan şarkı albüme eklenir. Toplu yüklemede adı tek bir parçayla eşleşen dosyalar o satıra bağlanır. Yükleyen hesabın sanatçı adını doğru yansıttığını kontrol edin.
              </Alert>}
            </Stack>
            <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
              {tracks.slice(offset, offset + pageSize).map((t, index) => {
                const i = offset + index;
                const display = completion.complete(t);
                const fixed = locked;
                return (
                  <Box key={t.key}
                    onDragOver={(e) => { if (drag) e.preventDefault(); }}
                    onDrop={(e) => {
                      if (!drag) return;
                      e.preventDefault();
                      moveTo(tracks.findIndex((x) => x.key === drag), i);
                      setDrag(null);
                    }}
                    sx={{ borderTop: index ? 1 : 0, borderColor: 'divider', px: 1, py: 1, opacity: drag === t.key ? 0.4 : 1 }}>
                    {t.file && <Typography variant="caption" color="text.secondary" noWrap component="div" title={t.file.name} sx={{ px: 1, mb: 1 }}>
                      {(t.file.size / 1048576).toFixed(1)} MB · {t.file.name}
                    </Typography>}
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Checkbox size="small" checked={t.selected} disabled={locked || !usable(t)}
                        inputProps={{ 'aria-label': `${i + 1}. parçayı seç` }} onChange={(_, selected) => patch(t.key, { selected })} />
                      <Box draggable={!locked} onDragStart={() => setDrag(t.key)} onDragEnd={() => setDrag(null)}
                        sx={{ display: 'flex', cursor: locked ? 'default' : 'grab', color: 'text.disabled' }}>
                        <DragIcon fontSize="small" />
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</Typography>
                      <IconButton size="small" aria-label={playing === t.key ? 'Durdur' : 'Dinle'} disabled={saving || !t.file} onClick={() => togglePlay(t)}>
                        {playing === t.key ? <PauseIcon fontSize="small" /> : <PlayIcon fontSize="small" />}
                      </IconButton>
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ flex: { xs: '1 0 100%', md: 1 }, minWidth: 0, order: { xs: 1, md: 0 } }}>
                        <Tooltip title={t.file?.name ?? t.url ?? ''} enterDelay={600}>
                          <TextField size="small" fullWidth value={display.titleLatn} disabled={fixed} label="Latin"
                            inputProps={{ maxLength: 240, 'aria-label': `${i + 1}. parça adı (Latin)` }} onChange={(e) => patch(t.key, { titleLatn: e.target.value })} />
                        </Tooltip>
                        <TextField size="small" fullWidth value={display.titleCyrl} disabled={fixed} label="Kiril"
                          inputProps={{ maxLength: 240, 'aria-label': `${i + 1}. parça adı (Kiril)` }} onChange={(e) => patch(t.key, { titleCyrl: e.target.value })} />
                        <TextField size="small" value={t.artist} disabled={locked} sx={{ width: { md: 190 }, flexShrink: 0 }}
                          placeholder={(target ? target.artistName : typeof artist === 'string' ? artist : artist?.displayName) || 'Seslendiren'}
                          inputProps={{ 'aria-label': `${i + 1}. parçayı seslendiren` }} onChange={(e) => patch(t.key, { artist: e.target.value })} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ width: 40, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{clock(t.durationMs)}</Typography>
                      {t.status === 'done' ? <CheckCircleIcon color="success" fontSize="small" titleAccess="Yüklendi" /> : null}
                      <IconButton size="small" aria-label="Yukarı taşı" disabled={locked || i === 0} onClick={() => moveTo(i, i - 1)}><ArrowUpwardIcon fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label="Aşağı taşı" disabled={locked || i === tracks.length - 1} onClick={() => moveTo(i, i + 1)}><ArrowDownwardIcon fontSize="small" /></IconButton>
                      <IconButton size="small" color="error" aria-label="Parçayı çıkar" disabled={fixed}
                        onClick={() => { if (playing === t.key) stopPlaying(); setTracks((l) => l.filter((x) => x.key !== t.key)); }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                    {t.url && <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                      <Chip size="small" label={t.file?.name || (t.blocked && !t.existing ? 'Dosya Gerekli' : 'SoundCloud')} />
                      {t.license && <Typography variant="caption" color="text.secondary">{licenseLabel(t.license)}</Typography>}
                      {t.existing && <Chip size="small" color="success" variant="outlined" label="Var Olan Kullanılır" />}
                      {!t.file && !t.existing && t.blocked && <Typography variant="caption">{t.blocked}</Typography>}
                      {t.file && <Button size="small" disabled={locked} onClick={() => {
                        if (playing === t.key) stopPlaying();
                        patch(t.key, { file: undefined, assetId: undefined, status: 'waiting', error: undefined, selected: !t.blocked || !!t.existing, durationMs: undefined });
                      }}>Eşleşmeyi Kaldır</Button>}
                      {!t.assetId && <Button size="small" component="label" disabled={locked}>
                        Dosya Eşleştir
                        <input hidden type="file" accept="audio/*,.m4a,.aac,.flac" onChange={(e) => {
                          const file = e.target.files?.[0]; e.target.value = ''; if (file) void addFiles([file], t.key);
                        }} />
                      </Button>}
                    </Stack>}
                    {t.status === 'uploading' && <Typography variant="caption">{`Yükleniyor %${t.pct}`}</Typography>}
                    {t.status === 'uploading' ? <LinearProgress variant="determinate" value={t.pct} sx={{ mt: 1, borderRadius: 1 }} /> : null}
                    {t.error ? <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5, pl: 9 }}>{t.error}</Typography> : null}
                  </Box>
                );
              })}
            </Paper>
            {pages > 1 && <Pagination size="small" siblingCount={0} count={pages} page={currentPage}
              onChange={(_, value) => setPage(value)} sx={{ mt: 2 }} />}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {!listMode && 'Seslendiren boş kalırsa albüm sanatçısı yazılır. '}Latin veya Kiril başlıklardan biri yeterlidir.
            </Typography>
          </PageSection>

          {!listMode && <PageSection title="Oynatma Listeleri">
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Albümün bütün şarkıları işaretlediğiniz listelere de eklenir. İsteğe bağlı.
            </Typography>
            <ListPicker value={listIds} onChange={setListIds} disabled={locked} withAlbums={false} />
          </PageSection>}

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, position: 'sticky', bottom: 12, zIndex: 2 }}>
            {completion.message && <Typography variant="caption" color="text.secondary" role="status">
              {completion.message} {completion.failed && <Button size="small" onClick={completion.retry}>Yeniden Dene</Button>}
            </Typography>}
            {generic && !saving ? <Alert severity="warning" sx={{ mb: 1.5 }}>{generic} parçanın gerçek adı bilinmiyor (“Unknown Title” gibi). Aktarmadan önce adını yazın.</Alert> : null}
            {error ? <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert> : null}
            {active && <Typography variant="body2" noWrap sx={{ mb: 1 }}>%{active.pct} · {active.file?.name}</Typography>}
            {saving ? <LinearProgress variant={active ? 'determinate' : 'indeterminate'} value={bytes ? sent / bytes * 100 : 0} sx={{ mb: 1.5, borderRadius: 1 }} /> : null}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }}>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1, overflowWrap: 'anywhere' }} aria-live="polite">
                {saving ? (doneCount < files.length ? `${doneCount} / ${files.length} dosya yüklendi. Yükleme bitene kadar bu sekmeyi kapatmayın.` : 'Aktarım başlatılıyor…') : problem ?? (listMode ? `${selected.length} parça “${target?.nameTr}” listesine aktarılacak. Yeni şarkılar taslak olarak kaydedilir.` : `${selected.length} parça taslak olarak ${target ? 'albüme eklenecek' : 'yeni albüme eklenecek'}.`)}
              </Typography>
              <Button variant="contained" disabled={locked || !!problem || completion.pending} onClick={() => void save()}>
                {error ? 'Yeniden Dene' : listMode ? 'Listeye Ekle' : 'Seçilenleri İçe Aktar'}
              </Button>
            </Stack>
          </Paper>
        </Stack>
      ) : null}
    </PageContainer>
  );
}
