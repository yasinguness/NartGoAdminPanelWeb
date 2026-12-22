import { PublicationActions, PublicationHistory } from './PublicationJobs';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import { QuickPublish } from './work/PublishTab';
import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useHref, useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Avatar, Box, Button, Chip, IconButton, InputAdornment, Link, MenuItem, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AlbumIcon from '@mui/icons-material/AlbumOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import ClearIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { PageContainer, PageHeader } from '../../components/Page';
import { ConfirmDialog } from '../../components/Actions';
import { DataTable, type DataTableColumn } from '../../components/Data';
import {
  musicError, musicService, WORK_STATUS_LABEL, type MissingKind, type WorkStatus, type WorkSummary,
} from '../../services/musicService';
import { deleteWorkMessage, fmtDate, MISSING, useDictionaries, useMissingCounts, useMusicCaps, WorkStatusChip } from './musicUi';
import AddSongDialog from './AddSongDialog';
import AddToListDialog from './AddToListDialog';
import QuickEditPanel, { QUICK_PANEL_WIDTH, useQuickSave } from './QuickEditPanel';

const workHref = (id: string, tab?: string) => `/music/works/${id}${tab ? `?sekme=${tab}` : ''}`;

const PAGE_SIZE = 50;
const FILTERS = ['ara', 'albumId', 'sanatci', 'sanatciAd', 'halk', 'durum', 'soz', 'kategori', 'eksik'];

/** NartMusic › Şarkılar: süzme, yan panelde hızlı düzenleme, toplu düzenleme ve hızlı sekme geçişleri. */
export default function NartMusicWorks() {
  const navigate = useNavigate();
  const worksHref = useHref('/music/works');
  const { canEdit, canRights } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const [params, setParams] = useSearchParams();
  // Süzgeçler adreste durur: şarkıya girip geri dönünce, sayfa yenilenince ya da bağlantı paylaşılınca kaybolmaz.
  const patch = (next: Record<string, string>, keepPage = false) => setParams((old) => {
    const p = new URLSearchParams(old);
    if (!keepPage) p.delete('sayfa');
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    return p;
  }, { replace: true });
  const get = (k: string) => params.get(k) ?? '';
  const q = get('ara');
  const albumId = get('albumId');
  const artist = get('sanatci') ? { id: get('sanatci'), displayName: get('sanatciAd') } : null;
  const ethnos = get('halk');
  const status = get('durum');
  const lyrics = get('soz');
  const genre = get('kategori');
  const missing = MISSING.find((m) => m.kind === get('eksik'))?.kind;
  const sort = get('sirala') === 'updated' ? 'updated' : 'created';
  const page = Math.max(1, Number(get('sayfa')) || 1);
  const setPage = (n: number) => patch({ sayfa: n > 1 ? String(n) : '' }, true);
  const [text, setText] = useState(q);
  const patchRef = useRef(patch);
  patchRef.current = patch;
  useEffect(() => { setText((t) => (t.trim() === q ? t : q)); }, [q]);
  useEffect(() => {
    if (text.trim() === q) return undefined;
    const t = window.setTimeout(() => patchRef.current({ ara: text.trim() }), 300);
    return () => window.clearTimeout(t);
  }, [text, q]);
  const [more, setMore] = useState(() => !!(lyrics || genre));
  const [artistSearch, setArtistSearch] = useState('');
  const collections = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const people = useQuery({ queryKey: ['music', 'persons', artistSearch], queryFn: () => musicService.persons(artistSearch || undefined) });
  const albums = (collections.data ?? []).filter(c => c.kind === 'album');
  const [selected, setSelected] = useState<string[]>([]);
  const [listing, setListing] = useState(false);
  // `yukle` eski bağlantılar için; ikisi de aynı pencereyi açar.
  const [adding, setAdding] = useState(() => params.get('yeni') === '1' || params.get('yukle') === '1');

  const counts = useMissingCounts();
  const { data, isLoading, isError, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ['music', 'works', q, ethnos, status, lyrics, genre, page, albumId, artist?.id, sort, missing],
    queryFn: () => musicService.works({
      albumId: albumId || undefined, artistId: artist?.id, q: q || undefined, ethnos: ethnos || undefined, status: status || undefined,
      lyrics: lyrics === 'var' ? 'with' : lyrics === 'yok' ? 'without' : undefined, genre: genre || undefined, missing, sort, page: page - 1, size: PAGE_SIZE,
    }),
    placeholderData: keepPreviousData,
  });

  const ethnosName = (code: string) => dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code;
  const genreName = (code: string) => dict?.genres.find((g) => g.code === code)?.name_tr ?? code;

  const items = data?.items ?? [];

  // ── yan panel ──
  const save = useQuickSave();
  const [opened, setOpened] = useState<WorkSummary | null>(null);
  /** Sayfa sonunda öbür sayfaya geçilirken yön ve beklenen sayfa; sayfa gelince ilk ya da son şarkı açılır. */
  const [turning, setTurning] = useState<{ step: 1 | -1; page: number } | null>(null);
  const leaveRef = useRef<() => boolean>(() => true);
  const lastIndex = useRef(0);
  const pages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);
  const index = opened ? items.findIndex((w) => w.id === opened.id) : -1;
  const filterKey = JSON.stringify([q, ethnos, status, lyrics, genre, albumId, artist?.id, sort, missing]);
  useEffect(() => { lastIndex.current = 0; }, [filterKey]);
  useEffect(() => { if (index >= 0) lastIndex.current = index; }, [index, filterKey]);
  /** Düzenlenince süzgeçten düşen şarkının yerine sonraki kayar; sıra oradan sürer. */
  const target = (step: 1 | -1) => (index >= 0 ? index + step : step > 0 ? lastIndex.current : lastIndex.current - 1);
  const canMove = (step: 1 | -1) => !!items[target(step)] || (step > 0 ? page < pages : page > 1);
  const move = (step: 1 | -1) => {
    const next = items[target(step)];
    if (next) setOpened(next);
    else if (canMove(step)) { setTurning({ step, page: page + step }); setPage(page + step); }
  };
  useEffect(() => {
    if (!turning || turning.page !== page) return;
    if (isError) { setTurning(null); return; }
    if (!data || isPlaceholderData) return;
    const next = turning.step > 0 ? data.items[0] : data.items[data.items.length - 1];
    if (next) setOpened(next);
    setTurning(null);
  }, [turning, data, isError, isPlaceholderData, page]);
  // Süzülen son şarkılar da düzeltilince boş kalan sayfadan son dolu sayfaya dönülür.
  useEffect(() => {
    if (data && !isPlaceholderData && page > 1 && !data.items.length) patchRef.current({ sayfa: pages > 1 ? String(pages) : '' }, true);
  }, [data, isPlaceholderData, page, pages]);
  useEffect(() => {
    if (opened) document.querySelector(`[data-row-key="${opened.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [opened]);
  const openRow = (w: WorkSummary) => {
    if (!canEdit) navigate(workHref(w.id));
    else if (w.id !== opened?.id && (!opened || leaveRef.current())) setOpened(w);
  };

  const selection = items.filter(w => selected.includes(w.id));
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
      if (opened && workIds.includes(opened.id)) setOpened(null);
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar(`${workIds.length} şarkı silindi`, { variant: 'success' });
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });
  const hasFilters = FILTERS.some((k) => k !== 'sanatciAd' && !!params.get(k));
  const clearFilters = () => { setText(''); setArtistSearch(''); patch(Object.fromEntries(FILTERS.map((k) => [k, '']))); };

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

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 1.5 }} alignItems={{ md: 'center' }} flexWrap="wrap" useFlexGap>
        <TextField size="small" label="Ara" placeholder="Kiril ya da Latin harfle başlık" value={text} onChange={(e) => setText(e.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
          sx={{ minWidth: 220, flex: { md: '2 1 220px' } }} />
        <Autocomplete sx={{ minWidth: 170, flex: '1 1 170px' }} size="small" options={(people.data?.items ?? []).map((p) => ({ id: p.id, displayName: p.displayName }))}
          value={artist} getOptionLabel={(p) => p.displayName} getOptionKey={(p) => p.id} filterOptions={(x) => x}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onInputChange={(_, value, reason) => setArtistSearch(reason === 'input' ? value : '')}
          onChange={(_, p) => patch({ sanatci: p?.id ?? '', sanatciAd: p?.displayName ?? '' })}
          renderInput={(p) => <TextField {...p} label="Sanatçı" />} />
        <Autocomplete sx={{ minWidth: 170, flex: '1 1 170px' }} size="small" options={albums}
          value={albums.find((c) => c.id === albumId) ?? null} getOptionLabel={(c) => c.nameTr} getOptionKey={(c) => c.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_, c) => patch({ albumId: c?.id ?? '' })}
          renderInput={(p) => <TextField {...p} label="Albüm" />} />
        <Pick label="Halk" value={dict ? ethnos : ''} onChange={(v) => patch({ halk: v })}
          options={(dict?.ethnos ?? []).map((e) => [e.code, e.name_tr])} />
        <Pick label="Durum" value={status} onChange={(v) => patch({ durum: v })}
          options={(Object.keys(WORK_STATUS_LABEL) as WorkStatus[]).map((k) => [k, WORK_STATUS_LABEL[k]])} />
        {more ? (
          <>
            <Pick label="Kategori" value={dict ? genre : ''} onChange={(v) => patch({ kategori: v })}
              options={(dict?.genres ?? []).map((g) => [g.code, g.name_tr])} />
            <Pick label="Söz" value={lyrics} onChange={(v) => patch({ soz: v })} options={[['var', 'Sözlü'], ['yok', 'Sözsüz (Yalnız Müzik)']]} />
          </>
        ) : <Button size="small" startIcon={<TuneIcon />} onClick={() => setMore(true)}>Diğer Süzgeçler</Button>}
        {hasFilters ? <Button size="small" startIcon={<ClearIcon />} onClick={clearFilters}>Temizle</Button> : null}
      </Stack>

      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary">Eksikler:</Typography>
        {MISSING.filter((m) => m.kind === missing || (counts.data?.[m.kind] ?? 0) > 0).map((m) => (
          <Chip key={m.kind} label={`${m.label} · ${counts.data?.[m.kind] ?? 0}`} aria-pressed={m.kind === missing}
            color={m.kind === missing ? 'primary' : 'default'} variant={m.kind === missing ? 'filled' : 'outlined'}
            onClick={() => patch({ eksik: m.kind === missing ? '' : m.kind })} />
        ))}
        {counts.data && !Object.values(counts.data).some(Boolean) ? <Typography variant="body2">Yok</Typography> : null}
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" color="text.secondary" role="status">{isPlaceholderData ? 'Yükleniyor…' : data ? `${data.total} şarkı` : ''}</Typography>
        <TextField size="small" select label="Sırala" value={sort} sx={{ minWidth: 150 }} onChange={(e) => patch({ sirala: e.target.value === 'updated' ? 'updated' : '' })}>
          <MenuItem value="created">Son Eklenen</MenuItem>
          <MenuItem value="updated">Son Değişen</MenuItem>
        </TextField>
      </Stack>

      {isError ? <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => void refetch()}>Yeniden Dene</Button>}>{musicError(error, 'Şarkılar alınamadı')}</Alert> : null}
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
                <Typography variant="body2" color="text.secondary" noWrap>
                  {[w.artists?.map((a) => a.name).join(', '), w.ethnosCode && ethnosName(w.ethnosCode), ...w.genres.slice(0, 2).map(genreName)].filter(Boolean).join(' · ')}
                </Typography>
              </Box>
              </Stack>
            ),
          },
          {
            id: 'missing',
            label: 'Eksikler',
            render: (w) => {
              const gaps = gapsOf(w);
              return gaps.length ? (
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {gaps.map((g) => <Chip key={g} size="small" variant="outlined" label={g} sx={{ height: 24 }} />)}
                </Stack>
              ) : (
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <CheckCircleIcon fontSize="small" color="success" /><Typography variant="body2" color="text.secondary">Tamam</Typography>
                </Stack>
              );
            },
          },
          {
            id: 'live',
            label: 'Yayın',
            width: 150,
            render: (w) => (canRights && w.status !== 'archived' ? (
              <Box onClick={(e) => e.stopPropagation()} sx={{ width: 'fit-content' }}>
                <QuickPublish summary={w} />
                {w.status === 'unpublished' ? <Typography variant="caption" color="warning.dark" display="block">{WORK_STATUS_LABEL.unpublished}</Typography> : null}
              </Box>
            ) : <WorkStatusChip status={w.status} />),
          },
          ...(sort === 'updated' ? [{ id: 'updated', label: 'Son Değişiklik', hideOnMobile: true, render: (w: WorkSummary) => fmtDate(w.updatedAt) }] : []),
          {
            id: 'open',
            label: '',
            hideOnMobile: true,
            width: 90,
            render: (w) => (
              <Stack direction="row" onClick={(e) => e.stopPropagation()}>
                <Tooltip title="Telefon Önizlemesi">
                  <IconButton size="small" component={RouterLink} to={workHref(w.id, 'onizleme')} aria-label={`${w.title}: telefon önizlemesi`}>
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
        ] as DataTableColumn<WorkSummary>[]).filter((c) => !opened || c.id === 'title' || c.id === 'missing')}
        activeRowKey={opened?.id}
        data={items}
        loading={isLoading}
        getRowKey={(w) => w.id}
        onRowClick={openRow}
        getRowHref={(w) => `${worksHref}/${w.id}`}
        pagination={data && data.total > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total: data.total, onPageChange: (n) => { setPage(n); window.scrollTo({ top: 0 }); } } : undefined}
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
        <QuickEditPanel work={index >= 0 ? items[index] : opened} listed={index >= 0} leaveRef={leaveRef} onSave={save}
          position={index >= 0 && data ? `${(page - 1) * PAGE_SIZE + index + 1} / ${data.total}` : undefined}
          hasPrev={canMove(-1)} hasNext={canMove(1)} loading={turning !== null} onMove={move} onClose={() => setOpened(null)} />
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

/** Satırda gösterilen eksikler; adlar üstteki süzgeçlerle aynı. Sözsüz müzik de yayınlandığı için "Söz Yok" eksik sayılmaz. */
const gapsOf = (w: WorkSummary) => {
  const label = (kind: MissingKind) => MISSING.find((m) => m.kind === kind)!.label;
  return [
    !w.artists?.length && label('artist'),
    !w.coverId && !w.coverUrl && label('cover'),
    !w.ethnosCode && label('ethnos'),
    !w.hasAudio && (w.processing ? 'Ses İşleniyor' : label('audio')),
    w.hasLyrics && !w.lyricsPublished && label('lyrics_unpublished'),
  ].filter((x): x is string => !!x);
};

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <TextField size="small" select label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 140 }}>
      <MenuItem value="">Hepsi</MenuItem>
      {options.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
    </TextField>
  );
}
