import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, List, ListItemButton, ListItemIcon, ListItemText,
  ListSubheader, MenuItem, Radio, Stack, TextField, Typography,
} from '@mui/material';
import { musicError, musicService, type QuickEditInput, type SongArtist } from '../../services/musicService';
import ArtistField from './ArtistField';
import { ImageSlot } from './ImageSlot';
import { useDictionaries, useMusicCaps } from './musicUi';

const NONE = 'none';

type Target = { kind: 'genre' | 'collection'; id: string; name: string };

/** Seçilen şarkıların sanatçısını, halkını ve kapağını topluca değiştirir; bir kategoriye ya da elle düzenlenen listeye ekler. */
export default function AddToListDialog({ workIds, onClose, onDone }: { workIds: string[]; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [target, setTarget] = useState<Target | null>(null);
  const [name, setName] = useState('');
  const [artists, setArtists] = useState<SongArtist[]>([]);
  const [typed, setTyped] = useState('');
  const [ethnos, setEthnos] = useState('');
  const [cover, setCover] = useState<{ id: string; url: string | null } | null>(null);
  const { data: dict } = useDictionaries();
  const edit: QuickEditInput = {
    ...(artists.length ? { artistIds: artists.map((a) => a.id) } : {}),
    ...(cover ? { coverAssetId: cover.id } : {}),
    ...(ethnos ? { ethnosCode: ethnos === NONE ? '' : ethnos } : {}),
  };
  const edits = Object.keys(edit).length > 0;
  const { canCatalog } = useMusicCaps();
  const genres = useQuery({ queryKey: ['music', 'genres'], queryFn: musicService.genres });
  const collections = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const lists = (collections.data ?? []).filter((c) => (c.parentId || !c.ethnosCode) && c.selection === 'manual');

  const create = useMutation({
    mutationFn: () => musicService.createGenre({ nameTr: name.trim() }),
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['music', 'genres'] });
      qc.invalidateQueries({ queryKey: ['music', 'dictionaries'] });
      setTarget({ kind: 'genre', id: g.code, name: g.nameTr });
      setName('');
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const apply = useMutation({
    mutationFn: async (t: Target | null) => {
      if (edits) await musicService.quickEdit(workIds, edit);
      if (!t) return;
      if (t.kind === 'genre') { await musicService.setGenreWorks(t.id, workIds, true); return; }
      const { items } = await musicService.collection(t.id);
      const old = items.map((i) => i.workId);
      await musicService.setCollectionItems(t.id, [...old, ...workIds.filter((id) => !old.includes(id))]);
    },
    onSuccess: (_, t) => {
      enqueueSnackbar(t && !edits ? `${workIds.length} şarkı "${t.name}" içine eklendi` : `${workIds.length} şarkı güncellendi`, { variant: 'success' });
      onDone();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['music'] }),
  });

  const item = (t: Target, secondary: string) => {
    const on = target?.kind === t.kind && target.id === t.id;
    return (
      <ListItemButton key={`${t.kind}-${t.id}`} selected={on} onClick={() => setTarget(on ? null : t)} dense>
        <ListItemIcon sx={{ minWidth: 36 }}><Radio edge="start" size="small" checked={on} tabIndex={-1} disableRipple /></ListItemIcon>
        <ListItemText primary={t.name} secondary={secondary} />
      </ListItemButton>
    );
  };
  const error = genres.error ?? collections.error;

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{workIds.length} Şarkıyı Düzenle</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {genres.isLoading || collections.isLoading ? <LinearProgress /> : null}
        {error ? <Alert severity="error">{musicError(error, 'Listeler alınamadı')}</Alert> : null}
        <Stack spacing={2} sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary">Boş bıraktığınız alan şarkılarda değişmez.</Typography>
          <ArtistField value={artists} onChange={setArtists} onTyped={setTyped} helperText="Seçilen şarkıların şimdiki sanatçısının yerine geçer" />
          <TextField select size="small" label="Halk" value={ethnos} onChange={(e) => setEthnos(e.target.value)}>
            <MenuItem value="">Değiştirme</MenuItem>
            {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
            <MenuItem value={NONE}>Halk bilgisini kaldır</MenuItem>
          </TextField>
          <ImageSlot label="Kapak" hint="Seçilen bütün şarkılara konur" url={cover?.url} assetId={cover?.id} ratio="1 / 1" width={72}
            onChange={(id, url) => setCover(id ? { id, url } : null)} />
        </Stack>
        {canCatalog ? <><List subheader={<ListSubheader>Kategoriye Ekle</ListSubheader>}>
          {genres.data?.map((g) => item({ kind: 'genre', id: g.code, name: g.nameTr }, `${g.works} şarkı`))}
        </List>
        <Stack direction="row" spacing={1} sx={{ px: 2, pb: 1.5 }} component="form"
          onSubmit={(e) => { e.preventDefault(); if (name.trim() && !create.isPending) create.mutate(); }}>
          <TextField size="small" fullWidth label="Yeni kategori" value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 80 }} />
          <Button type="submit" disabled={!name.trim() || create.isPending}>Oluştur</Button>
        </Stack>
        {lists.length > 0 ? (
          <List subheader={<ListSubheader>Listeye Ekle</ListSubheader>}>
            {lists.map((c) => item({ kind: 'collection', id: c.id, name: c.nameTr }, `${c.itemCount} şarkı`))}
          </List>
        ) : null}</> : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={(!target && !edits) || !!typed.trim() || apply.isPending} onClick={() => apply.mutate(target)}>Uygula</Button>
      </DialogActions>
    </Dialog>
  );
}
