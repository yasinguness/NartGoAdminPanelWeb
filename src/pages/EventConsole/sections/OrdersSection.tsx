import { Fragment, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box, Button, Chip, Collapse, Grid, IconButton, Link, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import { KeyboardArrowDown as ExpandIcon, KeyboardArrowUp as CollapseIcon, ReceiptLongOutlined as OrderIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { EmptyState, NoSearchResults } from '../../../components/Data';
import { EventOrder, useEventOrders } from '../../../hooks/useEventData';
import { formatDateTime } from '../../../utils/dateUtils';
import { formatMoney } from '../../../utils/money';
import { OrderGroup, orderStatus, orderTicketCount, summarizeOrders } from '../orders';
import { SectionProps } from '../sections';
import { Metric, SectionError, SectionListSkeleton } from './_shared';

const FILTERS: { key: OrderGroup | 'all'; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'paid', label: 'Ödenen' },
  { key: 'pending', label: 'Bekleyen' },
  { key: 'refunded', label: 'İade Edilen' },
  { key: 'cancelled', label: 'Tamamlanmayan' },
];

const PAYMENT_LABEL: Record<string, string> = { IYZICO: 'Kart', BANK_TRANSFER: 'Havale/EFT' };

export default function OrdersSection({ event }: SectionProps) {
  const query = useEventOrders(event.id);
  const [filter, setFilter] = useState<OrderGroup | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [expanded, setExpanded] = useState<string | null>(null);

  const orders = useMemo(
    () => [...(query.data ?? [])].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')),
    [query.data],
  );
  const summary = useMemo(() => summarizeOrders(orders), [orders]);
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return orders.filter(o => (filter === 'all' || orderStatus(o.status).group === filter)
      && (!q || [o.id, o.orderReference, o.customerName, o.userEmail].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR').includes(q)));
  }, [orders, filter, search]);

  if (query.isLoading) return <SectionListSkeleton rows={6} />;
  if (query.isError) return <SectionError title="Siparişler yüklenemedi" error={query.error} onRetry={() => { void query.refetch(); }} />;
  if (orders.length === 0) {
    return (
      <Paper variant="outlined">
        <EmptyState icon={<OrderIcon />} title="Henüz sipariş yok" description="Bilet alındığında siparişler burada listelenir." />
      </Paper>
    );
  }

  const visible = filtered.slice(page * rowsPerPage, (page + 1) * rowsPerPage);

  return (
    <Stack spacing={2} useFlexGap>
      <Grid container spacing={2}>
        <Metric label="Ödenen sipariş" value={summary.byGroup.paid} hint={`Toplam ${summary.total} sipariş`} />
        <Metric label="Satılan bilet" value={summary.ticketsSold} />
        <Metric label="Bekleyen" value={summary.byGroup.pending} />
        <Metric label="Satış tutarı" value={formatMoney(summary.revenue, summary.currency)} hint="İadeler hariç" />
      </Grid>

      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ flex: 1 }}>
            {FILTERS.map(f => (
              <Chip key={f.key} label={`${f.label} (${f.key === 'all' ? summary.total : summary.byGroup[f.key]})`}
                color={filter === f.key ? 'primary' : 'default'} variant={filter === f.key ? 'filled' : 'outlined'}
                aria-pressed={filter === f.key} onClick={() => { setFilter(f.key); setPage(0); }} />
            ))}
          </Stack>
          <TextField size="small" label="Ad, e-posta ya da sipariş no" value={search} sx={{ minWidth: { md: 280 } }}
            onChange={e => { setSearch(e.target.value); setPage(0); }} />
          <Button startIcon={<RefreshIcon />} disabled={query.isFetching} onClick={() => { void query.refetch(); }}>Yenile</Button>
        </Stack>

        {filtered.length === 0 ? (
          <NoSearchResults searchTerm={search} onClear={() => { setSearch(''); setFilter('all'); }} />
        ) : (
          <>
            <TableContainer>
              <Table size="small" sx={{ minWidth: 720 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 44 }} />
                    <TableCell>Müşteri</TableCell>
                    <TableCell>Tarih</TableCell>
                    <TableCell align="right">Bilet</TableCell>
                    <TableCell align="right">Tutar</TableCell>
                    <TableCell>Durum</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visible.map(o => {
                    const open = expanded === o.id;
                    const status = orderStatus(o.status);
                    return (
                      <Fragment key={o.id}>
                        <TableRow hover onClick={() => setExpanded(open ? null : o.id)} sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 0 : undefined } }}>
                          <TableCell padding="none" sx={{ pl: 1 }}>
                            <IconButton size="small" aria-expanded={open} aria-label={open ? 'Ayrıntıyı kapat' : 'Ayrıntıyı aç'}>
                              {open ? <CollapseIcon fontSize="small" /> : <ExpandIcon fontSize="small" />}
                            </IconButton>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>{o.customerName || 'Adı yok'}</Typography>
                            <Typography variant="caption" color="text.secondary">{o.userEmail}</Typography>
                          </TableCell>
                          <TableCell>{formatDateTime(o.createdAt)}</TableCell>
                          <TableCell align="right">{orderTicketCount(o)}</TableCell>
                          <TableCell align="right">{formatMoney(Number(o.totalAmount) || 0, o.currency)}</TableCell>
                          <TableCell><Chip size="small" variant="outlined" label={status.label} color={status.color} /></TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell colSpan={6} sx={{ py: 0, borderBottom: open ? undefined : 0 }}>
                            <Collapse in={open} unmountOnExit><OrderDetail order={o} /></Collapse>
                          </TableCell>
                        </TableRow>
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination component="div" count={filtered.length} page={page} onPageChange={(_, p) => setPage(p)}
              rowsPerPage={rowsPerPage} rowsPerPageOptions={[25, 50, 100]}
              onRowsPerPageChange={e => { setRowsPerPage(Number(e.target.value)); setPage(0); }}
              labelRowsPerPage="Sayfa başına" labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`} />
          </>
        )}
      </Paper>
    </Stack>
  );
}

function OrderDetail({ order }: { order: EventOrder }) {
  const typeName = (id?: string) => order.tickets?.find(t => t.ticketTypeId === id)?.ticketTypeName;
  const seats = (id?: string) => (order.tickets ?? [])
    .filter(t => t.ticketTypeId === id && t.seatRow)
    .map(t => `${t.seatRow}${t.seatNumber ?? ''}`)
    .join(', ');
  const facts = [
    ['Sipariş no', order.orderReference || order.id],
    ['Ödeme', order.paymentMethod && (PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod)],
    ['Ödeme tarihi', order.paidAt && formatDateTime(order.paidAt)],
    ['İptal tarihi', order.cancelledAt && formatDateTime(order.cancelledAt)],
  ].filter(([, value]) => value);

  return (
    <Box sx={{ p: 2 }}>
      <Stack direction="row" useFlexGap flexWrap="wrap" spacing={3} sx={{ mb: 2 }}>
        {facts.map(([label, value]) => (
          <Box key={label}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>
          </Box>
        ))}
        {order.userId && (
          <Link data-people component={RouterLink} to={`/users/${order.userId}/360`} variant="body2" sx={{ alignSelf: 'flex-end' }}>Kullanıcıyı Aç</Link>
        )}
      </Stack>
      {(order.items ?? []).map((item, i) => {
        const seatText = seats(item.ticketTypeId);
        return (
          <Stack key={i} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.5 }}>
            <Typography variant="body2">
              {item.quantity} x {item.ticketTypeName || typeName(item.ticketTypeId) || 'Bilet'}{seatText && `, koltuk ${seatText}`}
            </Typography>
            <Typography variant="body2">{formatMoney((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0), order.currency)}</Typography>
          </Stack>
        );
      })}
    </Box>
  );
}
