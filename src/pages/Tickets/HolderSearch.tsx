import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Skeleton, Stack, TextField, Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { EmptyState, ListDetail } from '../../components/Data';
import { SearchInput } from '../../components/Filter';
import LoadError from '../../components/Feedback/LoadError';
import { askConfirm } from '../../components/Feedback/confirm';
import { customerSupportService, type HolderOrder, type TicketHolderProfile } from '../../services/customer-support/customerSupport.service';
import { useRole } from '../../hooks/useRole';
import { apiErrorMessage } from '../../utils/apiError';
import { ORDER_STATUS, TICKET_STATUS, money } from './ticketStatus';

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Bilet sahibini bütün etkinliklerde arar; seçilen kişinin siparişleri ve biletleri sağda açılır. */
export default function HolderSearch() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const selected = params.get('kisi');

  const set = useCallback((change: Record<string, string | null>) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    Object.entries(change).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    return next;
  }, { replace: true }), [setParams]);

  const onSearch = useCallback((value: string) => { if (value.trim() !== q) set({ q: value.trim() || null, kisi: null }); }, [q, set]);

  const results = useQuery({
    queryKey: ['ticket-holders', q],
    queryFn: () => customerSupportService.search(q),
    enabled: q.length >= 2,
    staleTime: 30_000,
    retry: 1,
  });
  const people = results.data ?? [];
  // Tek sonuç varsa seçim beklenmez.
  const current = selected ?? (people.length === 1 ? people[0].customerId : null);

  return (
    <>
      <SearchInput value={q} onChange={onSearch} debounceMs={400} loading={results.isFetching} autoFocus
        placeholder="Ad soyad, telefon, e-posta, bilet ya da sipariş numarası" sx={{ width: '100%', maxWidth: 560, mb: 2 }} />

      {q.length < 2 ? (
        <Paper variant="outlined">
          <EmptyState compact title="Bilet sahibini arayın"
            description="Etkinlik seçmeniz gerekmez. Kişinin bütün etkinliklerdeki siparişleri ve biletleri birlikte gelir." />
        </Paper>
      ) : results.isPending ? <Skeleton variant="rounded" height={360} />
        : results.isError ? <LoadError message={apiErrorMessage(results.error, 'Arama yapılamadı.')} onRetry={() => void results.refetch()} />
          : people.length === 0 ? (
            <Paper variant="outlined">
              <EmptyState compact title="Kimse bulunamadı" description="Yazımı kontrol edin ya da telefon veya sipariş numarasıyla deneyin." />
            </Paper>
          ) : (
            <ListDetail
              onBack={() => set({ kisi: null })}
              detail={current ? <HolderDetail key={current} id={current} /> : null}
              placeholder={`${people.length} kişi bulundu. Biletlerini görmek için birini seçin.`}
              list={people.map((p) => (
                <Box key={p.customerId} component="button" type="button" onClick={() => set({ kisi: p.customerId })} aria-current={p.customerId === current || undefined}
                  sx={{
                    display: 'block', width: '100%', px: 2, py: 1.25, border: 0, borderBottom: 1, borderColor: 'divider', font: 'inherit', textAlign: 'left', cursor: 'pointer',
                    bgcolor: p.customerId === current ? 'action.selected' : 'transparent', '&:hover': { bgcolor: 'action.hover' },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
                  }}>
                  <Typography variant="body2" fontWeight={600} noWrap>{p.fullName || p.email}</Typography>
                  <Typography variant="caption" color="text.secondary" component="p" noWrap>{p.email}</Typography>
                  {p.lastActivityAt && <Typography variant="caption" color="text.secondary" component="p">Son işlem {day(p.lastActivityAt)}</Typography>}
                </Box>
              ))}
            />
          )}
    </>
  );
}

function HolderDetail({ id }: { id: string }) {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [refund, setRefund] = useState<HolderOrder | null>(null);
  const [note, setNote] = useState('');
  const key = ['ticket-holder', id];
  const { data, isPending, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => customerSupportService.profile(id), retry: 1 });

  if (isPending) return <Box sx={{ p: 2.5 }}><Skeleton height={48} /><Skeleton variant="rounded" height={200} /></Box>;
  if (isError || !data) return <LoadError sx={{ m: 2 }} message={apiErrorMessage(error, 'Kişinin biletleri alınamadı.')} onRetry={() => void refetch()} />;

  const run = async (action: () => Promise<unknown>, ok: string, fail: string) => {
    setBusy(true);
    try {
      await action();
      enqueueSnackbar(ok, { variant: 'success' });
      setRefund(null); setNote('');
      void queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      enqueueSnackbar(apiErrorMessage(e, fail), { variant: 'error' });
    } finally { setBusy(false); }
  };

  const resend = async (o: HolderOrder) => {
    if (!await askConfirm({ message: `Biletler ${data.email} adresine yeniden gönderilsin mi?`, confirmText: 'Gönder' })) return;
    await run(() => customerSupportService.resendTickets(id, o.id), 'Biletler yeniden gönderildi.', 'Biletler gönderilemedi.');
  };

  return (
    <Box sx={{ p: 2.5 }}>
      <Typography variant="h6" component="h2">{data.fullName || data.email}</Typography>
      <Typography variant="body2" color="text.secondary">{[data.email, data.phone].filter(Boolean).join(' · ')}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {data.totalOrders} sipariş, {data.totalTickets} bilet, {data.checkedInTickets} giriş
      </Typography>
      {data.fraudFlagged && <Alert severity="warning" sx={{ mb: 2 }}>Şüpheli olarak işaretli{data.fraudReason ? `: ${data.fraudReason}` : '.'}</Alert>}
      {data.recentOrders.length === 0 && <Typography color="text.secondary">Bu kişinin siparişi yok.</Typography>}
      <Stack spacing={1.5}>
        {data.recentOrders.map((o) => <OrderCard key={o.id} order={o} profile={data} busy={busy} onResend={() => void resend(o)} onRefund={() => setRefund(o)} />)}
      </Stack>

      <Dialog open={!!refund} onClose={() => { if (!busy) setRefund(null); }} maxWidth="xs" fullWidth>
        <DialogTitle>Siparişi İade Et</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            {refund?.eventName ?? 'Etkinlik'} siparişinin tamamı ({money(refund?.totalAmount, refund?.currency)}) iade edilir ve biletleri iptal olur. Geri alınamaz.
          </Typography>
          <TextField fullWidth size="small" label="İade nedeni (isteğe bağlı)" value={note} onChange={(e) => setNote(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button color="inherit" disabled={busy} onClick={() => setRefund(null)}>Vazgeç</Button>
          <Button variant="contained" color="error" disabled={busy}
            onClick={() => refund && void run(() => customerSupportService.refundOrder(id, refund.id, note.trim() || undefined), 'İade başlatıldı.', 'İade başlatılamadı.')}>
            İade Et
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function OrderCard({ order, profile, busy, onResend, onRefund }: {
  order: HolderOrder; profile: TicketHolderProfile; busy: boolean; onResend: () => void; onRefund: () => void;
}) {
  const { can } = useRole();
  const status = ORDER_STATUS[order.status] ?? { label: order.status, color: 'default' as const };
  const tickets = profile.recentTickets.filter((t) => t.orderId === order.id);
  const paid = order.status === 'PAID' || order.status === 'COMPLETED';
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Link component={RouterLink} to={`/events/${order.eventId}?section=orders`} color="text.primary" underline="hover" fontWeight={600}>
            {order.eventName || 'Etkinliği Aç'}
          </Link>
          <Typography variant="body2" color="text.secondary">
            {[day(order.createdAt), money(order.totalAmount, order.currency), order.orderReference].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <Chip size="small" color={status.color} label={status.label} />
      </Stack>
      {tickets.map((t) => {
        const st = TICKET_STATUS[t.status] ?? { label: t.status, color: 'default' as const };
        return (
          <Stack key={t.id} direction="row" spacing={1} alignItems="center" sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="body2" sx={{ flex: 1 }}>
              {[t.serialNo || t.ticketCode, t.ticketTypeName, t.seat && `Koltuk ${t.seat}`].filter(Boolean).join(' · ')}
            </Typography>
            <Chip size="small" variant="outlined" color={st.color} label={st.label} />
          </Stack>
        );
      })}
      {paid && tickets.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          {can('events.manage') && <Button size="small" variant="outlined" disabled={busy} onClick={onResend}>Biletleri Yeniden Gönder</Button>}
          {Number(order.totalAmount ?? 0) > 0 && can('payments.manage') && <Button size="small" color="error" disabled={busy} onClick={onRefund}>İade Et</Button>}
        </Stack>
      )}
    </Paper>
  );
}
