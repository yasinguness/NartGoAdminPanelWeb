import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Autocomplete, TextField } from '@mui/material';
import { musicError, musicService, type SongArtist } from '../../services/musicService';

type Option = SongArtist & { create?: boolean };
const norm = (s: string) => s.trim().toLocaleLowerCase('tr');

/**
 * Şarkının sanatçıları: listeden seçilir; listede yoksa yazılan ad "yeni sanatçı" olarak eklenir.
 * Yazılıp seçilmemiş ad kaybolmaz ve kendiliğinden sanatçıya dönüşmez; `onTyped` ile üst bileşene bildirilir.
 */
export default function ArtistField({ value, onChange, onTyped, disabled, helperText, inputId }: {
  value: SongArtist[]; onChange: (v: SongArtist[]) => void; onTyped?: (text: string) => void; disabled?: boolean; helperText?: string; inputId?: string;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const people = useQuery({ queryKey: ['music', 'persons', search], queryFn: () => musicService.persons(search || undefined) });

  const found: Option[] = (people.data?.items ?? []).map((p) => ({ id: p.id, name: p.displayName }));
  const known = [...found, ...value].some((o) => norm(o.name) === norm(search));
  // Arama bitmeden "yeni ekle" çıkmaz; yoksa var olan sanatçı ikinci kez açılabilirdi.
  const options = people.data && search.trim() && !known ? [...found, { id: 'new', name: search.trim(), create: true }] : found;

  const type = (text: string) => { setSearch(text); onTyped?.(text); setError(''); };
  const pick = async (next: Option[]) => {
    const fresh = next.find((o) => o.create);
    if (!fresh) { onChange(next); return; }
    setCreating(true);
    try {
      const p = await musicService.createPerson({ displayName: fresh.name });
      onChange(next.map((o) => (o.create ? { id: p.id, name: p.displayName } : o)));
      type('');
      void qc.invalidateQueries({ queryKey: ['music', 'persons'] });
    } catch (e) {
      type(fresh.name);
      setError(musicError(e));
    } finally {
      setCreating(false);
    }
  };
  const waiting = !focused && !creating && !!search.trim();

  return (
    <Autocomplete<Option, true>
      multiple fullWidth size="small" autoHighlight filterSelectedOptions clearOnBlur={false} id={inputId}
      disabled={disabled || creating} options={options} value={value} loading={people.isFetching} filterOptions={(x) => x}
      getOptionLabel={(o) => o.name} getOptionKey={(o) => o.id} isOptionEqualToValue={(a, b) => a.id === b.id}
      inputValue={search} onInputChange={(_, v) => type(v)} onChange={(_, v) => void pick(v)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      loadingText="Aranıyor…" noOptionsText={known ? 'Bu sanatçı zaten ekli' : 'Sanatçı adını yazın'}
      renderOption={(props, o) => <li {...props} key={o.id}>{o.create ? `Yeni sanatçı ekle: ${o.name}` : o.name}</li>}
      renderInput={(p) => (
        <TextField {...p} label="Sanatçı" error={!!error || waiting}
          helperText={error || (waiting ? `"${search.trim()}" henüz eklenmedi; listeden seçin ya da silin` : helperText)} />
      )}
    />
  );
}
