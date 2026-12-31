import { useEffect, useState } from 'react';
import { Autocomplete, CircularProgress, MenuItem, Stack, TextField } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { articleService } from '../../../services/article/articleService';
import { eventService } from '../../../services/event/eventService';
import { groupRoomService } from '../../../services/groupRoomService';
import { ArticleStatus } from '../../../types/article/articleModel';
import { formatDate } from '../../../utils/dateUtils';

export interface ScreenTarget {
  link: string;
  label: string;
}

type Kind = 'home' | 'event' | 'article' | 'room' | 'map' | 'store' | 'plus' | 'custom';

const KINDS: { kind: Kind; label: string; link?: string }[] = [
  { kind: 'home', label: 'Ana Sayfa', link: 'nartgo://home' },
  { kind: 'event', label: 'Bir Etkinlik' },
  { kind: 'article', label: 'Bir Makale' },
  { kind: 'room', label: 'Bir Topluluk Odası' },
  { kind: 'map', label: 'Harita', link: 'nartgo://harita' },
  { kind: 'store', label: 'Mağaza', link: 'nartgo://store' },
  { kind: 'plus', label: 'NartPlus', link: 'nartgo://premium' },
  { kind: 'custom', label: 'Başka Bir Adres' },
];

export const HOME: ScreenTarget = { link: 'nartgo://home', label: 'Ana Sayfa' };

/** Sunucudaki kuralın aynısı (NotificationRouteRegistry.allowedDeepLink): bildirim dış siteye götürmez. */
export const linkAllowed = (link: string) =>
  /^nartgo:\/\/.+/i.test(link.trim()) || /^https:\/\/((www|store)\.)?nartgo\.net\//i.test(link.trim());

const kindOf = (link: string): Kind => {
  const fixed = KINDS.find((k) => k.link === link);
  if (fixed) return fixed.kind;
  if (link.startsWith('nartgo://event/')) return 'event';
  if (link.startsWith('nartgo://articles/')) return 'article';
  if (link.startsWith('nartgo://rooms/')) return 'room';
  return 'custom';
};

interface Option extends ScreenTarget {
  hint?: string;
}

async function search(kind: Kind, keyword: string): Promise<Option[]> {
  if (kind === 'event') {
    const res = await eventService.getAllEvents({ size: 20, keyword: keyword || undefined });
    return res.data.content.map((e) => ({ link: `nartgo://event/${e.id}`, label: `Etkinlik: ${e.name}`, hint: formatDate(e.eventTime) }));
  }
  if (kind === 'article') {
    const res = await articleService.getArticles({ size: 100 });
    return (res.content ?? []).filter((a) => a.status === ArticleStatus.PUBLISHED)
      .map((a) => ({ link: `nartgo://articles/${a.slug}`, label: `Makale: ${a.title}` }));
  }
  const rooms = await groupRoomService.rooms();
  return rooms.map((r) => ({ link: `nartgo://rooms/${r.slug}`, label: `Oda: ${r.name}` }));
}

/** Bildirime dokununca açılacak ekran. */
export default function ScreenPicker({ value, onChange, error }: { value: ScreenTarget; onChange: (v: ScreenTarget) => void; error?: string }) {
  const [kind, setKind] = useState<Kind>(kindOf(value.link));
  const [keyword, setKeyword] = useState('');
  const [searched, setSearched] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearched(keyword.trim()), 350);
    return () => clearTimeout(timer);
  }, [keyword]);

  const listed = kind === 'event' || kind === 'article' || kind === 'room';
  // Yalnız etkinlik sunucuda aranır; makale ve oda listesi bir kez gelir, kutu içinde süzülür.
  const options = useQuery({
    queryKey: ['notification-screens', kind, kind === 'event' ? searched : ''],
    queryFn: () => search(kind, searched),
    enabled: listed,
    staleTime: 60_000,
  });

  const choose = (next: Kind) => {
    setKind(next);
    setKeyword('');
    const fixed = KINDS.find((k) => k.kind === next);
    onChange(fixed?.link ? { link: fixed.link, label: fixed.label } : { link: '', label: '' });
  };

  return (
    <Stack spacing={2}>
      <TextField select fullWidth size="small" label="Dokununca Açılacak Ekran" value={kind} onChange={(e) => choose(e.target.value as Kind)}>
        {KINDS.map((k) => <MenuItem key={k.kind} value={k.kind}>{k.label}</MenuItem>)}
      </TextField>
      {listed && (
        <Autocomplete<Option>
          size="small"
          options={options.data ?? []}
          loading={options.isFetching}
          filterOptions={kind === 'event' ? (x) => x : undefined}
          value={value.link ? value : null}
          isOptionEqualToValue={(a, b) => a.link === b.link}
          getOptionLabel={(o) => o.label.replace(/^(Etkinlik|Makale|Oda): /, '')}
          renderOption={({ key: _key, ...props }, o) => (
            <li key={o.link} {...props}>{o.label.replace(/^(Etkinlik|Makale|Oda): /, '')}{o.hint ? `, ${o.hint}` : ''}</li>
          )}
          onChange={(_, o) => onChange(o ? { link: o.link, label: o.label } : { link: '', label: '' })}
          onInputChange={(_, text, reason) => { if (reason !== 'reset') setKeyword(text); }}
          loadingText="Yükleniyor"
          noOptionsText={options.isError ? 'Liste alınamadı. Kutuyu kapatıp yeniden açın.' : 'Sonuç yok'}
          onOpen={() => { if (options.isError) void options.refetch(); }}
          renderInput={(params) => (
            <TextField {...params} label="Hangisi" error={!!error} helperText={error}
              InputProps={{ ...params.InputProps, endAdornment: <>{options.isFetching && <CircularProgress size={16} />}{params.InputProps.endAdornment}</> }} />
          )}
        />
      )}
      {kind === 'custom' && (
        <TextField size="small" fullWidth label="Adres" value={value.link} error={!!error}
          onChange={(e) => onChange({ link: e.target.value, label: e.target.value })}
          helperText={error || 'nartgo.net sayfası (https://nartgo.net/...) ya da uygulama adresi (nartgo://...).'} />
      )}
    </Stack>
  );
}
