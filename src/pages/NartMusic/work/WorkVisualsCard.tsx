import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { musicError, musicService, type Work } from '../../../services/musicService';
import { useMusicCaps } from '../musicUi';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 10 * 1024 * 1024;

/**
 * Şarkı görselleri: kapak (listeler, şarkı sayfası, oynatıcı, kilit ekranı) ve arka plan (oynatıcı ve söz ekranının
 * arkası). Seçilen görsel hemen kaydedilir; yayın gerekmez, dinleyici bir sonraki açılışta görür.
 */
export default function WorkVisualsCard({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const v = work.visuals ?? {};

  const save = useMutation({
    mutationFn: (next: { coverAssetId: string | null; backgroundAssetId: string | null }) => musicService.setWorkVisuals(work.id, next),
    onSuccess: (w) => {
      qc.setQueryData(['music', 'work', work.id], w);
      qc.invalidateQueries({ queryKey: ['music', 'works'] });
      qc.invalidateQueries({ queryKey: ['music', 'preview', work.id] });
      enqueueSnackbar('Görsel kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const current = { coverAssetId: v.coverId ?? null, backgroundAssetId: v.backgroundId ?? null };

  return (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Typography variant="subtitle1" fontWeight={700}>Görseller</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        İkisi de isteğe bağlı. Görsel yoksa uygulama halkın rengiyle düz bir kart gösterir.
      </Typography>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <ImageSlot
          label="Kapak"
          hint="Listelerde, şarkı sayfasında ve oynatıcıda görünür. Kare görsel (en az 1000×1000)."
          url={v.coverUrl}
          ratio="1 / 1"
          width={180}
          disabled={!canEdit || save.isPending}
          onChange={(id) => save.mutate({ ...current, coverAssetId: id })}
        />
        <ImageSlot
          label="Arka Plan"
          hint="Oynatıcı ve söz ekranının arkasında, karartılarak görünür. Dikey görsel (en az 1080×1920)."
          url={v.backgroundUrl}
          ratio="9 / 16"
          width={120}
          disabled={!canEdit || save.isPending}
          onChange={(id) => save.mutate({ ...current, backgroundAssetId: id })}
        />
      </Box>
    </Paper>
  );
}

function ImageSlot({ label, hint, url, ratio, width, disabled, onChange }: {
  label: string; hint: string; url?: string; ratio: string; width: number; disabled?: boolean;
  onChange: (assetId: string | null) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      enqueueSnackbar('Görsel JPEG, PNG ya da WebP olmalı', { variant: 'error' });
      return;
    }
    if (file.size > MAX) {
      enqueueSnackbar('Görsel en çok 10 MB olabilir', { variant: 'error' });
      return;
    }
    setPct(0);
    try {
      const asset = await musicService.upload(file, 'cover', setPct);
      onChange(asset.id);
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    } finally {
      setPct(null);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Stack direction="row" spacing={2} alignItems="flex-start">
      <Box sx={{
        width, aspectRatio: ratio, flexShrink: 0, borderRadius: 2, overflow: 'hidden', bgcolor: 'action.hover',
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
        <input ref={input} type="file" hidden accept={TYPES.join(',')} onChange={(e) => void pick(e.target.files?.[0])} />
        <Stack direction="row" spacing={1}>
          <Button size="small" variant="outlined" disabled={disabled || pct !== null} onClick={() => input.current?.click()}>
            {url ? 'Değiştir' : 'Görsel Yükle'}
          </Button>
          {url ? (
            <Button size="small" color="error" disabled={disabled || pct !== null} onClick={() => onChange(null)}>Kaldır</Button>
          ) : null}
        </Stack>
      </Box>
    </Stack>
  );
}
