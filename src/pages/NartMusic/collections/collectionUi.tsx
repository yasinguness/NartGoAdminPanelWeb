import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Card, CardActionArea, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, ListItemText, Menu, MenuItem, Stack,
  TextField, Tooltip, Typography,
} from '@mui/material';
import AlbumOutlinedIcon from '@mui/icons-material/AlbumOutlined';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DragIcon from '@mui/icons-material/DragIndicator';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import QueueMusicOutlinedIcon from '@mui/icons-material/QueueMusicOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { musicError, musicService, type MusicCollection } from '../../../services/musicService';
import { collectionHref, isAlbum, liveState, moveItem, orderRequest, type LiveState, type OrderGroup } from './collectionModel';
import { useDragSort } from './useDragSort';

const STATE_COLOR: Record<LiveState, 'success' | 'warning' | 'default'> = { live: 'success', partial: 'warning', off: 'default' };

export function CollectionBadge({ collection: c }: { collection: MusicCollection }) {
  if (c.sameAsAlbum && c.status === 'published') return <Chip size="small" variant="outlined" color="warning" label="Albümle Aynı" />;
  const { state, label } = liveState(c);
  return <Chip size="small" variant="outlined" color={STATE_COLOR[state]} label={label} />;
}

/** Kapağın süreli adresi, kapak ekrana yaklaşınca istenir; uzun listede her kart için baştan istek gitmez. */
export function CollectionCover({ assetId, album, icon }: { assetId?: string | null; album: boolean; icon?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current || near) return undefined;
    const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: '300px' });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [near]);
  const { data: url } = useQuery({
    queryKey: ['music', 'media-url', assetId], queryFn: () => musicService.mediaUrl(assetId!), enabled: !!assetId && near, staleTime: 10 * 60_000,
  });
  return (
    <Box ref={ref} sx={{
      width: '100%', aspectRatio: album ? '1 / 1' : '16 / 9', bgcolor: 'action.hover', color: 'text.disabled',
      display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', '& svg': { fontSize: 36 },
    }}>
      {url ? <Box component="img" src={url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : icon ?? (album ? <AlbumOutlinedIcon /> : <QueueMusicOutlinedIcon />)}
    </Box>
  );
}

export const CollectionSearch = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <TextField size="small" type="search" placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} inputProps={{ 'aria-label': label }}
    InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
    sx={{ width: { xs: '100%', sm: 300 } }} />
);

export const CardGrid = ({ wide, children }: { wide?: boolean; children: ReactNode }) => (
  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: `repeat(auto-fill, minmax(${wide ? 240 : 190}px, 1fr))` } }}>
    {children}
  </Box>
);

export function CollectionCard({ collection: c, lines, selected, onSelect }: {
  collection: MusicCollection; lines: string[];
  /** Verilirse kapağın köşesinde seçim kutusu çıkar; kartın kendisi yine sayfayı açar. */
  selected?: boolean; onSelect?: (on: boolean) => void;
}) {
  return (
    <Card variant="outlined" sx={{ position: 'relative', borderRadius: 2, boxShadow: 'none', ...(selected ? { borderColor: 'primary.main', outline: '1px solid', outlineColor: 'primary.main' } : {}) }}>
      {onSelect ? (
        <Checkbox checked={!!selected} onChange={(_, on) => onSelect(on)} inputProps={{ 'aria-label': `${c.nameTr}: seç` }}
          sx={{ position: 'absolute', top: 8, left: 8, zIndex: 1, p: 0.5, borderRadius: 1, bgcolor: 'background.paper', '&:hover': { bgcolor: 'background.paper' } }} />
      ) : null}
      <CardActionArea component={RouterLink} to={collectionHref(c)} sx={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <CollectionCover assetId={c.coverAssetId} album={isAlbum(c)} />
        <Box sx={{ p: 1.5, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <Typography fontWeight={600} title={c.nameTr} sx={{ width: '100%', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.35 }}>
            {c.nameTr}
          </Typography>
          {lines.filter(Boolean).map((line) => (
            <Typography key={line} variant="body2" color="text.secondary" noWrap sx={{ width: '100%' }}>{line}</Typography>
          ))}
          <Box sx={{ mt: 'auto', pt: 1 }}><CollectionBadge collection={c} /></Box>
        </Box>
      </CardActionArea>
    </Card>
  );
}

/** Uygulamadaki sıra. Pencerede düzenlenir, tek Kaydet ile gider; karta yanlışlıkla dokunmak yayındaki sırayı bozmaz. */
export function ReorderDialog({ title, group, items, all, onClose }: {
  title: string; group: OrderGroup; items: MusicCollection[]; all: MusicCollection[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [list, setList] = useState(items);
  const changed = list.some((c, i) => c.id !== items[i].id);
  const save = useMutation({
    mutationFn: () => {
      const { parentId, ids } = orderRequest(all, group, list.map((c) => c.id));
      return musicService.reorderCollections(parentId, ids);
    },
    onSuccess: (next) => {
      qc.setQueryData(['music', 'collections'], next);
      enqueueSnackbar('Sıra kaydedildi', { variant: 'success' });
      onClose();
    },
  });
  const move = (from: number, to: number) => setList((x) => moveItem(x, from, to));
  const drag = useDragSort(move, save.isPending);
  return (
    <Dialog open onClose={() => { if (!save.isPending) onClose(); }} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Typography variant="body2" color="text.secondary" sx={{ px: 3, py: 1.5 }}>Uygulamada bu sırayla görünür. Satırı soldaki tutamaçtan sürükleyin ya da okları kullanın.</Typography>
        {save.isError ? <Alert severity="error" sx={{ mx: 3, mb: 1.5 }}>{musicError(save.error, 'Sıra kaydedilemedi')}</Alert> : null}
        {list.map((c, i) => (
          <Stack key={c.id} data-sort-row direction="row" alignItems="center" spacing={1} {...drag.row(i)}
            sx={{ px: 2, py: 0.75, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', ...drag.rowSx(i) }}>
            <Box {...drag.handle(i)} sx={{ display: 'flex', cursor: 'grab', color: 'text.disabled' }}><DragIcon fontSize="small" /></Box>
            <Typography variant="body2" color="text.secondary" sx={{ width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600} noWrap>{c.nameTr}</Typography>
              {c.artistName ? <Typography variant="caption" color="text.secondary" noWrap component="div">{c.artistName}</Typography> : null}
            </Box>
            <IconButton size="small" aria-label={`${c.nameTr}: yukarı`} disabled={i === 0 || save.isPending} onClick={() => move(i, i - 1)}><ArrowUpwardIcon fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={`${c.nameTr}: aşağı`} disabled={i === list.length - 1 || save.isPending} onClick={() => move(i, i + 1)}><ArrowDownwardIcon fontSize="small" /></IconButton>
          </Stack>
        ))}
      </DialogContent>
      <DialogActions>
        <Button disabled={save.isPending} onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!changed || save.isPending} onClick={() => save.mutate()}>Sırayı Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Az kullanılan bakım işi; Albümler ve Listeler sayfalarının üç nokta menüsünde. */
export function CatalogMenu() {
  const { enqueueSnackbar } = useSnackbar();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const reindex = useMutation({
    mutationFn: musicService.reindexSearch,
    onSuccess: (r) => enqueueSnackbar(`Arama yeniden kuruldu: ${r.works} şarkı`, { variant: 'success' }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <>
      <Tooltip title="Diğer İşlemler"><IconButton aria-label="Diğer işlemler" onClick={(e) => setAnchor(e.currentTarget)}><MoreVertIcon /></IconButton></Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        <MenuItem disabled={reindex.isPending} onClick={() => { setAnchor(null); reindex.mutate(); }}>
          <ListItemText primary="Aramayı Yeniden Kur" secondary="Uygulamadaki arama sonuçları eksikse kullanın" />
        </MenuItem>
      </Menu>
    </>
  );
}
