import { useCallback, useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Autocomplete, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import { DataTable, EmptyState, NumberStrip, type DataTableColumn } from '../../components/Data';
import { SearchInput } from '../../components/Filter';
import LoadError from '../../components/Feedback/LoadError';
import { askConfirm } from '../../components/Feedback/confirm';
import { useMyEvents } from '../../hooks/useEventData';
import { api } from '../../services/api';
import { ticketManagementService } from '../../services/ticket/ticketManagementService';
import { TicketStatus } from '../../types/tickets/ticketTypes';
import type { TicketListItem } from '../../types/tickets/ticketManagementTypes';
import { eventFileName } from '../../utils/eventFileName';
import { apiErrorMessage } from '../../utils/apiError';
import { foldText } from '../../utils/foldText';
import TicketDetailDrawer from './TicketDetailDrawer';
import { TICKET_STATUS, money } from './ticketStatus';

const PAGE_SIZE = 25;
const cancellable = (t: TicketListItem) => t.status === TicketStatus.ACTIVE || t.status === TicketStatus.RESERVED;

/** Tek etkinliğin biletleri. Etkinlik, arama ve durum adreste durur. */
export default function EventTickets() {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const eventId = params.get('etkinlik') ?? '';
  const status = params.get('durum') ?? '';
  const search = params.get('ara') ?? '';
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<(string | number)[]>([]);
  const [openTicket, setOpenTicket] = useState<TicketListItem | null>(null);
  const [busy, setBusy] = useState(false);

  const set = useCallback((key: string, value: string) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });
    setPage(1);
    setSelected([]);
  }, [setParams]);
  const onSearch = useCallback((v: string) => { if (v.trim() !== search) set('ara', v.trim()); }, [search, set]);

  const events = useMyEvents();
  const event = events.data?.find((e) => e.id === eventId) ?? null;

  const key = ['ticket-list', eventId];
  const orders = useQuery({
    queryKey: key,
    queryFn: async () => (await ticketManagementService.getEventOrders(eventId)).data ?? [],
    enabled: !!eventId,
    staleTime: 30_000,
    retry: 1,
  });

  const tickets = useMemo<TicketListItem[]>(() => (orders.data ?? []).flatMap((order) => (order.tickets ?? []).map((t) => ({
    id: t.id,
    orderId: order.id,
    ticketTypeName: t.ticketTypeName || 'Bilet',
    status: (t.status as TicketStatus) || TicketStatus.ACTIVE,
    serialNo: t.serialNo,
    issuedAt: t.issuedAt,
    canBeCheckedIn: t.status === 'ACTIVE',
    canBeRefunded: t.status === 'ACTIVE' || t.status === 'RESERVED',
    isCheckedIn: t.status === 'CHECKED_IN' || t.status === 'USED',
    userEmail: order.userEmail ?? '',
    userName: order.customerName ?? '',
    userPhone: order.customerPhone ?? '',
    eventId,
    eventName: event?.name ?? '',
    eventStartDate: event?.eventTime,
    eventTimeZone: event?.eventTimeZone,
    eventPrice: t.pricePaid ?? order.items?.find((i) => i.ticketTypeId === t.ticketTypeId)?.unitPrice,
    eventCurrency: order.currency,
    seatInfo: t.seatRow ? { rowLabel: t.seatRow, seatNumber: t.seatNumber, categoryName: t.seatCategoryName } : t.seatInfo,
  }))), [orders.data, eventId, event]);

  const rows = useMemo(() => {
    const words = foldText(search).split(/\s+/).filter(Boolean);
    const digits = search.replace(/\D/g, '').replace(/^(90|0)/, '');
    return tickets.filter((t) => {
      if (status && t.status !== status) return false;
      if (!words.length) return true;
      if (digits.length >= 7 && (t.userPhone ?? '').replace(/\D/g, '').includes(digits)) return true;
      const text = foldText([t.userName, t.userEmail, t.serialNo, t.id, t.orderId].filter(Boolean).join(' '));
      return words.every((w) => text.includes(w));
    });
  }, [tickets, search, status]);

  const count = (...s: string[]) => tickets.filter((t) => s.includes(t.status)).length;
  const paid = (orders.data ?? []).filter((o) => ['PAID', 'COMPLETED'].includes(o.status));

  const run = async (action: () => Promise<unknown>, ok: string, fail: string) => {
    setBusy(true);
    try {
      await action();
      enqueueSnackbar(ok, { variant: 'success' });
      setOpenTicket(null);
    } catch (e) {
      enqueueSnackbar(apiErrorMessage(e, fail), { variant: 'error' });
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const cancelSelected = async () => {
    const ids = rows.filter((t) => selected.includes(t.id) && cancellable(t)).map((t) => t.id);
    if (!ids.length) { enqueueSnackbar('Seçilenler arasında iptal edilebilecek bilet yok.', { variant: 'info' }); return; }
    if (!await askConfirm({ message: `${ids.length} bilet iptal edilsin mi? Ödeme iadesi ayrıca yapılır.`, confirmText: 'Biletleri İptal Et', danger: true })) return;
    setBusy(true);
    const results = await Promise.allSettled(ids.map((id) => ticketManagementService.cancelTicket(id, 'Toplu iptal')));
    const failed = results.filter((r) => r.status === 'rejected').length;
    enqueueSnackbar(failed ? `${ids.length - failed} bilet iptal edildi, ${failed} bilet iptal edilemedi.` : `${ids.length} bilet iptal edildi.`, { variant: failed ? 'warning' : 'success' });
    setSelected([]);
    setBusy(false);
    void queryClient.invalidateQueries({ queryKey: key });
  };

  const exportCsv = async () => {
    try {
      const res = await api.get(`/tickets/admin/events/${eventId}/export/tickets`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = eventFileName(event?.name, 'Biletler');
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { enqueueSnackbar(apiErrorMessage(e, 'Liste indirilemedi.'), { variant: 'error' }); }
  };

  const columns: DataTableColumn<TicketListItem>[] = [
    {
      id: 'holder', label: 'Bilet Sahibi', render: (t) => (
        <>
          <Typography variant="body2" fontWeight={600}>{t.userName || t.userEmail || 'Ad girilmemiş'}</Typography>
          <Typography variant="caption" color="text.secondary">{[t.userName && t.userEmail, t.userPhone].filter(Boolean).join(' · ')}</Typography>
        </>
      ),
    },
    { id: 'no', label: 'Bilet No', width: 150, render: (t) => t.serialNo || t.id.slice(0, 8).toUpperCase() },
    { id: 'type', label: 'Tür', width: 140, render: (t) => t.ticketTypeName },
    { id: 'seat', label: 'Koltuk', width: 90, render: (t) => (t.seatInfo ? `${t.seatInfo.rowLabel ?? ''}${t.seatInfo.seatNumber ?? ''}` : '-') },
    { id: 'price', label: 'Fiyat', width: 110, align: 'right', render: (t) => (t.eventPrice ? money(t.eventPrice, t.eventCurrency) : 'Ücretsiz') },
    {
      id: 'status', label: 'Durum', width: 130, render: (t) => {
        const s = TICKET_STATUS[t.status] ?? { label: t.status, color: 'default' as const };
        return <Chip size="small" color={s.color} label={s.label} />;
      },
    },
  ];

  return (
    <>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <Autocomplete
          size="small" sx={{ flex: 1, maxWidth: { md: 460 } }}
          options={events.data ?? []} loading={events.isPending} value={event}
          getOptionLabel={(e) => `${e.name}${e.eventTime ? ` (${new Date(e.eventTime).toLocaleDateString('tr-TR')})` : ''}`}
          isOptionEqualToValue={(a, b) => a.id === b.id} getOptionKey={(e) => e.id}
          onChange={(_, e) => set('etkinlik', e?.id ?? '')}
          noOptionsText="Etkinlik bulunamadı" loadingText="Yükleniyor"
          renderInput={(p) => <TextField {...p} label="Etkinlik" error={events.isError} helperText={events.isError ? 'Etkinlikler alınamadı, sayfayı yenileyin.' : undefined} />}
        />
        {eventId && (
          <>
            <Button component={RouterLink} to={`/events/${eventId}`} variant="outlined">Etkinliği Aç</Button>
            <Button variant="outlined" disabled={!tickets.length} onClick={() => void exportCsv()}>Listeyi İndir</Button>
          </>
        )}
      </Stack>

      {!eventId ? (
        <Paper variant="outlined"><EmptyState compact title="Etkinlik seçin" description="Etkinliğin biletleri, satış sayıları ve bilet işlemleri burada açılır." /></Paper>
      ) : orders.isError ? (
        <LoadError message={apiErrorMessage(orders.error, 'Biletler alınamadı.')} onRetry={() => void orders.refetch()} />
      ) : (
        <>
          <NumberStrip sx={{ mb: 2 }} items={[
            { label: 'Geçerli Bilet', value: orders.isPending ? undefined : count('ACTIVE') + count('CHECKED_IN', 'USED') },
            { label: 'Giriş Yapan', value: orders.isPending ? undefined : count('CHECKED_IN', 'USED') },
            { label: 'İptal Edilen', value: orders.isPending ? undefined : count('CANCELLED') },
            { label: 'İade Edilen', value: orders.isPending ? undefined : count('REFUNDED') },
            { label: 'Tahsil Edilen', value: orders.isPending ? undefined : money(paid.reduce((sum, o) => sum + (o.totalAmount || 0), 0), paid[0]?.currency) },
          ]} />
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
              <SearchInput value={search} onChange={onSearch} debounceMs={250} placeholder="Ad, telefon, e-posta ya da bilet no" sx={{ flex: 1, maxWidth: { sm: 420 } }} />
              <TextField select size="small" label="Durum" value={status} onChange={(e) => set('durum', e.target.value)} sx={{ minWidth: 160 }}>
                <MenuItem value="">Tümü</MenuItem>
                {Object.entries(TICKET_STATUS).map(([k, s]) => <MenuItem key={k} value={k}>{s.label}</MenuItem>)}
              </TextField>
              {selected.length > 0 && (
                <Button data-edit color="error" variant="outlined" disabled={busy} onClick={() => void cancelSelected()}>Seçilen {selected.length} Bileti İptal Et</Button>
              )}
              <Typography variant="body2" color="text.secondary" sx={{ ml: { sm: 'auto !important' } }}>{rows.length} bilet</Typography>
            </Stack>
            <DataTable
              columns={columns} data={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} loading={orders.isPending} minWidth={820}
              selectable selectedIds={selected} onSelectionChange={setSelected} onRowClick={setOpenTicket}
              pagination={{ page, pageSize: PAGE_SIZE, total: rows.length, onPageChange: setPage }}
              emptyState={{ title: tickets.length ? 'Aramanıza uyan bilet yok' : 'Bu etkinlikte bilet yok' }}
            />
          </Paper>
        </>
      )}

      <TicketDetailDrawer
        open={!!openTicket} onClose={() => setOpenTicket(null)} ticket={openTicket}
        order={openTicket ? orders.data?.find((o) => o.id === openTicket.orderId) : null}
        cancelLoading={busy} refundLoading={busy}
        onCancel={(id, reason) => void run(() => ticketManagementService.cancelTicket(id, reason), 'Bilet iptal edildi.', 'Bilet iptal edilemedi.')}
        onRefund={(id, reason) => void run(() => ticketManagementService.refundTicket(id, reason), 'İade başlatıldı.', 'İade başlatılamadı.')}
      />
    </>
  );
}
