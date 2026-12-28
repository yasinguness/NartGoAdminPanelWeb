import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField,
} from '@mui/material';
import { musicError, musicService, type MusicCollection } from '../../../services/musicService';
import { useDictionaries } from '../musicUi';
import { collectionHref } from './collectionModel';

export type NewListPlace = 'discover' | 'ethnos' | 'ethnosPage';

/** Yeni liste: yalnız ad ve yeri sorulur. Taslak açılır; kapak, şarkılar ve yayın açılan sayfada. */
export default function NewListDialog({ place: firstPlace, parentId: firstParent, ethnosPages, onClose }: {
  place: NewListPlace; parentId?: string; ethnosPages: MusicCollection[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: dict } = useDictionaries();
  const [place, setPlace] = useState(firstPlace);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState(firstParent ?? ethnosPages[0]?.id ?? '');
  const [ethnos, setEthnos] = useState('');
  const [selection, setSelection] = useState<'manual' | 'tag_rule'>('manual');
  const [genres, setGenres] = useState<string[]>([]);
  const parent = ethnosPages.find((c) => c.id === parentId);
  const ethnosCode = place === 'ethnosPage' ? ethnos : place === 'ethnos' ? parent?.ethnosCode : undefined;
  const invalid = !name.trim() || (place === 'ethnosPage' && !ethnos) || (place === 'ethnos' && !parent) || (selection === 'tag_rule' && !genres.length);

  const create = useMutation({
    mutationFn: () => musicService.createCollection({
      parentId: place === 'ethnos' ? parentId : null, ethnosCode: ethnosCode ?? null, nameTr: name.trim(), kind: 'list', status: 'draft',
      selection, rule: selection === 'tag_rule' ? { genres, ethnos: ethnosCode ?? null } : null, showOnHome: place !== 'ethnosPage',
    }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      qc.setQueryData(['music', 'collection', d.collection.id], d);
      navigate(collectionHref(d.collection));
    },
  });

  return (
    <Dialog open onClose={() => { if (!create.isPending) onClose(); }} fullWidth maxWidth="xs">
      <form onSubmit={(e) => { e.preventDefault(); if (!invalid && !create.isPending) create.mutate(); }}>
        <DialogTitle>{place === 'ethnosPage' ? 'Yeni Halk Sayfası' : 'Yeni Liste'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {create.isError ? <Alert severity="error">{musicError(create.error, 'Liste oluşturulamadı')}</Alert> : null}
            <TextField size="small" autoFocus required label="Ad" value={name} inputProps={{ maxLength: 120 }} onChange={(e) => setName(e.target.value)} />
            <TextField size="small" select label="Nerede Görünsün" value={place} onChange={(e) => setPlace(e.target.value as NewListPlace)}>
              <MenuItem value="discover">Keşfet&apos;teki listeler arasında</MenuItem>
              <MenuItem value="ethnos" disabled={!ethnosPages.length}>Bir halkın sayfasında</MenuItem>
              <MenuItem value="ethnosPage">Yeni halk sayfası olarak</MenuItem>
            </TextField>
            {place === 'ethnos' ? (
              <TextField size="small" select required label="Halk Sayfası" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                {ethnosPages.map((c) => <MenuItem key={c.id} value={c.id}>{c.nameTr}</MenuItem>)}
              </TextField>
            ) : null}
            {place === 'ethnosPage' ? (
              <TextField size="small" select required label="Halk" value={ethnos} onChange={(e) => setEthnos(e.target.value)}>
                {(dict?.ethnos ?? []).map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
              </TextField>
            ) : null}
            <TextField size="small" select label="Şarkılar" value={selection} onChange={(e) => setSelection(e.target.value as typeof selection)}
              helperText={selection === 'manual' ? 'Şarkıları ve sırasını siz seçersiniz.' : 'Kategorideki yayındaki şarkılar alfabetik sırayla kendiliğinden görünür.'}>
              <MenuItem value="manual">Elle seçilsin</MenuItem>
              <MenuItem value="tag_rule">Kategoriye göre dolsun</MenuItem>
            </TextField>
            {selection === 'tag_rule' ? (
              <Autocomplete multiple size="small" options={dict?.genres.map((g) => g.code) ?? []} value={genres} onChange={(_, v) => setGenres(v)}
                getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
                renderInput={(p) => <TextField {...p} label="Kategoriler" />} />
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={create.isPending} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="contained" disabled={invalid || create.isPending}>Oluştur</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
