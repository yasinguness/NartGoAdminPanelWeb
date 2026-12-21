import { PublicationActions, PublicationHistory } from './PublicationJobs';
import { missingDetails } from './AlbumPublication';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import { QuickPublish } from './work/PublishTab';
import { useMemo, useState } from 'react';
import { Link as RouterLink, useHref, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Autocomplete, Avatar, Box, Button, Chip, IconButton, Link, MenuItem, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AlbumIcon from '@mui/icons-material/AlbumOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import ClearIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { PageContainer, PageHeader } from '../../components/Page';
import { DataTable } from '../../components/Data';
import {
  musicService, WORK_STATUS_LABEL, type Person, type WorkStatus, type WorkSummary,
} from '../../services/musicService';
import { fmtDate, useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import AddSongDialog from './AddSongDialog';
import AddToListDialog from './AddToListDialog';

const workHref = (id: string, tab?: string) => `/music/works/${id}${tab ? `?sekme=${tab}` : ''}`;

type ReadinessFilter = '' | 'ready' | 'missing_audio' | 'lyrics_unpub';

/** NartMusic › Şarkılar: arama, halk, durum ve hazırlık süzme; hızlı sekme geçişleri. */
export default function NartMusicWorks() {
  const navigate = useNavigate();
  const worksHref = useHref('/music/works');
  const { canEdit, canRights } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [albumId, setAlbumId] = useState(() => params.get('albumId') ?? '');
  const [artist, setArtist] = useState<Person | null>(null);
  const [artistSearch, setArtistSearch] = useState('');
  const collections = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const people = useQuery({ queryKey: ['music', 'persons', artistSearch], queryFn: () => musicService.persons(artistSearch || undefined) });
  const albums = (collections.data ?? []).filter(c => c.kind === 'album');
  const [ethnos, setEthnos] = useState('');
  const [status, setStatus] = useState(() => params.get('durum') ?? '');
  const [readiness, setReadiness] = useState<ReadinessFilter>('');
  const [lyrics, setLyrics] = useState<'' | 'with' | 'without'>(() => {
    const v = params.get('soz');
    return v === 'var' ? 'with' : v === 'yok' ? 'without' : '';
  });
  const [genre, setGenre] = useState(() => params.get('kategori') ?? '');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [listing, setListing] = useState(false);
  // `yukle` eski bağlantılar için; ikisi de aynı pencereyi açar.
  const [adding, setAdding] = useState(() => params.get('yeni') === '1' || params.get('yukle') === '1');

  const { data, isLoading } = useQuery({
    queryKey: ['music', 'works', q, ethnos, status, lyrics, genre, page, albumId, artist?.id],
    queryFn: () => musicService.works({
      albumId: albumId || undefined, artistId: artist?.id, q: q || undefined, ethnos: ethnos || undefined, status: status || undefined, lyrics: lyrics || undefined, genre: genre || undefined, page: page - 1, size: 20,
    }),
  });

  const ethnosName = (code: string) => dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code;
  const genreName = (code: string) => dict?.genres.find((g) => g.code === code)?.name_tr ?? code;

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    if (!readiness) return items;
    return items.filter((w) => {
      if (readiness === 'ready') return w.hasAudio && (w.lyricsPublished || w.hasLyrics === false);
      if (readiness === 'missing_audio') return !w.hasAudio;
      if (readiness === 'lyrics_unpub') return w.hasLyrics !== false && !w.lyricsPublished;
      return true;
    });
  }, [data?.items, readiness]);

  const selection = filteredItems.filter(w => selected.includes(w.id));
  const ids = selection.map(w => w.id);
  const targets = selection.filter(w => w.status !== 'archived').map(w => ({ ...w, workId: w.id }));
  const hasFilters = !!(albumId || artist || q || ethnos || status || readiness || lyrics || genre);
  const clearFilters = () => {
    setAlbumId('');
    setArtist(null);
    setArtistSearch('');
    setQ('');
    setEthnos('');
    setStatus('');
    setReadiness('');
    setLyrics('');
    setGenre('');
    setPage(1);
  };

  const closeAdd = () => {
    setAdding(false);
    if (params.get('yeni') || params.get('yukle')) {
      const next = new URLSearchParams(params);
      next.delete('yeni');
      next.delete('yukle');
      setParams(next, { replace: true });
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Şarkılar"
        subtitle="Şarkıları, söz katmanlarını, ses kayıtlarını, hak durumunu ve yayını tek yerden yönetin."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Şarkılar' }]}
        actions={canEdit ? (
          <Stack direction="row" spacing={1} sx={{ '& .MuiButton-root': { whiteSpace: 'nowrap' } }}>
            <Button variant="outlined" startIcon={<PlaylistAddIcon />} onClick={() => navigate('/music/works/aktar')}>
              Toplu Aktar
            </Button>
            <Button variant="outlined" startIcon={<AlbumIcon />} onClick={() => navigate('/music/albums/yeni')}>
              Albüm Yükle
            </Button>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>
              Şarkı Ekle
            </Button>
          </Stack>
        ) : undefined}
      />

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2.5 }} alignItems={{ md: 'center' }} flexWrap="wrap" useFlexGap>
        <TextField
          size="small"
          label="Ara"
          placeholder="Kiril ya da Latin harfle başlık"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          sx={{ minWidth: 260, flex: { md: '1 1 260px' } }}
        />
        <Autocomplete sx={{ minWidth: 215, flex: '1 1 215px' }} size="small" options={albums}
          value={albums.find(c => c.id === albumId) ?? null} getOptionLabel={c => c.nameTr} getOptionKey={c => c.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_, c) => { setAlbumId(c?.id ?? ''); setPage(1); }}
          renderInput={p => <TextField {...p} label="Albüm" />} />
        <Autocomplete sx={{ minWidth: 185, flex: '1 1 185px' }} size="small" options={people.data?.items ?? []}
          value={artist} getOptionLabel={p => p.displayName} getOptionKey={p => p.id} filterOptions={x => x}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onInputChange={(_, value) => setArtistSearch(value)}
          onChange={(_, p) => { setArtist(p); setPage(1); }}
          renderInput={p => <TextField {...p} label="Sanatçı" />} />
        <TextField
          size="small"
          select
          label="Halk"
          value={ethnos}
          onChange={(e) => { setEthnos(e.target.value); setPage(1); }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">Hepsi</MenuItem>
          {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
        </TextField>
        <TextField
          size="small"
          select
          label="Kategori"
          value={genre}
          onChange={(e) => { setGenre(e.target.value); setPage(1); }}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Hepsi</MenuItem>
          {dict?.genres.map((g) => <MenuItem key={g.code} value={g.code}>{g.name_tr}</MenuItem>)}
        </TextField>
        <TextField
          size="small"
          select
          label="Durum"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Hepsi</MenuItem>
          {(Object.keys(WORK_STATUS_LABEL) as WorkStatus[]).map((s) => (
            <MenuItem key={s} value={s}>{WORK_STATUS_LABEL[s]}</MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          select
          label="Söz"
          value={lyrics}
          onChange={(e) => { setLyrics(e.target.value as '' | 'with' | 'without'); setPage(1); }}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Hepsi</MenuItem>
          <MenuItem value="with">Sözlü</MenuItem>
          <MenuItem value="without">Sözsüz (Yalnız Müzik)</MenuItem>
        </TextField>
        <TextField
          size="small"
          select
          label="Hazırlık (sayfa içi)"
          value={readiness}
          onChange={(e) => setReadiness(e.target.value as ReadinessFilter)}
          sx={{ minWidth: 195 }}
        >
          <MenuItem value="">Tümü</MenuItem>
          <MenuItem value="ready">Tamam (Ses + Söz)</MenuItem>
          <MenuItem value="missing_audio">Sesi Eksik</MenuItem>
          <MenuItem value="lyrics_unpub">Sözü Yayında Değil</MenuItem>
        </TextField>
        {hasFilters ? (
          <Button size="small" startIcon={<ClearIcon />} onClick={clearFilters}>Temizle</Button>
        ) : null}
      </Stack>

      <PublicationHistory />
      {(canEdit || canRights) && selection.length > 0 ? (
        <Paper variant="outlined" sx={{ px: 2, py: 1, mb: 1.5, borderColor: 'primary.main' }}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={700}>{selection.length} şarkı seçildi</Typography>
            {canEdit && <Button variant="outlined" size="small" startIcon={<PlaylistAddIcon />} onClick={() => setListing(true)}>Toplu Düzenle</Button>}
            <PublicationActions publish={targets.filter(w => w.draftRecordings === 1 && !w.publishedRecordings)}
              unpublish={targets.filter(w => w.publishedRecordings > 0)} onStarted={() => setSelected([])} />
            <Button size="small" onClick={() => setSelected([])}>Seçimi Bırak</Button>
          </Stack>
        </Paper>
      ) : null}

      <DataTable<WorkSummary>
        selectable={canEdit || canRights}
        selectedIds={ids}
        onSelectionChange={(ids) => setSelected(ids.map(String))}
        columns={[
          {
            id: 'title',
            label: 'Şarkı',
            render: (w) => (
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
              <Avatar variant="rounded" src={w.coverUrl} alt="" sx={{ width: 40, height: 40, bgcolor: 'action.hover', color: 'text.secondary' }}>
                <MusicNoteIcon fontSize="small" />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Link component={RouterLink} to={workHref(w.id)} color="inherit" underline="hover" fontWeight={600} noWrap
                  sx={{ display: 'block' }} onClick={(e) => e.stopPropagation()}>
                  {w.title}
                </Link>
                {otherTitle(w) ? (
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{otherTitle(w)}</Typography>
                ) : null}
                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.35 }}>
                  <Typography variant="caption" color="text.secondary">{ethnosName(w.ethnosCode)}</Typography>
                  {w.genres.slice(0, 2).map((g) => (
                    <Chip key={g} size="small" label={genreName(g)} sx={{ height: 18, fontSize: 11 }} />
                  ))}
                  {w.genres.length > 2 ? (
                    <Typography variant="caption" color="text.secondary">+{w.genres.length - 2}</Typography>
                  ) : null}
                </Stack>
              </Box>
              </Stack>
            ),
          },
          { id: 'status', label: 'Durum', render: (w) => <WorkStatusChip status={w.status} /> },
          {
            id: 'recordings',
            label: 'Kayıt',
            render: (w) => (w.recordings ? (
              <Typography variant="body2">
                {w.recordings} kayıt
                <Typography component="span" variant="body2" color="text.secondary">, {w.publishedRecordings} yayında</Typography>
              </Typography>
            ) : (
              <Typography variant="body2" color="text.secondary">Kayıt yok</Typography>
            )),
          },
          {
            id: 'readiness',
            label: 'Hazırlık',
            render: (w) => (
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                <ReadinessPill ok={w.hasAudio} label={w.publishedRecordings ? 'Ses yayında' : w.processing ? 'İşleniyor' : w.hasAudio ? 'Ses hazır' : 'Ses eksik'} tip={w.hasAudio ? 'Hazır ses dosyası var' : 'Henüz hazır ses yok'} />
                {w.hasLyrics === false ? (
                  <Tooltip title="Sözü yok; yalnız müzik olarak yayınlanır">
                    <Chip size="small" variant="outlined" label="Sözsüz" sx={{ height: 24 }} />
                  </Tooltip>
                ) : (
                  <ReadinessPill ok={w.lyricsPublished} label={w.lyricsPublished ? 'Söz yayında' : 'Söz yayında değil'} tip={w.lyricsPublished ? 'Söz yayında' : 'Söz henüz yayında değil'} />
                )}
                {missingDetails({ ...w, hasCover: !(!w.coverId && !w.coverUrl) }) && <Typography variant="caption" color="warning.dark">
                  Eksik · {missingDetails({ ...w, hasCover: !!(w.coverId || w.coverUrl) })}
                </Typography>}
              </Stack>
            ),
          },
          {
            id: 'quick',
            label: 'Hızlı Geçiş',
            hideOnMobile: true,
            render: (w) => (
              <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()}>
                <Button size="small" sx={{ minWidth: 0, px: 1 }} component={RouterLink} to={workHref(w.id, 'sozler')}>Söz</Button>
                <Button size="small" sx={{ minWidth: 0, px: 1 }} component={RouterLink} to={workHref(w.id, 'kayitlar')}>Kayıt</Button>
                <Button size="small" sx={{ minWidth: 0, px: 1 }} component={RouterLink} to={workHref(w.id, 'kaynak')}>İzin</Button>
                {canRights && w.status !== 'archived' ? <QuickPublish summary={w} /> :
                  <Button size="small" sx={{ minWidth: 0, px: 1 }} component={RouterLink} to={workHref(w.id, 'yayin')}>Yayın</Button>}
                <Tooltip title="Telefon önizlemesi">
                  <IconButton size="small" component={RouterLink} to={workHref(w.id, 'onizleme')} aria-label={w.title + ' telefon önizlemesi'}>
                    <PhoneIphoneIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Yeni Sekmede Aç">
                  <IconButton size="small" component={RouterLink} to={workHref(w.id)} target="_blank" rel="noopener" aria-label={`${w.title}: yeni sekmede aç`}>
                    <OpenInNewIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            ),
          },
          { id: 'updated', label: 'Son Değişiklik', hideOnMobile: true, render: (w) => fmtDate(w.updatedAt) },
        ]}
        data={filteredItems}
        loading={isLoading}
        getRowKey={(w) => w.id}
        onRowClick={(w) => navigate(workHref(w.id))}
        getRowHref={(w) => `${worksHref}/${w.id}`}
        pagination={data && data.total > 20 ? { page, pageSize: 20, total: data.total, onPageChange: setPage } : undefined}
        emptyState={{
          title: 'Şarkı yok',
          description: hasFilters ? 'Bu süzgece uyan şarkı yok.' : 'İlk şarkıyı ekleyerek başlayın.',
        }}
      />

      {listing ? <AddToListDialog workIds={ids} onClose={() => setListing(false)} onDone={() => { setListing(false); setSelected([]); }} /> : null}
      {adding ? (
        <AddSongDialog onClose={closeAdd} onCreated={(id, tab) => navigate(`/music/works/${id}?sekme=${tab}`)} />
      ) : null}
    </PageContainer>
  );
}

/** Gösterilen başlığın öbür yazısı (Latin gösteriliyorsa Kiril, tersi). */
const otherTitle = (w: WorkSummary) => (w.title === w.titleLatn ? w.titleCyrl : w.titleLatn) || undefined;

function ReadinessPill({ ok, warn, label, tip }: { ok: boolean; warn?: boolean; label: string; tip: string }) {
  const color = ok ? 'success' : warn ? 'warning' : 'default';
  const icon = ok
    ? <CheckCircleIcon fontSize="small" />
    : warn
      ? <WarningAmberIcon fontSize="small" />
      : <RadioButtonUncheckedIcon fontSize="small" />;
  return (
    <Tooltip title={tip}>
      <Chip size="small" variant="outlined" color={color} icon={icon} label={label} sx={{ height: 24 }} />
    </Tooltip>
  );
}
