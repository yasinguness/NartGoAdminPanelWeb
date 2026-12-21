import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, InputAdornment, LinearProgress, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader,
  Stack, TextField, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { COLLECTION_STATUS_LABEL, musicError, musicService, type MusicCollection } from '../../services/musicService';

/** Şarkının elle eklenebileceği listeler: halk kartı ve etiket kuralıyla dolan liste dışında hepsi. */
const canAdd = (c: MusicCollection) => c.selection === 'manual' && (!!c.parentId || !c.ethnosCode);

/**
 * Oynatma listesi seçimi (Şarkı Ekle ve Albüm Yükle): birden çok liste ve albüm işaretlenir, yeni liste yerinde açılır.
 * Şarkı kaydedilince seçilen her listenin sonuna eklenir.
 */
export default function ListPicker({ value, onChange, disabled, withAlbums = true }: {
  value: string[]; onChange: (ids: string[]) => void; disabled?: boolean; withAlbums?: boolean;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data, isLoading, error } = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const [q, setQ] = useState('');
  const [name, setName] = useState('');

  const all = useMemo(() => (data ?? []).filter((c) => canAdd(c) && (withAlbums || c.kind !== 'album')), [data, withAlbums]);
  const parentName = (c: MusicCollection) => data?.find((p) => p.id === c.parentId)?.nameTr;
  const term = q.trim().toLocaleLowerCase('tr');
  const shown = all.filter((c) => !term
    || [c.nameTr, c.nameNative, c.nameEn, c.artistName].some((n) => n?.toLocaleLowerCase('tr').includes(term)));
  const lists = shown.filter((c) => c.kind !== 'album');
  const albums = shown.filter((c) => c.kind === 'album');

  const create = useMutation({
    mutationFn: () => musicService.createCollection({
      parentId: null, ethnosCode: null, nameTr: name.trim(), selection: 'manual', status: 'draft', showOnHome: false,
    }),
    onSuccess: (d) => {
      qc.setQueryData<MusicCollection[]>(['music', 'collections'], (old) => [...(old ?? []), d.collection]);
      onChange([...value, d.collection.id]);
      setName('');
      setQ('');
    },
    onError: (e) => enqueueSnackbar(musicError(e, 'Liste oluşturulamadı'), { variant: 'error' }),
  });

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const row = (c: MusicCollection) => {
    const on = value.includes(c.id);
    const detail = [c.kind === 'album' ? c.artistName : parentName(c), `${c.itemCount} şarkı`,
      c.status !== 'published' ? COLLECTION_STATUS_LABEL[c.status] : ''].filter(Boolean).join(' · ');
    return (
      <ListItemButton key={c.id} dense disabled={disabled} onClick={() => toggle(c.id)} role="checkbox" aria-checked={on}>
        <ListItemIcon sx={{ minWidth: 36 }}><Checkbox edge="start" size="small" checked={on} tabIndex={-1} disableRipple /></ListItemIcon>
        <ListItemText primary={c.nameTr} secondary={detail} primaryTypographyProps={{ noWrap: true }} secondaryTypographyProps={{ noWrap: true }} />
      </ListItemButton>
    );
  };
  const header = (text: string) => <ListSubheader sx={{ lineHeight: '32px' }}>{text}</ListSubheader>;

  return (
    <Stack spacing={1.5}>
      {value.length > 0 ? (
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
          {value.map((id) => {
            const c = all.find((x) => x.id === id);
            return c ? <Chip key={id} size="small" color="primary" variant="outlined" label={c.nameTr} disabled={disabled} onDelete={() => toggle(id)} /> : null;
          })}
        </Stack>
      ) : null}
      {error ? <Alert severity="error">{musicError(error, 'Listeler alınamadı')}</Alert> : null}
      {isLoading ? <LinearProgress /> : null}
      {all.length > 8 ? (
        <TextField size="small" placeholder="Liste ara" value={q} disabled={disabled} onChange={(e) => setQ(e.target.value)}
          inputProps={{ 'aria-label': 'Liste ara' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      ) : null}
      {all.length > 0 ? (
        <Box sx={{ maxHeight: 260, overflowY: 'auto', border: 1, borderColor: 'divider', borderRadius: 1.5 }}>
          {lists.length ? <List dense disablePadding subheader={header('Listeler')}>{lists.map(row)}</List> : null}
          {albums.length ? <List dense disablePadding subheader={header('Albümler')}>{albums.map(row)}</List> : null}
          {!shown.length ? <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Aramanıza uyan liste yok.</Typography> : null}
        </Box>
      ) : !isLoading && !error ? (
        <Typography variant="body2" color="text.secondary">Henüz elle doldurulan liste yok. Aşağıdan ilkini oluşturabilirsiniz.</Typography>
      ) : null}
      <Stack direction="row" spacing={1}>
        <TextField size="small" fullWidth label="Yeni liste" value={name} disabled={disabled || create.isPending} inputProps={{ maxLength: 120 }}
          helperText="Taslak olarak açılır; Listeler sayfasından yayına alırsınız"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (name.trim() && !create.isPending) create.mutate(); } }} />
        <Button sx={{ height: 40, flexShrink: 0 }} disabled={disabled || !name.trim() || create.isPending} onClick={() => create.mutate()}>Oluştur</Button>
      </Stack>
    </Stack>
  );
}
