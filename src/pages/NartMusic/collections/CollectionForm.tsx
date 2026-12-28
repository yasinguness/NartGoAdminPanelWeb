import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Drawer, FormControlLabel, IconButton, MenuItem, Stack, Switch, TextField, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { askConfirm } from '../../../components/Feedback';
import { musicError, musicService, type CollectionDetail, type CollectionInput, type MusicCollection, type Person } from '../../../services/musicService';
import { resolvePerson } from '../audioTags';
import { useDictionaries } from '../musicUi';
import PersonField from '../PersonField';
import CoverField from './CoverField';
import { isAlbum, isEthnosPage, toInput } from './collectionModel';

const languageOf = (ethnos: string) => {
  const low = ethnos.toLocaleLowerCase('tr');
  const vowel = [...low].reverse().find((ch) => 'aeıioöuü'.includes(ch)) ?? 'e';
  const hard = 'fstkçşhp'.includes(low.slice(-1));
  return `${ethnos}${hard ? 'ç' : 'c'}${'aıou'.includes(vowel) ? 'a' : 'e'}`;
};

/** Albümün, listenin ya da halk sayfasının bilgileri: yandan açılır, tek Kaydet ile gider. Yayın durumu burada değişmez. */
export default function CollectionForm({ collection: c, ethnosPages, canEdit, onClose, onSaved, onDirty }: {
  collection: MusicCollection; ethnosPages: MusicCollection[]; canEdit: boolean;
  onClose: () => void; onSaved: (d: CollectionDetail) => void; onDirty: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const album = isAlbum(c);
  const ethnosPage = isEthnosPage(c);
  const [saved] = useState(() => toInput(c));
  const [f, setF] = useState<CollectionInput>(saved);
  const [savedArtist] = useState<Person | string | null>(() => (c.artistId ? { id: c.artistId, displayName: c.artistName ?? '', creditCount: 0 } : null));
  const [artist, setArtist] = useState(savedArtist);
  const [coverBusy, setCoverBusy] = useState(false);
  const set = (patch: Partial<CollectionInput>) => setF((x) => ({ ...x, ...patch }));

  const dirty = JSON.stringify(f) !== JSON.stringify(saved) || artist !== savedArtist;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);

  const yearBad = !!f.releaseYear && (f.releaseYear < 1800 || f.releaseYear > 2100);
  const invalid = !f.nameTr.trim() || yearBad || (ethnosPage && !f.ethnosCode) || (f.selection === 'tag_rule' && !f.rule?.genres?.length);

  const save = useMutation({
    mutationFn: async () => musicService.updateCollection(c.id, {
      ...f, status: c.status, artistId: album ? await resolvePerson(artist, new Map()) : null,
      rule: f.selection === 'tag_rule' ? { ...f.rule, ethnos: f.ethnosCode } : null,
    }),
    onSuccess: (d) => {
      // Albüm kapağı şarkılara da yazılır, yazılan sanatçı yeni açılmış olabilir.
      if (album) ['persons', 'works', 'work', 'works-missing'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      enqueueSnackbar('Kaydedildi', { variant: 'success' });
      onSaved(d);
    },
  });
  const busy = save.isPending || coverBusy;
  const close = async () => {
    if (busy) return;
    if (dirty && !await askConfirm({ title: 'Değişiklikler kaydedilmedi', message: 'Bu panelde yaptığınız değişiklikler kaybolacak.', confirmText: 'Kaydetmeden Kapat', danger: true })) return;
    onClose();
  };

  const ro = !canEdit;
  const ethnosName = dict?.ethnos.find((e) => e.code === f.ethnosCode)?.name_tr;
  const title = `${album ? 'Albüm' : ethnosPage ? 'Halk Sayfası' : 'Liste'} Bilgileri`;

  return (
    <Drawer anchor="right" open onClose={() => void close()} sx={{ zIndex: (t) => t.zIndex.modal }}
      PaperProps={{ role: 'dialog', 'aria-label': title, sx: { width: { xs: '100%', sm: 520 } } }}>
      <Stack direction="row" alignItems="center" sx={{ px: 3, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>{title}</Typography>
        <IconButton aria-label="Kapat" onClick={() => void close()}><CloseIcon /></IconButton>
      </Stack>
      <Stack spacing={3} sx={{ p: 3, flex: 1, overflowY: 'auto' }}>
        <Stack spacing={2}>
          <TextField size="small" label="Ad" value={f.nameTr} required disabled={ro} inputProps={{ maxLength: 120 }} onChange={(e) => set({ nameTr: e.target.value })} />
          {album ? (
            <>
              <PersonField label="Albüm Sanatçısı" value={artist} onChange={setArtist} disabled={ro} helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
              <TextField size="small" label="Yıl" type="number" value={f.releaseYear ?? ''} disabled={ro} error={yearBad} helperText={yearBad ? '1800 ile 2100 arasında olmalı' : undefined}
                sx={{ width: 160 }} inputProps={{ min: 1800, max: 2100 }} onChange={(e) => set({ releaseYear: e.target.value ? Number(e.target.value) : null })} />
              <TextField size="small" label="Açıklama" multiline minRows={3} maxRows={10} value={f.description ?? ''} disabled={ro} inputProps={{ maxLength: 4000 }}
                onChange={(e) => set({ description: e.target.value })} />
            </>
          ) : null}
          {ethnosPage ? (
            <TextField size="small" select label="Halk" required value={dict ? f.ethnosCode ?? '' : ''} disabled={ro} onChange={(e) => set({ ethnosCode: e.target.value })}>
              {(dict?.ethnos ?? []).map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
            </TextField>
          ) : null}
          {f.parentId ? (
            <TextField size="small" select label="Halk Sayfası" value={ethnosPages.some((p) => p.id === f.parentId) ? f.parentId : ''} disabled={ro}
              onChange={(e) => set({ parentId: e.target.value, ethnosCode: ethnosPages.find((p) => p.id === e.target.value)?.ethnosCode ?? null })}>
              {ethnosPages.map((p) => <MenuItem key={p.id} value={p.id}>{p.nameTr}</MenuItem>)}
            </TextField>
          ) : null}
        </Stack>

        <CoverField value={f.coverAssetId ?? null} name={f.nameTr} kind={album ? 'album' : ethnosPage ? 'ethnos' : 'list'} disabled={ro}
          onBusy={setCoverBusy} onChange={(coverAssetId) => set({ coverAssetId })} />

        {!album ? (
          <Stack spacing={2}>
            <TextField size="small" select label="Şarkılar" value={f.selection} disabled={ro}
              onChange={(e) => set({ selection: e.target.value as CollectionInput['selection'], rule: e.target.value === 'tag_rule' ? f.rule ?? { genres: [] } : saved.rule })}
              helperText={f.selection === 'manual' ? 'Şarkıları ve sırasını siz seçersiniz.' : 'Kategorideki yayındaki şarkılar alfabetik sırayla kendiliğinden görünür.'}>
              <MenuItem value="manual">Elle seçilsin</MenuItem>
              <MenuItem value="tag_rule">Kategoriye göre dolsun</MenuItem>
            </TextField>
            {f.selection === 'tag_rule' ? (
              <Autocomplete multiple size="small" disabled={ro} options={dict?.genres.map((g) => g.code) ?? []} value={f.rule?.genres ?? []}
                getOptionLabel={(code) => dict?.genres.find((g) => g.code === code)?.name_tr ?? code}
                onChange={(_, genres) => set({ rule: { ...f.rule, genres } })}
                renderInput={(p) => <TextField {...p} label="Kategoriler" helperText={f.ethnosCode ? 'Yalnız bağlı olduğu halkın şarkıları gelir' : undefined} />} />
            ) : null}
            {c.selection === 'manual' && f.selection === 'tag_rule' && c.itemCount > 0
              ? <Alert severity="warning">Kaydedince elle seçilmiş {c.itemCount} şarkı listeden çıkar.</Alert> : null}
          </Stack>
        ) : null}

        {!ethnosPage ? (
          <Box>
            <FormControlLabel label="Keşfet’te şarkılarıyla ayrı bölüm olsun" control={
              <Switch checked={f.showOnHome} disabled={ro} onChange={(_, showOnHome) => set({ showOnHome })} />
            } />
            <Typography variant="body2" color="text.secondary">
              {f.showOnHome ? `${album ? 'Albümler' : 'Listeler'} bölümündeki kartına ek olarak kendi bölümünü de alır.` : `Yalnız ${album ? 'Albümler' : 'Listeler'} bölümünde kart olur.`}
            </Typography>
          </Box>
        ) : null}

        <Stack spacing={2}>
          <Typography variant="subtitle2">Diğer Dillerde Ad</Typography>
          <TextField size="small" label={`${ethnosName ? languageOf(ethnosName) : 'Kendi dilinde'} (Kiril)`} value={f.nameNative ?? ''} disabled={ro}
            inputProps={{ maxLength: 120, style: { fontFamily: '"Inter Tight", "Noto Sans", sans-serif' } }} onChange={(e) => set({ nameNative: e.target.value })} />
          <TextField size="small" label="İngilizce" value={f.nameEn ?? ''} disabled={ro} inputProps={{ maxLength: 120 }} onChange={(e) => set({ nameEn: e.target.value })} />
        </Stack>
      </Stack>
      <Box sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        {save.isError ? <Alert severity="error" sx={{ mb: 1.5 }}>{musicError(save.error, 'Kaydedilemedi')}</Alert> : null}
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button disabled={busy} onClick={() => void close()}>{canEdit ? 'Vazgeç' : 'Kapat'}</Button>
          {canEdit ? <Button variant="contained" disabled={busy || invalid || !dirty} onClick={() => save.mutate()}>{save.isPending ? 'Kaydediliyor…' : 'Kaydet'}</Button> : null}
        </Stack>
      </Box>
    </Drawer>
  );
}
