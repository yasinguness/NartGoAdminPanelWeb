import { useDeferredValue, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  Alert, Avatar, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, LinearProgress, ListItemAvatar, ListItemButton,
  ListItemText, Stack, TextField, Typography,
} from '@mui/material';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import SearchIcon from '@mui/icons-material/Search';
import { musicError, musicService, WORK_STATUS_LABEL, type WorkSummary } from '../../../services/musicService';

/** Şarkı seçme: kapak ve sanatçı görünür, arama değişse de işaretlenenler kalır. */
export default function AddSongsDialog({ existing, onClose, onAdd }: { existing: Set<string>; onClose: () => void; onAdd: (songs: WorkSummary[]) => void }) {
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());
  const [picked, setPicked] = useState<WorkSummary[]>([]);
  const { data, isLoading, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['music', 'works-pick', term],
    queryFn: ({ pageParam }) => musicService.works({ q: term || undefined, sort: 'created', page: pageParam, size: 30 }),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.total ? last.page + 1 : undefined),
  });
  const songs = (data?.pages.flatMap((p) => p.items) ?? []).filter((w) => w.status !== 'archived');
  const toggle = (w: WorkSummary) => setPicked((x) => (x.some((p) => p.id === w.id) ? x.filter((p) => p.id !== w.id) : [...x, w]));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Şarkı Ekle</DialogTitle>
      <Box sx={{ px: 3, pb: 2 }}>
        <TextField autoFocus fullWidth size="small" placeholder="Şarkı adı yazın" value={q} onChange={(e) => setQ(e.target.value)} inputProps={{ 'aria-label': 'Şarkı ara' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      </Box>
      <DialogContent dividers sx={{ p: 0, height: '55vh' }}>
        {isLoading ? <LinearProgress /> : null}
        {error ? <Alert severity="error" sx={{ m: 2 }}>{musicError(error, 'Şarkılar alınamadı')}</Alert> : null}
        {!isLoading && !error && !songs.length ? <Typography color="text.secondary" sx={{ p: 3 }}>Aramanıza uyan şarkı yok.</Typography> : null}
        {songs.map((w) => {
          const already = existing.has(w.id);
          const on = already || picked.some((p) => p.id === w.id);
          return (
            <ListItemButton key={w.id} dense disabled={already} role="checkbox" aria-checked={on} onClick={() => toggle(w)}>
              <Checkbox edge="start" size="small" checked={on} tabIndex={-1} disableRipple />
              <ListItemAvatar sx={{ minWidth: 52 }}>
                <Avatar variant="rounded" src={w.coverUrl} alt=""><MusicNoteIcon fontSize="small" /></Avatar>
              </ListItemAvatar>
              <ListItemText primary={w.title} primaryTypographyProps={{ noWrap: true, fontWeight: 600 }} secondaryTypographyProps={{ noWrap: true }}
                secondary={[w.artists?.map((a) => a.name).join(', ') || 'Sanatçı yok', w.status !== 'published' && WORK_STATUS_LABEL[w.status], already && 'Zaten ekli'].filter(Boolean).join(' · ')} />
            </ListItemButton>
          );
        })}
        {hasNextPage ? <Stack alignItems="center" sx={{ py: 1.5 }}><Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Daha Fazla Göster</Button></Stack> : null}
      </DialogContent>
      <DialogActions>
        <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1, pl: 2 }}>{picked.map((w) => w.title).join(', ')}</Typography>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!picked.length} sx={{ whiteSpace: 'nowrap' }} onClick={() => onAdd(picked)}>{picked.length ? `${picked.length} Şarkı Ekle` : 'Şarkı Ekle'}</Button>
      </DialogActions>
    </Dialog>
  );
}
