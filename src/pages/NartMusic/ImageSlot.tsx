import { useDeferredValue, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Menu, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { musicError, musicService, type MusicImage } from '../../services/musicService';
import ImageCropDialog, { type ImageShape } from './ImageCropDialog';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Seçilen dosya kadrajda küçülür; sunucudaki 10 MB sınırına çıktı uyar. */
const MAX = 40 * 1024 * 1024;

/**
 * Görsel yükleme (kapak, arka plan, sanatçı, koleksiyon): tür ve boyut denetimi, kadraj, ilerleme, imzalı yükleme.
 * `input` sayfaya konur (kadraj penceresini de taşır), `open` dosya seçicisini açar, `edit` yüklü görseli yeniden kadrajlar; `onDone` dosya kimliği ve yerel önizleme adresiyle çağrılır.
 */
export function useImageUpload(onDone: (assetId: string, previewUrl: string) => void, onBusy?: (busy: boolean) => void, shape: ImageShape = 'cover') {
  const { enqueueSnackbar } = useSnackbar();
  const ref = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [cropping, setCropping] = useState<Blob | null>(null);

  const pick = (file: File | undefined) => {
    if (ref.current) ref.current.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      enqueueSnackbar('Görsel JPEG, PNG ya da WebP olmalı', { variant: 'error' });
      return;
    }
    if (file.size > MAX) {
      enqueueSnackbar('Görsel en çok 40 MB olabilir', { variant: 'error' });
      return;
    }
    setCropping(file);
  };

  const edit = async (assetId: string) => {
    setPct(0);
    onBusy?.(true);
    try {
      setCropping(await musicService.imageFile(assetId));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Görsel açılamadı'), { variant: 'error' });
    } finally {
      setPct(null);
      onBusy?.(false);
    }
  };

  const upload = async (file: File) => {
    setCropping(null);
    setPct(0);
    onBusy?.(true);
    try {
      const asset = await musicService.upload(file, 'cover', setPct);
      onDone(asset.id, URL.createObjectURL(file));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Görsel yüklenemedi'), { variant: 'error' });
    } finally {
      setPct(null);
      onBusy?.(false);
    }
  };

  const input = (
    <>
      <input ref={ref} type="file" hidden accept={TYPES.join(',')} onChange={(e) => pick(e.target.files?.[0])} />
      {cropping ? <ImageCropDialog source={cropping} shape={shape} onClose={() => setCropping(null)} onDone={(f) => void upload(f)} /> : null}
    </>
  );
  return { pct, input, pick, edit: (assetId: string) => void edit(assetId), open: () => ref.current?.click() };
}

/**
 * Önizlemeli görsel alanı. Görsel yokken yükle ya da yüklenenlerden seç; varken hepsi "Değiştir" menüsünde
 * (kadraj yalnız `assetId` verilirse). `stacked` görseli yazının üstüne koyar.
 */
export function ImageSlot({ label, hint, url, assetId, ratio, width, round, stacked, disabled, onChange }: {
  label: string; hint: string; url?: string | null; assetId?: string | null; ratio: string; width: number; round?: boolean; stacked?: boolean; disabled?: boolean;
  onChange: (assetId: string | null, previewUrl: string | null) => void;
}) {
  const { pct, input, open, edit } = useImageUpload(onChange, undefined, round ? 'round' : ratio === '9 / 16' ? 'tall' : 'cover');
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const choose = (run: () => void) => () => { setMenu(null); run(); };
  const off = disabled || pct !== null;

  return (
    <Stack direction={stacked ? 'column' : 'row'} spacing={stacked ? 1.5 : 2} alignItems="flex-start">
      <Box sx={{
        width, maxWidth: '100%', aspectRatio: ratio, flexShrink: 0, borderRadius: round ? '50%' : 2, overflow: 'hidden', bgcolor: 'action.hover',
        border: 1, borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {url
          ? <Box component="img" src={url} alt={label} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <ImageOutlinedIcon sx={{ color: 'text.disabled' }} />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" fontWeight={700}>{label}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{hint}</Typography>
        {pct !== null ? <LinearProgress variant="determinate" value={pct} sx={{ mb: 1 }} /> : null}
        {input}
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {url ? (
            <Button size="small" variant="outlined" disabled={off} endIcon={<ExpandMoreIcon />} aria-haspopup="menu" onClick={(e) => setMenu(e.currentTarget)}>Değiştir</Button>
          ) : (
            <>
              <Button size="small" variant="outlined" disabled={off} onClick={open}>Görsel Yükle</Button>
              <Button size="small" disabled={off} onClick={() => setPicking(true)}>Yüklenenlerden Seç</Button>
            </>
          )}
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
            <MenuItem onClick={choose(open)}>Yenisini Yükle</MenuItem>
            <MenuItem onClick={choose(() => setPicking(true))}>Yüklenenlerden Seç</MenuItem>
            {assetId ? <MenuItem onClick={choose(() => edit(assetId))}>Kadrajı Düzenle</MenuItem> : null}
            <MenuItem sx={{ color: 'error.main' }} onClick={choose(() => onChange(null, null))}>Kaldır</MenuItem>
          </Menu>
        </Stack>
      </Box>
      {picking ? (
        <ImagePickerDialog onClose={() => setPicking(false)} onPick={(img) => { setPicking(false); onChange(img.id, img.url ?? null); }} />
      ) : null}
    </Stack>
  );
}

const usedText = (img: MusicImage) =>
  (img.usedIn.length === 0 ? 'Henüz kullanılmıyor'
    : img.usedIn.length <= 2 ? img.usedIn.join(', ')
      : `${img.usedIn.slice(0, 2).join(', ')} ve ${img.usedIn.length - 2} yer daha`);

/** Daha önce yüklenen görseller. Aynı görsel birden çok şarkıda kullanılabilir (albüm kapağı gibi). */
export function ImagePickerDialog({ onClose, onPick }: { onClose: () => void; onPick: (img: MusicImage) => void }) {
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());
  const { data, isLoading, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['music', 'images', term],
    queryFn: ({ pageParam }) => musicService.images(term || undefined, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.total ? last.page + 1 : undefined),
    staleTime: 0,
  });
  const images = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Yüklenenlerden Seç</DialogTitle>
      <DialogContent>
        <TextField size="small" fullWidth autoFocus label="Ara" placeholder="Şarkı, sanatçı, liste ya da dosya adı" value={q}
          onChange={(e) => setQ(e.target.value)} sx={{ mt: 1, mb: 2 }} />
        {isLoading ? <LinearProgress /> : null}
        {error ? <Alert severity="error">{musicError(error, 'Görseller alınamadı')}</Alert> : null}
        {!isLoading && !error && images.length === 0 ? (
          <Typography color="text.secondary">{term ? 'Aramanıza uyan görsel yok.' : 'Henüz görsel yüklenmedi.'}</Typography>
        ) : null}
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
          {images.map((img) => (
            <ButtonBase key={img.id} onClick={() => onPick(img)} title={img.filename}
              aria-label={`Bu görseli seç: ${img.usedIn.join(', ') || img.filename || ''}`}
              sx={{
                display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left', borderRadius: 2, p: 0.75, border: 1, borderColor: 'divider',
                '&:hover, &:focus-visible': { borderColor: 'primary.main', bgcolor: 'action.hover' },
              }}>
              <Box sx={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 1.5, overflow: 'hidden', bgcolor: 'action.hover' }}>
                {img.url ? (
                  <Box component="img" src={img.url} alt="" loading="lazy" decoding="async"
                    sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                ) : null}
              </Box>
              <Typography variant="caption" color={img.usedIn.length ? 'text.primary' : 'text.secondary'}
                sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', mt: 0.75, lineHeight: 1.35 }}>
                {usedText(img)}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
        {hasNextPage ? (
          <Stack alignItems="center" sx={{ mt: 2 }}>
            <Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Daha Fazla Göster</Button>
          </Stack>
        ) : null}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Vazgeç</Button></DialogActions>
    </Dialog>
  );
}
