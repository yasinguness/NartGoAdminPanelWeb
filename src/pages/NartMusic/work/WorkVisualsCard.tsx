import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Box, Chip, Paper, Stack, Typography, alpha } from '@mui/material';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import { musicError, musicService, type Work } from '../../../services/musicService';
import { useMusicCaps } from '../musicUi';
import { ImageSlot } from '../ImageSlot';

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
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
      <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 2 }}>
        <Box sx={(t) => ({
          width: 34, height: 34, borderRadius: 1.5, bgcolor: alpha(t.palette.primary.main, 0.1),
          color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0,
        })}>
          <PhotoLibraryOutlinedIcon fontSize="small" />
        </Box>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>Görseller</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            İkisi de isteğe bağlı; seçilen görsel hemen kaydedilir. Görsel yoksa uygulama halkın rengiyle düz bir kart gösterir.
          </Typography>
        </Box>
      </Stack>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary">Şarkı Kapağı</Typography>
            <Chip size="small" variant="outlined" label="1:1 Kare" sx={{ height: 20, fontSize: 11 }} />
          </Stack>
          <ImageSlot
            label="Kapak"
            hint="Listelerde, şarkı sayfasında ve oynatıcıda görünür (en az 1000×1000)."
            url={v.coverUrl}
            assetId={v.coverId}
            ratio="1 / 1"
            width={140}
            disabled={!canEdit || save.isPending}
            onChange={(id) => save.mutate({ ...current, coverAssetId: id })}
          />
        </Box>
        <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary">Oynatıcı Arka Planı</Typography>
            <Chip size="small" variant="outlined" label="9:16 Dikey" sx={{ height: 20, fontSize: 11 }} />
          </Stack>
          <ImageSlot
            label="Arka Plan"
            hint="Oynatıcı ve söz ekranının arkasında karartılarak görünür (en az 1080×1920)."
            url={v.backgroundUrl}
            assetId={v.backgroundId}
            ratio="9 / 16"
            width={92}
            disabled={!canEdit || save.isPending}
            onChange={(id) => save.mutate({ ...current, backgroundAssetId: id })}
          />
        </Box>
      </Box>
    </Paper>
  );
}
