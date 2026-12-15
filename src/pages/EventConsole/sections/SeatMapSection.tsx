import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { EventSeatOutlined as SeatIcon, OpenInNew as OpenIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { EmptyState } from '../../../components/Data';
import { useEventTicketTypes } from '../../../hooks/useEventData';
import { ticketService } from '../../../services/ticket/ticketService';
import { eventPhase } from '../../../utils/eventStatus';
import { SectionProps } from '../sections';
import { SectionError, SectionLoading } from './_shared';

export default function SeatMapSection({ event }: SectionProps) {
  const [frame, setFrame] = useState(0);
  const [frameLoading, setFrameLoading] = useState(true);

  const ticketTypes = useEventTicketTypes(event.id);
  // Kurulum sihirbazı bilet tiplerini baştan oluşturur; tipi olan etkinlikte mükerrer kayıt açardı.
  const canSetUp = ticketTypes.isSuccess && ticketTypes.data.length === 0 && eventPhase(event) === 'upcoming';

  const plan = useQuery({
    queryKey: ['event', event.id, 'has-seat-map'],
    queryFn: async () => {
      try {
        const { data } = await ticketService.getAdminSeatMap(event.id);
        return (data?.categories?.length ?? 0) > 0;
      } catch (error) {
        // Salon planı olmayan etkinlikte sunucu 404 döner; bu bir hata değil.
        if ((error as { response?: { status?: number } }).response?.status === 404) return false;
        throw error;
      }
    },
  });

  if (plan.isLoading) return <SectionLoading message="Koltuk planı yükleniyor" />;
  if (plan.isError) return <SectionError title="Koltuk planı yüklenemedi" error={plan.error} onRetry={() => { void plan.refetch(); }} />;
  if (!plan.data) {
    return (
      <Paper variant="outlined">
        <EmptyState icon={<SeatIcon />} title="Bu etkinlikte koltuk planı yok" description="Biletler numarasız satılıyor."
          action={canSetUp && (
            <Button component={RouterLink} to={`/event-creation/${event.id}?convert=true`} variant="outlined">Koltuklu Satış Kur</Button>
          )} />
      </Paper>
    );
  }

  const url = `${import.meta.env.BASE_URL}events/${event.id}/seat-map`;
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} justifyContent="flex-end">
        <Button startIcon={<RefreshIcon />} onClick={() => { setFrameLoading(true); setFrame(n => n + 1); }}>Yenile</Button>
        <Button startIcon={<OpenIcon />} href={url} target="_blank" rel="noopener noreferrer">Tam Ekranda Aç</Button>
      </Stack>
      <Paper variant="outlined" sx={{ height: 'calc(100vh - 220px)', minHeight: 520, overflow: 'hidden', position: 'relative' }}>
        {frameLoading && (
          <Stack spacing={1.5} alignItems="center" justifyContent="center" sx={{ position: 'absolute', inset: 0, bgcolor: 'background.paper', zIndex: 1 }}>
            <CircularProgress size={32} />
            <Typography variant="body2" color="text.secondary">Koltuk planı yükleniyor</Typography>
          </Stack>
        )}
        <Box component="iframe" key={frame} src={`${url}/embed`} title="Koltuk planı" onLoad={() => setFrameLoading(false)}
          sx={{ width: '100%', height: '100%', border: 0, display: 'block' }} />
      </Paper>
    </Stack>
  );
}
