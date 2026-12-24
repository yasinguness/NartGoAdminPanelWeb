import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { musicError, musicService } from '../../../services/musicService';
import { planSong } from './publishSong';

/** Ses kaydını ve şarkının sözünü tek seferde yayınlar. Plan basıldığı anda sunucudan yeniden kurulur. */
export function usePublishSong(workId: string | undefined, only?: string) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  return useMutation({
    mutationFn: async () => {
      const [work, recordings, versions] = await Promise.all([
        musicService.work(workId!), musicService.recordings(workId!), musicService.lyricVersions(workId!),
      ]);
      const plan = planSong(work, recordings, versions, only);
      if (plan.choose) throw new Error('Birden çok ses kaydı var. Yayın sekmesinden hangisinin yayınlanacağını seçin.');
      if (!plan.recordings.length && plan.lyrics !== 'publish') throw new Error('Yayınlanacak hazır ses ya da söz yok.');
      let changed = false;
      for (const r of plan.recordings) {
        const p = await musicService.publish(r.id);
        changed ||= r.status !== 'published' || p.version !== r.contentVersion;
      }
      let lyricsError = '';
      if (plan.lyrics === 'publish') {
        try {
          const p = await musicService.publishLyrics(work.id);
          changed ||= !work.lyricsPublishedAt || p.version !== work.lyricsContentVersion;
        } catch (e) {
          if (!plan.recordings.length) throw e;
          lyricsError = musicError(e);
        }
      }
      return { plan, changed, lyricsError };
    },
    onSuccess: ({ plan, changed, lyricsError }) => {
      if (lyricsError) {
        enqueueSnackbar(`Ses yayında, söz yayını yapılamadı. ${lyricsError}`, { variant: 'warning', autoHideDuration: 10_000 });
        return;
      }
      const what = !plan.recordings.length ? 'Söz' : plan.lyrics === 'publish' ? 'Ses ve söz' : 'Ses';
      const note = plan.lyrics === 'other' ? ' Kayıt başka bir söz sürümü kullandığı için şarkının esas sözü ayrıca yayınlanmadı.'
        : plan.lyrics === 'removed' ? ' Söz yayını daha önce kaldırıldığı için geri açılmadı; Yayın sekmesinden açabilirsiniz.' : '';
      enqueueSnackbar(`${changed ? `${what} yayında.` : 'Yayındaki hali zaten güncel.'}${note}`, {
        variant: note || !changed ? 'info' : 'success', autoHideDuration: note ? 10_000 : undefined,
      });
    },
    onError: (e) => enqueueSnackbar((e as { response?: unknown }).response ? musicError(e) : (e as Error).message, { variant: 'error', style: { whiteSpace: 'pre-line' } }),
    // Kayıtlardan biri yayınlanıp sonraki düşmüş olabilir; durum her hâlde yenilenir.
    onSettled: () => qc.invalidateQueries({ queryKey: ['music'] }),
  });
}
