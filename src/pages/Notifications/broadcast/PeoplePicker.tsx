import { useEffect, useState } from 'react';
import { Autocomplete, Chip, CircularProgress, TextField } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { userService } from '../../../services/user/userService';
import type { UserDTO } from '../../../types/users/userModel';

/** E-posta ile saklanır; arama ada ve e-postaya bakar. */
export default function PeoplePicker({ value, onChange, error }: { value: string[]; onChange: (emails: string[]) => void; error?: string }) {
  const [text, setText] = useState('');
  const [searched, setSearched] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    const timer = setTimeout(() => setSearched(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const people = useQuery({
    queryKey: ['notification-people', searched],
    queryFn: async () => {
      const res = await userService.getAllUsers({ keyword: searched, page: 0, size: 20 });
      return (res.data.content as UserDTO[]).filter((u) => u.email).map((u) => ({
        email: u.email.toLowerCase(),
        name: [u.firstName, u.lastName].filter(Boolean).join(' '),
      }));
    },
    enabled: searched.length >= 2,
    staleTime: 60_000,
  });
  const found = people.data ?? [];
  const nameOf = (email: string) => names[email] || found.find((p) => p.email === email)?.name || '';

  return (
    <Autocomplete
      multiple
      size="small"
      options={searched.length >= 2 ? found.map((p) => p.email) : []}
      filterOptions={(x) => x}
      filterSelectedOptions
      value={value}
      inputValue={text}
      onInputChange={(_, next, reason) => { if (reason !== 'reset') setText(next); }}
      onChange={(_, emails) => {
        setNames((prev) => ({ ...prev, ...Object.fromEntries(emails.map((e) => [e, nameOf(e)])) }));
        onChange(emails);
        setText('');
      }}
      loading={people.isFetching}
      loadingText="Aranıyor"
      noOptionsText={people.isError ? 'Arama yapılamadı, yeniden deneyin.' : searched.length < 2 ? 'Ad ya da e-posta yazın' : 'Sonuç yok'}
      renderOption={({ key: _key, ...props }, email) => <li key={email} {...props}>{nameOf(email) ? `${nameOf(email)} (${email})` : email}</li>}
      renderTags={(emails, tagProps) => emails.map((email, index) => {
        const { key: _key, ...rest } = tagProps({ index });
        return <Chip key={email} size="small" label={nameOf(email) || email} {...rest} />;
      })}
      renderInput={(params) => (
        <TextField {...params} label="Kişiler" placeholder={value.length ? '' : 'Ad ya da e-posta yazın'} error={!!error} helperText={error}
          InputProps={{ ...params.InputProps, endAdornment: <>{people.isFetching && <CircularProgress size={16} />}{params.InputProps.endAdornment}</> }} />
      )}
    />
  );
}
