import { PublicationActions, PublicationHistory } from './PublicationJobs';
import { missingDetails } from './AlbumPublication';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import { QuickPublish } from './work/PublishTab';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useHref, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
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
import { ConfirmDialog } from '../../components/Actions';
import { DataTable, type DataTableColumn } from '../../components/Data';
import {
  musicError, musicService, WORK_STATUS_LABEL, type Person, type WorkStatus, type WorkSummary,
} from '../../services/musicService';
import { deleteWorkMessage, fmtDate, useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import AddSongDialog from './AddSongDialog';
import AddToListDialog from './AddToListDialog';
import QuickEditPanel, { QUICK_PANEL_WIDTH, useQuickSave } from './QuickEditPanel';

const workHref = (id: string, tab?: string) => `/music/works/${id}${tab ? `?sekme=${tab}` : ''}`;

type ReadinessFilter = '' | 'ready' | 'missing_audio' | 'lyrics_unpub';

const PAGE_SIZE = 20;

/** NartMusic › Şarkılar: süzme, yan panelde hızlı düzenleme, toplu düzenleme ve hızlı sekme geçişleri. */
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
  const [sort, setSort] = useState<'created' | 'updated'>('created');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [listing, setListing] = useState(false);
  // `yukle` eski bağlantılar için; ikisi de aynı pencereyi açar.
  const [adding, setAdding] = useState(() => params.get('yeni') === '1' || params.get('yukle') === '1');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['music', 'works', q, ethnos, status, lyrics, genre, page, albumId, artist?.id, sort],
    queryFn: () => musicService.works({
      albumId: albumId || undefined, artistId: artist?.id, q: q || undefined, ethnos: ethnos || undefined, status: status || undefined, lyrics: lyrics || undefined, genre: genre || undefined, sort, page: page - 1, size: PAGE_SIZE,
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

  // ── yan panel ──
  const save = useQuickSave();
  const [opened, setOpened] = useState<WorkSummary | null>(null);
  /** Sayfa sonunda öbür sayfaya geçilirken yön; sayfa gelince ilk ya da son şarkı açılır. */
  const [turning, setTurning] = useState<0 | 1 | -1>(0);
  const leaveRef = useRef<() => boolean>(() => true);
  const lastIndex = useRef(0);
  const pages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);
  const index = opened ? filteredItems.findIndex((w) => w.id === opened.id) : -1;
  const filterKey = JSON.stringify([q, ethnos, status, lyrics, genre, albumId, artist?.id, sort, readiness]);
  useEffect(() => { lastIndex.current = 0; }, [filterKey]);
  useEffect(() => { if (index >= 0) lastIndex.current = index; }, [index, filterKey]);
  /** Düzenlenince süzgeçten düşen şarkının yerine sonraki kayar; sıra oradan sürer. */
  const target = (step: 1 | -1) => (index >= 0 ? index + step : step > 0 ? lastIndex.current : lastIndex.current - 1);
  const canMove = (step: 1 | -1) => !!filteredItems[target(step)] || (step > 0 ? page < pages : page > 1);
  const move = (step: 1 | -1) => {
    const next = filteredItems[target(step)];
    if (next) setOpened(next);
    else if (canMove(step)) { setTurning(step); setPage(page + step); }
  };
  useEffect(() => {
    if (!turning) return;
    if (isError) { setTurning(0); return; }
    if (!data) return;
    const next = turning > 0 ? filteredItems[0] : filteredItems[filteredItems.length - 1];
    if (next) { setOpened(next); setTurning(0); }
    else if (turning > 0 ? page < pages : page > 1) setPage(page + turning);
    else setTurning(0);
  }, [turning, data, isError, filteredItems, page, pages]);
  useEffect(() => {
    if (opened) document.querySelector(`[data-row-key="${opened.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [opened]);
  const openRow = (w: WorkSummary) => {
    if (!canEdit) navigate(workHref(w.id));
    else if (w.id !== opened?.id && (!opened || leaveRef.current())) setOpened(w);
  };

  const selection = filteredItems.filter(w => selected.includes(w.id));
  const ids = selection.map(w => w.id);
  const targets = selection.filter(w => w.status !== 'archived').map(w => ({ ...w, workId: w.id }));
  const live = selection.filter(w => w.status === 'published').length;
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useMutation({
    mutationFn: (workIds: string[]) => musicService.deleteWorks(workIds),
    onSuccess: (_, workIds) => {
      setConfirmDelete(false);
      setSelected([]);
      setPage(1);
      if (opened && workIds.includes(opened.id)) setOpened(null);
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar(`${workIds.length} şarkı silindi`, { variant: 'success' });
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });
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
    <PageContainer sx={opened ? { pr: { lg: `${QUICK_PANEL_WIDTH}px` } } : undefined}>
      <PageHeader
        title="Şarkılar"
        subtitle="Düzenlemek için şarkıya tıklayın; yanda açılır, listeden ayrılmazsınız."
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
        <TextField size="small" select label="Sırala" value={sort} sx={{ minWidth: 160 }}
          onChange={(e) => { setSort(e.target.value as 'created' | 'updated'); setPage(1); }}>
          <MenuItem value="created">Son Eklenen</MenuItem>
          <MenuItem value="updated">Son Değişen</MenuItem>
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
            {canEdit && <Button size="small" variant="outlined" color="error" disabled={remove.isPending} onClick={() => setConfirmDelete(true)}>Sil</Button>}
          </Stack>
        </Paper>
      ) : null}

      <DataTable<WorkSummary>
        selectable={canEdit || canRights}
        selectedIds={ids}
        onSelectionChange={(ids) => setSelected(ids.map(String))}
        columns={([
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
                  sx={{ display: 'block' }} onClick={(e) => {
                    // Düz tıklama yan paneli açar; Cmd/Ctrl ile tıklama şarkının sayfasını yeni sekmede açar.
                    if (canEdit && !(e.metaKey || e.ctrlKey || e.shiftKey)) e.preventDefault();
                    else e.stopPropagation();
                  }}>
                  {w.title}
                </Link>
                {otherTitle(w) ? (
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{otherTitle(w)}</Typography>
                ) : null}
                <Typography variant="body2" color={w.artists?.length ? 'text.secondary' : 'text.disabled'} noWrap>
                  {w.artists?.map((a) => a.name).join(', ') || 'Sanatçı eklenmedi'}
                </Typography>
                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.35 }}>
                  <Typography variant="caption" color="text.secondary">{w.ethnosCode ? ethnosName(w.ethnosCode) : 'Halk belirtilmedi'}</Typography>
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
        ] as DataTableColumn<WorkSummary>[]).filter((c) => !opened || c.id === 'title' || c.id === 'status' || c.id === 'readiness')}
        activeRowKey={opened?.id}
        data={filteredItems}
        loading={isLoading}
        getRowKey={(w) => w.id}
        onRowClick={openRow}
        getRowHref={(w) => `${worksHref}/${w.id}`}
        pagination={data && data.total > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total: data.total, onPageChange: setPage } : undefined}
        emptyState={{
          title: 'Şarkı yok',
          description: hasFilters ? 'Bu süzgece uyan şarkı yok.' : 'İlk şarkıyı ekleyerek başlayın.',
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate(ids)}
        title={selection.length === 1 ? 'Şarkıyı Sil' : `${selection.length} Şarkıyı Sil`}
        message={selection.length === 1 ? deleteWorkMessage(selection[0].title, live > 0)
          : `Seçilen ${selection.length} şarkı ses dosyaları, sözleri ve dinlenme sayılarıyla kalıcı olarak silinecek. ${live ? `${live} tanesi şu an yayında; dinleyiciler de artık göremez. ` : ''}Bu işlem geri alınamaz.`}
        confirmText="Kalıcı Olarak Sil"
        severity="error"
        loading={remove.isPending}
      />
      {opened ? (
        <QuickEditPanel work={index >= 0 ? filteredItems[index] : opened} listed={index >= 0} leaveRef={leaveRef} onSave={save}
          position={index >= 0 && data && !readiness ? `${(page - 1) * PAGE_SIZE + index + 1} / ${data.total}` : undefined}
          hasPrev={canMove(-1)} hasNext={canMove(1)} loading={turning !== 0} onMove={move} onClose={() => setOpened(null)} />
      ) : null}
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
