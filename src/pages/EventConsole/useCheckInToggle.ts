import { useState } from 'react';
import { useSnackbar } from 'notistack';
import { useEventCache } from '../../hooks/useEventData';
import { api } from '../../services/api';
import { EventResponseDTO } from '../../types/events/eventModel';
import { apiErrorMessage } from '../../utils/apiError';

/** Kapı girişini açar ya da kapatır; başlık, liste ve Kapı bölümü birlikte güncellenir. */
export function useCheckInToggle(event: EventResponseDTO | undefined) {
  const { enqueueSnackbar } = useSnackbar();
  const cache = useEventCache(event?.id ?? '');
  const [saving, setSaving] = useState(false);

  const toggle = async () => {
    if (!event || saving) return;
    const enabled = !event.checkInEnabled;
    setSaving(true);
    try {
      await api.post(`/events/admin/${event.id}/checkin/${enabled ? 'enable' : 'disable'}`);
      cache.apply({ checkInEnabled: enabled });
      enqueueSnackbar(enabled ? 'Kapı girişi açıldı' : 'Kapı girişi kapatıldı', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Kapı girişi değiştirilemedi'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return { toggle, saving };
}
