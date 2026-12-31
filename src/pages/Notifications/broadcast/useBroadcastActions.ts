import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { askConfirm } from '../../../components/Feedback/confirm';
import { broadcastKeys } from '../../../hooks/useBroadcasts';
import { broadcastService, type Broadcast } from '../../../services/notification/broadcastService';
import { apiErrorMessage } from '../../../utils/apiError';

/** Liste ve ayrıntı sayfasının ortak işlemleri. */
export function useBroadcastActions() {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: broadcastKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['admin-badge-counts'] });
  };
  const options = (done: string, failed: string) => ({
    onSuccess: (b: Broadcast | void) => {
      if (b) queryClient.setQueryData(broadcastKeys.one(b.id), b);
      enqueueSnackbar(done, { variant: 'success' as const });
      refresh();
    },
    onError: (e: unknown) => { enqueueSnackbar(apiErrorMessage(e, failed), { variant: 'error' as const }); refresh(); },
  });
  const cancel = useMutation({ mutationFn: (id: string) => broadcastService.cancel(id), ...options('Bildirim iptal edildi.', 'İptal edilemedi.') });
  const remove = useMutation({ mutationFn: (id: string) => broadcastService.remove(id), ...options('Taslak silindi.', 'Taslak silinemedi.') });
  const acknowledge = useMutation({ mutationFn: (id: string) => broadcastService.acknowledge(id), ...options('Görüldü olarak işaretlendi.', 'İşaretlenemedi.') });

  return {
    busy: cancel.isPending || remove.isPending || acknowledge.isPending,
    acknowledge: (b: Broadcast) => acknowledge.mutate(b.id),
    cancel: async (b: Broadcast) => {
      const sending = b.status === 'SENDING';
      if (await askConfirm({
        title: sending ? 'Gönderim durdurulsun mu?' : 'Plan iptal edilsin mi?',
        message: sending ? 'Henüz sıra gelmeyen telefonlara gitmez. Gitmiş olanlar geri alınamaz.' : `"${b.title}" planlanan saatte gönderilmez.`,
        confirmText: sending ? 'Durdur' : 'Planı İptal Et',
        danger: true,
      })) cancel.mutate(b.id);
    },
    remove: async (b: Broadcast) => {
      if (!await askConfirm({ message: `"${b.title}" taslağı silinsin mi?`, confirmText: 'Sil', danger: true })) return false;
      await remove.mutateAsync(b.id).catch(() => undefined);
      return true;
    },
  };
}
