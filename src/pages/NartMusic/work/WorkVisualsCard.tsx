import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Box, Paper, Typography } from '@mui/material';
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
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Typography variant="subtitle1" fontWeight={700}>Görseller</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        İkisi de isteğe bağlı; seçilen görsel hemen kaydedilir. Görsel yoksa uygulama halkın rengiyle düz bir kart gösterir.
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
