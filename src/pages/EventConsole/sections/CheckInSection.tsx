import { useMemo, useState } from 'react';
import {
  Box, Button, Chip, Grid, LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import { HowToRegOutlined as CheckInIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, NoSearchResults } from '../../../components/Data';
import { eventKeys, useCheckInStats } from '../../../hooks/useEventData';
import { adminOperationsService } from '../../../services/admin/adminOperationsService';
import { formatDateTime } from '../../../utils/dateUtils';
import { eventPhase } from '../../../utils/eventStatus';
import { SectionProps } from '../sections';
import { useCheckInToggle } from '../useCheckInToggle';
import { Metric, SectionError, SectionListSkeleton } from './_shared';

/** ticket-service `/checkin-logs` satırı: her bilet bir satır. */
interface CheckInRow {
  id: string;
  attendeeName?: string;
  attendeeEmail?: string;
  ticketNumber?: string;
  seatInfo?: string;
  ticketType?: string;
  checkedIn?: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
}

export default function CheckInSection({ event }: SectionProps) {
  const stats = useCheckInStats(event.id);
  const logs = useQuery<CheckInRow[]>({
    queryKey: eventKeys.checkInLogs(event.id),
    queryFn: async () => {
      const { data } = await adminOperationsService.getCheckInLogs(event.id) as { data?: unknown };
      return Array.isArray(data) ? (data as CheckInRow[]) : [];
    },
    staleTime: 15 * 1000,
  });
  const door = useCheckInToggle(event);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const rowsPerPage = 50;

  const rows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return (logs.data ?? []).filter(l => !q
      || [l.attendeeName, l.attendeeEmail, l.ticketNumber, l.seatInfo].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR').includes(q));
  }, [logs.data, search]);

  const canOpen = ['upcoming', 'ongoing'].includes(eventPhase(event));
  const refresh = () => { void stats.refetch(); void logs.refetch(); };
  const total = stats.data?.totalTickets ?? 0;
  const entered = stats.data?.checkedIn ?? 0;

  return (
    <Stack spacing={2} useFlexGap>
      <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <Box sx={{ flex: '1 1 260px' }}>
          <Typography fontWeight={600}>{event.checkInEnabled ? 'Kapı girişi açık' : 'Kapı girişi kapalı'}</Typography>
          <Typography variant="body2" color="text.secondary">
            {event.checkInEnabled
              ? 'Görevliler bilet okutabilir. Etkinlik bitince kendiliğinden kapanır.'
              : canOpen ? 'Etkinlikten 2 saat önce kendiliğinden açılır, isterseniz şimdi açabilirsiniz.' : 'Bu etkinlikte kapı girişi açılamaz.'}
          </Typography>
        </Box>
        <Button data-edit variant={event.checkInEnabled ? 'outlined' : 'contained'} disabled={door.saving || (!event.checkInEnabled && !canOpen)} onClick={() => { void door.toggle(); }}>
          {event.checkInEnabled ? 'Girişi Kapat' : 'Girişi Aç'}
        </Button>
      </Paper>

      {stats.isError ? (
        <SectionError title="Giriş sayıları yüklenemedi" error={stats.error} onRetry={() => { void stats.refetch(); }} />
      ) : (
        <Box>
          <Grid container spacing={2}>
            <Metric md={4} label="Toplam bilet" value={stats.data?.totalTickets} />
            <Metric md={4} label="Giren" value={stats.data?.checkedIn} />
            <Metric md={4} label="Beklenen" value={stats.data?.notCheckedIn} />
          </Grid>
          {total > 0 && (
            <LinearProgress variant="determinate" value={Math.min(100, (entered / total) * 100)} aria-label="Giriş oranı" sx={{ mt: 2, height: 8, borderRadius: 1 }} />
          )}
        </Box>
      )}

      {logs.isLoading && <SectionListSkeleton rows={5} />}
      {logs.isError && <SectionError title="Giriş listesi yüklenemedi" error={logs.error} onRetry={() => { void logs.refetch(); }} />}
      {logs.isSuccess && (
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          {logs.data.length === 0 ? (
            <EmptyState icon={<CheckInIcon />} title="Henüz bilet yok" description="Bilet alındığında sahipleri ve giriş saatleri burada listelenir." />
          ) : (
            <>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
                <TextField size="small" label="Ad, bilet no ya da koltuk" value={search} sx={{ flex: 1, maxWidth: { sm: 360 } }}
                  onChange={e => { setSearch(e.target.value); setPage(0); }} />
                <Button startIcon={<RefreshIcon />} disabled={logs.isFetching} onClick={refresh}>Yenile</Button>
              </Stack>
              {rows.length === 0 ? <NoSearchResults searchTerm={search} onClear={() => setSearch('')} /> : (
                <>
                  <TableContainer>
                    <Table size="small" sx={{ minWidth: 760 }}>
                      <TableHead>
                        <TableRow>
                          {['Bilet sahibi', 'Bilet', 'Koltuk', 'Durum', 'Giriş saati', 'Görevli'].map(h => <TableCell key={h}>{h}</TableCell>)}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.slice(page * rowsPerPage, (page + 1) * rowsPerPage).map(l => (
                          <TableRow key={l.id}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>{l.attendeeName || 'Adı yok'}</Typography>
                              <Typography variant="caption" color="text.secondary">{l.attendeeEmail}</Typography>
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2">{l.ticketType}</Typography>
                              <Typography variant="caption" color="text.secondary">{l.ticketNumber}</Typography>
                            </TableCell>
                            <TableCell>{l.seatInfo}</TableCell>
                            <TableCell>
                              <Chip size="small" variant="outlined" label={l.checkedIn ? 'Giriş Yaptı' : 'Bekleniyor'} color={l.checkedIn ? 'success' : 'default'} />
                            </TableCell>
                            <TableCell>{l.checkedInAt ? formatDateTime(l.checkedInAt) : ''}</TableCell>
                            <TableCell>{l.checkedInBy}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  {rows.length > rowsPerPage && (
                    <TablePagination component="div" count={rows.length} page={page} onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage}
                      rowsPerPageOptions={[rowsPerPage]} labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`} />
                  )}
                </>
              )}
            </>
          )}
        </Paper>
      )}
    </Stack>
  );
}
