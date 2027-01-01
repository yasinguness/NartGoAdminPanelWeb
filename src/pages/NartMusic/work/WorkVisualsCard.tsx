import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Stack } from '@mui/material';
import { musicError, musicService, type Work } from '../../../services/musicService';
import { useMusicCaps } from '../musicUi';
import { ImageSlot } from '../ImageSlot';
import { Panel } from '../listening/parts';

/**
 * Şarkı görselleri: kapak (listeler, şarkı sayfası, oynatıcı, kilit ekranı) ve arka plan (oynatıcı ve söz ekranının
 * arkası). Seçilen görsel hemen kaydedilir; yayın gerekmez, dinleyici bir sonraki açılışta görür.
 */
export default function WorkVisualsCard({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canSongs: canEdit } = useMusicCaps();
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
    <Panel title="Görseller" note="Seçilen görsel hemen kaydedilir.">
      <Stack direction={{ xs: 'column', sm: 'row', lg: 'column' }} spacing={3}>
        <ImageSlot
          stacked
          label="Kapak"
          hint="Kare, en az 1000×1000. Listelerde ve oynatıcıda görünür."
          url={v.coverUrl}
          assetId={v.coverId}
          ratio="1 / 1"
          width={240}
          disabled={!canEdit || save.isPending}
          onChange={(id) => save.mutate({ ...current, coverAssetId: id })}
        />
        <ImageSlot
          label="Oynatıcı Arka Planı"
          hint="Dikey, en az 1080×1920. Sözlerin arkasında karartılır."
          url={v.backgroundUrl}
          assetId={v.backgroundId}
          ratio="9 / 16"
          width={84}
          disabled={!canEdit || save.isPending}
          onChange={(id) => save.mutate({ ...current, backgroundAssetId: id })}
        />
      </Stack>
    </Panel>
  );
}
