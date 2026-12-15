import { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Grid, LinearProgress, Link, Paper, Skeleton, Stack, Typography } from '@mui/material';
import EventCover from '../../../components/event/EventCover';
import { useCheckInStats, useEventOrders, useEventTicketTypes } from '../../../hooks/useEventData';
import { TicketTypeStatus } from '../../../types/tickets/ticketTypes';
import { eventZoneLabel, formatDateTime, formatEventDateTime } from '../../../utils/dateUtils';
import { EVENT_SALE_LABEL, eventSaleKind } from '../../../utils/eventStatus';
import { formatMoney } from '../../../utils/money';
import { orderTicketCount, summarizeOrders } from '../orders';
import { SectionKey, SectionProps, sectionPath } from '../sections';
import { Metric, SectionError } from './_shared';

export default function OverviewSection({ event }: SectionProps) {
  const sale = eventSaleKind(event);
  const orders = useEventOrders(event.id);
  const ticketTypes = useEventTicketTypes(event.id);
  const checkIn = useCheckInStats(event.id);

  const summary = orders.data && summarizeOrders(orders.data);
  const types = (ticketTypes.data ?? []).filter(t => t.status !== TicketTypeStatus.ARCHIVED);
  const attendees = event.currentParticipants ?? 0;
  const capacity = event.maxParticipants || 0;
  const usesTickets = sale === 'nartgo' || types.length > 0;
  const failed = [orders, ticketTypes, checkIn].filter(q => q.isError);

  const when = (iso: string) => formatEventDateTime(iso, event.eventTimeZone, {
    day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit',
  });
  const organizer = [event.organizerFirstName, event.organizerLastName].filter(Boolean).join(' ');
  const recent = [...(orders.data ?? [])]
    .filter(o => o.status === 'PAID' || o.status === 'COMPLETED')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, 5);

  return (
    <Stack spacing={2} useFlexGap>
      {failed.length > 0 && (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => failed.forEach(q => { void q.refetch(); })}>Tekrar Dene</Button>}>
          Bilet ve satış bilgilerinin bir kısmı yüklenemedi.
        </Alert>
      )}
      {sale === 'nartgo' && ticketTypes.isSuccess && types.length === 0 && (
        <Alert severity="warning" action={<SectionButton eventId={event.id} section="tickets">Bilet Tipi Ekle</SectionButton>}>
          Bilet tipi olmadığı için bu etkinliğe bilet satılamıyor.
        </Alert>
      )}
      {!!summary?.awaitingTransfer && (
        <Alert severity="info" action={<SectionButton eventId={event.id} section="bank-transfer">Siparişleri Aç</SectionButton>}>
          {summary.awaitingTransfer} sipariş havale onayı bekliyor.
        </Alert>
      )}

      <Grid container spacing={2}>
        <Metric label="Katılımcı" value={attendees} hint={capacity > 0 ? `Kapasite ${capacity}` : undefined} />
        {usesTickets && (
          <>
            <Metric label="Satılan bilet" value={orders.isError ? 'Okunamadı' : summary?.ticketsSold} hint="Ödenmiş siparişler" />
            <Metric label="Satış tutarı" value={orders.isError ? 'Okunamadı' : summary && formatMoney(summary.revenue, summary.currency)} hint="İadeler hariç" />
            <Metric label="Kapıdan giren" value={checkIn.isError ? 'Okunamadı' : checkIn.data && checkIn.data.checkedIn}
              hint={checkIn.data ? `${checkIn.data.totalTickets} biletten` : undefined} />
          </>
        )}
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <Heading title="Etkinlik bilgileri" action={<SectionLink eventId={event.id} section="edit">Düzenle</SectionLink>} />
            <EventCover src={event.image} width="100%" height={200} />
            <Box component="dl" sx={{ m: 0, mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '140px 1fr' }, columnGap: 2, rowGap: { xs: 0.5, sm: 1.5 } }}>
              <Detail label="Başlangıç">{when(event.eventTime)}</Detail>
              {event.endTime && <Detail label="Bitiş">{when(event.endTime)}</Detail>}
              {event.eventTimeZone && <Detail label="Saat dilimi">{eventZoneLabel(event.eventTimeZone)}</Detail>}
              <Detail label="Yer">
                {event.address?.description || [event.address?.street, event.address?.district, event.address?.city].filter(Boolean).join(', ') || 'Girilmemiş'}
              </Detail>
              <Detail label="Kategori">{event.category?.name || 'Seçilmemiş'}</Detail>
              <Detail label="Bilet">
                {EVENT_SALE_LABEL[sale]}{(sale === 'external' || sale === 'unknown') && event.ticketPrice > 0 ? `, ${formatMoney(event.ticketPrice, event.currency)}` : ''}
              </Detail>
              {organizer && <Detail label="Düzenleyen">{organizer}</Detail>}
              {!!event.links?.length && (
                <Detail label="Bağlantılar">
                  {event.links.map(link => (
                    <Link key={link.type} href={link.url ?? link.value} target="_blank" rel="noopener noreferrer" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                      {link.label ?? link.value}
                    </Link>
                  ))}
                </Detail>
              )}
            </Box>
            {event.description && (
              <Typography variant="body2" sx={{ mt: 2, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{event.description}</Typography>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} md={5}>
          <Stack spacing={2}>
            {(usesTickets || ticketTypes.isLoading) && (
              <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
                <Heading title="Bilet tipleri" action={<SectionLink eventId={event.id} section="tickets">Tümünü Gör</SectionLink>} />
                {ticketTypes.isLoading && <Skeleton variant="rounded" height={80} />}
                {ticketTypes.isSuccess && types.length === 0 && <Typography variant="body2" color="text.secondary">Bilet tipi yok.</Typography>}
                <Stack spacing={2}>
                  {types.map(t => (
                    <Box key={t.id}>
                      <Stack direction="row" justifyContent="space-between" spacing={2}>
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{t.name}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{t.capacitySold} / {t.capacityTotal}</Typography>
                      </Stack>
                      <LinearProgress variant="determinate" aria-label={`${t.name} satış oranı`} sx={{ mt: 0.75, height: 6, borderRadius: 1 }}
                        value={t.capacityTotal > 0 ? Math.min(100, (t.capacitySold / t.capacityTotal) * 100) : 0} />
                    </Box>
                  ))}
                </Stack>
              </Paper>
            )}
            {usesTickets && orders.isError && <SectionError title="Siparişler yüklenemedi" error={orders.error} onRetry={() => { void orders.refetch(); }} />}
            {usesTickets && orders.isSuccess && (
              <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
                <Heading title="Son satışlar" action={<SectionLink eventId={event.id} section="orders">Tümünü Gör</SectionLink>} />
                {recent.length === 0 && <Typography variant="body2" color="text.secondary">Henüz satış yok.</Typography>}
                <Stack spacing={1.5}>
                  {recent.map(o => (
                    <Stack key={o.id} direction="row" justifyContent="space-between" spacing={2}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{o.customerName || o.userEmail || 'Adı yok'}</Typography>
                        <Typography variant="caption" color="text.secondary">{formatDateTime(o.paidAt ?? o.createdAt)}</Typography>
                      </Box>
                      <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                        {orderTicketCount(o)} bilet, {formatMoney(Number(o.totalAmount) || 0, o.currency)}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Paper>
            )}
          </Stack>
        </Grid>
      </Grid>
    </Stack>
  );
}

function Heading({ title, action }: { title: string; action: ReactNode }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 2 }}>
      <Typography variant="subtitle1" component="h2" fontWeight={600}>{title}</Typography>
      {action}
    </Stack>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <Typography component="dt" variant="body2" color="text.secondary" sx={{ mt: { xs: 1, sm: 0 } }}>{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
    </>
  );
}

interface ToSection { eventId: string; section: SectionKey; children: ReactNode }

const SectionLink = ({ eventId, section, children }: ToSection) => (
  <Link component={RouterLink} to={sectionPath(eventId, section)} variant="body2">{children}</Link>
);

const SectionButton = ({ eventId, section, children }: ToSection) => (
  <Button component={RouterLink} to={sectionPath(eventId, section)} color="inherit" size="small">{children}</Button>
);
