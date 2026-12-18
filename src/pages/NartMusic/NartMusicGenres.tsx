import { useDeferredValue, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, Link, Pagination,
  Paper, Stack, TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SearchIcon from '@mui/icons-material/Search';
import { ConfirmDialog } from '../../components/Actions';
import { PageContainer, PageHeader } from '../../components/Page';
import { StatCard } from '../../components/Data';
import { musicError, musicService, type MusicGenre, type WorkSummary } from '../../services/musicService';
import { useMusicCaps, WorkStatusChip } from './musicUi';

const SIZE = 50;

/**
 * NartMusic › Kategoriler: Mahalli Qafeler, Şeşenler, Ağıt... Yayında şarkısı olan kategori uygulamada Gözat kartı olur,
 * iki ya da daha çok yayında şarkısı olan Keşfet'te kendi bölümüyle de görünür. Boş kategori uygulamada görünmez.
 */
export default function NartMusicGenres() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const { data = [], isLoading, error } = useQuery({ queryKey: ['music', 'genres'], queryFn: musicService.genres });
  const [code, setCode] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('');
  const filtered = filter.trim()
    ? data.filter((g) => g.nameTr.toLocaleLowerCase('tr').includes(filter.trim().toLocaleLowerCase('tr')))
    : data;
  const current = data.find((g) => g.code === code) ?? filtered[0] ?? data[0] ?? null;
  const visibleCount = data.filter((g) => g.publishedWorks > 0).length;
  const emptyCount = data.filter((g) => g.works === 0).length;
  const reorderingBlocked = !!filter.trim();

  const reorder = useMutation({
    mutationFn: musicService.reorderGenres,
    onSuccess: (list) => { qc.setQueryData(['music', 'genres'], list); qc.invalidateQueries({ queryKey: ['music', 'dictionaries'] }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const move = (i: number, d: -1 | 1) => {
    const codes = data.map((g) => g.code);
    [codes[i], codes[i + d]] = [codes[i + d], codes[i]];
    reorder.mutate(codes);
  };

  return (
    <PageContainer>
      <PageHeader
        title="Kategoriler"
        subtitle="Şarkıları türüne göre gruplayın. Yayında şarkısı olan kategori uygulamada Gözat bölümünde kart olur; boş kategori görünmez."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Kategoriler' }]}
        actions={canEdit ? <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Kategori Ekle</Button> : undefined}
      />

      {data.length > 0 ? (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, mb: 2.5 }}>
          <StatCard title="Toplam Kategori" value={data.length} loading={isLoading} />
          <StatCard title="Uygulamada Görünen" value={visibleCount} subtitle="Yayında şarkısı olan" color="success" loading={isLoading} />
          <StatCard title="Boş Kategori" value={emptyCount} subtitle="Şarkı eklenince görünür" color={emptyCount ? 'warning' : 'primary'} loading={isLoading} />
        </Box>
      ) : null}

      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Kategoriler alınamadı')}</Alert> : null}

      {!isLoading && !error && data.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 2 }}>
          <CategoryOutlinedIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>Henüz kategori yok</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Mahalli Qafeler, Şeşenler veya Ağıt gibi ilk kategoriyi ekleyerek şarkıları gruplayın.
          </Typography>
          {canEdit ? <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Kategori Ekle</Button> : null}
        </Paper>
      ) : null}

      {data.length > 0 ? (
        <Paper variant="outlined" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(290px, 350px) 1fr' }, overflow: 'hidden', borderRadius: 2 }}>
          <Box sx={(t) => ({ borderRight: { md: `1px solid ${t.palette.divider}` }, borderBottom: { xs: `1px solid ${t.palette.divider}`, md: 'none' }, display: 'flex', flexDirection: 'column' })}>
            <Box sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
              <TextField
                size="small"
                fullWidth
                placeholder="Kategori ara…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>
            <Box sx={{ py: 0.75, maxHeight: { md: 640 }, overflowY: 'auto' }}>
              {filtered.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 3, textAlign: 'center' }}>
                  Aramanıza uyan kategori yok.
                </Typography>
              ) : filtered.map((g) => {
                const i = data.findIndex((x) => x.code === g.code);
                const on = current?.code === g.code;
                return (
                  <Box key={g.code} role="button" tabIndex={0} aria-pressed={on} onClick={() => setCode(g.code)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCode(g.code); } }}
                    sx={{
                      display: 'flex', alignItems: 'center', gap: 1, pl: 1.5, pr: 1, py: 1.1, cursor: 'pointer', borderLeft: 3,
                      borderColor: on ? 'primary.main' : 'transparent',
                      bgcolor: on ? (t) => alpha(t.palette.primary.main, 0.08) : 'transparent',
                      transition: 'background-color .12s',
                      '&:hover': { bgcolor: (t) => alpha(t.palette.primary.main, on ? 0.12 : 0.04) },
                    }}>
                    <Box sx={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                      bgcolor: g.publishedWorks > 0 ? 'success.main' : 'text.disabled',
                      opacity: g.publishedWorks > 0 ? 1 : 0.45,
                    }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={on ? 700 : 600} noWrap>{g.nameTr}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {g.works === 0 ? 'Şarkı yok' : `${g.works} şarkı · ${g.publishedWorks} yayında`}
                      </Typography>
                    </Box>
                    <Chip size="small" label={g.works} sx={{ height: 20, minWidth: 28, fontSize: 11, fontWeight: 700 }} />
                    {canEdit && !reorderingBlocked ? (
                      <Stack direction="row" onClick={(e) => e.stopPropagation()}>
                        <IconButton size="small" aria-label={`${g.nameTr}: yukarı taşı`} disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)} sx={{ p: 0.25 }}>
                          <ArrowUpwardIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                        <IconButton size="small" aria-label={`${g.nameTr}: aşağı taşı`} disabled={i === data.length - 1 || reorder.isPending} onClick={() => move(i, 1)} sx={{ p: 0.25 }}>
                          <ArrowDownwardIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Stack>
                    ) : null}
                  </Box>
                );
              })}
            </Box>
          </Box>
          <Box sx={{ minWidth: 0, p: 3 }}>
            {current ? <GenreDetail key={current.code} genre={current} canEdit={canEdit} onDeleted={() => setCode(null)} /> : null}
          </Box>
        </Paper>
      ) : null}

      {adding ? <GenreDialog onClose={() => setAdding(false)} onSaved={(g) => { setAdding(false); setCode(g.code); }} /> : null}
    </PageContainer>
  );
}

function GenreDetail({ genre, canEdit, onDeleted }: { genre: MusicGenre; canEdit: boolean; onDeleted: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [page, setPage] = useState(1);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());

  const { data, isLoading, error } = useQuery({
    queryKey: ['music', 'works', 'genre', genre.code, page],
    queryFn: () => musicService.works({ genre: genre.code, page: page - 1, size: SIZE }),
  });
  useEffect(() => { if (data && page > 1 && data.items.length === 0) setPage(page - 1); }, [data, page]);
  const { data: found } = useQuery({
    queryKey: ['music', 'works', 'pick', term],
    queryFn: () => musicService.works({ q: term || undefined, size: 20 }),
    enabled: canEdit,
  });
  const options = (found?.items ?? []).filter((w) => w.status !== 'archived' && !w.genres.includes(genre.code));

  const change = useMutation({
    mutationFn: ({ work, add }: { work: WorkSummary; add: boolean }) => musicService.setGenreWorks(genre.code, [work.id], add),
    onSuccess: (_, { work, add }) => {
      qc.invalidateQueries({ queryKey: ['music', 'works'] });
      qc.invalidateQueries({ queryKey: ['music', 'work', work.id] });
      qc.invalidateQueries({ queryKey: ['music', 'genres'] });
      enqueueSnackbar(add ? `"${work.title}" eklendi` : `"${work.title}" kategoriden çıkarıldı`, { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteGenre(genre.code),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Kategori silindi', { variant: 'success' });
      onDeleted();
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} spacing={1.5} sx={{ mb: 2.5, pb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography variant="h6" fontWeight={700}>{genre.nameTr}</Typography>
            <Chip size="small" variant="outlined" color={genre.publishedWorks > 0 ? 'success' : 'default'}
              label={genre.publishedWorks > 0 ? 'Uygulamada Görünüyor' : 'Uygulamada Görünmüyor'} />
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {genre.nameEn ? `İngilizce ad: ${genre.nameEn} · ` : ''}{genre.works} şarkı, {genre.publishedWorks} yayında
          </Typography>
        </Box>
        {canEdit ? (
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setRenaming(true)}>Adını Değiştir</Button>
            <Button size="small" variant="outlined" color="error" onClick={() => setConfirmDelete(true)}>Sil</Button>
          </Stack>
        ) : null}
      </Stack>

      {canEdit ? (
        <Autocomplete<WorkSummary> size="small" sx={{ mb: 1 }} options={options} filterOptions={(x) => x} value={null} blurOnSelect={false}
          getOptionLabel={(w) => w.title} isOptionEqualToValue={(a, b) => a.id === b.id} inputValue={q} onInputChange={(_, v) => setQ(v)}
          renderOption={(p, w) => <li {...p} key={w.id}>{w.title}</li>} noOptionsText="Eklenecek şarkı bulunamadı"
          onChange={(_, w) => { if (w) change.mutate({ work: w, add: true }); setQ(''); }}
          renderInput={(p) => <TextField {...p} label="Şarkı ekle" placeholder="Şarkı adı yazın" />} />
      ) : null}
      {canEdit ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          Birden çok şarkıyı aynı anda eklemek için <Link component={RouterLink} to="/music/works">Şarkılar</Link> sayfasında işaretleyin.
        </Typography>
      ) : null}

      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Şarkılar alınamadı')}</Alert> : null}
      {data && data.total === 0 ? (
        <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: 'action.hover', borderStyle: 'dashed' }}>
          <Typography variant="body2" color="text.secondary">Bu kategoride henüz şarkı yok. Yukarıdan şarkı arayıp ekleyebilirsiniz.</Typography>
        </Paper>
      ) : null}
      {data && data.items.length > 0 ? (
        <Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: 1.5 }}>
          {data.items.map((w, idx) => (
            <Stack
              key={w.id}
              direction="row"
              alignItems="center"
              spacing={1.5}
              sx={{
                px: 1.5, py: 1,
                borderTop: idx ? 1 : 0,
                borderColor: 'divider',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Avatar variant="rounded" src={w.coverUrl} alt="" sx={{ width: 34, height: 34, bgcolor: 'action.hover', color: 'text.secondary', flexShrink: 0 }}>
                <MusicNoteIcon fontSize="small" />
              </Avatar>
              <Link component={RouterLink} to={`/music/works/${w.id}`} color="inherit" underline="hover" fontWeight={500} noWrap sx={{ flex: 1, minWidth: 0 }}>
                {w.title}
              </Link>
              <WorkStatusChip status={w.status} />
              <Tooltip title="Yeni Sekmede Aç">
                <IconButton size="small" component={RouterLink} to={`/music/works/${w.id}`} target="_blank" rel="noopener" aria-label={`${w.title}: yeni sekmede aç`}>
                  <OpenInNewIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {canEdit ? (
                <Tooltip title="Kategoriden Çıkar">
                  <IconButton size="small" color="error" aria-label={`${w.title}: kategoriden çıkar`} disabled={change.isPending} onClick={() => change.mutate({ work: w, add: false })}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Stack>
          ))}
        </Paper>
      ) : null}
      {data && data.total > SIZE ? (
        <Pagination sx={{ mt: 2 }} size="small" count={Math.ceil(data.total / SIZE)} page={page} onChange={(_, p) => setPage(p)} />
      ) : null}

      {renaming ? <GenreDialog genre={genre} onClose={() => setRenaming(false)} onSaved={() => setRenaming(false)} /> : null}
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => remove.mutate()} title="Kategoriyi Sil"
        message={`"${genre.nameTr}" kategorisi silinsin mi? Şarkılar silinmez, yalnız bu kategoriden çıkar.`} confirmText="Sil" severity="error"
        loading={remove.isPending} />
    </>
  );
}

function GenreDialog({ genre, onClose, onSaved }: { genre?: MusicGenre; onClose: () => void; onSaved: (g: MusicGenre) => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [tr, setTr] = useState(genre?.nameTr ?? '');
  const [en, setEn] = useState(genre?.nameEn ?? '');
  const save = useMutation({
    mutationFn: () => {
      const input = { nameTr: tr.trim(), nameEn: en.trim() || null };
      return genre ? musicService.updateGenre(genre.code, input) : musicService.createGenre(input);
    },
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['music', 'genres'] });
      qc.invalidateQueries({ queryKey: ['music', 'dictionaries'] });
      enqueueSnackbar(genre ? 'Ad değiştirildi' : 'Kategori eklendi', { variant: 'success' });
      onSaved(g);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={(e) => { e.preventDefault(); if (tr.trim() && !save.isPending) save.mutate(); }}>
        <DialogTitle>{genre ? 'Kategorinin Adını Değiştir' : 'Yeni Kategori'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Ad (Türkçe)" required autoFocus value={tr} onChange={(e) => setTr(e.target.value)} inputProps={{ maxLength: 80 }} />
            <TextField label="Ad (İngilizce)" value={en} onChange={(e) => setEn(e.target.value)} inputProps={{ maxLength: 80 }}
              helperText="Boş bırakılırsa Türkçe adı gösterilir" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="contained" disabled={!tr.trim() || save.isPending}>{genre ? 'Kaydet' : 'Ekle'}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
