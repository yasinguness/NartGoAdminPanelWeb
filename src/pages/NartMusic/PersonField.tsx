import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Autocomplete, TextField } from '@mui/material';
import { musicService, type Person } from '../../services/musicService';

/** Sanatçı seçimi: listeden seçilir ya da adı yazılır; yazılan ad kaydederken yeni sanatçı olur. */
export default function PersonField({ value, onChange, label, helperText, disabled }: {
  value: Person | string | null; onChange: (v: Person | string | null) => void; label: string; helperText?: string; disabled?: boolean;
}) {
  const [search, setSearch] = useState('');
  const { data } = useQuery({ queryKey: ['music', 'persons', search], queryFn: () => musicService.persons(search || undefined) });
  return (
    <Autocomplete<Person, false, false, true>
      fullWidth freeSolo disabled={disabled} options={data?.items ?? []} value={value} filterOptions={(x) => x}
      getOptionLabel={(p) => (typeof p === 'string' ? p : p.displayName)}
      getOptionKey={(p) => (typeof p === 'string' ? p : p.id)}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      onInputChange={(_, v, reason) => {
        setSearch(v);
        if (reason === 'input') onChange(v || null);
      }}
      onChange={(_, v) => onChange(v)}
      renderInput={(p) => <TextField {...p} size="small" label={label} helperText={helperText} />}
    />
  );
}
